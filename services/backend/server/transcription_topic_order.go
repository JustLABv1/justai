package server

import (
	"context"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"
)

// A call naming an item the sitting has already gone past is not trusted at once: the
// recognizer mishears numbers ("Tagesordnungspunkt 10" for 16), and an item from
// earlier in the plan then jumps the sitting backwards. Such a call is held back until
// the item's title has been read out, and decided by it. The chair does sometimes call
// a postponed item later, so without a clear title the number still wins.

// outOfOrderTitleReach is how much speech after the call is read for the title.
const outOfOrderTitleReach = 30_000

// outOfOrderAhead is how many items ahead of the plan a title may point to.
const outOfOrderAhead = 3

// isBehindPlan reports an item placed before the last item that ran.
func (m *TranscriptionManager) isBehindPlan(ctx context.Context, sessionID, topicID uuid.UUID) bool {
	var behind bool
	err := m.DB.QueryRowContext(ctx, `SELECT t.sort_order < COALESCE((SELECT MAX(sort_order) FROM transcription_topics
		WHERE session_id = $1 AND status IN ('active', 'done') AND detected_by <> 'missed' AND started_offset_ms IS NOT NULL), -1)
		FROM transcription_topics t WHERE t.id = $2`, sessionID, topicID).Scan(&behind)
	return err == nil && behind
}

// checkOutOfOrderCall places a held-back call once its title had time to follow.
func (m *TranscriptionManager) checkOutOfOrderCall(sessionID, sourceID, calledID uuid.UUID, callAt int64, call string) {
	if m.DB == nil {
		return
	}
	go func() {
		time.Sleep(unmatchedCallSettle)
		ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
		defer cancel()
		m.placeOutOfOrderCall(ctx, sessionID, sourceID, calledID, callAt, call)
	}()
}

func (m *TranscriptionManager) placeOutOfOrderCall(ctx context.Context, sessionID, sourceID, calledID uuid.UUID, callAt int64, call string) {
	var startedSince bool
	var lastRun int
	if err := m.DB.QueryRowContext(ctx, `SELECT
			EXISTS (SELECT 1 FROM transcription_topics WHERE session_id = $1 AND started_offset_ms >= $2),
			COALESCE((SELECT MAX(sort_order) FROM transcription_topics WHERE session_id = $1 AND status IN ('active', 'done') AND detected_by <> 'missed' AND started_offset_ms IS NOT NULL), -1)`,
		sessionID, callAt).Scan(&startedSince, &lastRun); err != nil || startedSince {
		return // another call was placed meanwhile
	}
	topics, err := m.loadOpenTopics(ctx, sessionID, sourceID)
	if err != nil {
		return
	}
	called := -1
	for i, t := range topics {
		if t.ID == calledID && t.Status == "planned" {
			called = i
		}
	}
	if called < 0 {
		return
	}
	text, err := m.speechBetween(ctx, sessionID, sourceID, callAt, callAt+outOfOrderTitleReach)
	if err != nil {
		return
	}
	chosen := pickOutOfOrderItem(text, topics, called, lastRun)
	extra := ginData{"call": clipCall(call), "checkedOrder": true}
	if chosen != called {
		extra["heardLabel"] = topics[called].Label
	}
	if !m.switchTopic(ctx, sessionID, sourceID, topics[chosen].ID, callAt, "announcement", extra) {
		return
	}
	slog.Info("placed a call naming an earlier item", "sessionId", sessionID, "heard", topics[called].Label, "placed", topics[chosen].Label)
	if m.app != nil {
		m.backdateCall(ctx, sessionID, topics[chosen].ID, m.app.currentTranscriptOffset(ctx, sessionID)-callAt)
	}
	m.applyTopicScope(ctx, sessionID, sourceID)
	m.promoteForTopic(ctx, sessionID, sourceID, topics[chosen].ID, callAt, 0)
}

// backdateCall moves an item's call time back to when the chair called it, for an item
// placed after the fact: "running since" then shows the call, not the moment of placing.
func (m *TranscriptionManager) backdateCall(ctx context.Context, sessionID, topicID uuid.UUID, agoMs int64) {
	if agoMs <= 0 {
		return
	}
	if _, err := m.DB.ExecContext(ctx, `UPDATE transcription_topics SET called_at = called_at - $2 * interval '1 millisecond' WHERE id = $1 AND called_at IS NOT NULL`, topicID, agoMs); err != nil {
		slog.Warn("could not backdate the call of a topic", "topicId", topicID, "error", err)
		return
	}
	m.broadcastTopic(sessionID, topicID)
}

// speechBetween is the transcribed speech of [from, to), kept or not.
func (m *TranscriptionManager) speechBetween(ctx context.Context, sessionID, sourceID uuid.UUID, from, to int64) (string, error) {
	rows, err := m.DB.QueryContext(ctx, `SELECT text FROM (
			SELECT text, start_offset_ms, created_at FROM transcription_segments
			WHERE session_id = $1 AND canonical AND start_offset_ms >= $2 AND start_offset_ms < $3 AND (source_id IS NULL OR source_id = $4)
			UNION ALL
			SELECT text, start_offset_ms, created_at FROM transcription_offscope_segments
			WHERE session_id = $1 AND start_offset_ms >= $2 AND start_offset_ms < $3 AND source_id = $4
		) lines ORDER BY start_offset_ms, created_at`, sessionID, from, to, sourceID)
	if err != nil {
		return "", err
	}
	defer rows.Close()
	var b strings.Builder
	for rows.Next() {
		var line string
		if rows.Scan(&line) == nil {
			b.WriteString(line)
			b.WriteString(" ")
		}
	}
	return b.String(), rows.Err()
}

// pickOutOfOrderItem decides a call naming an earlier item (topics[called]) by the
// title read out after it: one of the next items of the plan wins only when its title
// fits clearly and better than the called item's.
func pickOutOfOrderItem(text string, topics []topicRef, called, lastRun int) int {
	lower := strings.ToLower(text)
	calledScore, _ := titleScore(lower, topics[called].Title)
	best, bestScore := called, calledScore
	seen := 0
	for i, t := range topics {
		if t.Order <= lastRun || t.Status != "planned" {
			continue
		}
		if seen++; seen > outOfOrderAhead {
			break
		}
		if score, enough := titleScore(lower, t.Title); enough && score > bestScore {
			best, bestScore = i, score
		}
	}
	return best
}
