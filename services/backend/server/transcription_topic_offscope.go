package server

import (
	"context"
	"database/sql"
	"errors"
	"log/slog"
	"regexp"
	"strings"
	"sync/atomic"
	"time"

	"github.com/google/uuid"

	"justai-backend/models"
)

// With "only selected topics", speech outside the selected items is not part of the
// transcript. It is still kept for a while ("off scope"), for two reasons: a call the
// live detection missed can be found again over several lines, and the lines of a
// selected item whose call was missed can be recovered into the transcript.

// offscopeRetention is how long speech outside the selected topics is kept.
const offscopeRetention = 48 * time.Hour

// callWindowMs is how far apart the lines of one call may lie.
const callWindowMs = 15_000

type offscopeLine struct {
	Text       string
	Start, End int64
}

// callHit is a call of an agenda item found in a run of lines.
type callHit struct {
	Ref  topicRef
	At   int64 // where the line holding the call began
	Text string
}

// findCalls looks for calls of the given items across consecutive lines. Joining
// up to three lines catches calls the recognizer split in ways the single-line check
// does not expect. Each item is found once, at its first call.
func findCalls(lines []offscopeLine, refs []topicRef) []callHit {
	open := append([]topicRef(nil), refs...)
	var hits []callHit
	for i := 0; i < len(lines); i++ {
		if !opensTopicCall(lines[i].Text) {
			continue
		}
		joined := lines[i].Text
		for j := i + 1; j < len(lines) && j <= i+2 && lines[j].Start-lines[i].End <= callWindowMs; j++ {
			joined += " " + lines[j].Text
		}
		idx := detectTopicAnnouncement(firstCall(joined), open)
		if idx < 0 || open[idx].Status != "planned" {
			continue
		}
		hits = append(hits, callHit{Ref: open[idx], At: lines[i].Start, Text: joined})
		open[idx].Status = "done"
	}
	return hits
}

// firstCall cuts a joined text before a second call, so the detector (which reads
// what follows the last call) sees the call of the line it starts at.
func firstCall(text string) string {
	lower := callText(text)
	calls := topicCallSpans(lower)
	if len(calls) < 2 || len(lower) != len(text) {
		return text
	}
	return text[:calls[1][0]]
}

// keepOffscope stores a line spoken outside the selected topics.
func (m *TranscriptionManager) keepOffscope(ctx context.Context, sessionID, sourceID uuid.UUID, text, rawText string, start, end int64) {
	if _, err := m.DB.ExecContext(ctx, `INSERT INTO transcription_offscope_segments (session_id, source_id, text, raw_text, start_offset_ms, end_offset_ms) VALUES ($1, $2, $3, $4, $5, $6)`, sessionID, sourceID, text, rawText, start, end); err != nil {
		slog.Warn("could not keep speech outside the selected topics", "sessionId", sessionID, "error", err)
	}
}

// purgeOffscope drops speech outside the selected topics once it is old enough.
func (m *TranscriptionManager) purgeOffscope(ctx context.Context) {
	_, _ = m.DB.ExecContext(ctx, `DELETE FROM transcription_offscope_segments WHERE created_at < $1`, time.Now().Add(-offscopeRetention))
}

func (m *TranscriptionManager) offscopeLines(ctx context.Context, sessionID, sourceID uuid.UUID, from int64) ([]offscopeLine, error) {
	rows, err := m.DB.QueryContext(ctx, `SELECT text, start_offset_ms, end_offset_ms FROM transcription_offscope_segments WHERE session_id = $1 AND source_id = $2 AND start_offset_ms >= $3 ORDER BY start_offset_ms, id`, sessionID, sourceID, from)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var lines []offscopeLine
	for rows.Next() {
		var l offscopeLine
		if err := rows.Scan(&l.Text, &l.Start, &l.End); err != nil {
			return nil, err
		}
		lines = append(lines, l)
	}
	return lines, rows.Err()
}

