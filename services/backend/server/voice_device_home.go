package server

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
	"justai-backend/provider"
)

// What a voice device does besides answering: it speaks its owner's reminders
// when they are due, reads texts out in JustAI's voice, and passes an answer on
// to the owner's phone.

const (
	voiceDeviceReminderWait = 50 * time.Second
	voiceDeviceReminderPoll = 3 * time.Second
	// A reminder nobody confirmed is not brought up again after this long, for
	// example by a device that was switched off.
	voiceDeviceReminderKeep   = time.Hour
	voiceDeviceMaxSpokenText  = 2000
	voiceDeviceMaxSentContent = 20000
)

type voiceDeviceReminder struct {
	ID      uuid.UUID `json:"id"`
	Message string    `json:"message"`
	DueAt   time.Time `json:"dueAt"`
}

func requestVoiceDevice(c *gin.Context) voiceDevice {
	value, _ := c.Get(voiceDeviceContextKey)
	device, _ := value.(voiceDevice)
	return device
}

func (a *App) openVoiceDeviceReminders(ctx context.Context, deviceID uuid.UUID) ([]voiceDeviceReminder, string, error) {
	rows, err := a.DB.QueryContext(ctx, `
		SELECT r.id, r.message, r.due_at FROM reminders r
		JOIN voice_devices d ON d.user_id = r.user_id AND d.organization_id = r.organization_id
		WHERE d.id = $1 AND d.speak_reminders AND r.cancelled_at IS NULL AND r.acknowledged_at IS NULL AND r.due_at > now() - $2 * interval '1 second'
		  AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id = r.user_id AND n.dedupe_key = 'reminder:' || r.id::text AND n.read_at IS NOT NULL)
		ORDER BY r.due_at, r.id LIMIT $3`, deviceID, voiceDeviceReminderKeep.Seconds(), reminderMaxOpen)
	if err != nil {
		return nil, "", err
	}
	defer rows.Close()
	items := []voiceDeviceReminder{}
	for rows.Next() {
		var item voiceDeviceReminder
		if err := rows.Scan(&item.ID, &item.Message, &item.DueAt); err != nil {
			return nil, "", err
		}
		item.DueAt = item.DueAt.UTC()
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, "", err
	}
	sum := sha256.Sum256(jsonRaw(items))
	return items, hex.EncodeToString(sum[:8]), nil
}

// voiceDeviceReminders gives a device the reminders to come and those nobody
// has confirmed yet, so it can speak them on time by its own clock. With the
// version it already has, the answer waits until something changes.
func (a *App) voiceDeviceReminders(c *gin.Context) {
	device, known := requestVoiceDevice(c), c.Query("version")
	deadline := time.NewTimer(voiceDeviceReminderWait)
	defer deadline.Stop()
	ticker := time.NewTicker(voiceDeviceReminderPoll)
	defer ticker.Stop()
	for waited := false; ; {
		items, version, err := a.openVoiceDeviceReminders(c.Request.Context(), device.ID)
		if err != nil {
			if c.Request.Context().Err() == nil {
				writeError(c, http.StatusInternalServerError, err)
			}
			return
		}
		if known == "" || version != known || waited {
			c.JSON(http.StatusOK, gin.H{"version": version, "reminders": items, "now": time.Now().UTC()})
			return
		}
		select {
		case <-ticker.C:
		case <-deadline.C:
			waited = true
		case <-c.Request.Context().Done():
			return
		}
	}
}

