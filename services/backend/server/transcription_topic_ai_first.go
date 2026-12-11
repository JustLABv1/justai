package server

import (
	"context"
	"database/sql"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/models"
)

// The AI check of topic boundaries reads the speech of a running item for the call of
// the next one. Before any item has been recognized there is no running item, for
// example when a capture begins in the middle of a sitting and the chair's call of the
// first item is missed (sitting 116: "Ich rufe" was lost, so TOP 27 never started).
// Then the model reads the sitting so far for the call of an item that is due, and its
// answer is proposed on that item itself.

// firstTopicRunning stands in for the running item while none has been recognized.
var firstTopicRunning = models.TranscriptionTopic{Title: "none recognized yet"}

// checkFirstTopics finds live sittings where no item has been recognized although one
// is overdue, and asks the model about each.
func (m *TranscriptionManager) checkFirstTopics(ctx context.Context) {
	if m.app == nil {
		return
	}
	rows, err := m.DB.QueryContext(ctx, `SELECT s.id FROM transcription_sessions s
		WHERE s.archived_at IS NULL AND s.ended_at IS NULL AND s.started_at IS NOT NULL AND s.topic_detection <> 'off'
		AND NOT EXISTS (SELECT 1 FROM transcription_topics t WHERE t.session_id = s.id AND t.status IN ('active', 'done') AND t.detected_by <> 'missed')
		AND NOT EXISTS (SELECT 1 FROM transcription_topics t WHERE t.session_id = s.id AND t.boundary_status = 'pending')
		AND EXISTS (SELECT 1 FROM transcription_topics n WHERE n.session_id = s.id AND n.status = 'planned'
			AND n.planned_start_at < now() - $1 * interval '1 second' AND n.planned_start_at > now() - interval '2 days')`,
		topicAIGrace.Seconds())
	if err != nil {
		return
	}
	var ids []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if rows.Scan(&id) == nil {
			ids = append(ids, id)
		}
	}
	rows.Close()
	for _, id := range ids {
		if err := m.proposeFirstTopic(ctx, id, 0, false); err != nil {
			slog.Warn("first topic check failed", "sessionId", id, "error", err)
		}
	}
}

// dueTopics are the planned items the first call may belong to: the latest one due
// (planned to start by now plus the grace) and the two before it, in agenda order.
// Without planned times the plan's first items are taken.
func dueTopics(items []topicAIItem, now time.Time) []topicAIItem {
	due := -1
	for i, item := range items {
		if item.Starts != nil && !item.Starts.After(now.Add(topicAIGrace)) {
			due = i
		}
	}
	if due < 0 {
		return items[:min(len(items), topicAIFollowing)]
	}
	return items[max(0, due-topicAIFollowing+1) : due+1]
}

