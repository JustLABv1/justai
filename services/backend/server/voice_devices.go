package server

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"errors"
	"fmt"
	"log/slog"
	"math/big"
	"net"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
)

// Voice devices are hands-free clients such as smart speakers. JustAI knows
// nothing about any particular hardware: a device pairs, gets a token of its
// own and speaks the protocol in voice_device_realtime.go, which is documented
// in docs/development/voice-devices.md.

const (
	voiceDeviceTokenPrefix     = "jdv_"
	voiceDevicePairingLifetime = 10 * time.Minute
	voiceDevicePollSeconds     = 3
	maxVoiceDevices            = 50
	maxVoiceDeviceName         = 80
	maxVoiceDeviceInstructions = 2000
	// Letters and digits that cannot be mistaken for one another on a small screen.
	voiceDeviceCodeAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
	voiceDeviceCodeLength   = 8
	voiceDeviceContextKey   = "justai.voiceDevice"
)

type voiceDevice struct {
	ID                      uuid.UUID  `json:"id"`
	Name                    string     `json:"name"`
	Model                   string     `json:"model"`
	SoftwareVersion         string     `json:"softwareVersion"`
	ChatEndpointID          *uuid.UUID `json:"chatEndpointId"`
	TranscriptionEndpointID *uuid.UUID `json:"transcriptionEndpointId"`
	SpeechEndpointID        *uuid.UUID `json:"speechEndpointId"`
	Voice                   string     `json:"voice"`
	Language                string     `json:"language"`
	Instructions            string     `json:"instructions"`
	VerifyWakeWord          bool       `json:"verifyWakeWord"`
	FollowUp                bool       `json:"followUp"`
	SpeakReminders          bool       `json:"speakReminders"`
	LastSeenAt              *time.Time `json:"lastSeenAt"`
	CreatedAt               time.Time  `json:"createdAt"`

	userID         uuid.UUID
	organizationID uuid.UUID
}

const voiceDeviceColumns = `d.id, d.name, d.model, d.software_version, d.chat_endpoint_id, d.transcription_endpoint_id, d.speech_endpoint_id, d.voice, d.language, d.instructions, d.verify_wake_word, d.follow_up, d.speak_reminders, d.last_seen_at, d.created_at, d.user_id, d.organization_id`

func scanVoiceDevice(scan func(...any) error, extra ...any) (voiceDevice, error) {
	var item voiceDevice
	var lastSeen sql.NullTime
	targets := []any{&item.ID, &item.Name, &item.Model, &item.SoftwareVersion, &item.ChatEndpointID, &item.TranscriptionEndpointID, &item.SpeechEndpointID, &item.Voice, &item.Language, &item.Instructions, &item.VerifyWakeWord, &item.FollowUp, &item.SpeakReminders, &lastSeen, &item.CreatedAt, &item.userID, &item.organizationID}
	if err := scan(append(targets, extra...)...); err != nil {
		return item, err
	}
	item.LastSeenAt = optionalTime(lastSeen)
	return item, nil
}

func newVoiceDeviceToken() (secret, hash string, err error) {
	buffer := make([]byte, 32)
	if _, err := rand.Read(buffer); err != nil {
		return "", "", err
	}
	secret = voiceDeviceTokenPrefix + base64.RawURLEncoding.EncodeToString(buffer)
	return secret, hashToken(secret), nil
}

func newVoiceDeviceCode() (string, error) {
	code := make([]byte, voiceDeviceCodeLength)
	for index := range code {
		value, err := rand.Int(rand.Reader, big.NewInt(int64(len(voiceDeviceCodeAlphabet))))
		if err != nil {
			return "", err
		}
		code[index] = voiceDeviceCodeAlphabet[value.Int64()]
	}
	return string(code), nil
}

// normalizeVoiceDeviceCode accepts a code however it was typed: with or without
// the dash, in lower case, with spaces.
func normalizeVoiceDeviceCode(value string) string {
	return strings.Map(func(r rune) rune {
		if strings.ContainsRune(voiceDeviceCodeAlphabet, r) {
			return r
		}
		return -1
	}, strings.ToUpper(value))
}

func validateVoiceDeviceName(name string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" || utf8.RuneCountInString(name) > maxVoiceDeviceName {
		return "", publicError("invalid_name", fmt.Sprintf("Give the device a name of at most %d characters.", maxVoiceDeviceName))
	}
	return name, nil
}

