package server

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base32"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
	"unicode"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/auth"
	"justai-backend/middleware"
	"justai-backend/models"
	"justai-backend/provider"
)

type transcriptionSessionRequest struct {
	VoiceOptions          voiceOptions `json:"voiceOptions"`
	Title                 string       `json:"title"`
	Kind                  string       `json:"kind"`
	TranscriptionEndpoint string       `json:"transcriptionEndpointId"`
	DiarizationEndpoint   string       `json:"diarizationEndpointId"`
	GrammarEndpoint       string       `json:"grammarEndpointId"`
	TranscriptionModel    string       `json:"transcriptionModel"`
	DiarizationModel      string       `json:"diarizationModel"`
	GrammarModel          string       `json:"grammarModel"`
	Language              string       `json:"language"`
	RecordAudio           bool         `json:"recordAudio"`
	// Private keeps a new transcription from being shared with the workspace.
	Private bool `json:"private"`
	// CaptionOptions reads speaker names from the picture of a TV capture after
	// speaker separation; only live sessions with speaker separation accept it.
	CaptionOptions *videoCaptionOptions `json:"captionOptions,omitempty"`
}

type transcriptionSourceRequest struct {
	Name        string `json:"name"`
	Kind        string `json:"kind"`
	DeviceLabel string `json:"deviceLabel"`
}

type transcriptionJoinRequest struct {
	Code        string `json:"code"`
	SourceName  string `json:"sourceName"`
	DeviceLabel string `json:"deviceLabel"`
}

type transcriptionSpeakerMergeRequest struct {
	SourceID string `json:"sourceId"`
	TargetID string `json:"targetId"`
}

type transcriptionRecordingRequest struct {
	SessionID string `json:"sessionId"`
	SourceID  string `json:"sourceId"`
	MimeType  string `json:"mimeType"`
}

type transcriptionQueryer interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

type transcriptionTicketInfo struct {
	UserID         uuid.UUID
	OrganizationID uuid.UUID
	SessionID      uuid.UUID
	SourceID       uuid.UUID
	Kind           string
}

func (a *App) listTranscriptionSessions(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	archiveFilter := "s.archived_at IS NULL"
	if strings.EqualFold(strings.TrimSpace(c.Query("archived")), "true") {
		archiveFilter = "s.archived_at IS NOT NULL"
	}
	rows, err := a.DB.QueryContext(c, `
		SELECT s.id, s.user_id, s.organization_id, s.title, s.status,
		       s.transcription_endpoint_id, s.diarization_endpoint_id, s.grammar_endpoint_id,
		       COALESCE(s.transcription_model, ''), COALESCE(s.diarization_model, ''), COALESCE(s.grammar_model, ''), s.language,
		       s.record_audio, s.polish_status, s.started_at, s.ended_at, s.created_at, s.updated_at, s.archived_at, s.done_at,
		       (SELECT COUNT(*) FROM transcription_sources src WHERE src.session_id = s.id),
		       (SELECT COUNT(*) FROM transcription_segments seg WHERE seg.session_id = s.id AND seg.canonical = TRUE),
		       EXISTS (SELECT 1 FROM transcription_video_uploads video WHERE video.session_id = s.id),
		       `+bundestagSessionColumn+`
		FROM transcription_sessions s
		WHERE s.id IN (SELECT id FROM transcription_listed($1, $2)) AND `+archiveFilter+`
		ORDER BY s.updated_at DESC`, principal.UserID, organizationID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	result := make([]models.TranscriptionSession, 0)
	for rows.Next() {
		item, err := scanTranscriptionSession(rows)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		result = append(result, item)
	}
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"sessions": result})
}

func (a *App) createTranscriptionSession(c *gin.Context) {
	var request transcriptionSessionRequest
	if !decodeJSON(c, &request) {
		return
	}
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	transcriptionEndpoint, err := a.resolveTranscriptionEndpoint(c, principal.UserID, organizationID, request.TranscriptionEndpoint, "transcription")
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	diarizationEndpoint := uuid.Nil
	if request.DiarizationEndpoint != "" {
		diarizationEndpoint, err = a.resolveTranscriptionEndpoint(c, principal.UserID, organizationID, request.DiarizationEndpoint, "diarization")
		if err != nil {
			writeError(c, http.StatusBadRequest, err)
			return
		}
		if !strings.EqualFold(strings.TrimSpace(request.Kind), "video") {
			request.RecordAudio = true
			endpoint, err := a.getEndpoint(c, diarizationEndpoint)
			if err != nil {
				writeError(c, http.StatusBadRequest, err)
				return
			}
			if endpoint.ProviderType == "pyannote" {
				if _, err := newS3Storage(a.Config); err != nil {
					writeError(c, http.StatusBadRequest, fmt.Errorf("whole-recording speaker separation requires configured S3 processing storage"))
					return
				}
			}
		}

	}
	grammarEndpoint := uuid.Nil
	if request.GrammarEndpoint != "" {
		grammarEndpoint, err = a.resolveTranscriptionEndpoint(c, principal.UserID, organizationID, request.GrammarEndpoint, "chat")
		if err != nil {
			writeError(c, http.StatusBadRequest, err)
			return
		}
	}
	var captionJSON any // NULL keeps automatic name reading off
	if request.CaptionOptions != nil {
		if strings.EqualFold(strings.TrimSpace(request.Kind), "video") {
			writeError(c, http.StatusBadRequest, fmt.Errorf("choose speaker name captions when uploading the video"))
			return
		}
		if diarizationEndpoint == uuid.Nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("enable speaker separation before reading speaker name captions"))
			return
		}
		if err = a.validateCaptionEndpoint(c, request.CaptionOptions, principal, organizationID); err != nil {
			writeError(c, http.StatusBadRequest, err)
			return
		}
		captionJSON, _ = json.Marshal(request.CaptionOptions)
	}
	transcriptionEndpointMetadata, err := a.getEndpoint(c, transcriptionEndpoint)
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("transcription endpoint not found"))
		return
	}
	request.TranscriptionModel = firstNonEmptyString(
		strings.TrimSpace(request.TranscriptionModel),
		transcriptionEndpointMetadata.TranscriptionModel,
	)
	if diarizationEndpoint != uuid.Nil {
		diarizationEndpointMetadata, endpointErr := a.getEndpoint(c, diarizationEndpoint)
		if endpointErr != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("diarization endpoint not found"))
			return
		}
		request.DiarizationModel = firstNonEmptyString(
			strings.TrimSpace(request.DiarizationModel),
			diarizationEndpointMetadata.DiarizationModel,
		)
	} else {
		request.DiarizationModel = ""
	}
	if grammarEndpoint != uuid.Nil {
		grammarEndpointMetadata, endpointErr := a.getEndpoint(c, grammarEndpoint)
		if endpointErr != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("grammar endpoint not found"))
			return
		}
		request.GrammarModel = firstNonEmptyString(
			strings.TrimSpace(request.GrammarModel),
			grammarEndpointMetadata.ChatModel,
		)
	} else {
		request.GrammarModel = ""
	}
	if request.Language == "" {
		request.Language = "auto"
	}
	if strings.TrimSpace(request.Title) == "" {
		request.Title = "Live session"
	}
	code, codeHash, err := newJoinCode()
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	expiresAt := time.Now().Add(10 * time.Minute)
	var item models.TranscriptionSession
	var transcriptionEndpointID, diarizationEndpointID, grammarEndpointID uuid.NullUUID
	var transcriptionModel, diarizationModel, grammarModel string
	var polishStatus string
	voiceJSON, valid := a.validateVoiceOptions(c, organizationID, diarizationEndpoint, request.VoiceOptions)
	if !valid {
		return
	}
	transaction, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer transaction.Rollback()
	err = transaction.QueryRowContext(c, `
		INSERT INTO transcription_sessions (user_id, organization_id, title, transcription_endpoint_id, diarization_endpoint_id, grammar_endpoint_id, transcription_model, diarization_model, grammar_model, language, record_audio, polish_status, join_code_hash, join_code_expires_at)
		VALUES ($1, $2, $3, $4, NULLIF($5, '00000000-0000-0000-0000-000000000000'::uuid), NULLIF($6, '00000000-0000-0000-0000-000000000000'::uuid), NULLIF($7, ''), NULLIF($8, ''), NULLIF($9, ''), $10, $11, CASE WHEN NULLIF($6, '00000000-0000-0000-0000-000000000000'::uuid) IS NULL THEN 'not_requested' ELSE 'queued' END, $12, $13)
		RETURNING id, user_id, organization_id, title, status, transcription_endpoint_id, diarization_endpoint_id, grammar_endpoint_id, COALESCE(transcription_model, ''), COALESCE(diarization_model, ''), COALESCE(grammar_model, ''), language, record_audio, polish_status, started_at, ended_at, created_at, updated_at`, principal.UserID, organizationID, request.Title, transcriptionEndpoint, diarizationEndpoint, grammarEndpoint, request.TranscriptionModel, request.DiarizationModel, request.GrammarModel, request.Language, request.RecordAudio, codeHash, expiresAt).Scan(&item.ID, &item.UserID, &item.OrganizationID, &item.Title, &item.Status, &transcriptionEndpointID, &diarizationEndpointID, &grammarEndpointID, &transcriptionModel, &diarizationModel, &grammarModel, &item.Language, &item.RecordAudio, &polishStatus, &item.StartedAt, &item.EndedAt, &item.CreatedAt, &item.UpdatedAt)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if voiceJSON != nil {
		if _, err := transaction.ExecContext(c, "UPDATE transcription_sessions SET voice_options=$2 WHERE id=$1", item.ID, string(voiceJSON)); err != nil {
			writeError(c, 500, err)
			return
		}
	}
	if captionJSON != nil {
		if _, err := transaction.ExecContext(c, `UPDATE transcription_sessions SET caption_options = $2 WHERE id = $1`, item.ID, captionJSON); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}
	if request.Private {
		if _, err := transaction.ExecContext(c, `UPDATE transcription_sessions SET workspace_access = 'none' WHERE id = $1`, item.ID); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}
	if transcriptionEndpointID.Valid {
		item.TranscriptionEndpoint = &transcriptionEndpointID.UUID
	}
	if diarizationEndpointID.Valid {
		item.DiarizationEndpoint = &diarizationEndpointID.UUID
	}
	if grammarEndpointID.Valid {
		item.GrammarEndpoint = &grammarEndpointID.UUID
	}
	item.TranscriptionModel = transcriptionModel
	item.DiarizationModel = diarizationModel
	item.GrammarModel = grammarModel
	if !strings.EqualFold(strings.TrimSpace(request.Kind), "video") && (diarizationEndpoint != uuid.Nil || grammarEndpoint != uuid.Nil) {
		_, err = transaction.ExecContext(c, `INSERT INTO transcription_live_processing (session_id, diarization_status, polish_status) VALUES ($1, CASE WHEN $2 THEN 'queued' ELSE 'skipped' END, CASE WHEN $3 THEN 'queued' ELSE 'skipped' END)`, item.ID, diarizationEndpoint != uuid.Nil, grammarEndpoint != uuid.Nil)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}
	if err = transaction.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	item.PolishStatus = polishStatus
	item.Kind = "live"
	item.JoinCode = code
	a.Live.logEventBy(item.ID, principal.UserID, eventSessionCreated, ginData{"origin": "manual"})
	c.JSON(http.StatusCreated, gin.H{"session": item, "joinCode": code})
}

