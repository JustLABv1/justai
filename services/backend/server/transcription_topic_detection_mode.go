package server

import (
	"context"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
)

// topicDetectionMode is how a sitting follows its agenda: auto, confirm or off.
func (m *TranscriptionManager) topicDetectionMode(ctx context.Context, sessionID uuid.UUID) string {
	mode := "auto"
	_ = m.DB.QueryRowContext(ctx, `SELECT topic_detection FROM transcription_sessions WHERE id = $1`, sessionID).Scan(&mode)
	return mode
}

// proposeRecognisedCall puts a recognised call up for the owner's decision instead of
// switching: on the running item, or on the called item while none runs. It never
// decides on its own (no deadline).
func (m *TranscriptionManager) proposeRecognisedCall(ctx context.Context, sessionID, sourceID, topicID uuid.UUID, offsetMs int64, call string) {
	holder := topicID
	var running uuid.UUID
	if err := m.DB.QueryRowContext(ctx, `SELECT id FROM transcription_topics WHERE session_id = $1 AND status = 'active' AND (source_id IS NULL OR source_id = $2) ORDER BY started_offset_ms DESC LIMIT 1`, sessionID, sourceID).Scan(&running); err == nil {
		holder = running
	}
	result, err := m.DB.ExecContext(ctx, `UPDATE transcription_topics SET boundary_status = 'pending', boundary_topic_id = $2, boundary_offset_ms = $3, boundary_quote = $4,
		boundary_reason = 'The chair called this item up.', boundary_deadline = NULL, updated_at = now()
		WHERE id = $1 AND boundary_status <> 'pending'`, holder, topicID, offsetMs, truncateRunes(call, 300))
	if err != nil {
		return
	}
	if n, _ := result.RowsAffected(); n == 0 {
		return
	}
	holderTopic, err := loadTopic(ctx, m.DB, holder)
	if err != nil {
		return
	}
	next, err := loadTopic(ctx, m.DB, topicID)
	if err != nil {
		return
	}
	m.logEvent(sessionID, eventBoundaryProposed, ginData{
		"topicId": holderTopic.ID, "label": holderTopic.Label, "title": holderTopic.Title,
		"nextTopicId": next.ID, "nextLabel": next.Label, "nextTitle": next.Title, "offsetMs": offsetMs, "quote": call, "by": "announcement",
	})
	m.broadcastTopic(sessionID, holder)
}

// setTopicDetection: PUT /transcription/sessions/:id/topic-detection {"mode": "auto"|"confirm"|"off"}.
func (a *App) setTopicDetection(c *gin.Context) {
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
	var request struct {
		Mode string `json:"mode"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	switch request.Mode {
	case "auto", "confirm", "off":
	default:
		writeError(c, http.StatusBadRequest, fmt.Errorf("mode must be auto, confirm or off"))
		return
	}
	var previous string
	if err := a.DB.QueryRowContext(c, `UPDATE transcription_sessions s SET topic_detection = $2, updated_at = now() FROM (SELECT topic_detection FROM transcription_sessions WHERE id = $1) old WHERE s.id = $1 RETURNING old.topic_detection`, sessionID, request.Mode).Scan(&previous); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if previous != request.Mode {
		// Pending proposals wait for the owner from now on, or decide again in auto.
		if request.Mode == "auto" {
			_, _ = a.DB.ExecContext(c, `UPDATE transcription_topics SET boundary_deadline = now() + $2 * interval '1 second' WHERE session_id = $1 AND boundary_status = 'pending' AND boundary_deadline IS NULL`, sessionID, topicAIDecisionWindow.Seconds())
		}
		a.Live.logEventBy(sessionID, principal.UserID, eventTopicDetectionChanged, ginData{"mode": request.Mode, "previous": previous})
		a.Live.broadcast(sessionID, "transcription.session", ginData{"id": sessionID, "topicDetection": request.Mode})
	}
	c.JSON(http.StatusOK, gin.H{"mode": request.Mode})
}