func clipDeviceText(value string, limit int) string {
	runes := []rune(strings.TrimSpace(value))
	if len(runes) > limit {
		runes = runes[:limit]
	}
	return string(runes)
}

func (a *App) listVoiceDevices(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	rows, err := a.DB.QueryContext(c.Request.Context(), `SELECT `+voiceDeviceColumns+` FROM voice_devices d WHERE d.user_id = $1 AND d.organization_id = $2 ORDER BY d.created_at`, principal.UserID, organizationID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	items := []voiceDevice{}
	for rows.Next() {
		item, err := scanVoiceDevice(rows.Scan)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, items)
}

type createVoiceDeviceRequest struct {
	Name string `json:"name"`
	// Code is what the device shows. Without one, a token is returned to be
	// entered on the device by hand.
	Code string `json:"code"`
}

func (a *App) createVoiceDevice(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	var request createVoiceDeviceRequest
	if !decodeJSON(c, &request) {
		return
	}
	name, err := validateVoiceDeviceName(request.Name)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	pairing := strings.TrimSpace(request.Code) != ""
	secret, tokenHash := "", ""
	if !pairing {
		if secret, tokenHash, err = newVoiceDeviceToken(); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}

	tx, err := a.DB.BeginTx(c.Request.Context(), nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer tx.Rollback()
	var count int
	if err := tx.QueryRowContext(c.Request.Context(), `SELECT COUNT(*) FROM voice_devices WHERE user_id = $1`, principal.UserID).Scan(&count); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if count >= maxVoiceDevices {
		writeError(c, http.StatusConflict, publicError("device_limit_reached", fmt.Sprintf("You can have at most %d voice devices.", maxVoiceDevices)))
		return
	}
	codeHash, model, version := "", "", ""
	if pairing {
		codeHash = hashToken(normalizeVoiceDeviceCode(request.Code))
		err := tx.QueryRowContext(c.Request.Context(), `SELECT model, software_version FROM voice_device_pairings WHERE user_code_hash = $1 AND voice_device_id IS NULL AND expires_at > now() FOR UPDATE`, codeHash).Scan(&model, &version)
		if errors.Is(err, sql.ErrNoRows) {
			writeError(c, http.StatusNotFound, publicError("invalid_pairing_code", "The code is wrong or has expired. Check the code on the device."))
			return
		}
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}
	item, err := scanVoiceDevice(tx.QueryRowContext(c.Request.Context(), `INSERT INTO voice_devices AS d (user_id, organization_id, name, model, software_version, token_hash) VALUES ($1, $2, $3, $4, $5, NULLIF($6, '')) RETURNING `+voiceDeviceColumns, principal.UserID, organizationID, name, model, version, tokenHash).Scan)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if pairing {
		if _, err := tx.ExecContext(c.Request.Context(), `UPDATE voice_device_pairings SET voice_device_id = $2 WHERE user_code_hash = $1`, codeHash, item.ID); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}
	if err := tx.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "voice_device.created", "voice_device", &item.ID, gin.H{"name": item.Name, "model": item.Model, "paired": pairing})
	response := gin.H{"device": item}
	if secret != "" {
		response["secret"] = secret
	}
	c.JSON(http.StatusCreated, response)
}

type updateVoiceDeviceRequest struct {
	Name                    string `json:"name"`
	ChatEndpointID          string `json:"chatEndpointId"`
	TranscriptionEndpointID string `json:"transcriptionEndpointId"`
	SpeechEndpointID        string `json:"speechEndpointId"`
	Voice                   string `json:"voice"`
	Language                string `json:"language"`
	Instructions            string `json:"instructions"`
	VerifyWakeWord          bool   `json:"verifyWakeWord"`
	FollowUp                bool   `json:"followUp"`
	SpeakReminders          *bool  `json:"speakReminders"`
}

func (a *App) updateVoiceDevice(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid device id"))
		return
	}
	var request updateVoiceDeviceRequest
	if !decodeJSON(c, &request) {
		return
	}
	name, err := validateVoiceDeviceName(request.Name)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	if utf8.RuneCountInString(request.Instructions) > maxVoiceDeviceInstructions {
		writeError(c, http.StatusBadRequest, publicError("instructions_too_long", fmt.Sprintf("The instructions can be at most %d characters.", maxVoiceDeviceInstructions)))
		return
	}
	language := strings.TrimSpace(request.Language)
	if language == "" {
		language = "auto"
	}
	if len(language) > 16 || utf8.RuneCountInString(request.Voice) > 100 {
		writeError(c, http.StatusBadRequest, publicError("invalid_request", "The language or voice is invalid."))
		return
	}
	// A device may only use what its owner may use.
	if request.ChatEndpointID != "" {
		if _, err := a.resolveEndpoint(c.Request.Context(), principal.UserID, organizationID, request.ChatEndpointID); err != nil {
			writeError(c, http.StatusBadRequest, publicError("invalid_endpoint", "The chat endpoint is not available."))
			return
		}
	}
	for capability, endpointID := range map[string]string{"transcription": request.TranscriptionEndpointID, "tts": request.SpeechEndpointID} {
		if endpointID == "" {
			continue
		}
		if _, err := a.resolveTranscriptionEndpoint(c.Request.Context(), principal.UserID, organizationID, endpointID, capability); err != nil {
			writeError(c, http.StatusBadRequest, publicError("invalid_endpoint", "The endpoint for speech is not available or does not support it."))
			return
		}
	}
	item, err := scanVoiceDevice(a.DB.QueryRowContext(c.Request.Context(), `
		UPDATE voice_devices AS d SET name = $4, chat_endpoint_id = NULLIF($5, '')::uuid, transcription_endpoint_id = NULLIF($6, '')::uuid,
			speech_endpoint_id = NULLIF($7, '')::uuid, voice = $8, language = $9, instructions = $10, verify_wake_word = $11, follow_up = $12, speak_reminders = COALESCE($13, speak_reminders), updated_at = now()
		WHERE d.id = $1 AND d.user_id = $2 AND d.organization_id = $3 RETURNING `+voiceDeviceColumns,
		id, principal.UserID, organizationID, name, request.ChatEndpointID, request.TranscriptionEndpointID, request.SpeechEndpointID,
		strings.TrimSpace(request.Voice), language, strings.TrimSpace(request.Instructions), request.VerifyWakeWord, request.FollowUp, request.SpeakReminders).Scan)
	if errors.Is(err, sql.ErrNoRows) {
		writeError(c, http.StatusNotFound, fmt.Errorf("device not found"))
		return
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, item)
}

