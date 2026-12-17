package server

import (
	"bytes"
	"context"
	"database/sql"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
)

// Platform admins can change the transcription limits in the frontend. A limit set
// in the server configuration (config.yaml or JUSTAI_TRANSCRIPTION_*) takes
// precedence and is shown read-only. Storage stays in the configuration: moving it
// while running would strand the recordings already stored; the admin page shows it
// and can test it.

// transcriptionLimits are the limits in use.
type transcriptionLimits struct {
	AudioRetentionDays         int   `json:"audioRetentionDays"`
	MaxSessionHours            int   `json:"maxSessionHours"`
	VideoUploadMaxBytes        int64 `json:"videoUploadMaxBytes"`
	VideoMaxDurationHours      int   `json:"videoMaxDurationHours"`
	LiveStreamReconnectSeconds int   `json:"liveStreamReconnectSeconds"`
}

// limitRange is what an admin may enter for each limit.
var limitRange = map[string][2]int64{
	"audioRetentionDays":         {1, 3650},
	"maxSessionHours":            {1, 72},
	"videoUploadMaxBytes":        {100 << 20, 50 << 30},
	"videoMaxDurationHours":      {1, maxVideoDurationHours},
	"liveStreamReconnectSeconds": {1, 60},
}

// maxVideoDurationHours bounds the admin setting; the S3 client timeout allows for it.
const maxVideoDurationHours = 12

// transcriptionLimitsTTL bounds how long another backend replica keeps old limits.
const transcriptionLimitsTTL = 30 * time.Second

type limitsCache struct {
	sync.Mutex
	at     time.Time
	limits transcriptionLimits
}

func (a *App) configuredLimits() transcriptionLimits {
	t := a.Config.Transcription
	return transcriptionLimits{
		AudioRetentionDays:         t.AudioRetentionDays,
		MaxSessionHours:            t.MaxSessionHours,
		VideoUploadMaxBytes:        t.VideoUploadMaxBytes,
		VideoMaxDurationHours:      t.VideoMaxDurationHours,
		LiveStreamReconnectSeconds: t.LiveStreamReconnectSeconds,
	}
}

// transcriptionLimits returns the limits in use: a pinned configuration value, then
// the admin setting, then the default.
func (a *App) transcriptionLimits(ctx context.Context) transcriptionLimits {
	result := a.configuredLimits()
	if a.DB == nil {
		return result
	}
	a.limits.Lock()
	defer a.limits.Unlock()
	if !a.limits.at.IsZero() && time.Since(a.limits.at) < transcriptionLimitsTTL {
		return a.limits.limits
	}
	stored, err := a.storedLimits(ctx)
	if err != nil {
		if !a.limits.at.IsZero() {
			return a.limits.limits // keep the last known limits through a database hiccup
		}
		return result
	}
	pinned := a.Config.Transcription.Pinned
	if v := stored.AudioRetentionDays; v.Valid && !pinned["audioRetentionDays"] {
		result.AudioRetentionDays = int(v.Int64)
	}
	if v := stored.MaxSessionHours; v.Valid && !pinned["maxSessionHours"] {
		result.MaxSessionHours = int(v.Int64)
	}
	if v := stored.VideoUploadMaxBytes; v.Valid && !pinned["videoUploadMaxBytes"] {
		result.VideoUploadMaxBytes = v.Int64
	}
	if v := stored.VideoMaxDurationHours; v.Valid && !pinned["videoMaxDurationHours"] {
		result.VideoMaxDurationHours = int(v.Int64)
	}
	if v := stored.LiveStreamReconnectSeconds; v.Valid && !pinned["liveStreamReconnectSeconds"] {
		result.LiveStreamReconnectSeconds = int(v.Int64)
	}
	a.limits.at, a.limits.limits = time.Now(), result
	return result
}

func (a *App) forgetTranscriptionLimits() {
	a.limits.Lock()
	a.limits.at = time.Time{}
	a.limits.Unlock()
}

// limits returns the transcription limits in use for the manager.
func (m *TranscriptionManager) limits(ctx context.Context) transcriptionLimits {
	if m.app != nil {
		return m.app.transcriptionLimits(ctx)
	}
	return (&App{Config: m.Config}).configuredLimits()
}

type storedTranscriptionLimits struct {
	AudioRetentionDays, MaxSessionHours, VideoUploadMaxBytes, VideoMaxDurationHours, LiveStreamReconnectSeconds sql.NullInt64
	StorageTestedAt                                                                                             sql.NullTime
	StorageError                                                                                                string
}