// promoteOffscope moves kept lines from [from, to) into the transcript (to <= 0: open
// ended), so a selected item found late still gets its lines. It returns how many.
func (m *TranscriptionManager) promoteOffscope(ctx context.Context, sessionID, sourceID uuid.UUID, from, to int64) int {
	if m.app == nil {
		return 0
	}
	rows, err := m.DB.QueryContext(ctx, `SELECT id, text, raw_text, start_offset_ms, end_offset_ms FROM transcription_offscope_segments
		WHERE session_id = $1 AND source_id = $2 AND start_offset_ms >= $3 AND ($4 <= 0 OR start_offset_ms < $4) ORDER BY start_offset_ms, id`, sessionID, sourceID, from, to)
	if err != nil {
		return 0
	}
	type kept struct {
		id         int64
		text, raw  string
		start, end int64
	}
	var lines []kept
	for rows.Next() {
		var k kept
		if rows.Scan(&k.id, &k.text, &k.raw, &k.start, &k.end) == nil {
			lines = append(lines, k)
		}
	}
	rows.Close()
	moved := 0
	for _, k := range lines {
		segment, err := m.app.persistTranscriptionSegmentWithRaw(ctx, sessionID, sourceID, k.text, firstNonEmptyString(k.raw, k.text), k.start, k.end)
		if err != nil {
			continue
		}
		_, _ = m.DB.ExecContext(ctx, `DELETE FROM transcription_offscope_segments WHERE id = $1`, k.id)
		m.broadcast(sessionID, "transcription.final", ginData{"sourceId": sourceID, "segment": segment})
		m.observeSpeakers(ctx, sessionID, sourceID, segment.ID, k.text)
		moved++
	}
	return moved
}

// detectInWindow is the second look at a call: over the last few lines together,
// for calls the single-line check missed. It opens the item it finds and returns it.
func (m *TranscriptionManager) detectInWindow(ctx context.Context, sessionID, sourceID uuid.UUID, lines []offscopeLine) (callHit, bool) {
	if len(lines) < 2 {
		return callHit{}, false
	}
	refs, err := m.loadOpenTopics(ctx, sessionID, sourceID)
	if err != nil || len(refs) == 0 {
		return callHit{}, false
	}
	hits := findCalls(lines, refs)
	if len(hits) == 0 {
		return callHit{}, false
	}
	hit := hits[len(hits)-1] // the latest call is the one in force
	m.switchTopic(ctx, sessionID, sourceID, hit.Ref.ID, hit.At, "announcement", ginData{"call": clipCall(hit.Text), "joined": true})
	return hit, true
}

// recoverMissedTopics looks through the kept speech for the calls of selected items
// that would otherwise count as missed (the sitting is already past them). A found item
// gets its range and its lines back. It returns whether anything was recovered.
func (m *TranscriptionManager) recoverMissedTopics(ctx context.Context, sessionID, sourceID uuid.UUID, topics []models.TranscriptionTopic) bool {
	reached := -1
	for _, t := range topics {
		if t.Status == "active" || (t.Status == "done" && t.DetectedBy != "missed") {
			reached = max(reached, t.Order)
		}
	}
	wanted := map[uuid.UUID]bool{}
	for _, t := range topics {
		if t.Status == "planned" && t.Starred && t.Order < reached {
			wanted[t.ID] = true
		}
	}
	if len(wanted) == 0 {
		return false
	}
	lines, err := m.offscopeLines(ctx, sessionID, sourceID, 0)
	if err != nil || len(lines) == 0 {
		return false
	}
	refs, err := m.loadOpenTopics(ctx, sessionID, sourceID)
	if err != nil {
		return false
	}
	var planned []topicRef
	for _, r := range refs {
		if r.Status == "planned" {
			planned = append(planned, r)
		}
	}
	hits := findCalls(lines, planned)
	// Calls that are known already end a recovered range too.
	var bounds []int64
	for _, t := range topics {
		if t.StartedOffsetMs != nil && t.DetectedBy != "missed" {
			bounds = append(bounds, *t.StartedOffsetMs)
		}
	}
	for _, h := range hits {
		bounds = append(bounds, h.At)
	}
	recovered := false
	for _, hit := range hits {
		if !wanted[hit.Ref.ID] {
			continue
		}
		end := lines[len(lines)-1].End
		for _, b := range bounds {
			if b > hit.At && b < end {
				end = b
			}
		}
		result, err := m.DB.ExecContext(ctx, `UPDATE transcription_topics SET status = 'done', started_offset_ms = $2, ended_offset_ms = $3, detected_by = 'recovered', source_id = COALESCE(source_id, $4), updated_at = now() WHERE id = $1 AND status = 'planned'`, hit.Ref.ID, hit.At, end, sourceID)
		if err != nil {
			slog.Warn("could not recover a missed topic", "topicId", hit.Ref.ID, "error", err)
			continue
		}
		if n, _ := result.RowsAffected(); n == 0 {
			continue
		}
		moved := m.promoteOffscope(ctx, sessionID, sourceID, hit.At, end)
		liveStreamEvents.inc("topic_recovered")
		m.logTopicEvent(hit.Ref.ID, uuid.Nil, eventTopicRecovered, ginData{"offsetMs": hit.At, "endOffsetMs": end, "lines": moved, "call": clipCall(hit.Text)})
		slog.Info("recovered a selected agenda item from speech outside the selected topics", "topicId", hit.Ref.ID, "offsetMs", hit.At, "lines", moved)
		m.broadcastTopic(sessionID, hit.Ref.ID)
		m.topicFinished(sessionID, hit.Ref.ID)
		recovered = true
	}
	return recovered
}