func (a *App) deleteVoiceDevice(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid device id"))
		return
	}
	var name string
	err = a.DB.QueryRowContext(c.Request.Context(), `DELETE FROM voice_devices WHERE id = $1 AND user_id = $2 RETURNING name`, id, principal.UserID).Scan(&name)
	if errors.Is(err, sql.ErrNoRows) {
		writeError(c, http.StatusNotFound, fmt.Errorf("device not found"))
		return
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "voice_device.deleted", "voice_device", &id, gin.H{"name": name})
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// startVoiceDevicePairing is called by an unpaired device. It gives the device
// a code to show and a secret to poll with.
func (a *App) startVoiceDevicePairing(c *gin.Context) {
	// Unauthenticated, so limited by the directly connected peer: forwarded
	// addresses can be made up.
	peer, _, _ := net.SplitHostPort(c.Request.RemoteAddr)
	if allowed, available := a.allowSharedRateBucket(c, "voice-device-pairing:"+peer, 30); !available || !allowed {
		c.Header("Retry-After", "60")
		middleware.AbortError(c, http.StatusTooManyRequests, "rate_limited", "Too many pairing attempts. Try again in a minute.")
		return
	}
	var request struct {
		Model           string `json:"model"`
		SoftwareVersion string `json:"softwareVersion"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	deviceCode, _, err := newVoiceDeviceToken()
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	deviceCode = strings.TrimPrefix(deviceCode, voiceDeviceTokenPrefix)
	userCode, err := newVoiceDeviceCode()
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	_, _ = a.DB.ExecContext(c.Request.Context(), `DELETE FROM voice_device_pairings WHERE expires_at < now()`)
	if _, err := a.DB.ExecContext(c.Request.Context(), `INSERT INTO voice_device_pairings (device_code_hash, user_code_hash, model, software_version, expires_at) VALUES ($1, $2, $3, $4, $5)`,
		hashToken(deviceCode), hashToken(userCode), clipDeviceText(request.Model, 80), clipDeviceText(request.SoftwareVersion, 40), time.Now().UTC().Add(voiceDevicePairingLifetime)); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusCreated, gin.H{
		"deviceCode": deviceCode,
		"userCode":   userCode[:4] + "-" + userCode[4:],
		"expiresIn":  int(voiceDevicePairingLifetime.Seconds()),
		"interval":   voiceDevicePollSeconds,
	})
}

// collectVoiceDeviceToken is polled by the device until it has been paired. The
// token is made here, on collection, so it never lies readable in the database.
func (a *App) collectVoiceDeviceToken(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	var request struct {
		DeviceCode string `json:"deviceCode"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	tx, err := a.DB.BeginTx(c.Request.Context(), nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer tx.Rollback()
	var deviceID uuid.NullUUID
	err = tx.QueryRowContext(c.Request.Context(), `SELECT voice_device_id FROM voice_device_pairings WHERE device_code_hash = $1 AND expires_at > now() FOR UPDATE`, hashToken(request.DeviceCode)).Scan(&deviceID)
	if errors.Is(err, sql.ErrNoRows) {
		writeError(c, http.StatusGone, publicError("pairing_expired", "The pairing has expired. Start again."))
		return
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if !deviceID.Valid {
		c.JSON(http.StatusAccepted, gin.H{"status": "pending"})
		return
	}
	secret, hash, err := newVoiceDeviceToken()
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var name string
	if err := tx.QueryRowContext(c.Request.Context(), `UPDATE voice_devices SET token_hash = $2, last_seen_at = now() WHERE id = $1 RETURNING name`, deviceID.UUID, hash).Scan(&name); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if _, err := tx.ExecContext(c.Request.Context(), `DELETE FROM voice_device_pairings WHERE device_code_hash = $1`, hashToken(request.DeviceCode)); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if err := tx.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "paired", "token": secret, "name": name})
}

// requireVoiceDevice signs a device in with its token, as its owner. A token
// stops working when the device is removed, or its owner is suspended or leaves
// the workspace.
func (a *App) requireVoiceDevice() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		header := strings.TrimSpace(c.GetHeader("Authorization"))
		secret := ""
		if len(header) > 7 && strings.EqualFold(header[:7], "Bearer ") {
			secret = strings.TrimSpace(header[7:])
		}
		if !strings.HasPrefix(secret, voiceDeviceTokenPrefix) || len(secret) > 128 {
			middleware.AbortError(c, http.StatusUnauthorized, "invalid_device_token", "This device is not paired with JustAI.")
			return
		}
		var principal middleware.Principal
		var userStatus, organizationStatus, role string
		device, err := scanVoiceDevice(a.DB.QueryRowContext(c.Request.Context(), `
			SELECT `+voiceDeviceColumns+`, u.email, u.is_platform_admin, COALESCE(u.status, 'active'), COALESCE(o.status, 'active'), COALESCE(m.role, '')
			FROM voice_devices d
			JOIN users u ON u.id = d.user_id
			JOIN organizations o ON o.id = d.organization_id
			LEFT JOIN organization_members m ON m.organization_id = d.organization_id AND m.user_id = d.user_id
			WHERE d.token_hash = $1`, hashToken(secret)).Scan, &principal.Email, &principal.PlatformAdmin, &userStatus, &organizationStatus, &role)
		if errors.Is(err, sql.ErrNoRows) {
			middleware.AbortError(c, http.StatusUnauthorized, "invalid_device_token", "This device is not paired with JustAI.")
			return
		}
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			c.Abort()
			return
		}
		if userStatus == "suspended" || organizationStatus != "active" || role == "" {
			middleware.AbortError(c, http.StatusForbidden, "device_unavailable", "The owner of this device can no longer use its workspace.")
			return
		}
		principal.UserID = device.userID
		c.Set(middleware.PrincipalKey, principal)
		c.Set(middleware.OrgIDKey, device.organizationID)
		c.Set(middleware.OrgRoleKey, role)
		c.Set(voiceDeviceContextKey, device)
		// Asking for reminders goes on day and night and is not use.
		if c.Request.Method != http.MethodGet || !strings.HasSuffix(c.FullPath(), "/reminders") {
			if _, err := a.DB.ExecContext(c.Request.Context(), `UPDATE voice_devices SET last_seen_at = now() WHERE id = $1`, device.ID); err != nil {
				slog.Warn("could not record voice device use", "deviceId", device.ID, "error", err)
			}
		}
		c.Next()
	}
}

// removeUserVoiceDevices ends every device of a user, when an administrator
// signs them out everywhere.
func (a *App) removeUserVoiceDevices(ctx context.Context, userID uuid.UUID) (int64, error) {
	result, err := a.DB.ExecContext(ctx, `DELETE FROM voice_devices WHERE user_id = $1`, userID)
	if err != nil {
		return 0, err
	}
	return result.RowsAffected()
}
