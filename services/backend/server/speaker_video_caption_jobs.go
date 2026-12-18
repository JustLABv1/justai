package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"justai-backend/middleware"
	"justai-backend/models"
	"justai-backend/provider"
)

// Only metadata is retained. Evidence images are re-extracted on demand from
// the authorized source; image bytes and signed URLs are never stored.
type speakerCaptionRun struct {
	ID             uuid.UUID                   `json:"id"`
	SessionID      uuid.UUID                   `json:"sessionId"`
	UploadID       uuid.NullUUID               `json:"uploadId"` // unset: the session's live still images
	EndpointID     uuid.UUID                   `json:"endpointId"`
	RequestedBy    uuid.UUID                   `json:"-"`
	OrganizationID uuid.UUID                   `json:"-"`
	Model          string                      `json:"model"`
	AutoApply      bool                        `json:"autoApply"`
	FrameBudget    int                         `json:"frameBudget"`
	Status         string                      `json:"status"`
	Frames         []speakerCaptionFrame       `json:"frames"`
	Observations   []speakerCaptionObservation `json:"observations"`
	Results        []speakerCaptionResult      `json:"results"`
	ErrorMessage   string                      `json:"errorMessage,omitempty"`
	CreatedAt      time.Time                   `json:"createdAt"`
	UpdatedAt      time.Time                   `json:"updatedAt"`
}

const captionRunColumns = `id, session_id, upload_id, endpoint_id, requested_by, organization_id, model, auto_apply, frame_budget, status, frames, observations, results, error_message, created_at, updated_at`

type captionRowScanner interface{ Scan(...any) error }

func scanSpeakerCaptionRun(row captionRowScanner) (speakerCaptionRun, error) {
	var r speakerCaptionRun
	var frames, observations, results []byte
	err := row.Scan(&r.ID, &r.SessionID, &r.UploadID, &r.EndpointID, &r.RequestedBy, &r.OrganizationID, &r.Model, &r.AutoApply, &r.FrameBudget, &r.Status, &frames, &observations, &results, &r.ErrorMessage, &r.CreatedAt, &r.UpdatedAt)
	if err != nil {
		return r, err
	}
	if err = json.Unmarshal(frames, &r.Frames); err != nil {
		return r, err
	}
	if err = json.Unmarshal(observations, &r.Observations); err != nil {
		return r, err
	}
	err = json.Unmarshal(results, &r.Results)
	return r, err
}
func (a *App) captionSession(c *gin.Context) (uuid.UUID, bool) {
	principal, _ := middleware.GetPrincipal(c)
	org, _ := middleware.GetOrganizationID(c)
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, 400, fmt.Errorf("invalid session id"))
		return uuid.Nil, false
	}
	if err = a.authorizeTranscriptionSession(c, id, principal.UserID, org); err != nil {
		writeError(c, 404, fmt.Errorf("session not found"))
		return uuid.Nil, false
	}
	return id, true
}
func (a *App) captionRun(c *gin.Context) (speakerCaptionRun, bool) {
	sessionID, ok := a.captionSession(c)
	if !ok {
		return speakerCaptionRun{}, false
	}
	id, err := uuid.Parse(c.Param("runId"))
	if err != nil {
		writeError(c, 400, fmt.Errorf("invalid analysis id"))
		return speakerCaptionRun{}, false
	}
	r, err := scanSpeakerCaptionRun(a.DB.QueryRowContext(c, `SELECT `+captionRunColumns+` FROM transcription_speaker_caption_runs WHERE id=$1 AND session_id=$2`, id, sessionID))
	if err != nil {
		writeError(c, 404, fmt.Errorf("analysis not found"))
		return r, false
	}
	return r, true
}
func (a *App) latestSpeakerCaptionRun(c *gin.Context) {
	id, ok := a.captionSession(c)
	if !ok {
		return
	}
	r, err := scanSpeakerCaptionRun(a.DB.QueryRowContext(c, `SELECT `+captionRunColumns+` FROM transcription_speaker_caption_runs WHERE session_id=$1 ORDER BY created_at DESC, id DESC LIMIT 1`, id))
	if err == sql.ErrNoRows {
		c.JSON(200, gin.H{"run": nil})
		return
	}
	if err != nil {
		writeError(c, 500, err)
		return
	}
	c.JSON(200, gin.H{"run": r})
}
func (a *App) getSpeakerCaptionRun(c *gin.Context) {
	if r, ok := a.captionRun(c); ok {
		c.JSON(200, gin.H{"run": r})
	}
}
func (a *App) cancelSpeakerCaptionRun(c *gin.Context) {
	r, ok := a.captionRun(c)
	if !ok {
		return
	}
	_, err := a.DB.ExecContext(c, `UPDATE transcription_speaker_caption_runs SET status='cancelled',lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1 AND status IN ('queued','processing')`, r.ID)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	c.Status(204)
}
func (a *App) speakerCaptionSource(ctx context.Context, uploadID uuid.UUID) (string, error) {
	record, err := loadVideoUploadRecord(ctx, a.DB, uploadID)
	if err != nil || !videoUploadHasCompleteObject(record.model) || (record.model.ExpiresAt != nil && !record.model.ExpiresAt.After(time.Now())) {
		return "", fmt.Errorf("source video is unavailable or expired")
	}
	storage, err := newS3Storage(a.Config)
	if err != nil {
		return "", fmt.Errorf("video storage is unavailable")
	}
	return storage.presignProcessingURL(http.MethodGet, record.storageKey, nil, videoProcessingURLLifetime), nil
}