// clipCall keeps what the log shows of a call short.
func clipCall(text string) string {
	text = strings.Join(strings.Fields(text), " ")
	if r := []rune(text); len(r) > 300 {
		return string(r[:300]) + "…"
	}
	return text
}

// ---- what the log says about calls that did not open an item ----

var chairCallTrigger = regexp.MustCompile(`(?i)\b((?:ich\s+)?rufe|rufen\s+wir|treten\s+wir\s+ein)\b`)

// unmatchedCall says why a call did not open an item, or "" when it is not worth
// logging: votes, an item already running, and speakers' "wir kommen zu ...".
func unmatchedCall(text string, refs []topicRef) string {
	lower := callText(text)
	calls := topicCallSpans(lower)
	if len(calls) == 0 {
		return ""
	}
	last := calls[len(calls)-1]
	after := lower[last[1]:]
	if topicVote.MatchString(after) {
		return ""
	}
	if len(namedNumbers(topicEPL, after))+len(namedNumbers(topicTOP, after))+len(namedNumbers(topicZP, after)) > 0 {
		return "unknown_number"
	}
	if chairCallTrigger.MatchString(lower[last[0]:last[1]]) {
		return "no_number"
	}
	return ""
}

// heardCalls remembers the last unmatched call logged per source, so a call carried
// over several lines is logged once.
type heardCalls struct {
	last atomic.Pointer[map[uuid.UUID]string]
}

func (h *heardCalls) seen(sourceID uuid.UUID, text string) bool {
	for {
		current := h.last.Load()
		next := map[uuid.UUID]string{}
		if current != nil {
			if (*current)[sourceID] == text {
				return true
			}
			for k, v := range *current {
				next[k] = v
			}
		}
		next[sourceID] = text
		if h.last.CompareAndSwap(current, &next) {
			return false
		}
	}
}

// unmatchedCallWindow is how far back a heard but unmatched call may lie for an item
// started by hand to begin there.
const unmatchedCallWindow = 30 * time.Minute

// lastUnmatchedCall returns the latest call the detector heard but could not place,
// when it came after the last item that started (so it can only be the call of the
// next one) and not long ago. It gives the call's text and transcript offset.
func (m *TranscriptionManager) lastUnmatchedCall(ctx context.Context, sessionID uuid.UUID, now int64) (string, int64, bool) {
	var call string
	var at int64
	err := m.DB.QueryRowContext(ctx, `
		SELECT e.data->>'call', (e.data->>'offsetMs')::bigint
		FROM transcription_events e
		WHERE e.session_id = $1 AND e.kind = $2 AND e.created_at > now() - make_interval(secs => $3)
		  AND (e.data->>'offsetMs') IS NOT NULL
		  AND (e.data->>'offsetMs')::bigint > COALESCE((SELECT MAX(started_offset_ms) FROM transcription_topics WHERE session_id = $1), -1)
		  AND (e.data->>'offsetMs')::bigint <= $4
		ORDER BY e.id DESC LIMIT 1`, sessionID, eventCallUnmatched, unmatchedCallWindow.Seconds(), now).Scan(&call, &at)
	if err != nil {
		return "", 0, false
	}
	return call, at, true
}