func (a *App) getTranscriptionSession(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	if err := a.authorizeTranscriptionAccess(c, id, principal.UserID, accessView); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	snapshot, err := a.transcriptionSnapshot(c, id)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if err := a.addViewerAccess(c, snapshot, id, principal.UserID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, snapshot)
}

func (a *App) updateTranscriptionSession(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	if err := a.authorizeTranscriptionSession(c, id, principal.UserID, organizationID); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	var request struct {
		Title    string `json:"title"`
		Archived *bool  `json:"archived"`
		Done     *bool  `json:"done"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	title := strings.TrimSpace(request.Title)
	if title == "" && request.Archived == nil && request.Done == nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("title, archived or done is required"))
		return
	}
	// Each field is optional: a NULL parameter keeps the stored value.
	var titleArg any
	if title != "" {
		titleArg = title
	}
	_, err = a.DB.ExecContext(c, `UPDATE transcription_sessions SET
		title = COALESCE($2, title),
		archived_at = CASE WHEN $3::boolean IS NULL THEN archived_at WHEN $3 THEN COALESCE(archived_at, now()) ELSE NULL END,
		done_at = CASE WHEN $4::boolean IS NULL THEN done_at WHEN $4 THEN COALESCE(done_at, now()) ELSE NULL END,
		updated_at = now() WHERE id = $1`, id, titleArg, request.Archived, request.Done)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"session": mustTranscriptionSession(c, a, id)})
}

// bulkUpdateTranscriptionSessions applies done/archived to many sessions at
// once. Ownership is enforced in the UPDATE itself, so ids belonging to other
// users or workspaces are silently ignored rather than revealed.
func (a *App) bulkUpdateTranscriptionSessions(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	var request struct {
		IDs      []uuid.UUID `json:"ids"`
		Archived *bool       `json:"archived"`
		Done     *bool       `json:"done"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	if len(request.IDs) == 0 || len(request.IDs) > 100 {
		writeError(c, http.StatusBadRequest, fmt.Errorf("between 1 and 100 session ids are required"))
		return
	}
	if request.Archived == nil && request.Done == nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("archived or done is required"))
		return
	}
	ids := make([]string, len(request.IDs))
	for i, id := range request.IDs {
		ids[i] = id.String()
	}
	result, err := a.DB.ExecContext(c, `UPDATE transcription_sessions SET
		archived_at = CASE WHEN $4::boolean IS NULL THEN archived_at WHEN $4 THEN COALESCE(archived_at, now()) ELSE NULL END,
		done_at = CASE WHEN $5::boolean IS NULL THEN done_at WHEN $5 THEN COALESCE(done_at, now()) ELSE NULL END,
		updated_at = now()
		WHERE id = ANY($1) AND user_id = $2 AND organization_id = $3`, pq.Array(ids), principal.UserID, organizationID, request.Archived, request.Done)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	updated, _ := result.RowsAffected()
	c.JSON(http.StatusOK, gin.H{"updated": updated})
}

func (a *App) deleteTranscriptionSession(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	if err := a.authorizeTranscriptionSession(c, id, principal.UserID, organizationID); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	// Read recording ids before touching object storage, then close the query
	// before issuing more database work. Keeping rows open while deleting files
	// can exhaust the small production pool when a session has many recordings.
	var recordingIDs []uuid.UUID
	if rows, queryErr := a.DB.QueryContext(c, `SELECT id FROM transcription_recordings WHERE session_id = $1`, id); queryErr == nil {
		for rows.Next() {
			var recordingID uuid.UUID
			if rows.Scan(&recordingID) == nil {
				recordingIDs = append(recordingIDs, recordingID)
			}
		}
		_ = rows.Close()
	}
	for _, recordingID := range recordingIDs {
		_ = a.Live.deleteRecording(c, recordingID)
	}
	a.Live.clearPCMForSession(id)
	// Stop active capture/viewer sockets before deleting the session. This
	// prevents a late audio frame from recreating state after cleanup.
	a.Live.closeSession(id)
	_, err = a.DB.ExecContext(c, `DELETE FROM transcription_sessions WHERE id = $1 AND user_id = $2 AND organization_id = $3`, id, principal.UserID, organizationID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (a *App) pauseTranscriptionSession(c *gin.Context) {
	a.setTranscriptionSessionStatus(c, "paused")
}

func (a *App) resumeTranscriptionSession(c *gin.Context) {
	a.setTranscriptionSessionStatus(c, "live")
}

func (a *App) stopTranscriptionSession(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	if err := a.authorizeTranscriptionSession(c, id, principal.UserID, organizationID); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	a.Live.flushPCMForSession(id)
	now := time.Now().UTC()
	_, err = a.DB.ExecContext(c, `UPDATE transcription_sessions SET status = 'completed', ended_at = COALESCE(ended_at, $2), polish_status=CASE WHEN started_at IS NULL THEN 'not_requested' ELSE polish_status END, updated_at = $2, join_code_hash = NULL, join_code_expires_at = NULL WHERE id = $1`, id, now)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	_, _ = a.DB.ExecContext(c, `UPDATE transcription_live_processing SET status='completed',stage='completed',diarization_status='skipped',polish_status='skipped',updated_at=now() WHERE session_id=$1 AND EXISTS (SELECT 1 FROM transcription_sessions WHERE id=$1 AND started_at IS NULL)`, id)
	a.Live.broadcast(id, "transcription.session", ginData{"status": "completed", "endedAt": now})
	a.Live.closeSession(id)
	a.Live.finishTopicsOfStoppedSession(c, id)
	c.JSON(http.StatusOK, gin.H{"session": mustTranscriptionSession(c, a, id)})
}

func (a *App) setTranscriptionSessionStatus(c *gin.Context, status string) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	if err := a.authorizeTranscriptionSession(c, id, principal.UserID, organizationID); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	if status != "paused" && status != "live" {
		writeError(c, http.StatusBadRequest, fmt.Errorf("unsupported transcription session transition"))
		return
	}
	transaction, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer transaction.Rollback()
	var currentStatus string
	if err := transaction.QueryRowContext(c, `SELECT status FROM transcription_sessions WHERE id = $1 FOR UPDATE`, id).Scan(&currentStatus); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("transcription session not found"))
		return
	}
	if currentStatus == "completed" || currentStatus == "processing" || currentStatus == "failed" {
		writeError(c, http.StatusConflict, fmt.Errorf("transcription session is no longer live"))
		return
	}
	if status == "paused" && currentStatus != "live" && currentStatus != "paused" {
		writeError(c, http.StatusConflict, fmt.Errorf("only a live transcription session can be paused"))
		return
	}
	if _, err := transaction.ExecContext(c, `UPDATE transcription_sessions SET status = $2, started_at = CASE WHEN $2 = 'live' THEN COALESCE(started_at, now()) ELSE started_at END, updated_at = now() WHERE id = $1`, id, status); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if err := transaction.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.Live.broadcast(id, "transcription.session", ginData{"status": status})
	c.JSON(http.StatusOK, gin.H{"session": mustTranscriptionSession(c, a, id)})
}

func (a *App) createTranscriptionSource(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	sessionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	if err := a.authorizeTranscriptionSession(c, sessionID, principal.UserID, organizationID); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	var request transcriptionSourceRequest
	if !decodeJSON(c, &request) {
		return
	}
	if strings.TrimSpace(request.Name) == "" {
		request.Name = "This device"
	}
	if request.Kind == "" {
		request.Kind = "browser"
	}
	name := strings.TrimSpace(request.Name)
	transaction, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer transaction.Rollback()
	if err := lockTranscriptionSourceName(c, transaction, sessionID, name); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	taken, err := transcriptionSourceNameTaken(c, transaction, sessionID, name, uuid.Nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if taken {
		writeError(c, http.StatusConflict, fmt.Errorf("a microphone with that name is already in this room"))
		return
	}
	var source models.TranscriptionSource
	err = transaction.QueryRowContext(c, `INSERT INTO transcription_sources (session_id, name, kind, device_label) VALUES ($1, $2, $3, $4) RETURNING id, session_id, name, kind, device_label, status, clock_offset_ms, connected_at, last_seen_at`, sessionID, name, request.Kind, request.DeviceLabel).Scan(&source.ID, &source.SessionID, &source.Name, &source.Kind, &source.DeviceLabel, &source.Status, &source.ClockOffsetMs, &source.ConnectedAt, &source.LastSeenAt)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if err := transaction.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"source": source})
}

func lockTranscriptionSourceName(ctx context.Context, transaction *sql.Tx, sessionID uuid.UUID, name string) error {
	key := sessionID.String() + ":" + strings.ToLower(strings.TrimSpace(name))
	var ignored any
	return transaction.QueryRowContext(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, key).Scan(&ignored)
}

func transcriptionSourceNameTaken(ctx context.Context, queryer transcriptionQueryer, sessionID uuid.UUID, name string, excludeRequestID uuid.UUID) (bool, error) {
	var taken bool
	err := queryer.QueryRowContext(ctx, `
		SELECT EXISTS (
			SELECT 1
			FROM transcription_sources
			WHERE session_id = $1
			  AND status IN ('pending', 'connected', 'paused')
			  AND lower(btrim(name)) = lower(btrim($2))
		) OR EXISTS (
			SELECT 1
			FROM transcription_join_requests AS join_request
			WHERE join_request.session_id = $1
			  AND join_request.id <> $3
			  AND lower(btrim(join_request.source_name)) = lower(btrim($2))
			  AND (
				(
					join_request.status = 'pending'
					AND join_request.expires_at > now()
				)
				OR (
					join_request.status = 'approved'
					AND EXISTS (
						SELECT 1
						FROM transcription_sources AS source
						WHERE source.id = join_request.source_id
						  AND source.status IN ('pending', 'connected', 'paused')
					)
				)
			  )
		)`, sessionID, name, excludeRequestID).Scan(&taken)
	return taken, err
}

func (a *App) rotateTranscriptionJoinCode(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	sessionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	if err := a.authorizeTranscriptionSession(c, sessionID, principal.UserID, organizationID); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	code, codeHash, err := newJoinCode()
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	expiresAt := time.Now().Add(10 * time.Minute)
	if _, err := a.DB.ExecContext(c, `UPDATE transcription_sessions SET join_code_hash = $2, join_code_expires_at = $3, updated_at = now() WHERE id = $1`, sessionID, codeHash, expiresAt); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"joinCode": code, "expiresAt": expiresAt})
}