// proposeFirstTopic asks the model whether an item that is due was called up while no
// item had been recognized, and proposes it on that item. since > 0 reads only from
// there (a call heard but not placed); force skips the spacing between checks.
func (m *TranscriptionManager) proposeFirstTopic(ctx context.Context, sessionID uuid.UUID, since int64, force bool) error {
	if m.app == nil {
		return nil
	}
	var recognized bool
	if err := m.DB.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM transcription_topics WHERE session_id = $1 AND status IN ('active', 'done') AND detected_by <> 'missed')
		OR EXISTS (SELECT 1 FROM transcription_topics WHERE session_id = $1 AND boundary_status = 'pending')`, sessionID).Scan(&recognized); err != nil || recognized {
		return err
	}
	rows, err := m.DB.QueryContext(ctx, `SELECT id, kind, numbers, label, title, planned_start_at FROM transcription_topics
		WHERE session_id = $1 AND status = 'planned' ORDER BY sort_order`, sessionID)
	if err != nil {
		return err
	}
	var planned []topicAIItem
	for rows.Next() {
		var item topicAIItem
		var starts sql.NullTime
		var numbers pq.Int64Array
		if err := rows.Scan(&item.ID, &item.Kind, &numbers, &item.Label, &item.Title, &starts); err != nil {
			rows.Close()
			return err
		}
		for _, n := range numbers {
			item.Numbers = append(item.Numbers, int(n))
		}
		if starts.Valid {
			item.Starts = &starts.Time
		}
		planned = append(planned, item)
	}
	rows.Close()
	if err := rows.Err(); err != nil || len(planned) == 0 {
		return err
	}
	following := dueTopics(planned, time.Now())

	// The check is claimed on the latest item due, which also spaces the checks and
	// remembers how far the sitting was read.
	to := m.app.currentTranscriptOffset(ctx, sessionID)
	host := following[len(following)-1].ID
	var checkedUntil sql.NullInt64
	err = m.DB.QueryRowContext(ctx, `UPDATE transcription_topics t SET boundary_checked_at = now(), boundary_checked_until_ms = $3
		FROM (SELECT boundary_checked_until_ms FROM transcription_topics WHERE id = $1) old
		WHERE t.id = $1 AND t.boundary_status <> 'pending' AND ($4 OR t.boundary_checked_at IS NULL OR t.boundary_checked_at < now() - $2 * interval '1 second')
		RETURNING old.boundary_checked_until_ms`, host, topicAICheckEvery.Seconds(), to, force).Scan(&checkedUntil)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	from := since
	if checkedUntil.Valid && since == 0 {
		from = max(from, checkedUntil.Int64-topicCallReach) // only what was not read yet
	}
	// Never propose a rejected point again, nor anything before it.
	var floor sql.NullInt64
	if err := m.DB.QueryRowContext(ctx, `SELECT max(boundary_offset_ms) FROM transcription_topics WHERE session_id = $1 AND status = 'planned' AND boundary_status = 'rejected' AND boundary_topic_id = id`, sessionID).Scan(&floor); err != nil {
		return err
	}
	if floor.Valid {
		from = max(from, floor.Int64)
	}
	running := firstTopicRunning
	running.SessionID = sessionID
	lines, err := m.topicAILines(ctx, running, from, to, following)
	if err != nil || len(lines) == 0 {
		return err
	}
	endpoint, _, err := m.app.transcriptionChatEndpoint(ctx, sessionID)
	if err != nil {
		return err
	}
	answer, at, quote, found, err := findTopicCallWithAI(ctx, endpoint, running, following, lines)
	if err != nil || !found || (from > 0 && at <= from) {
		return err
	}
	next := following[answer.Item-1]
	result, err := m.DB.ExecContext(ctx, `UPDATE transcription_topics SET boundary_status = 'pending', boundary_topic_id = id, boundary_offset_ms = $2, boundary_quote = $3, boundary_reason = $4, boundary_deadline = CASE WHEN (SELECT topic_detection FROM transcription_sessions WHERE id = transcription_topics.session_id) = 'auto' THEN now() + $5 * interval '1 second' END, updated_at = now()
		WHERE id = $1 AND status = 'planned' AND boundary_status <> 'pending'`, next.ID, at, quote, truncateRunes(answer.Reason, 300), topicAIDecisionWindow.Seconds())
	if err != nil {
		return err
	}
	if n, _ := result.RowsAffected(); n > 0 {
		liveStreamEvents.inc("topic_boundary_proposed")
		m.logEvent(sessionID, eventBoundaryProposed, ginData{
			"topicId": next.ID, "first": true,
			"nextLabel": next.Label, "nextTitle": next.Title, "offsetMs": at, "quote": quote,
		})
		m.broadcastTopic(sessionID, next.ID)
	}
	return nil
}

// acceptFirstTopicProposal starts an item proposed while none had been recognized at
// the proposed point, with its lines kept outside the selected topics.
func (m *TranscriptionManager) acceptFirstTopicProposal(ctx context.Context, topic models.TranscriptionTopic, at sql.NullInt64, by string, actorID uuid.UUID) (uuid.UUID, error) {
	if !at.Valid || topic.Status != "planned" {
		m.broadcastTopic(topic.SessionID, topic.ID)
		return uuid.Nil, nil // it started some other way meanwhile
	}
	liveStreamEvents.inc("topic_boundary_accepted_" + by)
	var sourceID uuid.UUID
	if topic.SourceID != nil {
		sourceID = *topic.SourceID
	} else if err := m.DB.QueryRowContext(ctx, `SELECT src.id FROM transcription_sources src
		LEFT JOIN transcription_stream_sources st ON st.source_id = src.id
		WHERE src.session_id = $1 ORDER BY (st.source_id IS NULL), src.created_at LIMIT 1`, topic.SessionID).Scan(&sourceID); err != nil && !errors.Is(err, sql.ErrNoRows) {
		return uuid.Nil, err
	}
	if !m.switchTopic(ctx, topic.SessionID, sourceID, topic.ID, at.Int64, by) {
		m.broadcastTopic(topic.SessionID, topic.ID)
		return uuid.Nil, nil
	}
	if sourceID != uuid.Nil {
		if by == "manual" {
			m.selectTopicTakenUp(ctx, topic.SessionID, sourceID, topic.ID, actorID)
		}
		m.promoteForTopic(ctx, topic.SessionID, sourceID, topic.ID, at.Int64, 0)
		m.applyTopicScope(ctx, topic.SessionID, sourceID)
	}
	m.broadcastTopic(topic.SessionID, topic.ID)
	return topic.ID, nil
}
