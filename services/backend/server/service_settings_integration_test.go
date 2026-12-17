package server

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/config"
	"justai-backend/middleware"
	"justai-backend/security"
)

func TestPlatformServiceSettingsIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	gin.SetMode(gin.TestMode)
	admin := uuid.New()
	if _, err := db.ExecContext(ctx, `INSERT INTO users (id, email, display_name, is_platform_admin) VALUES ($1, 'admin@example.org', 'Admin', TRUE)`, admin); err != nil {
		t.Fatal(err)
	}
	bot := httptest.NewServer(&fakeMeetingBotService{statuses: []string{"in_call"}})
	defer bot.Close()
	a := &App{DB: db, Secrets: security.NewSecretBox(bytes.Repeat([]byte{7}, 32))}

	call := func(method, service string, isAdmin bool, body map[string]any, handler func(*gin.Context)) (int, []byte) {
		raw, _ := json.Marshal(body)
		recorder := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(recorder)
		c.Request = httptest.NewRequest(method, "/api/v1/admin/services/"+service, bytes.NewReader(raw))
		c.Request.Header.Set("Content-Type", "application/json")
		c.Params = gin.Params{{Key: "service", Value: service}}
		c.Set(middleware.PrincipalKey, middleware.Principal{UserID: admin, PlatformAdmin: isAdmin})
		handler(c)
		return recorder.Code, recorder.Body.Bytes()
	}
	put := func(service string, body map[string]any) (int, serviceSettingsResponse) {
		code, raw := call(http.MethodPut, service, true, body, a.putPlatformService)
		var result serviceSettingsResponse
		_ = json.Unmarshal(raw, &result)
		return code, result
	}

	if code, _ := call(http.MethodPut, serviceMeetingBot, false, map[string]any{"enabled": false}, a.putPlatformService); code != http.StatusForbidden {
		t.Fatalf("a non-admin could change a service: %d", code)
	}
	if code, _ := put("mail", map[string]any{"enabled": false}); code != http.StatusNotFound {
		t.Fatalf("unknown service = %d", code)
	}
	for _, body := range []map[string]any{
		{"enabled": true, "url": bot.URL},                                                // no token
		{"enabled": true, "url": bot.URL, "token": "short"},                              // token too short
		{"enabled": true, "url": "ftp://bot.example", "token": "bot-service-token-0123"}, // wrong scheme
		{"enabled": true, "url": "https://u:p@bot.example", "token": "bot-service-token-0123"},
	} {
		if code, _ := put(serviceMeetingBot, body); code != http.StatusBadRequest {
			t.Fatalf("%v was saved: %d", body, code)
		}
	}
	if a.meetingBotEnabled(ctx) {
		t.Fatal("the meeting bot is on before it was set up")
	}

	code, saved := put(serviceMeetingBot, map[string]any{"enabled": true, "url": bot.URL + "/", "token": "bot-service-token-0123"})
	if code != http.StatusOK || !saved.TokenSet || saved.URL != bot.URL || saved.FromConfig {
		t.Fatalf("save = %d %+v", code, saved)
	}
	var stored []byte
	_ = db.QueryRowContext(ctx, `SELECT token_ciphertext FROM platform_service_settings WHERE service = 'meeting_bot'`).Scan(&stored)
	if bytes.Contains(stored, []byte("bot-service-token-0123")) {
		t.Fatal("the token is stored in plain text")
	}
	if !a.meetingBotEnabled(ctx) {
		t.Fatal("the saved meeting bot is not used")
	}
	if status, _, err := a.meetingBotRequest(ctx, http.MethodGet, "/v1/bots/"+uuid.NewString(), nil); err != nil || status != http.StatusOK {
		t.Fatalf("request through the saved connection = %d %v", status, err)
	}
	if code, raw := call(http.MethodPost, serviceMeetingBot, true, nil, a.testPlatformService); code != http.StatusOK {
		t.Fatalf("test = %d %s", code, raw)
	}

	// Saving without a token keeps it; a wrong token fails the test and is recorded.
	if code, saved = put(serviceMeetingBot, map[string]any{"enabled": true, "url": bot.URL}); code != http.StatusOK || !saved.TokenSet || a.effectiveService(ctx, serviceMeetingBot).Token != "bot-service-token-0123" {
		t.Fatalf("the token was lost: %d %+v", code, saved)
	}
	if code, _ = put(serviceMeetingBot, map[string]any{"enabled": true, "url": bot.URL, "token": "wrong-token-0123456789"}); code != http.StatusOK {
		t.Fatalf("token change = %d", code)
	}
	if code, raw := call(http.MethodPost, serviceMeetingBot, true, nil, a.testPlatformService); code != http.StatusUnprocessableEntity || !bytes.Contains(raw, []byte("rejected the token")) {
		t.Fatalf("test with a wrong token = %d %s", code, raw)
	}
	if settings, _ := a.loadServiceSettings(ctx, serviceMeetingBot); settings.LastError == "" || settings.LastTestedAt == nil {
		t.Fatalf("the failed test was not recorded: %+v", settings)
	}

	// Turning it off stops it, even with a complete setup.
	if code, _ = put(serviceMeetingBot, map[string]any{"enabled": false, "url": bot.URL}); code != http.StatusOK || a.meetingBotEnabled(ctx) {
		t.Fatalf("disabled meeting bot is still used: %d", code)
	}
	if a.codeRunnerEnabled(ctx) {
		t.Fatal("the code runner is on without any setup")
	}

	// The server configuration wins, is shown without its token and cannot be changed here.
	a.Config.CodeRunner = config.CodeRunnerConfig{URL: "http://code-runner:8090", Token: "pinned-runner-token-0123"}
	settings, err := a.loadServiceSettings(ctx, serviceCodeRunner)
	if err != nil {
		t.Fatal(err)
	}
	raw, _ := json.Marshal(settings)
	if !settings.FromConfig || !settings.Enabled || settings.URL != "http://code-runner:8090" || bytes.Contains(raw, []byte("pinned-runner-token")) {
		t.Fatalf("pinned settings = %s", raw)
	}
	if code, _ := put(serviceCodeRunner, map[string]any{"enabled": true, "url": "http://other:8090", "token": "another-token-0123456"}); code != http.StatusConflict {
		t.Fatalf("a pinned service was changed: %d", code)
	}
	if !a.codeRunnerEnabled(ctx) || a.effectiveService(ctx, serviceCodeRunner).Token != "pinned-runner-token-0123" {
		t.Fatal("the configuration did not take precedence")
	}

	// A token that can no longer be decrypted turns the service off instead of failing.
	if code, _ = put(serviceMeetingBot, map[string]any{"enabled": true, "url": bot.URL}); code != http.StatusOK {
		t.Fatalf("re-enable = %d", code)
	}
	a.Secrets = security.NewSecretBox(bytes.Repeat([]byte{8}, 32))
	if a.meetingBotEnabled(ctx) {
		t.Fatal("a token from another encryption key is used")
	}
}