func (a *App) listTranscriptionJoinRequests(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	sessionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	if err := a.authorizeTranscriptionSession(c, sessionID, principal.UserID, organizationID); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	rows, err := a.DB.QueryContext(c, `SELECT id, source_name, device_label, status, source_id, expires_at, created_at FROM transcription_join_requests WHERE session_id = $1 AND status IN ('pending', 'approved') ORDER BY created_at DESC`, sessionID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	result := make([]ginData, 0)
	for rows.Next() {
		var id uuid.UUID
		var sourceName, deviceLabel, status string
		var sourceID uuid.NullUUID
		var expiresAt, createdAt time.Time
		if err := rows.Scan(&id, &sourceName, &deviceLabel, &status, &sourceID, &expiresAt, &createdAt); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		result = append(result, ginData{"id": id, "sourceName": sourceName, "deviceLabel": deviceLabel, "status": status, "sourceId": nullableUUIDValue(sourceID), "expiresAt": expiresAt, "createdAt": createdAt})
	}
	c.JSON(http.StatusOK, gin.H{"requests": result})
}

func (a *App) approveTranscriptionJoinRequest(c *gin.Context) {
	a.setJoinRequestStatus(c, "approved")
}

func (a *App) denyTranscriptionJoinRequest(c *gin.Context) {
	a.setJoinRequestStatus(c, "denied")
}

func (a *App) setJoinRequestStatus(c *gin.Context, status string) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	requestID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid join request id"))
		return
	}
	var sessionID uuid.UUID
	if err := a.DB.QueryRowContext(c, `SELECT session_id FROM transcription_join_requests WHERE id = $1`, requestID).Scan(&sessionID); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("join request not found"))
		return
	}
	if err := a.authorizeTranscriptionSession(c, sessionID, principal.UserID, organizationID); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	transaction, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer transaction.Rollback()
	var sessionStatus string
	if err := transaction.QueryRowContext(c, `SELECT status FROM transcription_sessions WHERE id = $1 FOR UPDATE`, sessionID).Scan(&sessionStatus); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("transcription session not found"))
		return
	}
	if sessionStatus == "completed" || sessionStatus == "processing" {
		writeError(c, http.StatusConflict, fmt.Errorf("transcription session is no longer accepting join requests"))
		return
	}
	var currentStatus, sourceName, deviceLabel string
	var sourceID uuid.NullUUID
	var requestExpiresAt time.Time
	if err := transaction.QueryRowContext(c, `SELECT status, source_name, device_label, source_id, expires_at FROM transcription_join_requests WHERE id = $1 FOR UPDATE`, requestID).Scan(&currentStatus, &sourceName, &deviceLabel, &sourceID, &requestExpiresAt); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("join request not found"))
		return
	}
	if currentStatus != "pending" {
		c.JSON(http.StatusOK, gin.H{"status": currentStatus})
		return
	}
	if !requestExpiresAt.After(time.Now()) {
		if _, err := transaction.ExecContext(c, `UPDATE transcription_join_requests SET status = 'expired', updated_at = now() WHERE id = $1 AND status = 'pending'`, requestID); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		if err := transaction.Commit(); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		c.JSON(http.StatusGone, gin.H{"status": "expired"})
		return
	}
	if status == "approved" && !sourceID.Valid {
		if err := lockTranscriptionSourceName(c, transaction, sessionID, sourceName); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		taken, err := transcriptionSourceNameTaken(c, transaction, sessionID, sourceName, requestID)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		if taken {
			writeError(c, http.StatusConflict, fmt.Errorf("a microphone with that name is already in this room"))
			return
		}
		if err := transaction.QueryRowContext(c, `INSERT INTO transcription_sources (session_id, name, kind, device_label, status) VALUES ($1, $2, 'browser', $3, 'pending') RETURNING id`, sessionID, strings.TrimSpace(sourceName), strings.TrimSpace(deviceLabel)).Scan(&sourceID.UUID); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		sourceID.Valid = true
	}
	var updateErr error
	if sourceID.Valid {
		_, updateErr = transaction.ExecContext(c, `UPDATE transcription_join_requests SET status = $2, source_id = $3, updated_at = now() WHERE id = $1 AND status = 'pending'`, requestID, status, sourceID.UUID)
	} else {
		_, updateErr = transaction.ExecContext(c, `UPDATE transcription_join_requests SET status = $2, updated_at = now() WHERE id = $1 AND status = 'pending'`, requestID, status)
	}
	if updateErr != nil {
		writeError(c, http.StatusInternalServerError, updateErr)
		return
	}
	if err := transaction.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.Live.broadcast(sessionID, "transcription.join-request", ginData{"requestId": requestID, "status": status})
	c.JSON(http.StatusOK, gin.H{"status": status})
}