func (a *App) storedLimits(ctx context.Context) (storedTranscriptionLimits, error) {
	var s storedTranscriptionLimits
	err := a.DB.QueryRowContext(ctx, `SELECT audio_retention_days, max_session_hours, video_upload_max_bytes, video_max_duration_hours, live_stream_reconnect_seconds, storage_tested_at, storage_error FROM platform_transcription_settings WHERE id`).
		Scan(&s.AudioRetentionDays, &s.MaxSessionHours, &s.VideoUploadMaxBytes, &s.VideoMaxDurationHours, &s.LiveStreamReconnectSeconds, &s.StorageTestedAt, &s.StorageError)
	return s, err
}

type limitSetting struct {
	Value   int64  `json:"value"`            // in use
	Stored  *int64 `json:"stored,omitempty"` // set by an admin
	Default int64  `json:"default"`          // used when nothing is stored
	Pinned  bool   `json:"pinned"`           // set in the server configuration
	Min     int64  `json:"min"`
	Max     int64  `json:"max"`
}

type transcriptionStorageResponse struct {
	Driver               string     `json:"driver"`
	LocalPath            string     `json:"localPath,omitempty"`
	S3Endpoint           string     `json:"s3Endpoint,omitempty"`
	S3ProcessingEndpoint string     `json:"s3ProcessingEndpoint,omitempty"`
	S3Region             string     `json:"s3Region,omitempty"`
	S3Bucket             string     `json:"s3Bucket,omitempty"`
	LastTestedAt         *time.Time `json:"lastTestedAt,omitempty"`
	LastError            string     `json:"lastError,omitempty"`
}

type transcriptionSettingsResponse struct {
	Limits  map[string]limitSetting      `json:"limits"`
	Storage transcriptionStorageResponse `json:"storage"`
}

func (a *App) loadTranscriptionSettings(ctx context.Context) (transcriptionSettingsResponse, error) {
	stored, err := a.storedLimits(ctx)
	if err != nil {
		return transcriptionSettingsResponse{}, err
	}
	a.forgetTranscriptionLimits()
	inUse := a.transcriptionLimits(ctx)
	defaults := a.configuredLimits()
	pinned := a.Config.Transcription.Pinned
	setting := func(key string, value, def int64, s sql.NullInt64) limitSetting {
		r := limitSetting{Value: value, Default: def, Pinned: pinned[key], Min: limitRange[key][0], Max: limitRange[key][1]}
		if s.Valid && !r.Pinned {
			v := s.Int64
			r.Stored = &v
		}
		return r
	}
	t := a.Config.Transcription
	result := transcriptionSettingsResponse{
		Limits: map[string]limitSetting{
			"audioRetentionDays":         setting("audioRetentionDays", int64(inUse.AudioRetentionDays), int64(defaults.AudioRetentionDays), stored.AudioRetentionDays),
			"maxSessionHours":            setting("maxSessionHours", int64(inUse.MaxSessionHours), int64(defaults.MaxSessionHours), stored.MaxSessionHours),
			"videoUploadMaxBytes":        setting("videoUploadMaxBytes", inUse.VideoUploadMaxBytes, defaults.VideoUploadMaxBytes, stored.VideoUploadMaxBytes),
			"videoMaxDurationHours":      setting("videoMaxDurationHours", int64(inUse.VideoMaxDurationHours), int64(defaults.VideoMaxDurationHours), stored.VideoMaxDurationHours),
			"liveStreamReconnectSeconds": setting("liveStreamReconnectSeconds", int64(inUse.LiveStreamReconnectSeconds), int64(defaults.LiveStreamReconnectSeconds), stored.LiveStreamReconnectSeconds),
		},
		Storage: transcriptionStorageResponse{Driver: t.StorageDriver, LastError: stored.StorageError},
	}
	if stored.StorageTestedAt.Valid {
		result.Storage.LastTestedAt = &stored.StorageTestedAt.Time
	}
	if t.StorageDriver == "s3" {
		result.Storage.S3Endpoint, result.Storage.S3ProcessingEndpoint, result.Storage.S3Region, result.Storage.S3Bucket = t.S3Endpoint, t.S3ProcessingEndpoint, t.S3Region, t.S3Bucket
	} else {
		result.Storage.LocalPath = t.LocalStoragePath
	}
	return result, nil
}