// captionImageReader returns the image a run analyzes for one planned frame.
type captionImageReader func(ctx context.Context, frame speakerCaptionFrame) ([]byte, error)

// speakerCaptionImages reads from the uploaded video, or for a live capture from
// the still images kept with its recording.
func (a *App) speakerCaptionImages(ctx context.Context, r speakerCaptionRun) (captionImageReader, error) {
	if r.UploadID.Valid {
		url, err := a.speakerCaptionSource(ctx, r.UploadID.UUID)
		if err != nil {
			return nil, err
		}
		return func(ctx context.Context, frame speakerCaptionFrame) ([]byte, error) {
			return extractSpeakerCaptionView(ctx, url, frame.OffsetMs, frame.View)
		}, nil
	}
	if a.Live == nil {
		return nil, fmt.Errorf("live still images are unavailable")
	}
	return func(ctx context.Context, frame speakerCaptionFrame) ([]byte, error) {
		data, err := a.Live.liveFrameAt(ctx, r.SessionID, frame.OffsetMs, frame.TurnStartMs, frame.TurnEndMs)
		if err != nil {
			return nil, err
		}
		return liveCaptionView(data, frame.View)
	}, nil
}

func (a *App) speakerCaptionImage(c *gin.Context) {
	r, ok := a.captionRun(c)
	if !ok {
		return
	}
	index, err := strconv.Atoi(c.Param("frameIndex"))
	if err != nil || index < 0 || index >= len(r.Frames) || index >= len(r.Observations) {
		writeError(c, 404, fmt.Errorf("analyzed image not found"))
		return
	}
	read, err := a.speakerCaptionImages(c, r)
	if err != nil {
		writeError(c, 410, err)
		return
	}
	data, err := read(c, r.Frames[index])
	if errors.Is(err, errNoLiveFrame) {
		writeError(c, 410, err)
		return
	}
	if err != nil {
		writeError(c, 502, err)
		return
	}
	c.Header("Cache-Control", "private, no-store")
	c.Header("X-Content-Type-Options", "nosniff")
	c.Data(200, "image/jpeg", data)
}
func (a *App) createSpeakerCaptionRun(c *gin.Context) {
	id, ok := a.captionSession(c)
	if !ok {
		return
	}
	var request struct {
		EndpointID  uuid.UUID `json:"endpointId"`
		Model       string    `json:"model"`
		FrameBudget int       `json:"frameBudget"`
		AutoApply   bool      `json:"autoApply"`
		OffsetMs    *int64    `json:"offsetMs,omitempty"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	if request.FrameBudget == 0 {
		request.FrameBudget = 24
	}
	if request.FrameBudget < 1 || request.FrameBudget > captionMaxFrames || len(request.Model) > 200 {
		writeError(c, 400, fmt.Errorf("choose a frame budget between 1 and 48 and a valid model"))
		return
	}
	principal, _ := middleware.GetPrincipal(c)
	org, _ := middleware.GetOrganizationID(c)
	metadata, err := a.getEndpoint(c, request.EndpointID)
	if err != nil {
		writeError(c, 404, fmt.Errorf("endpoint not found"))
		return
	}
	if err = a.canUseEndpoint(metadata, principal, org); err != nil {
		writeError(c, 403, err)
		return
	}
	endpoint, err := a.providerEndpoint(c, request.EndpointID)
	if err != nil || !provider.SupportsVision(endpoint) {
		writeError(c, 400, fmt.Errorf("choose an enabled vision endpoint"))
		return
	}
	model := firstNonEmptyString(strings.TrimSpace(request.Model), endpoint.VisionModel, endpoint.ChatModel)
	if model == "" {
		writeError(c, 400, fmt.Errorf("a vision model is required"))
		return
	}
	uploadID, status, err := a.captionSourceForSession(c, id)
	if err != nil {
		writeError(c, status, err)
		return
	}
	speakers, err := loadTranscriptionSpeakers(c, a.DB, id)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	segments, err := loadTranscriptionSegments(c, a.DB, id)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	frames := planInitialSpeakerCaptionFrames(segments, speakers, request.FrameBudget)
	if request.OffsetMs != nil {
		frame, err := planManualSpeakerCaptionFrame(*request.OffsetMs, segments, speakers)
		if err != nil {
			writeError(c, 400, err)
			return
		}
		frames = []speakerCaptionFrame{frame}
		request.AutoApply = false
	}
	if len(frames) == 0 {
		writeError(c, 400, fmt.Errorf("no unnamed speakers with a clear speech turn of at least two seconds are available"))
		return
	}
	encoded, _ := json.Marshal(frames)
	runID := uuid.New()
	result, err := a.DB.ExecContext(c, `INSERT INTO transcription_speaker_caption_runs (id,session_id,upload_id,endpoint_id,requested_by,organization_id,model,auto_apply,frame_budget,frames) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (session_id) WHERE status IN ('queued','processing') DO NOTHING`, runID, id, uploadID, request.EndpointID, principal.UserID, org, model, request.AutoApply, request.FrameBudget, encoded)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	n, _ := result.RowsAffected()
	if n == 0 {
		writeError(c, 409, fmt.Errorf("a name caption analysis is already running for this video"))
		return
	}
	r, err := scanSpeakerCaptionRun(a.DB.QueryRowContext(c, `SELECT `+captionRunColumns+` FROM transcription_speaker_caption_runs WHERE id=$1`, runID))
	if err != nil {
		writeError(c, 500, err)
		return
	}
	c.JSON(202, gin.H{"run": r})
}

// captionSourceForSession picks what a new analysis reads: the session's uploaded
// video, or the still images kept while a TV source was recorded live. It answers
// with the HTTP status to report when neither is ready.
func (a *App) captionSourceForSession(ctx context.Context, sessionID uuid.UUID) (uuid.NullUUID, int, error) {
	upload, err := loadLatestVideoUpload(ctx, a.DB, sessionID)
	if err != nil {
		return uuid.NullUUID{}, 500, err
	}
	if upload != nil {
		if upload.Status != "completed" {
			return uuid.NullUUID{}, 400, fmt.Errorf("wait until video transcription and speaker assignment are complete")
		}
		if _, err = a.speakerCaptionSource(ctx, upload.ID); err != nil {
			return uuid.NullUUID{}, 410, err
		}
		return uuid.NullUUID{UUID: upload.ID, Valid: true}, 0, nil
	}
	frames, err := sessionHasLiveFrames(ctx, a.DB, sessionID)
	if err != nil {
		return uuid.NullUUID{}, 500, err
	}
	if !frames {
		return uuid.NullUUID{}, 400, fmt.Errorf("this recording has no video images; name captions can be read from uploaded videos and from TV livestreams captured through a stream relay with images enabled")
	}
	processing, err := loadLiveProcessing(ctx, a.DB, sessionID)
	if err != nil {
		return uuid.NullUUID{}, 500, err
	}
	if processing != nil && processing.DiarizationStatus != "completed" && processing.DiarizationStatus != "skipped" {
		return uuid.NullUUID{}, 400, fmt.Errorf("wait until speaker separation of the recording is complete")
	}
	// An agenda item's transcript may still be separating its own voices.
	var separating bool
	if err = a.DB.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM transcription_topics WHERE transcript_session_id=$1 AND speaker_status='processing')`, sessionID).Scan(&separating); err != nil {
		return uuid.NullUUID{}, 500, err
	}
	if separating {
		return uuid.NullUUID{}, 400, fmt.Errorf("wait until speaker separation of the recording is complete")
	}
	return uuid.NullUUID{}, 0, nil
}