func (a *App) renameTranscriptionSpeaker(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	sessionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	speakerID, err := uuid.Parse(c.Param("speakerId"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid speaker id"))
		return
	}
	if err := a.authorizeTranscriptionAccess(c, sessionID, principal.UserID, accessEdit); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	var request struct {
		DisplayName string `json:"displayName"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	displayName := strings.TrimSpace(request.DisplayName)
	if displayName == "" {
		writeError(c, http.StatusBadRequest, fmt.Errorf("display name is required"))
		return
	}
	result, err := a.DB.ExecContext(c, `UPDATE transcription_speakers SET profile_id = CASE WHEN display_name = $3 THEN profile_id END, display_name = $3, name_source = 'manual', suggested_name = '', suggestion_confidence = 0, suggestion_evidence = '', updated_at = now() WHERE id = $1 AND session_id = $2`, speakerID, sessionID, displayName)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if affected, err := result.RowsAffected(); err != nil || affected != 1 {
		writeError(c, http.StatusNotFound, fmt.Errorf("speaker not found"))
		return
	}
	a.Live.broadcast(sessionID, "transcription.speaker", ginData{"speakerId": speakerID, "displayName": displayName})
	c.Status(http.StatusNoContent)
}

func (a *App) mergeTranscriptionSpeakers(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	sessionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	if err := a.authorizeTranscriptionAccess(c, sessionID, principal.UserID, accessEdit); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	var request transcriptionSpeakerMergeRequest
	if !decodeJSON(c, &request) {
		return
	}
	sourceID, sourceErr := uuid.Parse(request.SourceID)
	targetID, targetErr := uuid.Parse(request.TargetID)
	if sourceErr != nil || targetErr != nil || sourceID == targetID {
		writeError(c, http.StatusBadRequest, fmt.Errorf("sourceId and targetId must be different speakers"))
		return
	}
	transaction, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer transaction.Rollback()
	var exists int
	if err := transaction.QueryRowContext(c, `SELECT COUNT(*) FROM transcription_speakers WHERE session_id = $1 AND id IN ($2, $3)`, sessionID, sourceID, targetID).Scan(&exists); err != nil || exists != 2 {
		writeError(c, http.StatusNotFound, fmt.Errorf("speakers not found"))
		return
	}
	if _, err := transaction.ExecContext(c, `UPDATE transcription_speakers SET merged_into = $3, updated_at = now() WHERE session_id = $1 AND id = $2`, sessionID, sourceID, targetID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if _, err := transaction.ExecContext(c, `UPDATE transcription_segments SET speaker_id = $3, updated_at = now() WHERE session_id = $1 AND speaker_id = $2`, sessionID, sourceID, targetID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if err := transaction.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.Live.broadcast(sessionID, "transcription.speaker.merged", ginData{"sourceId": sourceID, "targetId": targetID})
	c.Status(http.StatusNoContent)
}

func (a *App) createTranscriptionJoinRequest(c *gin.Context) {
	if a.Live != nil && !a.Live.allowJoin(c.ClientIP()) {
		writeError(c, http.StatusTooManyRequests, fmt.Errorf("too many join attempts; try again later"))
		return
	}
	var request transcriptionJoinRequest
	if !decodeJSON(c, &request) {
		return
	}
	codeHash := hashToken(strings.ToUpper(strings.TrimSpace(request.Code)))
	var sessionID uuid.UUID
	var title, status string
	if err := a.DB.QueryRowContext(c, `SELECT id, title, status FROM transcription_sessions WHERE join_code_hash = $1 AND join_code_expires_at > now() AND status IN ('waiting', 'live', 'paused')`, codeHash).Scan(&sessionID, &title, &status); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("room code is invalid or expired"))
		return
	}
	if strings.TrimSpace(request.SourceName) == "" {
		request.SourceName = "Room microphone"
	}
	name := strings.TrimSpace(request.SourceName)
	pollToken, pollHash, err := auth.NewOpaqueToken()
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	requestID := uuid.New()
	expiresAt := time.Now().Add(10 * time.Minute)
	transaction, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer transaction.Rollback()
	if err := lockTranscriptionSourceName(c, transaction, sessionID, name); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	taken, err := transcriptionSourceNameTaken(c, transaction, sessionID, name, uuid.Nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if taken {
		writeError(c, http.StatusConflict, fmt.Errorf("a microphone with that name is already in this room"))
		return
	}
	if _, err := transaction.ExecContext(c, `INSERT INTO transcription_join_requests (id, session_id, request_hash, source_name, device_label, expires_at) VALUES ($1, $2, $3, $4, $5, $6)`, requestID, sessionID, pollHash, name, strings.TrimSpace(request.DeviceLabel), expiresAt); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if err := transaction.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.Live.broadcast(sessionID, "transcription.join-request", ginData{"requestId": requestID, "sourceName": name, "status": "pending"})
	c.JSON(http.StatusCreated, gin.H{"requestId": requestID, "pollToken": pollToken, "sessionTitle": title, "sessionStatus": status, "expiresAt": expiresAt})
}

func (a *App) getTranscriptionJoinRequest(c *gin.Context) {
	requestID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid join request id"))
		return
	}
	token := c.Query("token")
	if token == "" {
		writeError(c, http.StatusUnauthorized, fmt.Errorf("poll token is required"))
		return
	}
	var storedHash, status, sourceName, deviceLabel string
	var sessionID uuid.UUID
	var sourceID uuid.NullUUID
	var expiresAt time.Time
	var grantHash sql.NullString
	var encryptedGrant []byte
	transaction, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer transaction.Rollback()
	err = transaction.QueryRowContext(c, `SELECT request_hash, session_id, source_name, device_label, status, source_id, expires_at, grant_hash, grant_token_encrypted FROM transcription_join_requests WHERE id = $1 FOR UPDATE`, requestID).Scan(&storedHash, &sessionID, &sourceName, &deviceLabel, &status, &sourceID, &expiresAt, &grantHash, &encryptedGrant)
	if err != nil || storedHash != hashToken(token) || expiresAt.Before(time.Now()) {
		writeError(c, http.StatusUnauthorized, fmt.Errorf("invalid or expired poll token"))
		return
	}
	result := ginData{"requestId": requestID, "sessionId": sessionID, "sourceName": sourceName, "deviceLabel": deviceLabel, "status": status, "sourceId": nullableUUIDValue(sourceID), "expiresAt": expiresAt}
	if status == "approved" && sourceID.Valid {
		var sessionStatus string
		if err := transaction.QueryRowContext(c, `SELECT status FROM transcription_sessions WHERE id = $1`, sessionID).Scan(&sessionStatus); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		if sessionStatus == "completed" || sessionStatus == "processing" {
			status = "expired"
			result["status"] = status
			_, _ = transaction.ExecContext(c, `UPDATE transcription_join_requests SET status = 'expired', grant_hash = NULL, grant_token_encrypted = NULL, updated_at = now() WHERE id = $1`, requestID)
		} else {
			var grant string
			if len(encryptedGrant) > 0 {
				grant, err = a.Secrets.Decrypt(encryptedGrant)
				if err != nil {
					writeError(c, http.StatusInternalServerError, fmt.Errorf("could not recover capture grant"))
					return
				}
			} else {
				grant, grantHashValue, tokenErr := auth.NewOpaqueToken()
				if tokenErr != nil {
					writeError(c, http.StatusInternalServerError, tokenErr)
					return
				}
				encryptedGrant, err = a.Secrets.Encrypt(grant)
				if err != nil {
					writeError(c, http.StatusInternalServerError, err)
					return
				}
				if _, err := transaction.ExecContext(c, `UPDATE transcription_join_requests SET grant_hash = $2, grant_token_encrypted = $3, updated_at = now() WHERE id = $1 AND status = 'approved'`, requestID, grantHashValue, encryptedGrant); err != nil {
					writeError(c, http.StatusInternalServerError, err)
					return
				}
			}
			result["captureGrant"] = grant
		}
	}
	if err := transaction.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

func (a *App) createCaptureStreamTicket(c *gin.Context) {
	grant := strings.TrimPrefix(c.GetHeader("Authorization"), "Bearer ")
	if grant == "" {
		writeError(c, http.StatusUnauthorized, fmt.Errorf("capture grant is required"))
		return
	}
	grantHash := hashToken(grant)
	transaction, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer transaction.Rollback()
	var requestID, sessionID, sourceID, userID, organizationID uuid.UUID
	var expiresAt time.Time
	err = transaction.QueryRowContext(c, `SELECT jr.id, jr.session_id, jr.source_id, s.user_id, s.organization_id, jr.expires_at FROM transcription_join_requests jr JOIN transcription_sessions s ON s.id = jr.session_id WHERE jr.grant_hash = $1 AND jr.status = 'approved' AND s.status IN ('waiting', 'live', 'paused') AND jr.expires_at > now() FOR UPDATE`, grantHash).Scan(&requestID, &sessionID, &sourceID, &userID, &organizationID, &expiresAt)
	if err != nil {
		writeError(c, http.StatusUnauthorized, fmt.Errorf("invalid or expired capture grant"))
		return
	}
	value, hash, err := auth.NewOpaqueToken()
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	ticketExpires := time.Now().Add(2 * time.Minute)
	if _, err := transaction.ExecContext(c, `UPDATE transcription_join_requests SET grant_hash = NULL, grant_token_encrypted = NULL, updated_at = now() WHERE id = $1`, requestID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if _, err := transaction.ExecContext(c, `INSERT INTO stream_tickets (token_hash, user_id, organization_id, kind, session_id, source_id, expires_at) VALUES ($1, $2, $3, 'transcription-capture', $4, $5, $6)`, hash, userID, organizationID, sessionID, sourceID, ticketExpires); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if err := transaction.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"ticket": value, "expiresAt": ticketExpires, "kind": "transcription-capture"})
}

func (a *App) transcriptionSSE(c *gin.Context) {
	if resume := c.Query("resume"); resume != "" {
		connection := a.lookupHTTPStreamResume(resume)
		if connection == nil {
			writeError(c, http.StatusUnauthorized, fmt.Errorf("invalid stream resume token"))
			return
		}
		serveSSE(c, connection)
		return
	}
	info, err := a.consumeTranscriptionTicket(c, c.Query("ticket"))
	if err != nil {
		writeError(c, http.StatusUnauthorized, err)
		return
	}
	connection := newHTTPStreamConnection(info.UserID, info.OrganizationID)
	a.registerHTTPStream(connection)
	streamContext := c.Copy()
	streamContext.Request = c.Request.WithContext(connection.ctx)
	go func() {
		defer a.unregisterHTTPStream(connection)
		a.runRoomTranscriptionSocket(streamContext, connection, info)
	}()
	serveSSE(c, connection)
}

func (a *App) runRoomTranscriptionSocket(ctx *gin.Context, connection realtimeConnection, info transcriptionTicketInfo) {
	client := &transcriptionClient{connection: connection, role: info.Kind, sourceID: info.SourceID}
	a.Live.register(info.SessionID, client)
	defer a.Live.unregister(info.SessionID, client)
	if info.Kind == "transcription-viewer" || info.Kind == "transcription" {
		snapshot, err := a.transcriptionSnapshot(ctx, info.SessionID)
		if err == nil {
			err = a.addViewerAccess(ctx, snapshot, info.SessionID, info.UserID)
		}
		if err != nil {
			_ = a.Live.send(client, "error", ginData{"message": err.Error()})
			return
		}
		if err := a.Live.send(client, "transcription.snapshot", snapshot); err != nil {
			return
		}
		const (
			viewerPongWait   = 60 * time.Second
			viewerPingPeriod = 30 * time.Second
			viewerWriteWait  = 10 * time.Second
		)
		connection.SetReadLimit(4 * 1024)
		_ = connection.SetReadDeadline(time.Now().Add(viewerPongWait))
		connection.SetPongHandler(func(string) error {
			return connection.SetReadDeadline(time.Now().Add(viewerPongWait))
		})
		pingTicker := time.NewTicker(viewerPingPeriod)
		defer pingTicker.Stop()
		viewerDone := make(chan struct{})
		defer close(viewerDone)
		requestDone := ctx.Request.Context().Done()
		type viewerMessage struct {
			messageType int
			payload     []byte
			err         error
		}
		messages := make(chan viewerMessage, 1)
		go func() {
			for {
				messageType, payload, err := connection.ReadMessage()
				select {
				case messages <- viewerMessage{messageType: messageType, payload: payload, err: err}:
				case <-viewerDone:
					return
				case <-requestDone:
					return
				}
				if err != nil {
					return
				}
			}
		}()
		for {
			select {
			case <-requestDone:
				return
			case message := <-messages:
				if message.err != nil {
					return
				}
				if message.messageType == streamTextMessage {
					var event struct {
						Type string `json:"type"`
					}
					if json.Unmarshal(message.payload, &event) == nil && event.Type == "ping" {
						if err := a.Live.send(client, "pong", ginData{"serverTime": time.Now().UnixMilli()}); err != nil {
							return
						}
					}
				}
			case <-pingTicker.C:
				client.writeMu.Lock()
				_ = connection.SetWriteDeadline(time.Now().Add(viewerWriteWait))
				err := connection.WriteControl(0, nil, time.Now().Add(viewerWriteWait))
				_ = connection.SetWriteDeadline(time.Time{})
				client.writeMu.Unlock()
				if err != nil {
					return
				}
			}
		}
	}
	if info.Kind == "transcription-capture" {
		// Capture clients are untrusted, including bearer-authenticated meeting
		// bridges. Bound a single binary message before reading it into memory.
		connection.SetReadLimit(2 * 1024 * 1024)
		snapshot, err := a.transcriptionSnapshot(ctx, info.SessionID)
		if err != nil {
			_ = a.Live.send(client, "error", ginData{"message": err.Error()})
			return
		}
		_ = a.Live.send(client, "transcription.snapshot", snapshot)
	}

	var sessionEndpoint uuid.UUID
	var sessionTranscriptionModel string
	var language, sessionStatus string
	if err := a.DB.QueryRowContext(ctx, `SELECT transcription_endpoint_id, COALESCE(transcription_model, ''), language, status FROM transcription_sessions WHERE id = $1`, info.SessionID).Scan(&sessionEndpoint, &sessionTranscriptionModel, &language, &sessionStatus); err != nil {
		_ = a.Live.send(client, "error", ginData{"message": "transcription session is not configured"})
		return
	}
	if sessionStatus == "completed" || sessionStatus == "processing" {
		_ = a.Live.send(client, "error", ginData{"message": "transcription session is no longer live"})
		return
	}
	endpoint, err := a.providerEndpoint(ctx, sessionEndpoint)
	if err != nil {
		_ = a.Live.send(client, "error", ginData{"message": "transcription endpoint could not be loaded: " + err.Error()})
		return
	}
	endpoint.TranscriptionModel = firstNonEmptyString(sessionTranscriptionModel, endpoint.TranscriptionModel)
	mode := transcriptionMode(endpoint)
	if mode == "" {
		_ = a.Live.send(client, "error", ginData{"message": fmt.Sprintf("provider %s does not support a compatible transcription transport", endpoint.ProviderType)})
		return
	}
	var stream provider.TranscriptionStream
	if mode == "chunked" {
		stream, err = provider.OpenChunked(ctx, endpoint, endpoint.TranscriptionModel, language, provider.ChunkedOptions{
			Window:         time.Duration(a.Config.Transcription.StreamingChunkMs) * time.Millisecond,
			Overlap:        time.Duration(a.Config.Transcription.StreamingOverlapMs) * time.Millisecond,
			PromptMaxChars: a.Config.Transcription.StreamingPromptChars,
		})
	} else {
		stream, err = provider.OpenRealtime(ctx, endpoint, endpoint.TranscriptionModel, language)
	}
	if err != nil {
		_ = a.Live.send(client, "error", ginData{"message": "transcription provider connection failed: " + err.Error()})
		return
	}
	a.Live.markSource(info.SessionID, info.SourceID, "connected")
	started := time.Now()
	var latestCaptureOffset atomic.Int64
	_ = a.Live.send(client, "transcription.ready", ginData{"sessionId": info.SessionID, "sourceId": info.SourceID, "provider": endpoint.ProviderType, "model": endpoint.TranscriptionModel, "mode": mode})
	recorder := a.Live.newCaptureRecorder(ctx, info.SessionID, info.SourceID)
	defer recorder.close()
	providerDone := make(chan struct{})
	voiceActive := false
	forwardSilence := false
	if forwarder, ok := stream.(provider.SilenceForwarder); ok {
		forwardSilence = forwarder.ForwardSilence()
	}
	lastVoiceAt := time.Time{}
	const voiceHangover = 650 * time.Millisecond
	lastStatusCheck := time.Now()
	go func() {
		defer close(providerDone)
		for event := range stream.Events() {
			if event.Err != nil {
				a.Live.broadcast(info.SessionID, "error", ginData{"sourceId": info.SourceID, "message": event.Err.Error()})
				_ = connection.Close()
				return
			}
			rawText := firstNonEmptyString(event.RawText, event.Text)
			event.Text = provider.SanitizeTranscriptRepetition(provider.CleanTranscriptText(event.Text))
			if event.Text == "" {
				continue
			}
			if isTranscriptionProtocolPayload(event.Text) {
				continue
			}
			if event.Kind == "partial" {
				a.Live.broadcast(info.SessionID, "transcription.partial", ginData{"sourceId": info.SourceID, "text": event.Text})
				continue
			}
			if event.Kind == "final" {
				offset := latestCaptureOffset.Load()
				if offset <= 0 {
					offset = time.Since(started).Milliseconds()
				}
				startOffset := maxInt64(0, offset-3000)
				endOffset := offset
				if event.EndOffsetMs > 0 {
					startOffset = maxInt64(0, event.StartOffsetMs)
					endOffset = event.EndOffsetMs
				}
				segment, persistErr := a.persistTranscriptionSegmentWithRaw(ctx, info.SessionID, info.SourceID, strings.TrimSpace(event.Text), rawText, startOffset, endOffset)
				if persistErr != nil {
					a.Live.broadcast(info.SessionID, "error", ginData{"sourceId": info.SourceID, "message": "could not persist transcript: " + persistErr.Error()})
					continue
				}
				a.Live.broadcast(info.SessionID, "transcription.final", ginData{"sourceId": info.SourceID, "segment": segment})
			}
		}
	}()
	defer func() {
		stream.Close()
		<-providerDone
		a.Live.markSource(info.SessionID, info.SourceID, "disconnected")
		a.Live.flushPCM(info.SessionID, info.SourceID)
		a.Live.clearPCM(info.SourceID)
	}()

	for {
		messageType, payload, err := connection.ReadMessage()
		if err != nil {
			return
		}
		if messageType == streamTextMessage {
			var event struct {
				Type  string  `json:"type"`
				Level float64 `json:"level"`
			}
			if json.Unmarshal(payload, &event) != nil {
				continue
			}
			switch event.Type {
			case "source.level":
				a.Live.updateSourceLevel(info.SessionID, info.SourceID, event.Level)
			case "source.pause":
				if committer, ok := stream.(provider.TurnCommitter); ok {
					if err := committer.CommitTurn(); err != nil {
						a.Live.broadcast(info.SessionID, "error", ginData{"sourceId": info.SourceID, "message": "transcription turn finalization failed: " + err.Error()})
						return
					}
				}
				a.Live.markSource(info.SessionID, info.SourceID, "paused")
			case "source.resume":
				a.Live.markSource(info.SessionID, info.SourceID, "connected")
			case "transcription.stop":
				if err := stream.Commit(); err != nil {
					a.Live.broadcast(info.SessionID, "error", ginData{"sourceId": info.SourceID, "message": "transcription finalization failed: " + err.Error()})
				}
				return
			case "ping":
				_ = a.Live.send(client, "pong", ginData{"serverTime": time.Now().UnixMilli()})
			}
			continue
		}
		if messageType != streamBinaryMessage {
			continue
		}
		if time.Since(lastStatusCheck) >= time.Second {
			if err := a.DB.QueryRowContext(ctx, `SELECT status FROM transcription_sessions WHERE id = $1`, info.SessionID).Scan(&sessionStatus); err != nil {
				return
			}
			lastStatusCheck = time.Now()
			if sessionStatus == "completed" || sessionStatus == "processing" {
				return
			}
		}
		if sessionStatus == "paused" {
			if recorder != nil {
				frame := parseAudioFrame(payload)
				recorder.silence(len(frame.PCM)/2*16000/max(1, frame.SampleRate)*2, frame.CaptureTimestamp)
			}
			continue
		}
		frame := parseAudioFrame(payload)
		pcm := frame.PCM
		if len(pcm) == 0 {
			continue
		}
		pcm16 := provider.ResamplePCM16(pcm, frame.SampleRate, 16000)
		recorder.write(pcm16, frame.CaptureTimestamp)
		hasSpeech := provider.PCM16HasSpeech(pcm16)
		if hasSpeech {
			voiceActive = true
			lastVoiceAt = time.Now()
		} else if !forwardSilence && (!voiceActive || time.Since(lastVoiceAt) > voiceHangover) {
			if voiceActive {
				voiceActive = false
				if committer, ok := stream.(provider.TurnCommitter); ok {
					if err := committer.CommitTurn(); err != nil {
						a.Live.broadcast(info.SessionID, "error", ginData{"sourceId": info.SourceID, "message": "transcription turn finalization failed: " + err.Error()})
						return
					}
				}
			}
			// The provider's offsets must keep counting through the pause, or the
			// transcript drifts away from the recording.
			if skipper, ok := stream.(provider.SilenceSkipper); ok {
				skipper.SkipSilence(pcm16)
			}
			continue
		}
		if err := stream.SendPCM(ctx, pcm, frame.SampleRate); err != nil {
			a.Live.broadcast(info.SessionID, "error", ginData{"sourceId": info.SourceID, "message": fmt.Sprintf("transcription audio transport failed (%s): %v", mode, err)})
			return
		}
		if frame.CaptureTimestamp > 0 {
			latestCaptureOffset.Store(a.Live.captureOffset(info.SessionID, info.SourceID, frame.CaptureTimestamp))
		}
		a.Live.appendPCM(info.SessionID, info.SourceID, pcm16)
	}
}

func (a *App) processDiarizationWindow(sessionID, sourceID uuid.UUID, startOffset int64, pcm []byte) {
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	var endpointID uuid.NullUUID
	var language string
	if err := a.DB.QueryRowContext(ctx, `SELECT diarization_endpoint_id, language FROM transcription_sessions WHERE id = $1`, sessionID).Scan(&endpointID, &language); err != nil || !endpointID.Valid {
		return
	}
	endpoint, err := a.providerEndpoint(ctx, endpointID.UUID)
	if err != nil || !endpointSupports(endpoint, "diarization") {
		return
	}
	var postProcess bool
	_ = a.DB.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM transcription_live_processing WHERE session_id = $1)`, sessionID).Scan(&postProcess)
	if postProcess {
		return
	}
	segments, err := provider.Diarize(ctx, endpoint, pcm, language)
	if err != nil {
		a.Live.broadcast(sessionID, "transcription.diarization-error", ginData{"message": err.Error()})
		return
	}
	for _, item := range segments {
		if strings.TrimSpace(item.Text) == "" || strings.TrimSpace(item.Speaker) == "" {
			continue
		}
		speakerID, err := a.ensureTranscriptionSpeaker(ctx, sessionID, item.Speaker)
		if err != nil {
			continue
		}
		start := startOffset + int64(item.Start*1000)
		end := startOffset + int64(item.End*1000)
		var segmentID uuid.UUID
		err = a.DB.QueryRowContext(ctx, `SELECT id FROM transcription_segments WHERE session_id = $1 AND source_id = $2 AND start_offset_ms <= $4 AND end_offset_ms >= $3 ORDER BY ABS(start_offset_ms - $3) LIMIT 1`, sessionID, sourceID, start, end).Scan(&segmentID)
		if err == nil {
			_, _ = a.DB.ExecContext(ctx, `UPDATE transcription_segments SET speaker_id = $2, updated_at = now() WHERE id = $1`, segmentID, speakerID)
			a.Live.broadcast(sessionID, "transcription.segment.updated", ginData{"segmentId": segmentID, "speakerId": speakerID})
			continue
		}
		segment, err := a.persistTranscriptionSegmentWithSpeaker(ctx, sessionID, sourceID, speakerID, strings.TrimSpace(item.Text), start, end)
		if err == nil {
			a.Live.broadcast(sessionID, "transcription.final", ginData{"sourceId": sourceID, "segment": segment, "fromDiarization": true})
		}
	}
}

func (a *App) persistTranscriptionSegment(ctx context.Context, sessionID, sourceID uuid.UUID, text string, start, end int64) (models.TranscriptionSegment, error) {
	return a.persistTranscriptionSegmentWithRaw(ctx, sessionID, sourceID, text, text, start, end)
}

func (a *App) persistTranscriptionSegmentWithSpeaker(ctx context.Context, sessionID, sourceID, speakerID uuid.UUID, text string, start, end int64) (models.TranscriptionSegment, error) {
	return a.persistTranscriptionSegmentWithRawAndSpeaker(ctx, sessionID, sourceID, speakerID, text, text, start, end)
}

func (a *App) persistTranscriptionSegmentWithRaw(ctx context.Context, sessionID, sourceID uuid.UUID, text, rawText string, start, end int64) (models.TranscriptionSegment, error) {
	return a.persistTranscriptionSegmentWithRawAndSpeaker(ctx, sessionID, sourceID, uuid.Nil, text, rawText, start, end)
}

func (a *App) persistTranscriptionSegmentWithRawAndSpeaker(ctx context.Context, sessionID, sourceID, speakerID uuid.UUID, text, rawText string, start, end int64) (models.TranscriptionSegment, error) {
	text = strings.TrimSpace(text)
	if text == "" {
		return models.TranscriptionSegment{}, fmt.Errorf("transcript segment is empty")
	}
	rawText = strings.TrimSpace(rawText)
	if rawText == "" {
		rawText = text
	}
	if existing, merged, err := a.mergeTranscriptionSegment(ctx, sessionID, sourceID, speakerID, text, start, end); err != nil {
		return models.TranscriptionSegment{}, err
	} else if merged {
		return existing, nil
	}
	var segment models.TranscriptionSegment
	var sourceValue, speakerValue uuid.NullUUID
	if sourceID != uuid.Nil {
		sourceValue.Valid = true
		sourceValue.UUID = sourceID
	}
	if speakerID != uuid.Nil {
		speakerValue.Valid = true
		speakerValue.UUID = speakerID
	}
	heardBy := []uuid.UUID{}
	if sourceID != uuid.Nil {
		heardBy = append(heardBy, sourceID)
	}
	heardJSON, _ := json.Marshal(heardBy)
	var heard []byte
	var rawTextValue sql.NullString
	var polishedText sql.NullString
	err := a.DB.QueryRowContext(ctx, `INSERT INTO transcription_segments (session_id, source_id, speaker_id, text, raw_text, start_offset_ms, end_offset_ms, canonical, heard_by_source_ids) VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, $8) RETURNING id, session_id, source_id, speaker_id, text, raw_text, polished_text, start_offset_ms, end_offset_ms, confidence, signal_quality, canonical, heard_by_source_ids, created_at, updated_at`, sessionID, nullableUUIDValue(sourceValue), nullableUUIDValue(speakerValue), text, rawText, start, end, heardJSON).Scan(&segment.ID, &segment.SessionID, &sourceValue, &speakerValue, &segment.Text, &rawTextValue, &polishedText, &segment.StartOffsetMs, &segment.EndOffsetMs, &segment.Confidence, &segment.SignalQuality, &segment.Canonical, &heard, &segment.CreatedAt, &segment.UpdatedAt)
	if err != nil {
		return segment, err
	}
	segment.HeardBySourceIDs, err = decodeTranscriptionSourceIDs(heard)
	if err != nil {
		return segment, err
	}
	if sourceValue.Valid {
		segment.SourceID = &sourceValue.UUID
	}
	if speakerValue.Valid {
		segment.SpeakerID = &speakerValue.UUID
	}
	segment.RawText = rawTextValue.String
	if segment.RawText == "" {
		segment.RawText = segment.Text
	}
	if polishedText.Valid {
		segment.PolishedText = &polishedText.String
	}
	_, _ = a.DB.ExecContext(ctx, `UPDATE transcription_sessions SET status = CASE WHEN status = 'waiting' THEN 'live' ELSE status END, started_at = COALESCE(started_at, now()), updated_at = now() WHERE id = $1`, sessionID)
	return segment, nil
}

func (a *App) mergeTranscriptionSegment(ctx context.Context, sessionID, sourceID, speakerID uuid.UUID, text string, start, end int64) (models.TranscriptionSegment, bool, error) {
	rows, err := a.DB.QueryContext(ctx, `SELECT id, session_id, source_id, speaker_id, text, raw_text, polished_text, edited_text, start_offset_ms, end_offset_ms, confidence, signal_quality, canonical, heard_by_source_ids, created_at, updated_at FROM transcription_segments WHERE session_id = $1 AND canonical = TRUE AND start_offset_ms <= $2 AND end_offset_ms >= $3 ORDER BY ABS(start_offset_ms - $4) LIMIT 24`, sessionID, end+1500, start-1500, start)
	if err != nil {
		return models.TranscriptionSegment{}, false, err
	}
	defer rows.Close()
	for rows.Next() {
		var item models.TranscriptionSegment
		var sourceValue, speakerValue uuid.NullUUID
		var rawText, polishedText, editedText sql.NullString
		var heard []byte
		if err := rows.Scan(&item.ID, &item.SessionID, &sourceValue, &speakerValue, &item.Text, &rawText, &polishedText, &editedText, &item.StartOffsetMs, &item.EndOffsetMs, &item.Confidence, &item.SignalQuality, &item.Canonical, &heard, &item.CreatedAt, &item.UpdatedAt); err != nil {
			return models.TranscriptionSegment{}, false, err
		}
		item.RawText = rawText.String
		if item.RawText == "" {
			item.RawText = item.Text
		}
		if polishedText.Valid {
			item.PolishedText = &polishedText.String
		}
		if editedText.Valid {
			item.EditedText = &editedText.String
		}
		if !transcriptionTextsMatch(item.Text, text) {
			continue
		}
		if isTranscriptionProtocolPayload(item.Text) {
			continue
		}
		if sourceValue.Valid {
			item.SourceID = &sourceValue.UUID
		}
		if speakerValue.Valid {
			item.SpeakerID = &speakerValue.UUID
		}
		item.HeardBySourceIDs, err = decodeTranscriptionSourceIDs(heard)
		if err != nil {
			return models.TranscriptionSegment{}, false, err
		}
		if item.SourceID != nil && !containsUUID(item.HeardBySourceIDs, *item.SourceID) {
			item.HeardBySourceIDs = append(item.HeardBySourceIDs, *item.SourceID)
		}
		if sourceID != uuid.Nil && !containsUUID(item.HeardBySourceIDs, sourceID) {
			item.HeardBySourceIDs = append(item.HeardBySourceIDs, sourceID)
		}
		if speakerID != uuid.Nil && item.SpeakerID == nil {
			item.SpeakerID = &speakerID
		}
		heardJSON, _ := json.Marshal(item.HeardBySourceIDs)
		if _, err := a.DB.ExecContext(ctx, `UPDATE transcription_segments SET speaker_id = COALESCE(speaker_id, $2), heard_by_source_ids = $3, updated_at = now() WHERE id = $1`, item.ID, nullableUUID(item.SpeakerID), heardJSON); err != nil {
			return models.TranscriptionSegment{}, false, err
		}
		item.UpdatedAt = time.Now().UTC()
		return item, true, nil
	}
	return models.TranscriptionSegment{}, false, rows.Err()
}

func nullableUUID(value *uuid.UUID) any {
	if value == nil || *value == uuid.Nil {
		return nil
	}
	return *value
}

func containsUUID(values []uuid.UUID, target uuid.UUID) bool {
	for _, value := range values {
		if value == target {
			return true
		}
	}
	return false
}

func decodeTranscriptionSourceIDs(raw []byte) ([]uuid.UUID, error) {
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" || trimmed == "null" {
		return []uuid.UUID{}, nil
	}
	var values []uuid.UUID
	if err := json.Unmarshal(raw, &values); err != nil {
		return nil, fmt.Errorf("decode heard_by_source_ids: %w", err)
	}
	if values == nil {
		values = []uuid.UUID{}
	}
	return values, nil
}