// confirmVoiceDeviceReminder ends a reminder everywhere: on the other devices,
// and in the app, where its notification counts as read.
func (a *App) confirmVoiceDeviceReminder(c *gin.Context) {
	device := requestVoiceDevice(c)
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid reminder id"))
		return
	}
	// The device's clock may be a little ahead.
	err = a.DB.QueryRowContext(c.Request.Context(), `UPDATE reminders SET acknowledged_at = COALESCE(acknowledged_at, now()), sent_at = COALESCE(sent_at, now())
		WHERE id = $1 AND user_id = $2 AND organization_id = $3 AND due_at < now() + interval '1 minute' RETURNING id`, id, device.userID, device.organizationID).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		writeError(c, http.StatusNotFound, fmt.Errorf("reminder not found"))
		return
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if _, err := a.DB.ExecContext(c.Request.Context(), `UPDATE notifications SET read_at = now() WHERE user_id = $1 AND dedupe_key = $2 AND read_at IS NULL`, device.userID, "reminder:"+id.String()); err != nil {
		slog.Warn("could not mark a reminder's notification as read", "reminderId", id, "error", err)
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// voiceDeviceSay reads a text out in the device's voice: 16-bit little-endian
// mono at 24 kHz, sent while it is being made.
func (a *App) voiceDeviceSay(c *gin.Context) {
	device := requestVoiceDevice(c)
	var request struct {
		Text string `json:"text"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	text := strings.TrimSpace(request.Text)
	if text == "" || utf8.RuneCountInString(text) > voiceDeviceMaxSpokenText {
		writeError(c, http.StatusBadRequest, publicError("invalid_text", fmt.Sprintf("The text must be 1 to %d characters.", voiceDeviceMaxSpokenText)))
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Minute)
	defer cancel()
	usage, err := a.memberUsage(ctx, device.organizationID, device.userID)
	if err == nil && usage.usageLimitReached() {
		writeError(c, http.StatusTooManyRequests, publicError("usage_limit_reached", "The monthly usage limit is used up."))
		return
	}
	endpoint, voice, err := a.voiceDeviceSpeech(ctx, device)
	if err != nil {
		writeError(c, http.StatusServiceUnavailable, publicError("speech_unavailable", "No endpoint for speech output is set up."))
		return
	}
	started := false
	err = provider.StreamSpeechPCM(ctx, endpoint, text, voice, func(pcm []byte) error {
		if !started {
			started = true
			c.Header("Content-Type", fmt.Sprintf("audio/pcm;rate=%d", provider.SpeechPCMRate))
			c.Status(http.StatusOK)
		}
		if _, err := c.Writer.Write(pcm); err != nil {
			return err
		}
		c.Writer.Flush()
		return nil
	})
	if err != nil && ctx.Err() == nil {
		slog.Warn("a text for a voice device could not be spoken", "deviceId", device.ID, "error", err)
		if !started {
			writeError(c, http.StatusBadGateway, publicError("speech_failed", "The text could not be spoken."))
		}
	}
}

// voiceDeviceServerTools are the tools of a spoken turn that run here and not
// on the device.
func voiceDeviceServerTools() []provider.ToolDefinition {
	return []provider.ToolDefinition{
		{
			Name:        "send_to_phone",
			Description: "Send something to the user's phone and computer: it is saved in this chat, and a notification opens it there. Use it when the user asks to have an answer sent to them (\"send me that\", \"put it on my phone\"), or accepts your offer to do so because it is long or has links. Write the content in full with Markdown and links, in the user's language, not as the short spoken version. Afterwards say in a few words that it is there.",
			Parameters:  json.RawMessage(`{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":100,"description":"What it is, in a few words."},"content":{"type":"string","minLength":1,"maxLength":20000,"description":"The complete content as Markdown."}},"required":["title","content"],"additionalProperties":false}`),
		},
		learnVoiceTool,
		forgetVoiceTool,
	}
}

func (a *App) sendFromVoiceDevice(ctx context.Context, device voiceDevice, conversationID uuid.UUID, title, content string) (string, error) {
	title, content = clipDeviceText(title, 100), strings.TrimSpace(content)
	if title == "" || content == "" || utf8.RuneCountInString(content) > voiceDeviceMaxSentContent {
		return "", fmt.Errorf("title and content are required, the content with at most %d characters", voiceDeviceMaxSentContent)
	}
	messageID, err := a.persistAssistantUITextMessage(ctx, conversationID, "assistant", content, nil)
	if err != nil {
		return "", err
	}
	event := notificationEvent{
		Kind: "voice_message", OrganizationID: device.organizationID, UserID: device.userID,
		DedupeKey: "voice_message:" + messageID.String(), Link: "/" + conversationID.String(), Topic: title,
		Message: truncateRunes(plainSpokenText(content), 200),
	}
	// Mail and push may take a while; nobody should have to wait for them.
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
		defer cancel()
		a.notify(ctx, event)
	}()
	return "Sent. It is saved in the chat, and a notification is on its way.", nil
}

// plainSpokenText is Markdown without its markup, on one line.
func plainSpokenText(content string) string {
	splitter := sentenceSplitter{}
	parts := splitter.add(content)
	if rest := splitter.flush(); rest != "" {
		parts = append(parts, rest)
	}
	return strings.Join(parts, " ")
}

func (a *App) listVoiceProfiles(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	rows, err := a.DB.QueryContext(c.Request.Context(), `SELECT id, name, speech_ms, created_at FROM voice_profiles WHERE user_id = $1 AND organization_id = $2 ORDER BY lower(name)`, principal.UserID, organizationID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	items := []gin.H{}
	for rows.Next() {
		var id uuid.UUID
		var name string
		var speech int64
		var created time.Time
		if err := rows.Scan(&id, &name, &speech, &created); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		items = append(items, gin.H{"id": id, "name": name, "ready": speech >= voiceProfileReady.Milliseconds(), "createdAt": created})
	}
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, items)
}

func (a *App) deleteVoiceProfile(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid voice id"))
		return
	}
	result, err := a.DB.ExecContext(c.Request.Context(), `DELETE FROM voice_profiles WHERE id = $1 AND user_id = $2 AND organization_id = $3`, id, principal.UserID, organizationID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if count, _ := result.RowsAffected(); count == 0 {
		writeError(c, http.StatusNotFound, fmt.Errorf("voice not found"))
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}