// A database lease and advisory lock bound concurrency across replicas. Saved
// observations survive restarts; a token fences all progress and final writes.
func (a *App) claimSpeakerCaptionRun(ctx context.Context) (speakerCaptionRun, uuid.UUID, error) {
	tx, err := a.DB.BeginTx(ctx, nil)
	if err != nil {
		return speakerCaptionRun{}, uuid.Nil, err
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(ctx, `SELECT pg_advisory_xact_lock(735917602)`); err != nil {
		return speakerCaptionRun{}, uuid.Nil, err
	}
	_, err = tx.ExecContext(ctx, `UPDATE transcription_speaker_caption_runs SET status='failed',error_message='Analysis interrupted repeatedly. Please start a new analysis.',lease_token=NULL,lease_until=NULL,updated_at=now() WHERE status='processing' AND lease_until<now() AND attempts>=3`)
	if err != nil {
		return speakerCaptionRun{}, uuid.Nil, err
	}
	token := uuid.New()
	r, err := scanSpeakerCaptionRun(tx.QueryRowContext(ctx, `UPDATE transcription_speaker_caption_runs SET status='processing',lease_token=$1,lease_until=now()+interval '90 seconds',attempts=attempts+1,updated_at=now() WHERE id=(SELECT id FROM transcription_speaker_caption_runs WHERE (status='queued' OR (status='processing' AND lease_until<now())) AND NOT EXISTS (SELECT 1 FROM transcription_speaker_caption_runs WHERE status='processing' AND lease_until>=now()) ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING `+captionRunColumns, token))
	if err == sql.ErrNoRows {
		if commitErr := tx.Commit(); commitErr != nil {
			return r, token, commitErr
		}
		return r, token, err
	}
	if err != nil {
		return r, token, err
	}
	return r, token, tx.Commit()
}
func (a *App) startSpeakerCaptionWorker(ctx context.Context) {
	a.markWorkerStarted("speaker-captions")
	go func() {
		ticker := time.NewTicker(2 * time.Second)
		defer ticker.Stop()
		busy := make(chan struct{}, 1)
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				a.markWorkerHeartbeat("speaker-captions")
				select {
				case busy <- struct{}{}:
				default:
					continue
				}
				r, token, err := a.claimSpeakerCaptionRun(ctx)
				if err != nil {
					<-busy
					continue
				}
				go func() { defer func() { <-busy }(); a.processSpeakerCaptionRun(ctx, r, token) }()
			}
		}
	}()
}
func (a *App) processSpeakerCaptionRun(root context.Context, r speakerCaptionRun, token uuid.UUID) {
	workCtx, stopWork := a.Live.sessionWorkContext(root, r.SessionID)
	defer stopWork()
	ctx, cancel := context.WithTimeout(workCtx, time.Duration(r.FrameBudget)*65*time.Second+time.Minute)
	defer cancel()
	done := make(chan struct{})
	defer close(done)
	go func() {
		ticker := time.NewTicker(20 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-done:
				return
			case <-ctx.Done():
				return
			case <-ticker.C:
				result, err := a.DB.ExecContext(ctx, `UPDATE transcription_speaker_caption_runs SET lease_until=now()+interval '90 seconds',updated_at=now() WHERE id=$1 AND lease_token=$2 AND status='processing'`, r.ID, token)
				if err != nil {
					cancel()
					return
				}
				n, _ := result.RowsAffected()
				if n != 1 {
					cancel()
					return
				}
			}
		}
	}()
	err := a.runSpeakerCaptionAnalysis(ctx, &r, token)
	if root.Err() != nil {
		return
	}
	if err != nil {
		failureCtx, stop := context.WithTimeout(root, 5*time.Second)
		defer stop()
		message := err.Error()
		if ctx.Err() != nil {
			message = "Analysis timed out or lost its worker lease. Please retry."
		}
		_, _ = a.DB.ExecContext(failureCtx, `UPDATE transcription_speaker_caption_runs SET status='failed',error_message=$3,lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1 AND lease_token=$2 AND status='processing'`, r.ID, token, message)
	}
}
func (a *App) runSpeakerCaptionAnalysis(ctx context.Context, r *speakerCaptionRun, token uuid.UUID) error {
	if err := a.authorizeTranscriptionSession(ctx, r.SessionID, r.RequestedBy, r.OrganizationID); err != nil {
		return fmt.Errorf("session access is no longer available")
	}
	principal := middleware.Principal{UserID: r.RequestedBy}
	if err := a.DB.QueryRowContext(ctx, `SELECT is_platform_admin FROM users WHERE id=$1 AND status='active' AND EXISTS (SELECT 1 FROM organization_members WHERE user_id=$1 AND organization_id=$2)`, r.RequestedBy, r.OrganizationID).Scan(&principal.PlatformAdmin); err != nil {
		return fmt.Errorf("user or organization access is no longer available")
	}
	metadata, err := a.getEndpoint(ctx, r.EndpointID)
	if err != nil {
		return fmt.Errorf("vision endpoint is no longer available")
	}
	if err = a.canUseEndpoint(metadata, principal, r.OrganizationID); err != nil {
		return fmt.Errorf("vision endpoint access is no longer available")
	}
	endpoint, err := a.providerEndpoint(ctx, r.EndpointID)
	if err != nil || !provider.SupportsVision(endpoint) {
		return fmt.Errorf("vision endpoint is no longer available")
	}
	endpoint.ChatModel = r.Model
	endpoint.MaxOutputTokens = 512
	read, err := a.speakerCaptionImages(ctx, *r)
	if err != nil {
		return err
	}
	segments, err := loadTranscriptionSegments(ctx, a.DB, r.SessionID)
	if err != nil {
		return fmt.Errorf("could not load speech turns")
	}
	if err := analyzeSpeakerCaptionFrames(ctx, r, segments, func(frame speakerCaptionFrame) (speakerCaptionObservation, error) {
		image, err := read(ctx, frame)
		if errors.Is(err, errNoLiveFrame) {
			// The camera showed nothing at this moment (a gap in the images): not a
			// failure of the endpoint, just a moment without a readable caption.
			return speakerCaptionObservation{Reason: "no_caption"}, nil
		}
		if err != nil {
			return speakerCaptionObservation{}, err
		}
		return readSpeakerCaption(ctx, endpoint, image)
	}, func() error {
		encoded, _ := json.Marshal(r.Observations)
		encodedFrames, _ := json.Marshal(r.Frames)
		// Checkpoint the retry queue and observation together under the lease.
		result, err := a.DB.ExecContext(ctx, `UPDATE transcription_speaker_caption_runs SET observations=$3,frames=$4,updated_at=now() WHERE id=$1 AND lease_token=$2 AND status='processing'`, r.ID, token, encoded, encodedFrames)
		if err != nil {
			return fmt.Errorf("could not save analysis progress")
		}
		n, _ := result.RowsAffected()
		if n != 1 {
			return fmt.Errorf("analysis was cancelled")
		}
		return nil
	}); err != nil {
		return err
	}

	speakers, err := loadTranscriptionSpeakers(ctx, a.DB, r.SessionID)
	if err != nil {
		return fmt.Errorf("could not load speakers")
	}
	segments, err = loadTranscriptionSegments(ctx, a.DB, r.SessionID)
	if err != nil {
		return fmt.Errorf("could not load speech turns")
	}
	return a.finishSpeakerCaptionRun(ctx, r.ID, r.SessionID, token, captionResultsWithCoverage(r.Frames, r.Observations, speakers, segments, r.AutoApply))
}
func (a *App) finishSpeakerCaptionRun(ctx context.Context, id, sessionID, token uuid.UUID, results []speakerCaptionResult) error {
	tx, err := a.DB.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("could not save caption results")
	}
	defer tx.Rollback()
	var active bool
	err = tx.QueryRowContext(ctx, `SELECT status='processing' AND lease_token=$2 AND lease_until>now() FROM transcription_speaker_caption_runs WHERE id=$1 FOR UPDATE`, id, token).Scan(&active)
	if err != nil || !active {
		return fmt.Errorf("analysis lease is no longer active")
	}
	// Names read in an agenda item's transcript are no edit: while nobody has worked
	// on the copy, it stays eligible for rebuilding from the sitting.
	var topicID, sittingID uuid.NullUUID
	var syncedAt sql.NullTime
	untouchedCopy := false
	if err = tx.QueryRowContext(ctx, `SELECT id, session_id, transcript_synced_at FROM transcription_topics WHERE transcript_session_id=$1 LIMIT 1 FOR UPDATE`, sessionID).Scan(&topicID, &sittingID, &syncedAt); err != nil && err != sql.ErrNoRows {
		return fmt.Errorf("could not save caption results")
	}
	if topicID.Valid && syncedAt.Valid {
		var touched bool
		if err = tx.QueryRowContext(ctx, topicTranscriptTouchedQuery, sessionID, syncedAt.Time).Scan(&touched); err != nil {
			return fmt.Errorf("could not save caption results")
		}
		untouchedCopy = !touched
	}
	for i := range results {
		r := &results[i]
		if r.Name == "" {
			continue
		}
		query := `UPDATE transcription_speakers SET suggested_name=$3,suggestion_confidence=$4,suggestion_evidence=$5,updated_at=now() WHERE id=$1 AND session_id=$2 AND merged_into IS NULL AND (display_name='' OR name_source='ai')`
		if r.Applied {
			query = `UPDATE transcription_speakers SET profile_id=CASE WHEN display_name=$3 THEN profile_id END,display_name=$3,name_source='ai',suggested_name='',suggestion_confidence=$4,suggestion_evidence=$5,updated_at=now() WHERE id=$1 AND session_id=$2 AND merged_into IS NULL AND (display_name='' OR name_source='ai')`
		}
		if err = recordSpeakerSource(ctx, tx, r.SpeakerID, speakerSourceCaption, r.Name, r.Confidence, r.Evidence); err != nil {
			return fmt.Errorf("could not save speaker names")
		}
		result, err := tx.ExecContext(ctx, query, r.SpeakerID, sessionID, r.Name, r.Confidence, r.Evidence)
		if err != nil {
			return fmt.Errorf("could not save speaker names")
		}
		n, _ := result.RowsAffected()
		if n != 1 {
			r.Applied = false
			continue
		}
		// An untouched agenda item copy is rebuilt from the sitting whenever the
		// sitting is processed again, which replaces its speakers. Names read here
		// would be lost with them, so the sitting's voice (same label) keeps them too.
		if sittingID.Valid {
			sittingQuery := `UPDATE transcription_speakers p SET suggested_name=$3,suggestion_confidence=$4,suggestion_evidence=$5,updated_at=now()
				FROM transcription_speakers c
				WHERE c.id=$1 AND p.session_id=$2 AND p.label=c.label AND p.merged_into IS NULL AND (p.display_name='' OR p.name_source='ai')`
			if r.Applied {
				sittingQuery = `UPDATE transcription_speakers p SET display_name=$3,name_source='ai',suggested_name='',suggestion_confidence=$4,suggestion_evidence=$5,updated_at=now()
					FROM transcription_speakers c
					WHERE c.id=$1 AND p.session_id=$2 AND p.label=c.label AND p.merged_into IS NULL AND (p.display_name='' OR p.name_source='ai')`
			}
			if _, err := tx.ExecContext(ctx, sittingQuery, r.SpeakerID, sittingID.UUID, r.Name, r.Confidence, r.Evidence); err != nil {
				return fmt.Errorf("could not save speaker names")
			}
		}
	}
	encoded, _ := json.Marshal(results)
	if results == nil {
		encoded = []byte("[]")
	}
	_, err = tx.ExecContext(ctx, `UPDATE transcription_speaker_caption_runs SET status='completed',results=$3,lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1 AND lease_token=$2`, id, token, encoded)
	if err != nil {
		return fmt.Errorf("could not complete analysis")
	}
	if untouchedCopy {
		if _, err = tx.ExecContext(ctx, `UPDATE transcription_topics SET transcript_synced_at=clock_timestamp() WHERE id=$1`, topicID.UUID); err != nil {
			return fmt.Errorf("could not complete analysis")
		}
	}
	if err = tx.Commit(); err != nil {
		return fmt.Errorf("could not complete analysis")
	}
	if a.Live != nil {
		for _, r := range results {
			if r.Applied {
				a.Live.broadcast(sessionID, "transcription.speaker", ginData{"speakerId": r.SpeakerID, "displayName": r.Name})
			}
		}
	}
	if err = a.confirmVoiceAgreement(ctx, sessionID); err != nil {
		slog.Warn("could not compare caption names with recognized voices", "sessionId", sessionID, "error", err)
	}
	a.carryCaptionNamesToTopics(ctx, sessionID, results)
	return nil
}

