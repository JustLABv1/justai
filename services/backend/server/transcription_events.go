package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
	"justai-backend/models"
)

// Event kinds of a transcription's log. The frontend words each of them; `data` holds
// the details it shows (topic label and title, times, the cause).
const (
	eventSessionCreated        = "session_created"     // origin: manual, subscription, protocol
	eventCaptureScheduled      = "capture_scheduled"   // a stream source with its window and scope
	eventCaptureStarted        = "capture_started"     // the stream is connected and transcribed
	eventCaptureResumed        = "capture_resumed"     // connected again after a pause between topics
	eventConnectionLost        = "connection_lost"     // reconnecting
	eventReconnected           = "reconnected"         // connected after reconnecting
	eventCaptureFailed         = "capture_failed"      // error
	eventWaitingBroadcast      = "waiting_broadcast"   // watching for the broadcast to go live
	eventCapturePaused         = "capture_paused"      // resumeAt, next topic
	eventCaptureRescheduled    = "capture_rescheduled" // startAt, endAt, planChanged
	eventCaptureFinished       = "capture_finished"    // reason
	eventTopicStarted          = "topic_started"       // by: announcement, ai, manual, …
	eventTopicFinished         = "topic_finished"      // by
	eventTopicMissed           = "topic_missed"        // a selected item passed unrecorded (data.unrecognised: during the capture; data.uncalled: not called before the capture ended)
	eventTopicMoved            = "topic_moved"         // fromStart, toStart, fromEnd, toEnd
	eventTopicRemoved          = "topic_removed"       // no longer on the published plan
	eventTopicSelected         = "topic_selected"      // by: user, chat, plan
	eventTopicDeselected       = "topic_deselected"    // by
	eventBoundaryProposed      = "boundary_proposed"   // the AI suggests the next item began
	eventBoundaryDecided       = "boundary_decided"    // accepted (by user or after the window) or rejected
	eventTopicSplit            = "topic_split"         // a missed call found afterwards
	eventTopicCorrected        = "topic_corrected"     // someone set where an item ran (by: chat, transcript; startMs, endMs)
	eventTopicRecovered        = "topic_recovered"     // a selected item found in speech outside the selected topics
	eventCallUnmatched         = "call_unmatched"      // the chair called something up that matched no open item
	eventAllTopicsDone         = "all_topics_done"
	eventProtocolLinked        = "protocol_linked"         // status
	eventRepaired              = "repaired"                // someone ran a repair: action, count
	eventTopicDetectionChanged = "topic_detection_changed" // mode: auto, confirm, off (previous)
)

type transcriptionEvent struct {
	ID        int64           `json:"id"`
	Kind      string          `json:"kind"`
	Data      json.RawMessage `json:"data"`
	ActorID   *uuid.UUID      `json:"actorId,omitempty"`
	ActorName string          `json:"actorName,omitempty"`
	CreatedAt time.Time       `json:"createdAt"`
}

// logEvent adds an entry to a session's log and sends it to open views. The log is a
// record, not a control path: a failure to write it is logged and otherwise ignored.
func (m *TranscriptionManager) logEvent(sessionID uuid.UUID, kind string, data ginData) {
	m.logEventBy(sessionID, uuid.Nil, kind, data)
}

func (m *TranscriptionManager) logEventBy(sessionID, actorID uuid.UUID, kind string, data ginData) {
	if m == nil || m.DB == nil || sessionID == uuid.Nil {
		return
	}
	if data == nil {
		data = ginData{}
	}
	raw, err := json.Marshal(data)
	if err != nil {
		return
	}
	var actor any
	if actorID != uuid.Nil {
		actor = actorID
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var event transcriptionEvent
	if err := m.DB.QueryRowContext(ctx, `INSERT INTO transcription_events (session_id, kind, data, actor_user_id) VALUES ($1, $2, $3, $4)
		RETURNING id, kind, data, actor_user_id, created_at`, sessionID, kind, raw, actor).Scan(&event.ID, &event.Kind, &event.Data, &event.ActorID, &event.CreatedAt); err != nil {
		slog.Warn("transcription event could not be logged", "sessionId", sessionID, "kind", kind, "error", err)
		return
	}
	m.broadcast(sessionID, "transcription.event", ginData{"event": event})
}

// planItemsEventData names agenda items of the plan in an event.
func planItemsEventData(items []planItem) []ginData {
	out := make([]ginData, 0, len(items))
	for _, it := range items {
		out = append(out, ginData{"label": it.Label, "title": it.Title, "startAt": it.StartAt})
	}
	return out
}

// topicEventData names a topic in an event.
func topicEventData(topic models.TranscriptionTopic) ginData {
	return ginData{"topicId": topic.ID, "label": topic.Label, "title": topic.Title}
}

// logTopicEvent loads a topic and logs an event about it with extra details.
func (m *TranscriptionManager) logTopicEvent(topicID uuid.UUID, actorID uuid.UUID, kind string, extra ginData) {
	topic, err := loadTopic(context.Background(), m.DB, topicID)
	if err != nil {
		return
	}
	data := topicEventData(topic)
	for key, value := range extra {
		data[key] = value
	}
	m.logEventBy(topic.SessionID, actorID, kind, data)
}

// listTranscriptionEvents: GET /transcription/sessions/:id/events, oldest first.
func (a *App) listTranscriptionEvents(c *gin.Context) {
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
	events, err := loadTranscriptionEvents(c, a.DB, sessionID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"events": events})
}

// topicEventSlack keeps the entries written right as an item ended (the capture
// finishing with the last selected item) in that item's log.
const topicEventSlack = 10 * time.Second

// loadTranscriptionEvents returns a session's log, oldest first. An agenda item's own
// transcript logs nothing itself: everything happens on its sitting. It shows the
// sitting's entries about the item, and the entries about the capture while the item
// ran, so it tells how the item was found and recorded.
func loadTranscriptionEvents(ctx context.Context, db *sql.DB, sessionID uuid.UUID) ([]transcriptionEvent, error) {
	rows, err := db.QueryContext(ctx, `WITH topic AS (
			SELECT id::text AS id, session_id FROM transcription_topics WHERE transcript_session_id = $1 LIMIT 1
		), span AS (
			SELECT min(e.created_at) AS since, max(e.created_at) + $2 * interval '1 second' AS until
			FROM transcription_events e JOIN topic ON e.session_id = topic.session_id
			WHERE e.data->>'topicId' = topic.id OR e.data->>'nextTopicId' = topic.id
		)
		SELECT e.id, e.kind, e.data, e.actor_user_id, COALESCE(NULLIF(u.display_name, ''), u.email, ''), e.created_at
		FROM transcription_events e LEFT JOIN users u ON u.id = e.actor_user_id
		WHERE e.session_id = $1 OR EXISTS (
			SELECT 1 FROM topic, span WHERE e.session_id = topic.session_id AND (
				e.data->>'topicId' = topic.id OR e.data->>'nextTopicId' = topic.id
				OR (NOT e.data ? 'topicId' AND e.created_at BETWEEN span.since AND span.until)))
		ORDER BY e.id LIMIT 5000`, sessionID, topicEventSlack.Seconds())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	events := []transcriptionEvent{}
	for rows.Next() {
		var event transcriptionEvent
		if err := rows.Scan(&event.ID, &event.Kind, &event.Data, &event.ActorID, &event.ActorName, &event.CreatedAt); err != nil {
			return nil, err
		}
		events = append(events, event)
	}
	return events, rows.Err()
}