func isTranscriptionProtocolPayload(value string) bool {
	normalized := strings.ToLower(strings.TrimSpace(value))
	return strings.Contains(normalized, "transcription.chunk") && strings.Contains(normalized, "choices") && strings.Contains(normalized, "delta")
}

func transcriptionTextsMatch(left, right string) bool {
	leftNormalized := normalizeTranscriptText(left)
	rightNormalized := normalizeTranscriptText(right)
	if leftNormalized == "" || rightNormalized == "" {
		return false
	}
	if leftNormalized == rightNormalized {
		return true
	}
	leftTokens := strings.Fields(leftNormalized)
	rightTokens := strings.Fields(rightNormalized)
	if len(leftTokens) < 2 || len(rightTokens) < 2 {
		return false
	}
	leftSet := make(map[string]struct{}, len(leftTokens))
	rightSet := make(map[string]struct{}, len(rightTokens))
	for _, token := range leftTokens {
		leftSet[token] = struct{}{}
	}
	for _, token := range rightTokens {
		rightSet[token] = struct{}{}
	}
	intersection := 0
	for token := range leftSet {
		if _, ok := rightSet[token]; ok {
			intersection++
		}
	}
	union := len(leftSet) + len(rightSet) - intersection
	return union > 0 && float64(intersection)/float64(union) >= 0.82
}

