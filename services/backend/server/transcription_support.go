package server

import (
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
)

// supportAccessDuration is how long a workspace admin may work on a member's
// transcription after asking for support access.
const supportAccessDuration = 2 * time.Hour

const eventSupportAccess = "support_access" // a workspace admin works on it: reason, until (or ended)

// adminTranscription is a transcription as workspace admins see it in the repair list:
// what it is and what went wrong, never its content.
type adminTranscription struct {
	ID             uuid.UUID  `json:"id"`
	Title          string     `json:"title"`
	Status         string     `json:"status"`
	OwnerName      string     `json:"ownerName"`
	OwnerEmail     string     `json:"ownerEmail"`
	CreatedAt      time.Time  `json:"createdAt"`
	EndedAt        *time.Time `json:"endedAt,omitempty"`
	Problems       []string   `json:"problems"`
	SupportUntil   *time.Time `json:"supportUntil,omitempty"`
	ProcessingNote string     `json:"processingNote,omitempty"`
}

// listAdminTranscriptions: GET /organizations/:id/admin/transcriptions[?problems=1]
// lists the workspace's transcriptions (not their topics' own copies) with problems
// that may need a hand: failed processing, open items of a finished capture, failed
// speaker separation, an aborted capture.
func (a *App) listAdminTranscriptions(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid organization id"))
		return
	}
	onlyProblems := c.Query("problems") == "1" || c.Query("problems") == "true"
	rows, err := a.DB.QueryContext(c, `
		SELECT s.id, s.title, s.status, COALESCE(u.display_name, ''), COALESCE(u.email, ''), s.created_at, s.ended_at,
			COALESCE(p.status = 'failed' OR p.diarization_status = 'failed' OR p.polish_status = 'failed', FALSE),
			COALESCE(p.error_message, ''),
			s.status NOT IN ('live', 'waiting', 'paused') AND EXISTS (SELECT 1 FROM transcription_topics t WHERE t.session_id = s.id AND t.status = 'active'),
			EXISTS (SELECT 1 FROM transcription_topics t WHERE t.session_id = s.id AND t.speaker_status = 'failed'),
			EXISTS (SELECT 1 FROM transcription_topics t WHERE t.session_id = s.id AND t.speaker_status = 'processing' AND t.updated_at < now() - interval '2 hours'),
			EXISTS (SELECT 1 FROM transcription_sources src JOIN transcription_stream_sources st ON st.source_id = src.id WHERE src.session_id = s.id AND st.end_reason = 'aborted'),
			(SELECT sa.expires_at FROM transcription_support_access sa WHERE sa.session_id = s.id AND sa.user_id = $2 AND sa.expires_at > now())
		FROM transcription_sessions s
		LEFT JOIN users u ON u.id = s.user_id
		LEFT JOIN transcription_live_processing p ON p.session_id = s.id
		WHERE s.organization_id = $1
		  AND NOT EXISTS (SELECT 1 FROM transcription_topics t WHERE t.transcript_session_id = s.id)
		ORDER BY s.created_at DESC
		LIMIT 300`, organizationID, principal.UserID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	list := []adminTranscription{}
	for rows.Next() {
		var item adminTranscription
		var processingFailed, openTopics, speakersFailed, speakersStuck, aborted bool
		var note string
		if err := rows.Scan(&item.ID, &item.Title, &item.Status, &item.OwnerName, &item.OwnerEmail, &item.CreatedAt, &item.EndedAt,
			&processingFailed, &note, &openTopics, &speakersFailed, &speakersStuck, &aborted, &item.SupportUntil); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		item.Problems = []string{}
		if processingFailed {
			item.Problems = append(item.Problems, "processing_failed")
			item.ProcessingNote = note
		}
		if openTopics {
			item.Problems = append(item.Problems, "open_topics")
		}
		if speakersFailed {
			item.Problems = append(item.Problems, "topic_speakers_failed")
		}
		if speakersStuck {
			item.Problems = append(item.Problems, "topic_speakers_stuck")
		}
		if aborted {
			item.Problems = append(item.Problems, "capture_aborted")
		}
		if onlyProblems && len(item.Problems) == 0 {
			continue
		}
		list = append(list, item)
		if len(list) == 100 {
			break
		}
	}
	c.JSON(http.StatusOK, gin.H{"transcriptions": list})
}

