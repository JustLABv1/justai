package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/middleware"
	"justai-backend/streamrelay"
)

// Platform admins can add stream relays in the frontend. Relays from the server
// configuration (stream_relay, stream_relays, JUSTAI_STREAM_RELAY*) stay in use and
// are listed read-only; an admin relay with the same host is ignored.

// streamRelayRefreshEvery bounds how long another backend replica keeps using an
// old relay list after an admin changed it.
const streamRelayRefreshEvery = time.Minute

// reloadStreamRelays installs the enabled admin relays. A token that can no longer
// be decrypted leaves that relay out.
func (a *App) reloadStreamRelays(ctx context.Context) error {
	if a.DB == nil {
		return nil
	}
	rows, err := a.DB.QueryContext(ctx, `SELECT name, url, token_ciphertext FROM platform_stream_relays WHERE enabled ORDER BY created_at, id`)
	if err != nil {
		return err
	}
	defer rows.Close()
	var list []streamrelay.Endpoint
	for rows.Next() {
		var e streamrelay.Endpoint
		var token []byte
		if err := rows.Scan(&e.Name, &e.URL, &token); err != nil {
			return err
		}
		if a.Secrets == nil {
			continue
		}
		value, err := a.Secrets.Decrypt(token)
		if err != nil {
			continue // the encryption key changed; the admin must enter the token again
		}
		e.Token = value
		list = append(list, e)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	streamrelay.SetManaged(list)
	streamRelaySourceCache.reset()
	return nil
}

// ReloadStreamRelays installs the admin relays at startup.
func (a *App) ReloadStreamRelays(ctx context.Context) error { return a.reloadStreamRelays(ctx) }

// streamRelayRefreshLoop picks up changes made on another backend replica.
func (a *App) streamRelayRefreshLoop(ctx context.Context) {
	ticker := time.NewTicker(streamRelayRefreshEvery)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if err := a.reloadStreamRelays(ctx); err != nil && ctx.Err() == nil {
				slog.Warn("stream relays could not be reloaded", "error", err)
			}
		}
	}
}

type configuredRelayResponse struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

type streamRelayResponse struct {
	ID           uuid.UUID  `json:"id"`
	Name         string     `json:"name"`
	URL          string     `json:"url"`
	Enabled      bool       `json:"enabled"`
	TokenSet     bool       `json:"tokenSet"`
	Shadowed     bool       `json:"shadowed"` // a configured relay has the same host
	LastTestedAt *time.Time `json:"lastTestedAt,omitempty"`
	LastError    string     `json:"lastError,omitempty"`
}

type streamRelaysResponse struct {
	Configured []configuredRelayResponse `json:"configured"`
	Relays     []streamRelayResponse     `json:"relays"`
	Max        int                       `json:"max"`
}

func configuredRelayHosts() map[string]bool {
	hosts := map[string]bool{}
	for _, e := range streamrelay.Configured() {
		hosts[e.Host()] = true
	}
	return hosts
}

func (a *App) loadStreamRelays(ctx context.Context) (streamRelaysResponse, error) {
	result := streamRelaysResponse{Configured: []configuredRelayResponse{}, Relays: []streamRelayResponse{}, Max: streamrelay.MaxEndpoints}
	for _, e := range streamrelay.Configured() {
		name := strings.TrimSpace(e.Name)
		if name == "" {
			name = e.Host()
		}
		result.Configured = append(result.Configured, configuredRelayResponse{Name: name, URL: e.Origin()})
	}
	hosts := configuredRelayHosts()
	rows, err := a.DB.QueryContext(ctx, `SELECT id, name, url, enabled, last_tested_at, last_error FROM platform_stream_relays ORDER BY created_at, id`)
	if err != nil {
		return result, err
	}
	defer rows.Close()
	for rows.Next() {
		var r streamRelayResponse
		var tested sql.NullTime
		if err := rows.Scan(&r.ID, &r.Name, &r.URL, &r.Enabled, &tested, &r.LastError); err != nil {
			return result, err
		}
		r.TokenSet = true
		if tested.Valid {
			r.LastTestedAt = &tested.Time
		}
		r.Shadowed = hosts[streamrelay.Endpoint{URL: r.URL}.Host()]
		result.Relays = append(result.Relays, r)
	}
	return result, rows.Err()
}