// carryCaptionNamesToTopics passes names read in a sitting on to its agenda items'
// transcripts. The analysis usually ends after the sitting's processing rebuilt them:
// untouched copies are rebuilt again; copies somebody worked on only receive names
// for voices still unnamed there, without counting as an edit.
func (a *App) carryCaptionNamesToTopics(ctx context.Context, sittingID uuid.UUID, results []speakerCaptionResult) {
	var topics bool
	if err := a.DB.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM transcription_topics WHERE session_id=$1 AND transcript_session_id IS NOT NULL)`, sittingID).Scan(&topics); err != nil || !topics {
		return
	}
	a.refreshTopicTranscripts(ctx, sittingID)
	for _, r := range results {
		if r.Name == "" {
			continue
		}
		// A copy keeps the sitting speaker's label, which identifies the voice.
		query := `UPDATE transcription_speakers c SET suggested_name=$3, suggestion_confidence=$4, suggestion_evidence=$5
			FROM transcription_speakers p, transcription_topics t
			WHERE p.id=$2 AND p.session_id=$1 AND t.session_id=$1 AND c.session_id=t.transcript_session_id
			AND c.label=p.label AND c.merged_into IS NULL AND c.display_name='' AND c.name_source<>'manual' AND c.suggested_name=''`
		if r.Applied {
			query = `UPDATE transcription_speakers c SET display_name=$3, name_source='ai', suggested_name='', suggestion_confidence=$4, suggestion_evidence=$5
				FROM transcription_speakers p, transcription_topics t
				WHERE p.id=$2 AND p.session_id=$1 AND t.session_id=$1 AND c.session_id=t.transcript_session_id
				AND c.label=p.label AND c.merged_into IS NULL AND c.display_name='' AND c.name_source<>'manual'`
		}
		if _, err := a.DB.ExecContext(ctx, query, sittingID, r.SpeakerID, r.Name, r.Confidence, r.Evidence); err != nil {
			slog.Warn("caption names could not be passed to topic transcripts", "sessionId", sittingID, "error", err)
			return
		}
	}
}

// Checkpoint after every model request so retries survive worker replacement.
func analyzeSpeakerCaptionFrames(ctx context.Context, r *speakerCaptionRun, segments []models.TranscriptionSegment, analyze func(speakerCaptionFrame) (speakerCaptionObservation, error), checkpoint func() error) error {
	failures := 0
	for index := len(r.Observations); index < len(r.Frames); index++ {
		if err := ctx.Err(); err != nil {
			return err
		}
		observation, err := analyze(r.Frames[index])
		observation.FrameIndex = index
		if err != nil {
			observation.Error = err.Error()
			failures++
		} else {
			failures = 0
		}
		r.Observations = append(r.Observations, observation)
		if len(r.Frames) < min(r.FrameBudget, captionMaxFrames) {
			if retry, ok := nextSpeakerCaptionRetry(r.Frames[index], observation, r.Frames, segments); ok {
				r.Frames = append(r.Frames, retry)
			}
		}
		if err := checkpoint(); err != nil {
			return err
		}
		if failures >= 3 {
			return fmt.Errorf("three consecutive images could not be analyzed; check source video and vision endpoint")
		}
	}
	for _, observation := range r.Observations {
		if observation.Error == "" {
			return nil
		}
	}
	return fmt.Errorf("no images could be analyzed; check source video and vision endpoint")
}
