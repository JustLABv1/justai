package server

import (
	"context"
	"database/sql"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"justai-backend/middleware"
)

// JustAI's helper services (code runner, meeting bot) can be connected by a platform
// admin. Values from the server configuration (config.yaml, JUSTAI_CODE_RUNNER_*,
// JUSTAI_MEETING_BOT_*) take precedence, so a deployment can pin them; the admin page
// then shows them read-only.

const (
	serviceCodeRunner = "code_runner"
	serviceMeetingBot = "meeting_bot"
	minServiceToken   = 16
)

var platformServices = []string{serviceCodeRunner, serviceMeetingBot}

// serviceConnection is where a helper service listens. An empty URL means it is off.
type serviceConnection struct {
	URL   string
	Token string
}

// configuredService returns what the server configuration pins for a service.
func (a *App) configuredService(service string) serviceConnection {
	switch service {
	case serviceCodeRunner:
		return serviceConnection{URL: strings.TrimRight(strings.TrimSpace(a.Config.CodeRunner.URL), "/"), Token: a.Config.CodeRunner.Token}
	case serviceMeetingBot:
		return serviceConnection{URL: strings.TrimRight(strings.TrimSpace(a.Config.MeetingBot.URL), "/"), Token: a.Config.MeetingBot.Token}
	}
	return serviceConnection{}
}

// effectiveService returns the connection in use: the configuration, then the admin
// setting. A stored token that can no longer be decrypted turns the service off.
func (a *App) effectiveService(ctx context.Context, service string) serviceConnection {
	if configured := a.configuredService(service); configured.URL != "" {
		return configured
	}
	if a.DB == nil {
		return serviceConnection{}
	}
	var enabled bool
	var result serviceConnection
	var token []byte
	if err := a.DB.QueryRowContext(ctx, `SELECT enabled, url, token_ciphertext FROM platform_service_settings WHERE service = $1`, service).
		Scan(&enabled, &result.URL, &token); err != nil || !enabled || result.URL == "" {
		return serviceConnection{}
	}
	if len(token) == 0 || a.Secrets == nil {
		return serviceConnection{}
	}
	value, err := a.Secrets.Decrypt(token)
	if err != nil {
		return serviceConnection{} // the encryption key changed; the admin must enter it again
	}
	result.Token = value
	if validateServiceConnection(result) != nil {
		return serviceConnection{}
	}
	return result
}

// validateServiceConnection applies the same rules as the server configuration.
func validateServiceConnection(connection serviceConnection) error {
	parsed, err := url.Parse(connection.URL)
	if err != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" {
		return fmt.Errorf("the address must be an absolute http(s) URL without credentials or query")
	}
	if len(connection.Token) < minServiceToken {
		return fmt.Errorf("the service token must be at least %d characters", minServiceToken)
	}
	return nil
}

func knownService(service string) bool {
	for _, known := range platformServices {
		if known == service {
			return true
		}
	}
	return false
}

type serviceSettingsResponse struct {
	Service      string     `json:"service"`
	Enabled      bool       `json:"enabled"`
	URL          string     `json:"url"`
	TokenSet     bool       `json:"tokenSet"`
	FromConfig   bool       `json:"fromConfig"`
	LastTestedAt *time.Time `json:"lastTestedAt,omitempty"`
	LastError    string     `json:"lastError,omitempty"`
}

func (a *App) loadServiceSettings(ctx context.Context, service string) (serviceSettingsResponse, error) {
	r := serviceSettingsResponse{Service: service}
	var token []byte
	var tested sql.NullTime
	err := a.DB.QueryRowContext(ctx, `SELECT enabled, url, token_ciphertext, last_tested_at, last_error FROM platform_service_settings WHERE service = $1`, service).
		Scan(&r.Enabled, &r.URL, &token, &tested, &r.LastError)
	if err != nil {
		return r, err
	}
	r.TokenSet = len(token) > 0
	if tested.Valid {
		r.LastTestedAt = &tested.Time
	}
	// Show what the configuration pins; its token never leaves the server.
	if configured := a.configuredService(service); configured.URL != "" {
		r.FromConfig, r.Enabled, r.URL, r.TokenSet = true, true, configured.URL, configured.Token != ""
	}
	return r, nil
}

func (a *App) getPlatformServices(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	result := make([]serviceSettingsResponse, 0, len(platformServices))
	for _, service := range platformServices {
		settings, err := a.loadServiceSettings(c, service)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		result = append(result, settings)
	}
	c.JSON(http.StatusOK, gin.H{"services": result})
}