func (a *App) getPlatformTranscriptionSettings(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	result, err := a.loadTranscriptionSettings(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

// putPlatformTranscriptionSettings stores the limits. A null or missing value
// returns that limit to its default; a pinned limit cannot be changed here.
func (a *App) putPlatformTranscriptionSettings(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	var request map[string]*int64
	if !decodeJSON(c, &request) {
		return
	}
	columns := []struct{ key, column string }{
		{"audioRetentionDays", "audio_retention_days"},
		{"maxSessionHours", "max_session_hours"},
		{"videoUploadMaxBytes", "video_upload_max_bytes"},
		{"videoMaxDurationHours", "video_max_duration_hours"},
		{"liveStreamReconnectSeconds", "live_stream_reconnect_seconds"},
	}
	known := map[string]bool{}
	values := make([]any, len(columns))
	for i, col := range columns {
		known[col.key] = true
		value := request[col.key]
		if value != nil && a.Config.Transcription.Pinned[col.key] {
			writeError(c, http.StatusConflict, PublicError{Code: "limit_pinned", Message: col.key + " is set in the server configuration"})
			return
		}
		if value != nil {
			bounds := limitRange[col.key]
			if *value < bounds[0] || *value > bounds[1] {
				writeError(c, http.StatusBadRequest, fmt.Errorf("%s must be between %d and %d", col.key, bounds[0], bounds[1]))
				return
			}
			values[i] = *value
		}
	}
	for key := range request {
		if !known[key] {
			writeError(c, http.StatusBadRequest, fmt.Errorf("unknown setting %s", key))
			return
		}
	}
	principal, _ := middleware.GetPrincipal(c)
	if _, err := a.DB.ExecContext(c, `UPDATE platform_transcription_settings SET audio_retention_days = $1, max_session_hours = $2,
		video_upload_max_bytes = $3, video_max_duration_hours = $4, live_stream_reconnect_seconds = $5, updated_by = $6, updated_at = now() WHERE id`,
		values[0], values[1], values[2], values[3], values[4], principal.UserID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.forgetTranscriptionLimits()
	a.writePlatformAudit(c, "platform.transcription_settings.updated", "platform_transcription_settings", nil, request)
	result, err := a.loadTranscriptionSettings(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

// testTranscriptionStorage writes, reads and deletes a small object where
// recordings are stored.
func (a *App) testTranscriptionStorage(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 30*time.Second)
	defer cancel()
	testErr := a.probeTranscriptionStorage(ctx)
	lastError := ""
	if testErr != nil {
		slog.Warn("transcription storage test failed", "driver", a.Config.Transcription.StorageDriver, "error", testErr)
		lastError = "the storage could not be written, read or cleaned up; see the backend log"
	}
	_, _ = a.DB.ExecContext(c, `UPDATE platform_transcription_settings SET storage_tested_at = now(), storage_error = $1 WHERE id`, lastError)
	if testErr != nil {
		writeError(c, http.StatusUnprocessableEntity, PublicError{Code: "storage_test_failed", Message: "the storage test failed: " + lastError})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true, "driver": a.Config.Transcription.StorageDriver})
}

func (a *App) probeTranscriptionStorage(ctx context.Context) error {
	payload := []byte("JustAI storage test " + uuid.NewString())
	name := "justai-storage-test-" + uuid.NewString()
	if a.Config.Transcription.StorageDriver == "s3" {
		storage, err := newS3Storage(a.Config)
		if err != nil {
			return err
		}
		key := "health/" + name
		if err := storage.put(ctx, key, payload, "text/plain"); err != nil {
			return fmt.Errorf("write: %w", err)
		}
		defer func() { _ = storage.delete(context.Background(), key) }()
		body, err := storage.get(ctx, key)
		if err != nil {
			return fmt.Errorf("read: %w", err)
		}
		defer body.Close()
		got, err := io.ReadAll(io.LimitReader(body, int64(len(payload))+1))
		if err != nil || !bytes.Equal(got, payload) {
			return fmt.Errorf("read back different content")
		}
		return storage.delete(ctx, key)
	}
	dir := a.Config.Transcription.LocalStoragePath
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return fmt.Errorf("create directory: %w", err)
	}
	path := filepath.Join(dir, name)
	if err := os.WriteFile(path, payload, 0o600); err != nil {
		return fmt.Errorf("write: %w", err)
	}
	defer func() { _ = os.Remove(path) }()
	got, err := os.ReadFile(path)
	if err != nil || !bytes.Equal(got, payload) {
		return fmt.Errorf("read back different content")
	}
	return os.Remove(path)
}