func normalizeTranscriptText(value string) string {
	var builder strings.Builder
	previousSpace := false
	for _, char := range strings.ToLower(value) {
		if unicode.IsLetter(char) || unicode.IsNumber(char) {
			builder.WriteRune(char)
			previousSpace = false
			continue
		}
		if !previousSpace {
			builder.WriteByte(' ')
			previousSpace = true
		}
	}
	return strings.TrimSpace(builder.String())
}

func (a *App) ensureTranscriptionSpeaker(ctx context.Context, sessionID uuid.UUID, label string) (uuid.UUID, error) {
	var id uuid.UUID
	err := a.DB.QueryRowContext(ctx, `INSERT INTO transcription_speakers (session_id, label, color) VALUES ($1, $2, $3) ON CONFLICT (session_id, label) DO UPDATE SET label = EXCLUDED.label RETURNING id`, sessionID, label, speakerColor(label)).Scan(&id)
	return id, err
}

func (a *App) transcriptionSnapshot(ctx context.Context, sessionID uuid.UUID) (gin.H, error) {
	session, err := loadTranscriptionSession(ctx, a.DB, sessionID)
	if err != nil {
		return nil, err
	}
	sources, err := loadTranscriptionSources(ctx, a.DB, sessionID)
	if err != nil {
		return nil, err
	}
	speakers, err := loadTranscriptionSpeakers(ctx, a.DB, sessionID)
	if err != nil {
		return nil, err
	}
	segments, err := loadTranscriptionSegments(ctx, a.DB, sessionID)
	if err != nil {
		return nil, err
	}
	recordings, err := loadTranscriptionRecordings(ctx, a.DB, sessionID)
	if err != nil {
		return nil, err
	}
	annotations, err := loadTranscriptionAnnotations(ctx, a.DB, sessionID)
	if err != nil {
		return nil, err
	}
	insights, err := loadTranscriptionInsights(ctx, a.DB, sessionID)
	if err != nil {
		return nil, err
	}
	videoUpload, err := loadLatestVideoUpload(ctx, a.DB, sessionID)
	if err != nil {
		return nil, err
	}
	if err := attachVideoWorkerStatus(ctx, a.DB, videoUpload, a.Config); err != nil {
		return nil, err
	}
	a.attachVideoPlaybackURL(ctx, videoUpload)
	processing, err := loadLiveProcessing(ctx, a.DB, sessionID)
	if err != nil {
		return nil, err
	}
	topicSpeakers, err := loadTopicSpeakerState(ctx, a.DB, sessionID)
	if err != nil {
		return nil, err
	}
	topicNotSelected, err := topicCopyNotSelected(ctx, a.DB, sessionID)
	if err != nil {
		return nil, err
	}
	if (session.Status == "completed" || len(recordings) > 0) && !topicNotSelected {
		for _, source := range sources {
			if source.Kind != "stream" {
				continue
			}
			tracks, err := loadStreamTracks(ctx, a.DB, sessionID)
			if err != nil {
				return nil, err
			}
			if len(tracks) > 0 {
				kept := recordings[:0]
				for _, r := range recordings {
					if r.MimeType != "audio/wav" || tracks[r.SourceID] == nil {
						kept = append(kept, r)
					}
				}
				recordings = kept
				for _, track := range tracks {
					recordings = append(recordings, track.recording)
				}
			}
			break
		}
	}
	// Still images of a TV livestream: speaker names can be read from them.
	liveFrames := false
	if videoUpload == nil {
		if liveFrames, err = sessionHasLiveFrames(ctx, a.DB, sessionID); err != nil {
			return nil, err
		}
	}
	captionOptions, err := loadSessionCaptionOptions(ctx, a.DB, sessionID)
	if err != nil {
		return nil, err
	}
	return gin.H{"liveProcessing": processing, "topicSpeakers": topicSpeakers, "topicNotSelected": topicNotSelected, "session": session, "sources": sources, "speakers": speakers, "segments": segments, "recordings": recordings, "annotations": annotations, "insights": insights, "videoUpload": videoUpload, "liveFrames": liveFrames, "captionOptions": captionOptions}, nil
}

func (a *App) listTranscriptionRecordings(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	sessionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	if err := a.authorizeTranscriptionAccess(c, sessionID, principal.UserID, accessView); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	recordings, err := loadTranscriptionRecordings(c, a.DB, sessionID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"recordings": recordings})
}

func (a *App) startTranscriptionRecording(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	recordingRequest := transcriptionRecordingRequest{}
	if !decodeJSON(c, &recordingRequest) {
		return
	}
	sessionID, err := uuid.Parse(recordingRequest.SessionID)
	sourceID, sourceErr := uuid.Parse(recordingRequest.SourceID)
	if err != nil || sourceErr != nil || a.authorizeTranscriptionSource(c, sessionID, sourceID, principal.UserID, organizationID) != nil {
		writeError(c, http.StatusForbidden, fmt.Errorf("session or source is not accessible"))
		return
	}
	recording, err := a.Live.startRecording(c, sessionID, sourceID, recordingRequest.MimeType)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"recording": recording})
}