// grantSupportAccess: POST /organizations/:id/admin/transcriptions/:sessionId/support
// {"reason": "…"} lets a workspace admin work on a member's transcription for a while.
func (a *App) grantSupportAccess(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, sessionID, ok := a.supportTarget(c)
	if !ok {
		return
	}
	var request struct {
		Reason string `json:"reason"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	reason := strings.TrimSpace(request.Reason)
	if len([]rune(reason)) < 5 || len([]rune(reason)) > 500 {
		writeError(c, http.StatusBadRequest, fmt.Errorf("say in a sentence why you need to work on this transcription"))
		return
	}
	until := time.Now().Add(supportAccessDuration).UTC()
	if _, err := a.DB.ExecContext(c, `INSERT INTO transcription_support_access (session_id, user_id, reason, expires_at) VALUES ($1, $2, $3, $4)
		ON CONFLICT (session_id, user_id) DO UPDATE SET reason = EXCLUDED.reason, granted_at = now(), expires_at = EXCLUDED.expires_at`, sessionID, principal.UserID, reason, until); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.Live.logEventBy(sessionID, principal.UserID, eventSupportAccess, ginData{"reason": reason, "until": until})
	a.auditTranscriptionControl(principal.UserID, organizationID, sessionID, "transcription.support_access_granted", map[string]any{"reason": reason, "until": until})
	c.JSON(http.StatusOK, gin.H{"sessionId": sessionID, "supportUntil": until})
}

// endSupportAccess: DELETE …/support ends the admin's access early.
func (a *App) endSupportAccess(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, sessionID, ok := a.supportTarget(c)
	if !ok {
		return
	}
	result, err := a.DB.ExecContext(c, `DELETE FROM transcription_support_access WHERE session_id = $1 AND user_id = $2 AND expires_at > now()`, sessionID, principal.UserID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if n, _ := result.RowsAffected(); n > 0 {
		a.Live.logEventBy(sessionID, principal.UserID, eventSupportAccess, ginData{"ended": true})
		a.auditTranscriptionControl(principal.UserID, organizationID, sessionID, "transcription.support_access_ended", nil)
	}
	c.Status(http.StatusNoContent)
}

// supportTarget checks that the session is a sitting or recording of this workspace.
func (a *App) supportTarget(c *gin.Context) (uuid.UUID, uuid.UUID, bool) {
	organizationID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid organization id"))
		return uuid.Nil, uuid.Nil, false
	}
	sessionID, err := uuid.Parse(c.Param("sessionId"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return uuid.Nil, uuid.Nil, false
	}
	var owner uuid.UUID
	err = a.DB.QueryRowContext(c, `SELECT user_id FROM transcription_sessions WHERE id = $1 AND organization_id = $2`, sessionID, organizationID).Scan(&owner)
	if errors.Is(err, sql.ErrNoRows) {
		writeError(c, http.StatusNotFound, fmt.Errorf("transcription not found"))
		return uuid.Nil, uuid.Nil, false
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return uuid.Nil, uuid.Nil, false
	}
	return organizationID, sessionID, true
}

// repairTranscription: POST /transcription/sessions/:id/repair {"action": …} puts
// right what got stuck, for its owner, editors and admins with support access.
//   - finish_open_topics: closes items still running although no capture runs.
//   - reset_stuck_speakers: marks speaker separations that stopped answering as failed,
//     so they can be started again.
func (a *App) repairTranscription(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	sessionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	if err := a.authorizeTranscriptionAccess(c, sessionID, principal.UserID, accessEdit); err != nil {
		writeError(c, http.StatusNotFound, err)
		return
	}
	var request struct {
		Action string `json:"action"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	var status string
	if err := a.DB.QueryRowContext(c, `SELECT status FROM transcription_sessions WHERE id = $1`, sessionID).Scan(&status); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var changed int64
	switch request.Action {
	case "finish_open_topics":
		var running bool
		if err := a.DB.QueryRowContext(c, `SELECT EXISTS (SELECT 1 FROM transcription_sources src JOIN transcription_stream_sources st ON st.source_id = src.id
			WHERE src.session_id = $1 AND st.status IN ('pending', 'connecting', 'connected', 'reconnecting'))`, sessionID).Scan(&running); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		if running {
			writeError(c, http.StatusConflict, fmt.Errorf("a capture is still running; end the item with “Finish” instead"))
			return
		}
		if err := a.DB.QueryRowContext(c, `SELECT COUNT(*) FROM transcription_topics WHERE session_id = $1 AND status = 'active'`, sessionID).Scan(&changed); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		a.Live.finishTopicsOfStoppedSession(c, sessionID)
		// Items of a session without stream sources (an upload) close at the last line.
		if _, err := a.DB.ExecContext(c, `UPDATE transcription_topics SET status = 'done', detected_by = CASE WHEN detected_by = '' THEN 'manual' ELSE detected_by END,
			ended_offset_ms = GREATEST(COALESCE(started_offset_ms, 0), (SELECT COALESCE(MAX(end_offset_ms), 0) FROM transcription_segments WHERE session_id = $1)), updated_at = now()
			WHERE session_id = $1 AND status = 'active'`, sessionID); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	case "reset_stuck_speakers":
		rows, err := a.DB.QueryContext(c, `SELECT id FROM transcription_topics WHERE session_id = $1 AND speaker_status = 'processing'`, sessionID)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		var ids []uuid.UUID
		for rows.Next() {
			var id uuid.UUID
			if rows.Scan(&id) == nil {
				if _, running := topicDiarizations.Load(id); !running {
					ids = append(ids, id)
				}
			}
		}
		_ = rows.Close()
		for _, id := range ids {
			result, err := a.DB.ExecContext(c, `UPDATE transcription_topics SET speaker_status = 'failed', speaker_error = 'The speaker separation was interrupted.', updated_at = now() WHERE id = $1 AND speaker_status = 'processing'`, id)
			if err != nil {
				writeError(c, http.StatusInternalServerError, err)
				return
			}
			n, _ := result.RowsAffected()
			changed += n
			a.Live.broadcastTopic(sessionID, id)
		}
	default:
		writeError(c, http.StatusBadRequest, fmt.Errorf("unknown repair action"))
		return
	}
	a.Live.logEventBy(sessionID, principal.UserID, eventRepaired, ginData{"action": request.Action, "count": changed})
	a.auditTranscriptionControl(principal.UserID, organizationID, sessionID, "transcription.repaired", map[string]any{"action": request.Action, "count": changed})
	c.JSON(http.StatusOK, gin.H{"action": request.Action, "changed": changed})
}