func (a *App) putPlatformService(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	service := c.Param("service")
	if !knownService(service) {
		writeError(c, http.StatusNotFound, fmt.Errorf("unknown service"))
		return
	}
	if a.configuredService(service).URL != "" {
		writeError(c, http.StatusConflict, fmt.Errorf("this service is set in the server configuration"))
		return
	}
	var request struct {
		Enabled bool    `json:"enabled"`
		URL     string  `json:"url"`
		Token   *string `json:"token"` // nil or "" keeps the stored one
	}
	if !decodeJSON(c, &request) {
		return
	}
	address := strings.TrimRight(strings.TrimSpace(request.URL), "/")
	newToken := ""
	if request.Token != nil {
		newToken = strings.TrimSpace(*request.Token)
	}
	var stored []byte
	if err := a.DB.QueryRowContext(c, `SELECT token_ciphertext FROM platform_service_settings WHERE service = $1`, service).Scan(&stored); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	// A disabled connection may be incomplete; an enabled one must be usable.
	if request.Enabled || address != "" {
		// A stored token passed this check when it was saved; a new one must pass now.
		placeholder := strings.Repeat("x", minServiceToken)
		check := serviceConnection{URL: address, Token: newToken}
		if newToken == "" {
			if request.Enabled && len(stored) == 0 {
				writeError(c, http.StatusBadRequest, fmt.Errorf("the service token is required"))
				return
			}
			check.Token = placeholder
		}
		if err := validateServiceConnection(check); err != nil {
			writeError(c, http.StatusBadRequest, err)
			return
		}
	}
	ciphertext := stored
	if newToken != "" {
		if a.Secrets == nil {
			writeError(c, http.StatusInternalServerError, fmt.Errorf("the secret store is unavailable"))
			return
		}
		encrypted, err := a.Secrets.Encrypt(newToken)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		ciphertext = encrypted
	}
	principal, _ := middleware.GetPrincipal(c)
	if _, err := a.DB.ExecContext(c, `UPDATE platform_service_settings SET enabled = $2, url = $3, token_ciphertext = $4,
		updated_by = $5, updated_at = now(), last_tested_at = NULL, last_error = '' WHERE service = $1`,
		service, request.Enabled, address, ciphertext, principal.UserID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "platform.service_settings.updated", "platform_service_settings", nil, gin.H{"service": service, "enabled": request.Enabled, "url": address, "tokenChanged": newToken != ""})
	settings, err := a.loadServiceSettings(c, service)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, settings)
}

// serviceTestClient never follows redirects: the address is operator input and must
// be talked to directly.
var serviceTestClient = &http.Client{
	Timeout: 30 * time.Second,
	CheckRedirect: func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	},
}

// testPlatformService checks the connection in use with an authenticated request.
func (a *App) testPlatformService(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	service := c.Param("service")
	if !knownService(service) {
		writeError(c, http.StatusNotFound, fmt.Errorf("unknown service"))
		return
	}
	connection := a.effectiveService(c, service)
	if connection.URL == "" {
		writeError(c, http.StatusConflict, fmt.Errorf("this service is not set up or turned off"))
		return
	}
	testErr := checkService(c.Request.Context(), service, connection)
	lastError := ""
	if testErr != nil {
		lastError = testErr.Error()
	}
	_, _ = a.DB.ExecContext(c, `UPDATE platform_service_settings SET last_tested_at = now(), last_error = $2 WHERE service = $1`, service, lastError)
	if testErr != nil {
		// checkService only returns its own fixed messages, never upstream bodies.
		writeError(c, http.StatusUnprocessableEntity, PublicError{Code: "service_test_failed", Message: "the connection test failed: " + testErr.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// checkService makes a cheap request that needs the token: the code runner runs a
// one-line program, the meeting bot lists its bots.
func checkService(ctx context.Context, service string, connection serviceConnection) error {
	var request *http.Request
	var err error
	switch service {
	case serviceCodeRunner:
		request, err = http.NewRequestWithContext(ctx, http.MethodPost, connection.URL+"/v1/run",
			strings.NewReader(`{"language":"python","code":"print(\"ok\")","stdin":"","timeoutSeconds":10}`))
		if err == nil {
			request.Header.Set("Content-Type", "application/json")
		}
	case serviceMeetingBot:
		request, err = http.NewRequestWithContext(ctx, http.MethodGet, connection.URL+"/v1/bots", nil)
	default:
		return fmt.Errorf("unknown service")
	}
	if err != nil {
		return err
	}
	request.Header.Set("Authorization", "Bearer "+connection.Token)
	response, err := serviceTestClient.Do(request)
	if err != nil {
		return fmt.Errorf("the service is unreachable")
	}
	defer response.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 1<<20))
	switch {
	case response.StatusCode == http.StatusUnauthorized || response.StatusCode == http.StatusForbidden:
		return fmt.Errorf("the service rejected the token")
	case response.StatusCode == http.StatusServiceUnavailable && service == serviceCodeRunner:
		return nil // reachable and authenticated; all run slots are busy
	case response.StatusCode != http.StatusOK:
		return fmt.Errorf("the service answered with status %d", response.StatusCode)
	}
	return nil
}
