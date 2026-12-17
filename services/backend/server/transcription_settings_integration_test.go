package server

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/config"
	"justai-backend/middleware"
)

func TestPlatformTranscriptionSettingsIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	gin.SetMode(gin.TestMode)
	admin := uuid.New()
	if _, err := db.ExecContext(ctx, `INSERT INTO users (id, email, display_name, is_platform_admin) VALUES ($1, 'admin@example.org', 'Admin', TRUE)`, admin); err != nil {
		t.Fatal(err)
	}
	storage := t.TempDir()
	cfg := config.Config{Transcription: config.TranscriptionConfig{
		StorageDriver:              "local",
		LocalStoragePath:           storage,
		AudioRetentionDays:         30,
		MaxSessionHours:            8,
		VideoUploadMaxBytes:        5 << 30,
		VideoMaxDurationHours:      4,
		LiveStreamReconnectSeconds: 5,
		Pinned:                     map[string]bool{"maxSessionHours": true},
	}}
	a := &App{DB: db, Config: cfg}

	call := func(method string, isAdmin bool, body any, handler func(*gin.Context)) (int, transcriptionSettingsResponse, string) {
		raw, _ := json.Marshal(body)
		recorder := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(recorder)
		c.Request = httptest.NewRequest(method, "/api/v1/admin/transcription", bytes.NewReader(raw))
		c.Request.Header.Set("Content-Type", "application/json")
		c.Set(middleware.PrincipalKey, middleware.Principal{UserID: admin, PlatformAdmin: isAdmin})
		handler(c)
		var result transcriptionSettingsResponse
		_ = json.Unmarshal(recorder.Body.Bytes(), &result)
		return recorder.Code, result, recorder.Body.String()
	}

	if code, _, _ := call(http.MethodGet, false, nil, a.getPlatformTranscriptionSettings); code != http.StatusForbidden {
		t.Fatalf("a non-admin could read the settings: %d", code)
	}
	code, settings, raw := call(http.MethodGet, true, nil, a.getPlatformTranscriptionSettings)
	if code != http.StatusOK || settings.Limits["audioRetentionDays"].Value != 30 || settings.Limits["audioRetentionDays"].Stored != nil ||
		!settings.Limits["maxSessionHours"].Pinned || settings.Storage.Driver != "local" || settings.Storage.LocalPath != storage {
		t.Fatalf("unexpected settings: %d %s", code, raw)
	}

	// Warm the cache so the update must invalidate it.
	if got := a.transcriptionLimits(ctx); got.AudioRetentionDays != 30 {
		t.Fatalf("unexpected limits before the update: %+v", got)
	}
	for _, body := range []map[string]any{
		{"maxSessionHours": 12},
		{"audioRetentionDays": 0},
		{"videoMaxDurationHours": maxVideoDurationHours + 1},
		{"videoUploadMaxBytes": 1 << 20},
		{"unknown": 5},
	} {
		code, _, raw := call(http.MethodPut, true, body, a.putPlatformTranscriptionSettings)
		if code != http.StatusBadRequest && code != http.StatusConflict {
			t.Fatalf("%v was saved: %d %s", body, code, raw)
		}
	}
	if code, _, raw := call(http.MethodPut, true, map[string]any{"maxSessionHours": 12}, a.putPlatformTranscriptionSettings); code != http.StatusConflict {
		t.Fatalf("a pinned limit was changed: %d %s", code, raw)
	}

	code, settings, raw = call(http.MethodPut, true, map[string]any{"audioRetentionDays": 90, "videoMaxDurationHours": 8, "liveStreamReconnectSeconds": nil}, a.putPlatformTranscriptionSettings)
	if code != http.StatusOK || settings.Limits["audioRetentionDays"].Value != 90 || settings.Limits["audioRetentionDays"].Default != 30 ||
		settings.Limits["audioRetentionDays"].Stored == nil || *settings.Limits["audioRetentionDays"].Stored != 90 {
		t.Fatalf("the update was not applied: %d %s", code, raw)
	}
	got := a.transcriptionLimits(ctx)
	if got.AudioRetentionDays != 90 || got.VideoMaxDurationHours != 8 || got.MaxSessionHours != 8 || got.LiveStreamReconnectSeconds != 5 {
		t.Fatalf("unexpected limits in use: %+v", got)
	}
	manager := &TranscriptionManager{app: a}
	if manager.limits(ctx).VideoMaxDurationHours != 8 {
		t.Fatal("the manager does not use the admin limits")
	}

	// A stored value under a limit that is pinned later is ignored.
	a.Config.Transcription.Pinned = map[string]bool{"audioRetentionDays": true}
	a.forgetTranscriptionLimits()
	if got := a.transcriptionLimits(ctx); got.AudioRetentionDays != 30 || got.VideoMaxDurationHours != 8 {
		t.Fatalf("the configuration did not win: %+v", got)
	}
	a.Config.Transcription.Pinned = nil

	// Missing values return to the defaults.
	if code, settings, raw = call(http.MethodPut, true, map[string]any{}, a.putPlatformTranscriptionSettings); code != http.StatusOK || settings.Limits["videoMaxDurationHours"].Value != 4 || settings.Limits["videoMaxDurationHours"].Stored != nil {
		t.Fatalf("the reset was not applied: %d %s", code, raw)
	}

	if code, _, raw := call(http.MethodPost, true, nil, a.testTranscriptionStorage); code != http.StatusOK {
		t.Fatalf("the storage test failed: %d %s", code, raw)
	}
	if entries, _ := os.ReadDir(storage); len(entries) != 0 {
		t.Fatalf("the storage test left %d files", len(entries))
	}
	code, settings, _ = call(http.MethodGet, true, nil, a.getPlatformTranscriptionSettings)
	if code != http.StatusOK || settings.Storage.LastTestedAt == nil || settings.Storage.LastError != "" {
		t.Fatalf("the storage test was not recorded: %+v", settings.Storage)
	}

	blocked := t.TempDir() + "/file"
	if err := os.WriteFile(blocked, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	a.Config.Transcription.LocalStoragePath = blocked + "/sub"
	if code, _, raw := call(http.MethodPost, true, nil, a.testTranscriptionStorage); code != http.StatusUnprocessableEntity {
		t.Fatalf("a broken storage passed the test: %d %s", code, raw)
	}
	_, settings, _ = call(http.MethodGet, true, nil, a.getPlatformTranscriptionSettings)
	if settings.Storage.LastError == "" {
		t.Fatal("the failed storage test was not recorded")
	}
}