func (a *App) appendTranscriptionRecordingPart(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	recordingID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid recording id"))
		return
	}
	part, err := strconv.Atoi(c.Param("part"))
	if err != nil || part < 0 {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid recording part"))
		return
	}
	var sessionID uuid.UUID
	if err := a.DB.QueryRowContext(c, `SELECT session_id FROM transcription_recordings WHERE id = $1`, recordingID).Scan(&sessionID); err != nil || a.authorizeTranscriptionSession(c, sessionID, principal.UserID, organizationID) != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("recording not found"))
		return
	}
	const maxRecordingPartBytes = 16 * 1024 * 1024
	payload, err := io.ReadAll(io.LimitReader(c.Request.Body, maxRecordingPartBytes+1))
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	if len(payload) > maxRecordingPartBytes {
		writeError(c, http.StatusRequestEntityTooLarge, fmt.Errorf("recording parts are limited to 16 MB"))
		return
	}
	if err := a.Live.appendRecording(c, recordingID, part, payload); err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (a *App) completeTranscriptionRecording(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	recordingID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid recording id"))
		return
	}
	var sessionID uuid.UUID
	if err := a.DB.QueryRowContext(c, `SELECT session_id FROM transcription_recordings WHERE id = $1`, recordingID).Scan(&sessionID); err != nil || a.authorizeTranscriptionSession(c, sessionID, principal.UserID, organizationID) != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("recording not found"))
		return
	}
	if err := a.Live.completeRecording(c, recordingID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (a *App) deleteTranscriptionRecording(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	recordingID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid recording id"))
		return
	}
	var sessionID uuid.UUID
	if err := a.DB.QueryRowContext(c, `SELECT session_id FROM transcription_recordings WHERE id = $1`, recordingID).Scan(&sessionID); err != nil || a.authorizeTranscriptionSession(c, sessionID, principal.UserID, organizationID) != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("recording not found"))
		return
	}
	if err := a.Live.deleteRecording(c, recordingID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (a *App) streamTranscriptionRecording(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	recordingID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid recording id"))
		return
	}
	var sessionID uuid.UUID
	if err := a.DB.QueryRowContext(c, `SELECT session_id FROM transcription_recordings WHERE id = $1`, recordingID).Scan(&sessionID); err != nil || a.authorizeTranscriptionAccess(c, sessionID, principal.UserID, accessView) != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("recording not found"))
		return
	}
	reader, mimeType, err := a.Live.recordingReader(c, recordingID)
	if err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	defer reader.Close()
	c.Header("Content-Type", mimeType)
	c.Header("Cache-Control", "private, no-store")
	_, _ = io.Copy(c.Writer, reader)
}

func (a *App) consumeTranscriptionTicket(ctx context.Context, value string) (transcriptionTicketInfo, error) {
	if value == "" {
		return transcriptionTicketInfo{}, fmt.Errorf("stream ticket is required")
	}
	hash := hashToken(value)
	transaction, err := a.DB.BeginTx(ctx, nil)
	if err != nil {
		return transcriptionTicketInfo{}, err
	}
	defer transaction.Rollback()
	var info transcriptionTicketInfo
	var ticketUser uuid.UUID
	err = transaction.QueryRowContext(ctx, `SELECT user_id, organization_id, COALESCE(session_id, '00000000-0000-0000-0000-000000000000'::uuid), COALESCE(source_id, '00000000-0000-0000-0000-000000000000'::uuid), kind FROM stream_tickets WHERE token_hash = $1 AND kind IN ('transcription', 'transcription-viewer', 'transcription-capture') AND expires_at > now() AND used_at IS NULL FOR UPDATE`, hash).Scan(&ticketUser, &info.OrganizationID, &info.SessionID, &info.SourceID, &info.Kind)
	if err != nil {
		return transcriptionTicketInfo{}, fmt.Errorf("invalid or expired stream ticket")
	}
	info.UserID = ticketUser
	if _, err := transaction.ExecContext(ctx, `UPDATE stream_tickets SET used_at = now() WHERE token_hash = $1`, hash); err != nil {
		return transcriptionTicketInfo{}, err
	}
	if err := transaction.Commit(); err != nil {
		return transcriptionTicketInfo{}, err
	}
	return info, nil
}

func (a *App) authorizeTranscriptionSession(ctx context.Context, sessionID, userID, organizationID uuid.UUID) error {
	var exists bool
	if err := a.DB.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM transcription_sessions WHERE id = $1 AND user_id = $2 AND organization_id = $3)`, sessionID, userID, organizationID).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return fmt.Errorf("transcription session not found")
	}
	return nil
}

func (a *App) authorizeTranscriptionSource(ctx context.Context, sessionID, sourceID, userID, organizationID uuid.UUID) error {
	if err := a.authorizeTranscriptionSession(ctx, sessionID, userID, organizationID); err != nil {
		return err
	}
	var exists bool
	if err := a.DB.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM transcription_sources WHERE id = $1 AND session_id = $2)`, sourceID, sessionID).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return fmt.Errorf("transcription source not found")
	}
	return nil
}

func (a *App) resolveTranscriptionEndpoint(ctx context.Context, userID, organizationID uuid.UUID, rawID, capability string) (uuid.UUID, error) {
	if rawID != "" {
		id, err := uuid.Parse(rawID)
		if err != nil {
			return uuid.Nil, fmt.Errorf("invalid endpoint id")
		}
		endpoint, err := a.getEndpoint(ctx, id)
		if err != nil || !endpoint.Enabled {
			return uuid.Nil, fmt.Errorf("endpoint not found")
		}
		if !endpointSupportsModel(endpoint, capability) {
			return uuid.Nil, fmt.Errorf("endpoint does not support %s", capability)
		}
		if err := a.canUseEndpoint(endpoint, middleware.Principal{UserID: userID}, organizationID); err != nil {
			return uuid.Nil, err
		}
		return id, nil
	}
	rows, err := a.DB.QueryContext(ctx, `SELECT id, provider_type, capabilities FROM endpoint_settings WHERE enabled = TRUE AND ((scope_type = 'user' AND scope_id = $1) OR (scope_type = 'organization' AND scope_id = $2) OR scope_type = 'global') ORDER BY CASE WHEN scope_type = 'user' THEN 1 WHEN scope_type = 'organization' THEN 2 ELSE 3 END, is_default DESC, created_at`, userID, organizationID)
	if err != nil {
		return uuid.Nil, fmt.Errorf("no endpoint with %s capability is configured", capability)
	}
	defer rows.Close()
	for rows.Next() {
		var id uuid.UUID
		var providerType string
		var capabilities []byte
		if err := rows.Scan(&id, &providerType, &capabilities); err != nil {
			return uuid.Nil, err
		}
		candidate := models.Endpoint{ProviderType: providerType, Capabilities: capabilities}
		if endpointSupportsModel(candidate, capability) {
			return id, nil
		}
	}
	if err := rows.Err(); err != nil {
		return uuid.Nil, err
	}
	return uuid.Nil, fmt.Errorf("no endpoint with %s capability is configured", capability)
}

func endpointSupportsModel(endpoint models.Endpoint, capability string) bool {
	var capabilities map[string]bool
	if json.Unmarshal(endpoint.Capabilities, &capabilities) == nil {
		if enabled, declared := capabilities[capability]; declared {
			return enabled
		}
	}
	if capability == "transcription" {
		if enabled := capabilities["chunked-transcription"]; enabled {
			return true
		}
		if enabled := capabilities["realtime-transcription"]; enabled {
			return true
		}
		if _, declared := capabilities["chunked-transcription"]; declared {
			return false
		}
		if _, declared := capabilities["realtime-transcription"]; declared {
			return false
		}
		return endpoint.ProviderType == "openai" || endpoint.ProviderType == "gemini"
	}
	return (capability == "chat" && (endpoint.ProviderType == "chatgpt" || endpoint.ProviderType == "openai" || endpoint.ProviderType == "openai-compatible" || endpoint.ProviderType == "ollama" || endpoint.ProviderType == "gemini" || endpoint.ProviderType == "anthropic")) || (capability == "realtime-transcription" && (endpoint.ProviderType == "openai" || endpoint.ProviderType == "gemini")) || (capability == "diarization" && (endpoint.ProviderType == "openai" || endpoint.ProviderType == "gemini" || endpoint.ProviderType == "pyannote")) || (capability == "tts" && (endpoint.ProviderType == "openai" || endpoint.ProviderType == "openai-compatible"))
}

func endpointSupports(endpoint provider.Endpoint, capability string) bool {
	if endpoint.Capabilities != nil {
		if enabled, declared := endpoint.Capabilities[capability]; declared {
			return enabled
		}
	}
	if capability == "transcription" {
		return endpoint.Capabilities["realtime-transcription"] || endpoint.Capabilities["chunked-transcription"] || endpoint.Capabilities["transcription"] || endpoint.ProviderType == "openai" || endpoint.ProviderType == "gemini"
	}
	switch capability {
	case "realtime-transcription":
		return endpoint.ProviderType == "openai" || endpoint.ProviderType == "gemini"
	case "diarization":
		return endpoint.ProviderType == "openai" || endpoint.ProviderType == "gemini" || endpoint.ProviderType == "pyannote"
	case "tts":
		return endpoint.ProviderType == "openai" || endpoint.ProviderType == "openai-compatible"
	case "chat":
		return endpoint.ProviderType == "chatgpt" || endpoint.ProviderType == "openai" || endpoint.ProviderType == "openai-compatible" || endpoint.ProviderType == "ollama" || endpoint.ProviderType == "gemini" || endpoint.ProviderType == "anthropic"
	default:
		return false
	}
}

func transcriptionMode(endpoint provider.Endpoint) string {
	if enabled, declared := endpoint.Capabilities["chunked-transcription"]; declared && enabled {
		return "chunked"
	}
	// Whisper-style models are finite HTTP transcription models on
	// OpenAI-compatible gateways. A stale endpoint record can still have only
	// realtime-transcription enabled; do not attempt the realtime protocol for
	// a Whisper model, because it will accept the socket but never emit text.
	if endpoint.ProviderType == "openai-compatible" && strings.Contains(strings.ToLower(endpoint.TranscriptionModel), "whisper") {
		return "chunked"
	}
	if enabled, declared := endpoint.Capabilities["realtime-transcription"]; declared && enabled {
		return "realtime"
	}
	// "transcription" was the original generic capability used by the
	// endpoint form. Keep it as an HTTP/chunked alias for existing gateways.
	if enabled, declared := endpoint.Capabilities["transcription"]; declared && enabled {
		return "chunked"
	}
	// An explicit false declaration is an opt-out, including for native
	// providers whose older records used implicit capability defaults.
	if enabled, declared := endpoint.Capabilities["transcription"]; declared && !enabled {
		return ""
	}
	if enabled, declared := endpoint.Capabilities["realtime-transcription"]; declared && !enabled {
		return ""
	}
	if endpoint.ProviderType == "openai" || endpoint.ProviderType == "gemini" {
		return "realtime"
	}
	return ""
}

