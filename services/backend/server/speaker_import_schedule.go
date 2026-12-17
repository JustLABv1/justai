package server

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"justai-backend/middleware"
)

// voiceImportPlan is the nightly Bundestag import. It reads the speeches the
// Mediathek published since the last run; between sitting weeks that is
// almost nothing.
type voiceImportPlan struct {
	Enabled    bool      `json:"enabled"`
	EndpointID uuid.UUID `json:"endpointId"`
	Limit      int       `json:"limit"`
	Hour       int       `json:"hour"` // Europe/Berlin
	// UserID owns what the nightly run adds: the admin who switched it on.
	UserID uuid.UUID `json:"userId"`
	// ArmedAt keeps switching it on in the afternoon from importing at once:
	// the first run is the next night.
	ArmedAt     *time.Time      `json:"armedAt,omitempty"`
	LastStarted *time.Time      `json:"lastStarted,omitempty"`
	LastRun     *voiceImportRun `json:"lastRun,omitempty"`
	LastError   string          `json:"lastError,omitempty"`
	// Next is worked out for the panel and not stored.
	Next *time.Time `json:"next,omitempty"`
}

const voiceImportCheck = 5 * time.Minute

var berlinTime = func() *time.Location {
	if location, err := time.LoadLocation("Europe/Berlin"); err == nil {
		return location
	}
	return time.UTC
}()

// voiceImportSlot is the latest scheduled start at or before now.
func voiceImportSlot(now time.Time, hour int) time.Time {
	local := now.In(berlinTime)
	slot := time.Date(local.Year(), local.Month(), local.Day(), hour, 0, 0, 0, berlinTime)
	if slot.After(local) {
		slot = time.Date(local.Year(), local.Month(), local.Day()-1, hour, 0, 0, 0, berlinTime)
	}
	return slot
}

// due reports whether the night's run has not started yet. Outside of that it
// gives when the next one starts.
func (p voiceImportPlan) due(now time.Time) (bool, time.Time) {
	slot := voiceImportSlot(now, p.Hour)
	var since time.Time
	for _, t := range []*time.Time{p.ArmedAt, p.LastStarted} {
		if t != nil && t.After(since) {
			since = *t
		}
	}
	if slot.After(since) {
		return true, slot
	}
	return false, slot.AddDate(0, 0, 1)
}

func (a *App) voiceImportSchedule(ctx context.Context) (voiceImportPlan, error) {
	plan := voiceImportPlan{Limit: 50, Hour: 3}
	var raw []byte
	if err := a.DB.QueryRowContext(ctx, `SELECT import_schedule FROM speaker_library_settings`).Scan(&raw); err != nil {
		return plan, err
	}
	if err := json.Unmarshal(raw, &plan); err != nil {
		return plan, err
	}
	if plan.Enabled {
		_, next := plan.due(time.Now())
		plan.Next = &next
	}
	return plan, nil
}

func (a *App) bundestagImportSchedule(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	if !principal.PlatformAdmin {
		c.Status(403)
		return
	}
	var req struct {
		Enabled    bool      `json:"enabled"`
		EndpointID uuid.UUID `json:"endpointId"`
		Limit      int       `json:"limit"`
		Hour       int       `json:"hour"`
	}
	if !decodeJSON(c, &req) {
		return
	}
	if req.Limit < 1 || req.Limit > bundestagImportMax || req.Hour < 0 || req.Hour > 23 {
		writeError(c, 400, fmt.Errorf("limit must be 1-%d and hour 0-23", bundestagImportMax))
		return
	}
	if req.Enabled {
		if endpoint, err := a.providerEndpoint(c, req.EndpointID); err != nil || endpoint.ProviderType != "pyannote" {
			writeError(c, 400, fmt.Errorf("choose a pyannote endpoint"))
			return
		}
	}
	plan, err := a.voiceImportSchedule(c)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	if req.Enabled && !plan.Enabled {
		now := time.Now()
		plan.ArmedAt = &now
	}
	plan.Enabled, plan.EndpointID, plan.Limit, plan.Hour = req.Enabled, req.EndpointID, req.Limit, req.Hour
	plan.UserID, plan.LastError, plan.Next = principal.UserID, "", nil
	data, _ := json.Marshal(plan)
	// Only the settings change: the run fields are written by the runs.
	if _, err := a.DB.ExecContext(c, `UPDATE speaker_library_settings SET import_schedule = import_schedule || $1::jsonb`, string(data)); err != nil {
		writeError(c, 500, err)
		return
	}
	plan, err = a.voiceImportSchedule(c)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	c.JSON(200, plan)
}

func (a *App) voiceImportScheduleLoop(ctx context.Context) {
	ticker := time.NewTicker(voiceImportCheck)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			a.runScheduledVoiceImport(ctx, time.Now())
		}
	}
}

// runScheduledVoiceImport starts the nightly import when it is due. Every
// backend instance checks, and the first to claim the night runs it.
func (a *App) runScheduledVoiceImport(ctx context.Context, now time.Time) bool {
	plan, err := a.voiceImportSchedule(ctx)
	if err != nil || !plan.Enabled {
		return false
	}
	due, _ := plan.due(now)
	if !due {
		return false
	}
	voiceImportsMu.Lock()
	defer voiceImportsMu.Unlock()
	// An import an admin started first is not interrupted; the night's run
	// follows it.
	if voiceImport != nil && voiceImport.Running {
		return false
	}
	slot := voiceImportSlot(now, plan.Hour)
	claimed, err := a.DB.ExecContext(ctx, `UPDATE speaker_library_settings
 SET import_schedule = import_schedule || jsonb_build_object('lastStarted', $1::timestamptz, 'lastError', '')
 WHERE COALESCE((import_schedule->>'lastStarted')::timestamptz, 'epoch') < $2`, now, slot)
	if err != nil {
		slog.Warn("bundestag nightly import", "error", err)
		return false
	}
	if n, _ := claimed.RowsAffected(); n == 0 {
		return false
	}
	fail := func(err error) bool {
		slog.Warn("bundestag nightly import not started", "error", err)
		_, _ = a.DB.ExecContext(ctx, `UPDATE speaker_library_settings SET import_schedule = import_schedule || jsonb_build_object('lastError', $1::text)`, err.Error())
		return false
	}
	var settings voiceSettings
	var raw []byte
	if err := a.DB.QueryRowContext(ctx, `SELECT settings FROM speaker_library_settings`).Scan(&raw); err != nil {
		return fail(err)
	}
	if err := json.Unmarshal(raw, &settings); err != nil {
		return fail(err)
	}
	if !settings.Enabled || !settings.Storage {
		return fail(fmt.Errorf("the speaker library or voice storage is switched off"))
	}
	endpoint, err := a.providerEndpoint(ctx, plan.EndpointID)
	if err != nil || endpoint.ProviderType != "pyannote" {
		return fail(fmt.Errorf("the pyannote endpoint is not available"))
	}
	owner := plan.UserID
	var exists bool
	if err := a.DB.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE id=$1)`, owner).Scan(&exists); err != nil || !exists {
		owner = uuid.Nil
	}
	a.startVoiceImportLocked(owner, endpoint, plan.Limit, true, func(run voiceImportRun) {
		data, _ := json.Marshal(run)
		_, _ = a.DB.ExecContext(context.Background(), `UPDATE speaker_library_settings SET import_schedule = import_schedule || jsonb_build_object('lastRun', $1::jsonb)`, string(data))
	})
	return true
}