// promoteForTopic takes the kept speech of [from, to) into the transcript when the item
// that now owns it is recorded: everything, or only selected items in topics mode.
func (m *TranscriptionManager) promoteForTopic(ctx context.Context, sessionID, sourceID, topicID uuid.UUID, from, to int64) {
	var scope string
	var starred bool
	if err := m.DB.QueryRowContext(ctx, `SELECT COALESCE((SELECT capture_scope FROM transcription_stream_sources WHERE source_id = $2), ''), starred FROM transcription_topics WHERE id = $1`, topicID, sourceID).Scan(&scope, &starred); err != nil {
		return
	}
	if scope == "topics" && !starred {
		return
	}
	m.promoteOffscope(ctx, sessionID, sourceID, from, to)
}

// selectTopicTakenUp: an item someone starts by hand, or whose start someone accepts,
// is wanted. With "only selected topics" an unselected one becomes selected, so its
// speech is recorded from now on and promoteForTopic takes in what was kept of it.
func (m *TranscriptionManager) selectTopicTakenUp(ctx context.Context, sessionID, sourceID, topicID, actorID uuid.UUID) {
	var scope string
	if err := m.DB.QueryRowContext(ctx, `SELECT capture_scope FROM transcription_stream_sources WHERE source_id = $1`, sourceID).Scan(&scope); err != nil || scope != "topics" {
		return
	}
	result, err := m.DB.ExecContext(ctx, `UPDATE transcription_topics SET starred = TRUE, updated_at = now() WHERE id = $1 AND NOT starred`, topicID)
	if err != nil {
		slog.Warn("could not select a topic that was taken up", "topicId", topicID, "error", err)
		return
	}
	if n, _ := result.RowsAffected(); n == 0 {
		return
	}
	m.logTopicEvent(topicID, actorID, eventTopicSelected, ginData{"by": "started"})
	m.broadcastTopic(sessionID, topicID)
}

// unmatchedCallSettle is how long after a call that could not be placed the AI looks
// at it: long enough for the item's title and the first words of the debate to follow.
const unmatchedCallSettle = 45 * time.Second

// checkAfterUnmatchedCall asks the AI about a call heard but not placed, instead of
// waiting until the next item is long overdue. It reads only from that call on, and
// does nothing if some item has started since (the call was placed after all).
func (m *TranscriptionManager) checkAfterUnmatchedCall(sessionID uuid.UUID, callAt int64) {
	if m.app == nil || m.DB == nil {
		return
	}
	go func() {
		time.Sleep(unmatchedCallSettle)
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
		defer cancel()
		var running uuid.UUID
		err := m.DB.QueryRowContext(ctx, `SELECT id FROM transcription_topics
			WHERE session_id = $1 AND status IN ('active', 'done') AND detected_by <> 'missed' AND started_offset_ms IS NOT NULL
			ORDER BY started_offset_ms DESC LIMIT 1`, sessionID).Scan(&running)
		if errors.Is(err, sql.ErrNoRows) {
			// Nothing has run yet, for example when the capture began mid-sitting: the
			// model looks for the call of the first item instead.
			if err := m.proposeFirstTopic(ctx, sessionID, max(0, callAt-topicCallReach), true); err != nil {
				slog.Warn("first topic check after an unmatched call failed", "sessionId", sessionID, "error", err)
			}
			return
		}
		if err != nil {
			return
		}
		var startedAt int64
		if m.DB.QueryRowContext(ctx, `SELECT started_offset_ms FROM transcription_topics WHERE id = $1`, running).Scan(&startedAt) != nil || startedAt >= callAt {
			return
		}
		if err := m.proposeTopicBoundary(ctx, running, max(0, callAt-topicCallReach), true); err != nil {
			slog.Warn("topic check after an unmatched call failed", "sessionId", sessionID, "error", err)
		}
	}()
}