func loadTranscriptionSession(ctx context.Context, db *sql.DB, sessionID uuid.UUID) (models.TranscriptionSession, error) {
	row := db.QueryRowContext(ctx, `SELECT s.id, s.user_id, s.organization_id, s.title, s.status, s.transcription_endpoint_id, s.diarization_endpoint_id, s.grammar_endpoint_id, COALESCE(s.transcription_model, ''), COALESCE(s.diarization_model, ''), COALESCE(s.grammar_model, ''), s.language, s.record_audio, s.polish_status, s.started_at, s.ended_at, s.created_at, s.updated_at, s.archived_at, s.done_at, (SELECT COUNT(*) FROM transcription_sources src WHERE src.session_id = s.id), (SELECT COUNT(*) FROM transcription_segments seg WHERE seg.session_id = s.id AND seg.canonical = TRUE), EXISTS (SELECT 1 FROM transcription_video_uploads video WHERE video.session_id = s.id), `+bundestagSessionColumn+` FROM transcription_sessions s WHERE s.id = $1`, sessionID)
	return scanTranscriptionSession(row)
}

// bundestagSessionColumn tells whether session s is a Bundestag sitting or the
// transcript of one of its agenda items.
const bundestagSessionColumn = `(EXISTS (SELECT 1 FROM transcription_protocol_imports imp WHERE imp.session_id = s.id)
	OR EXISTS (SELECT 1 FROM transcription_topics tp WHERE tp.session_id = s.id)
	OR EXISTS (SELECT 1 FROM transcription_topics tp WHERE tp.transcript_session_id = s.id)
	OR EXISTS (SELECT 1 FROM transcription_stream_sources st JOIN transcription_sources src ON src.id = st.source_id WHERE src.session_id = s.id AND st.plan_key LIKE 'bundestag-%'))`

func scanTranscriptionSession(scanner interface{ Scan(dest ...any) error }) (models.TranscriptionSession, error) {
	var item models.TranscriptionSession
	var transcriptionEndpoint, diarizationEndpoint, grammarEndpoint uuid.NullUUID
	var hasVideoUpload bool
	if err := scanner.Scan(&item.ID, &item.UserID, &item.OrganizationID, &item.Title, &item.Status, &transcriptionEndpoint, &diarizationEndpoint, &grammarEndpoint, &item.TranscriptionModel, &item.DiarizationModel, &item.GrammarModel, &item.Language, &item.RecordAudio, &item.PolishStatus, &item.StartedAt, &item.EndedAt, &item.CreatedAt, &item.UpdatedAt, &item.ArchivedAt, &item.DoneAt, &item.SourceCount, &item.SegmentCount, &hasVideoUpload, &item.Bundestag); err != nil {
		return item, err
	}
	if transcriptionEndpoint.Valid {
		item.TranscriptionEndpoint = &transcriptionEndpoint.UUID
	}
	if diarizationEndpoint.Valid {
		item.DiarizationEndpoint = &diarizationEndpoint.UUID
	}
	if grammarEndpoint.Valid {
		item.GrammarEndpoint = &grammarEndpoint.UUID
	}
	if item.PolishStatus == "" {
		item.PolishStatus = "not_requested"
	}
	item.Kind = "live"
	if hasVideoUpload {
		item.Kind = "video"
	}
	return item, nil
}

func loadTranscriptionSources(ctx context.Context, db *sql.DB, sessionID uuid.UUID) ([]models.TranscriptionSource, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT source.id, source.session_id, source.name, source.kind, source.device_label,
		       source.status, source.clock_offset_ms, source.connected_at, source.last_seen_at,
		       COALESCE(stream.protocol, ''), COALESCE(stream.status, bot.status, ''),
		       COALESCE(stream.reconnect_count, 0), COALESCE(stream.last_error, ''),
		       COALESCE(bot.platform, ''), stream.scheduled_start_at, stream.scheduled_end_at,
		       COALESCE(stream.start_mode, ''), COALESCE(stream.silence_stop_seconds, 0), COALESCE(stream.plan_follow, FALSE), COALESCE(stream.plan_key, ''), COALESCE(stream.alert, ''), COALESCE(stream.capture_scope, ''),
		       stream.interrupted_at, COALESCE(stream.outage_count, 0), COALESCE(stream.outage_seconds, 0), COALESCE(stream.end_reason, ''), COALESCE(stream.outage_history, '[]'::jsonb),
		       COALESCE(bot.join_status, ''), COALESCE(bot.join_error, '')
		FROM transcription_sources source
		LEFT JOIN transcription_stream_sources stream ON stream.source_id = source.id
		LEFT JOIN transcription_bot_sources bot ON bot.source_id = source.id
		WHERE source.session_id = $1
		ORDER BY source.created_at`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]models.TranscriptionSource, 0)
	for rows.Next() {
		var item models.TranscriptionSource
		if err := rows.Scan(&item.ID, &item.SessionID, &item.Name, &item.Kind, &item.DeviceLabel, &item.Status, &item.ClockOffsetMs, &item.ConnectedAt, &item.LastSeenAt, &item.Protocol, &item.TransportStatus, &item.ReconnectCount, &item.LastError, &item.Platform, &item.ScheduledStartAt, &item.ScheduledEndAt, &item.StartMode, &item.SilenceStopSeconds, &item.PlanFollow, &item.PlanKey, &item.Alert, &item.CaptureScope, &item.InterruptedAt, &item.OutageCount, &item.OutageSeconds, &item.EndReason, &item.OutageHistory, &item.BotJoinStatus, &item.BotJoinError); err != nil {
			return nil, err
		}
		result = append(result, item)
	}
	return result, rows.Err()
}

func loadTranscriptionSpeakers(ctx context.Context, db *sql.DB, sessionID uuid.UUID) ([]models.TranscriptionSpeaker, error) {
	rows, err := db.QueryContext(ctx, `SELECT id, session_id, label, display_name, color, name_source, suggested_name, suggestion_confidence, suggestion_evidence FROM transcription_speakers WHERE session_id = $1 AND merged_into IS NULL ORDER BY created_at`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]models.TranscriptionSpeaker, 0)
	for rows.Next() {
		var item models.TranscriptionSpeaker
		if err := rows.Scan(&item.ID, &item.SessionID, &item.Label, &item.DisplayName, &item.Color, &item.NameSource, &item.SuggestedName, &item.SuggestionConfidence, &item.SuggestionEvidence); err != nil {
			return nil, err
		}
		result = append(result, item)
	}
	return result, rows.Err()
}

func loadTranscriptionSegments(ctx context.Context, db *sql.DB, sessionID uuid.UUID) ([]models.TranscriptionSegment, error) {
	rows, err := db.QueryContext(ctx, `SELECT id, session_id, source_id, speaker_id, text, raw_text, polished_text, edited_text, start_offset_ms, end_offset_ms, confidence, signal_quality, canonical, heard_by_source_ids, created_at, updated_at FROM transcription_segments WHERE session_id = $1 AND canonical = TRUE ORDER BY start_offset_ms, created_at`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]models.TranscriptionSegment, 0)
	for rows.Next() {
		var item models.TranscriptionSegment
		var sourceID, speakerID uuid.NullUUID
		var rawText, polishedText, editedText sql.NullString
		var heard []byte
		if err := rows.Scan(&item.ID, &item.SessionID, &sourceID, &speakerID, &item.Text, &rawText, &polishedText, &editedText, &item.StartOffsetMs, &item.EndOffsetMs, &item.Confidence, &item.SignalQuality, &item.Canonical, &heard, &item.CreatedAt, &item.UpdatedAt); err != nil {
			return nil, err
		}
		item.RawText = rawText.String
		if item.RawText == "" {
			item.RawText = item.Text
		}
		if polishedText.Valid {
			item.PolishedText = &polishedText.String
		}
		if editedText.Valid {
			item.EditedText = &editedText.String
		}
		if sourceID.Valid {
			item.SourceID = &sourceID.UUID
		}
		if speakerID.Valid {
			item.SpeakerID = &speakerID.UUID
		}
		if isTranscriptionProtocolPayload(item.Text) {
			continue
		}
		item.HeardBySourceIDs, err = decodeTranscriptionSourceIDs(heard)
		if err != nil {
			return nil, err
		}
		result = append(result, item)
	}
	return result, rows.Err()
}

func loadTranscriptionRecordings(ctx context.Context, db *sql.DB, sessionID uuid.UUID) ([]models.TranscriptionRecording, error) {
	rows, err := db.QueryContext(ctx, `SELECT id, session_id, source_id, mime_type, bytes, expires_at, completed_at FROM transcription_recordings WHERE session_id = $1 ORDER BY created_at`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]models.TranscriptionRecording, 0)
	for rows.Next() {
		var item models.TranscriptionRecording
		if err := rows.Scan(&item.ID, &item.SessionID, &item.SourceID, &item.MimeType, &item.Bytes, &item.ExpiresAt, &item.CompletedAt); err != nil {
			return nil, err
		}
		result = append(result, item)
	}
	return result, rows.Err()
}

func mustTranscriptionSession(ctx context.Context, app *App, id uuid.UUID) models.TranscriptionSession {
	item, _ := loadTranscriptionSession(ctx, app.DB, id)
	return item
}

func newJoinCode() (string, string, error) {
	value := make([]byte, 5)
	if _, err := rand.Read(value); err != nil {
		return "", "", err
	}
	code := strings.TrimRight(base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(value), "=")
	return code, hashToken(code), nil
}

func hashToken(value string) string {
	sum := sha256.Sum256([]byte(value))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

func nullableUUIDValue(value uuid.NullUUID) any {
	if !value.Valid {
		return nil
	}
	return value.UUID
}

func speakerColor(label string) string {
	colors := []string{"violet", "blue", "emerald", "amber", "rose", "cyan"}
	var sum uint32
	for _, char := range label {
		sum = sum*33 + uint32(char)
	}
	return colors[int(sum)%len(colors)]
}

func maxInt64(left, right int64) int64 {
	if left > right {
		return left
	}
	return right
}

func (m *TranscriptionManager) clearPCMForSession(sessionID uuid.UUID) {
	rows, err := m.DB.Query(`SELECT id FROM transcription_sources WHERE session_id = $1`, sessionID)
	if err != nil {
		return
	}
	defer rows.Close()
	for rows.Next() {
		var sourceID uuid.UUID
		if rows.Scan(&sourceID) == nil {
			m.clearPCM(sourceID)
		}
	}
}

type transcriptionAudioFrame struct {
	PCM              []byte
	SampleRate       int
	CaptureTimestamp int64
	Sequence         uint32
}

func parseAudioFrame(payload []byte) transcriptionAudioFrame {
	frame := transcriptionAudioFrame{PCM: payload, SampleRate: 16000}
	if len(payload) < 13 || payload[0] != 1 {
		return frame
	}
	frame.CaptureTimestamp = int64(binary.LittleEndian.Uint64(payload[1:9]))
	frame.Sequence = binary.LittleEndian.Uint32(payload[9:13])
	if len(payload) < 17 {
		frame.PCM = payload[13:]
		return frame
	}
	rate := binary.LittleEndian.Uint32(payload[13:17])
	if rate >= 8000 && rate <= 96000 {
		frame.SampleRate = int(rate)
	}
	frame.PCM = payload[17:]
	return frame
}