func (a *App) getPlatformStreamRelays(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	result, err := a.loadStreamRelays(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

// getPlatformStreamRelayHealth asks the relays in use how their sources are doing.
func (a *App) getPlatformStreamRelayHealth(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 10*time.Second)
	defer cancel()
	c.JSON(http.StatusOK, gin.H{"relays": streamrelay.CheckHealth(ctx)})
}

type streamRelayRequest struct {
	Name    string  `json:"name"`
	URL     string  `json:"url"`
	Token   *string `json:"token"` // nil or "" keeps the stored one when editing
	Enabled bool    `json:"enabled"`
}

// validateStreamRelay normalises a request. token is the new token, or "" to keep
// the stored one (allowed only when editing).
func validateStreamRelay(request streamRelayRequest, editing bool) (name, origin, token string, err error) {
	name = strings.TrimSpace(request.Name)
	if len([]rune(name)) > 80 {
		return "", "", "", fmt.Errorf("the name must be at most 80 characters")
	}
	if request.Token != nil {
		token = strings.TrimSpace(*request.Token)
	}
	check := streamrelay.Endpoint{URL: request.URL, Token: token}
	if token == "" {
		if !editing {
			return "", "", "", fmt.Errorf("the relay token is required")
		}
		check.Token = strings.Repeat("x", streamrelay.MinTokenLength) // the stored token passed this check
	}
	if err := streamrelay.Validate(check); err != nil {
		return "", "", "", err
	}
	if configuredRelayHosts()[check.Host()] {
		return "", "", "", fmt.Errorf("this relay is already set in the server configuration")
	}
	return name, check.Origin(), token, nil
}

// checkRelayLimit refuses a relay that would not be used because the limit is reached.
func (a *App) checkRelayLimit(ctx context.Context, except uuid.UUID) error {
	var enabled int
	if err := a.DB.QueryRowContext(ctx, `SELECT count(*) FROM platform_stream_relays WHERE enabled AND id <> $1`, except).Scan(&enabled); err != nil {
		return err
	}
	if len(streamrelay.Configured())+enabled >= streamrelay.MaxEndpoints {
		return PublicError{Code: "relay_limit", Message: fmt.Sprintf("at most %d stream relays can be in use", streamrelay.MaxEndpoints)}
	}
	return nil
}

func relayWriteError(c *gin.Context, err error) {
	var pqErr *pq.Error
	var public PublicError
	switch {
	case errors.As(err, &pqErr) && pqErr.Code == "23505":
		writeError(c, http.StatusConflict, PublicError{Code: "relay_exists", Message: "this relay is already set up"})
	case errors.As(err, &public):
		writeError(c, http.StatusBadRequest, err)
	default:
		writeError(c, http.StatusInternalServerError, err)
	}
}

func (a *App) createPlatformStreamRelay(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	var request streamRelayRequest
	if !decodeJSON(c, &request) {
		return
	}
	name, origin, token, err := validateStreamRelay(request, false)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	if request.Enabled {
		if err := a.checkRelayLimit(c, uuid.Nil); err != nil {
			relayWriteError(c, err)
			return
		}
	}
	if a.Secrets == nil {
		writeError(c, http.StatusInternalServerError, fmt.Errorf("the secret store is unavailable"))
		return
	}
	ciphertext, err := a.Secrets.Encrypt(token)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	principal, _ := middleware.GetPrincipal(c)
	var id uuid.UUID
	if err := a.DB.QueryRowContext(c, `INSERT INTO platform_stream_relays (name, url, token_ciphertext, enabled, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
		name, origin, ciphertext, request.Enabled, principal.UserID).Scan(&id); err != nil {
		relayWriteError(c, err)
		return
	}
	a.writePlatformAudit(c, "platform.stream_relay.created", "platform_stream_relays", &id, gin.H{"name": name, "url": origin, "enabled": request.Enabled})
	a.respondStreamRelays(c, http.StatusCreated)
}

func (a *App) updatePlatformStreamRelay(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("relay not found"))
		return
	}
	var request streamRelayRequest
	if !decodeJSON(c, &request) {
		return
	}
	name, origin, token, err := validateStreamRelay(request, true)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	if request.Enabled {
		if err := a.checkRelayLimit(c, id); err != nil {
			relayWriteError(c, err)
			return
		}
	}
	var ciphertext []byte
	if token != "" {
		if a.Secrets == nil {
			writeError(c, http.StatusInternalServerError, fmt.Errorf("the secret store is unavailable"))
			return
		}
		if ciphertext, err = a.Secrets.Encrypt(token); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}
	result, err := a.DB.ExecContext(c, `UPDATE platform_stream_relays SET name = $2, url = $3, enabled = $4,
		token_ciphertext = COALESCE($5, token_ciphertext), updated_at = now(), last_tested_at = NULL, last_error = '' WHERE id = $1`,
		id, name, origin, request.Enabled, ciphertext)
	if err != nil {
		relayWriteError(c, err)
		return
	}
	if affected, _ := result.RowsAffected(); affected == 0 {
		writeError(c, http.StatusNotFound, fmt.Errorf("relay not found"))
		return
	}
	a.writePlatformAudit(c, "platform.stream_relay.updated", "platform_stream_relays", &id, gin.H{"name": name, "url": origin, "enabled": request.Enabled, "tokenChanged": token != ""})
	a.respondStreamRelays(c, http.StatusOK)
}

func (a *App) deletePlatformStreamRelay(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("relay not found"))
		return
	}
	var origin string
	if err := a.DB.QueryRowContext(c, `DELETE FROM platform_stream_relays WHERE id = $1 RETURNING url`, id).Scan(&origin); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeError(c, http.StatusNotFound, fmt.Errorf("relay not found"))
			return
		}
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "platform.stream_relay.deleted", "platform_stream_relays", &id, gin.H{"url": origin})
	a.respondStreamRelays(c, http.StatusOK)
}

// respondStreamRelays applies a change at once on this replica and returns the list.
func (a *App) respondStreamRelays(c *gin.Context, status int) {
	if err := a.reloadStreamRelays(c); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	result, err := a.loadStreamRelays(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(status, result)
}

// testPlatformStreamRelay lists the relay's sources with its stored token.
func (a *App) testPlatformStreamRelay(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("relay not found"))
		return
	}
	var e streamrelay.Endpoint
	var token []byte
	if err := a.DB.QueryRowContext(c, `SELECT name, url, token_ciphertext FROM platform_stream_relays WHERE id = $1`, id).Scan(&e.Name, &e.URL, &token); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeError(c, http.StatusNotFound, fmt.Errorf("relay not found"))
			return
		}
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var testErr error
	sources := 0
	if a.Secrets == nil {
		testErr = fmt.Errorf("the secret store is unavailable")
	} else if value, err := a.Secrets.Decrypt(token); err != nil {
		testErr = fmt.Errorf("the stored token can no longer be read; enter it again")
	} else {
		e.Token = value
		ctx, cancel := context.WithTimeout(c.Request.Context(), 20*time.Second)
		sources, testErr = streamrelay.Probe(ctx, e)
		cancel()
		if testErr != nil {
			// Relay errors may carry upstream detail; keep the message fixed.
			slog.Warn("stream relay test failed", "relay", e.Origin(), "error", testErr)
			testErr = fmt.Errorf("the relay could not be reached or rejected the token")
		}
	}
	lastError := ""
	if testErr != nil {
		lastError = testErr.Error()
	}
	_, _ = a.DB.ExecContext(c, `UPDATE platform_stream_relays SET last_tested_at = now(), last_error = $2 WHERE id = $1`, id, lastError)
	if testErr != nil {
		writeError(c, http.StatusUnprocessableEntity, PublicError{Code: "relay_test_failed", Message: "the connection test failed: " + testErr.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"sources": sources})
}
