package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/models"
	"justai-backend/provider"
)

// correct_transcription_topic fixes where an agenda item ran when the live detection
// (or its AI fallback) got it wrong: "TOP 3 began at 2:30:40, ZP 2 never ran". The
// model must quote the chair's call as transcribed; the quote is checked against the
// transcript and against the item number it names before the user is asked, and
// nothing changes until the user allows it in the chat.

const topicCorrectionToolName = "correct_transcription_topic"

// topicCorrectionQuoteReach is how far from the given time the quoted call may be.
const topicCorrectionQuoteReach = 3 * 60 * 1000

func isTopicCorrectionTool(name string) bool {
	return name == topicCorrectionToolName
}

func topicCorrectionTool() provider.ToolDefinition {
	return provider.ToolDefinition{
		Name: topicCorrectionToolName,
		Description: "Correct where an agenda item of the attached sitting transcript ran, when the automatic detection put it in the wrong place or missed it. " +
			"Give the item that really ran, the time its call begins (the transcript line's start, h:mm:ss or milliseconds as in [startMs–endMs]) and the chair's calling words exactly as transcribed. " +
			"Items that began earlier end there; items entirely inside the new range did not run there and become planned again. Leave out end unless the user names it: the item then runs to the next recorded item. " +
			"The user must allow the change in the chat; call the tool directly instead of asking in text. One item per call. Afterwards report what changed from the result.",
		Parameters: json.RawMessage(`{"type":"object","properties":{` +
			`"sessionId":{"type":"string","description":"The transcription to change. Leave out when exactly one transcription is attached to this chat."},` +
			`"topic":{"type":"string","minLength":1,"maxLength":200,"description":"The agenda item that really ran, by label (\"TOP 3\", \"ZP 1\", \"EPL 12\") or title."},` +
			`"start":{"type":"string","minLength":1,"maxLength":40,"description":"Where its call begins in the recording: h:mm:ss or milliseconds."},` +
			`"end":{"type":"string","maxLength":40,"description":"Optional end in the recording."},` +
			`"quote":{"type":"string","minLength":8,"maxLength":300,"description":"The chair's calling words as transcribed, for example \"Wir kommen jetzt zum Tagesordnungspunkt. 3 a bis 3 d\"."},` +
			`"reason":{"type":"string","maxLength":300,"description":"One short sentence for the user."}` +
			`},"required":["topic","start","quote"],"additionalProperties":false}`),
	}
}

// addTopicCorrectionTool offers the tool; every call waits for the user's approval.
// Unlike Git changes it is offered with "only selected sources": it changes the
// attached transcript itself and sends nothing elsewhere.
func addTopicCorrectionTool(discovery *voiceToolDiscovery) {
	definition := topicCorrectionTool()
	discovery.Definitions = append(discovery.Definitions, definition)
	discovery.Bindings[definition.Name] = voiceToolBinding{ToolName: definition.Name, Builtin: true, Definition: definition, RequiresApproval: true}
}

// topicCorrection is a checked request, ready to apply.
type topicCorrection struct {
	SessionID   uuid.UUID
	Target      models.TranscriptionTopic
	Start       int64
	End         *int64
	Quote       string
	Changes     []topicSpanChange
	Topics      map[uuid.UUID]models.TranscriptionTopic
	SessionLive bool
	// Exact: Start is the line the owner pointed at, not a time read from the chat.
	Exact bool
}

// prepareTopicCorrection checks a request against the transcript and plans it. It
// changes nothing, so it runs before the user is asked and again when they allow it.
func (a *App) prepareTopicCorrection(ctx context.Context, userID, organizationID, conversationID uuid.UUID, args map[string]any) (topicCorrection, error) {
	var plan topicCorrection
	if !a.platformCapabilityEnabled(ctx, "transcription") {
		return plan, fmt.Errorf("transcription is temporarily disabled by the platform administrator")
	}
	sessionID, err := a.editableChatTranscription(ctx, userID, organizationID, conversationID, args)
	if err != nil {
		return plan, err
	}
	// An item's own transcript is corrected on its sitting.
	var parentID uuid.UUID
	if err := a.DB.QueryRowContext(ctx, `SELECT session_id FROM transcription_topics WHERE transcript_session_id = $1 LIMIT 1`, sessionID).Scan(&parentID); err == nil {
		if a.authorizeTranscriptionAccess(ctx, parentID, userID, accessEdit) != nil {
			return plan, fmt.Errorf("you cannot correct the agenda items of this sitting; it was shared with you read-only")
		}
		sessionID = parentID
	} else if !errors.Is(err, sql.ErrNoRows) {
		return plan, err
	}
	plan.SessionID = sessionID

	topics, err := loadTopics(ctx, a.DB, sessionID)
	if err != nil {
		return plan, err
	}
	if len(topics) == 0 {
		return plan, fmt.Errorf("this transcription has no agenda items")
	}
	plan.Target, err = matchTopic(topics, stringToolArgument(args, "topic"))
	if err != nil {
		return plan, err
	}
	if plan.Start, err = parseRecordingOffset(stringToolArgument(args, "start")); err != nil {
		return plan, fmt.Errorf("start: %w", err)
	}
	if raw := strings.TrimSpace(stringToolArgument(args, "end")); raw != "" {
		end, err := parseRecordingOffset(raw)
		if err != nil {
			return plan, fmt.Errorf("end: %w", err)
		}
		plan.End = &end
	}

	// The quoted call must be in the transcript near the given time; the item then
	// begins with the line holding it.
	quote := normalizeQuote(stringToolArgument(args, "quote"))
	if len([]rune(quote)) < 8 {
		return plan, fmt.Errorf("quote the chair's calling words as transcribed")
	}
	line, err := a.findQuotedLine(ctx, sessionID, plan.Target.SourceID, quote, plan.Start)
	if err != nil {
		return plan, err
	}
	plan.Start = line.StartMs
	plan.Quote = strings.TrimSpace(stringToolArgument(args, "quote"))

	// A call naming another item by number is a wrong correction, however sure the
	// model is (it found the right line before and still picked ZP 2 for TOP 3).
	numbers, err := a.topicNumbers(ctx, sessionID)
	if err != nil {
		return plan, err
	}
	if named := calledTopic(line.Text, quote, topics, numbers); named != nil && named.ID != plan.Target.ID {
		return plan, fmt.Errorf("the quoted call names %s, not %s; correct %s instead or quote the call of %s",
			topicName(*named), topicName(plan.Target), named.Label, plan.Target.Label)
	}

	if err := a.planTopicRange(ctx, &plan, topics); err != nil {
		return plan, err
	}
	return plan, nil
}

// planTopicRange plans moving plan.Target to run from plan.Start (to plan.End). It
// changes nothing.
func (a *App) planTopicRange(ctx context.Context, plan *topicCorrection, topics []models.TranscriptionTopic) error {
	var status string
	var last sql.NullInt64
	if err := a.DB.QueryRowContext(ctx, `SELECT s.status, (SELECT MAX(end_offset_ms) FROM transcription_segments WHERE session_id = s.id AND canonical) FROM transcription_sessions s WHERE s.id = $1`, plan.SessionID).Scan(&status, &last); err != nil {
		return err
	}
	plan.SessionLive = status == "live" || status == "paused" || status == "waiting"
	spans := make([]topicSpan, 0, len(topics))
	plan.Topics = make(map[uuid.UUID]models.TranscriptionTopic, len(topics))
	for _, topic := range topics {
		plan.Topics[topic.ID] = topic
		if topic.DetectedBy == "missed" {
			continue // called up but not captured: it has no range to move
		}
		spans = append(spans, topicSpan{ID: topic.ID, Status: topic.Status, Start: topic.StartedOffsetMs, End: topic.EndedOffsetMs})
	}
	var err error
	slack := int64(topicCorrectionSlack)
	if plan.Exact {
		slack = 0
	}
	plan.Changes, err = planTopicCorrectionWithin(spans, plan.Target.ID, plan.Start, plan.End, plan.SessionLive, last.Int64, slack)
	if err != nil {
		return err
	}
	if !topicCorrectionChangesAnything(*plan) {
		return fmt.Errorf("%s already runs from %s; nothing to change", topicName(plan.Target), offsetClock(plan.Start))
	}
	return nil
}

func topicName(topic models.TranscriptionTopic) string {
	title := topic.Title
	if runes := []rune(title); len(runes) > 80 {
		title = string(runes[:79]) + "…"
	}
	return strings.TrimSpace(topic.Label + " " + title)
}

func topicCorrectionChangesAnything(plan topicCorrection) bool {
	for _, change := range plan.Changes {
		before := plan.Topics[change.ID]
		if change.Reset || before.Status != change.Status || !sameOffset(before.StartedOffsetMs, change.Start) || !sameOffset(before.EndedOffsetMs, change.End) {
			return true
		}
	}
	return false
}

func sameOffset(a, b *int64) bool {
	return (a == nil) == (b == nil) && (a == nil || *a == *b)
}

// findQuotedLine finds the transcript line holding the quote, nearest to the given time.
func (a *App) findQuotedLine(ctx context.Context, sessionID uuid.UUID, sourceID *uuid.UUID, quote string, near int64) (topicAILine, error) {
	var source uuid.NullUUID
	if sourceID != nil {
		source = uuid.NullUUID{UUID: *sourceID, Valid: true}
	}
	rows, err := a.DB.QueryContext(ctx, `SELECT COALESCE(NULLIF(edited_text, ''), text), text, start_offset_ms FROM transcription_segments
		WHERE session_id = $1 AND canonical AND ($2::uuid IS NULL OR source_id IS NULL OR source_id = $2)
		ORDER BY start_offset_ms, created_at`, sessionID, source)
	if err != nil {
		return topicAILine{}, err
	}
	defer rows.Close()
	var (
		best     topicAILine
		found    bool
		distance int64
	)
	for rows.Next() {
		var shown, original string
		var start int64
		if err := rows.Scan(&shown, &original, &start); err != nil {
			return topicAILine{}, err
		}
		text := shown
		if !strings.Contains(normalizeQuote(shown), quote) {
			if !strings.Contains(normalizeQuote(original), quote) {
				continue
			}
			text = original
		}
		d := start - near
		if d < 0 {
			d = -d
		}
		if !found || d < distance {
			best, found, distance = topicAILine{StartMs: start, Text: text}, true, d
		}
	}
	if err := rows.Err(); err != nil {
		return topicAILine{}, err
	}
	if !found {
		return topicAILine{}, fmt.Errorf("the quote was not found in the transcript; quote the calling words exactly as transcribed")
	}
	if distance > topicCorrectionQuoteReach {
		return topicAILine{}, fmt.Errorf("the quote is at %s, not near %s; check the time", offsetClock(best.StartMs), offsetClock(near))
	}
	return best, nil
}

// calledTopic is the item a call names by number, if any. It reads the line up to
// just after the quote, so a later call in the same line does not count.
func calledTopic(line, quote string, topics []models.TranscriptionTopic, numbers map[uuid.UUID][]int) *models.TranscriptionTopic {
	normalized := normalizeQuote(line)
	text := normalized
	if at := strings.Index(normalized, quote); at >= 0 {
		text = normalized[:min(len(normalized), at+len(quote)+80)]
	}
	refs := make([]topicRef, 0, len(topics))
	index := make([]int, 0, len(topics))
	for i, topic := range topics {
		if len(numbers[topic.ID]) == 0 {
			continue
		}
		refs = append(refs, topicRef{ID: topic.ID, Kind: topic.Kind, Numbers: numbers[topic.ID], Label: topic.Label, Title: topic.Title, Status: "planned"})
		index = append(index, i)
	}
	// Only a number decides; the title fallback is too loose to veto the user's choice.
	lower := callText(text)
	calls := topicCallSpans(lower)
	if len(calls) == 0 {
		return nil
	}
	after := lower[calls[len(calls)-1][1]:]
	if len(namedNumbers(topicEPL, after))+len(namedNumbers(topicTOP, after))+len(namedNumbers(topicZP, after)) == 0 {
		return nil
	}
	if i := detectTopicAnnouncement(text, refs); i >= 0 {
		return &topics[index[i]]
	}
	return nil
}

// topicNumbers are the item numbers of a sitting's agenda, as the live detection reads them.
func (a *App) topicNumbers(ctx context.Context, sessionID uuid.UUID) (map[uuid.UUID][]int, error) {
	rows, err := a.DB.QueryContext(ctx, `SELECT id, numbers FROM transcription_topics WHERE session_id = $1`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[uuid.UUID][]int{}
	for rows.Next() {
		var id uuid.UUID
		var raw pq.Int64Array
		if err := rows.Scan(&id, &raw); err != nil {
			return nil, err
		}
		for _, n := range raw {
			out[id] = append(out[id], int(n))
		}
	}
	return out, rows.Err()
}

// applyTopicCorrection runs an allowed correction. The request is checked again, since
// the transcript may have moved on while the user decided.
func (a *App) applyTopicCorrection(ctx context.Context, userID, organizationID, conversationID uuid.UUID, args map[string]any) (json.RawMessage, error) {
	plan, err := a.prepareTopicCorrection(ctx, userID, organizationID, conversationID, args)
	if err != nil {
		return nil, err
	}
	result, err := a.applyTopicPlan(ctx, userID, plan, "chat")
	if err != nil {
		return nil, err
	}
	a.auditTopicCorrection(userID, organizationID, plan, args)
	return json.Marshal(result)
}

// applyTopicPlan writes a checked correction and rebuilds what depends on it. by
// names where it came from (chat, transcript) for the log.
func (a *App) applyTopicPlan(ctx context.Context, userID uuid.UUID, plan topicCorrection, by string) (map[string]any, error) {
	tx, err := a.DB.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	type outcome struct {
		Topic  string `json:"topic"`
		Change string `json:"change"`
	}
	var (
		outcomes        []outcome
		finished        []uuid.UUID
		rebuild         []uuid.UUID
		keptTranscripts []string
	)
	for _, change := range plan.Changes {
		before := plan.Topics[change.ID]
		isTarget := change.ID == plan.Target.ID
		if change.Reset {
			if _, err := tx.ExecContext(ctx, `UPDATE transcription_topics SET status = 'planned', started_offset_ms = NULL, ended_offset_ms = NULL, detected_by = '',
				summary = '', summary_status = 'none', summary_error = '', boundary_status = 'none', boundary_topic_id = NULL, boundary_offset_ms = NULL, boundary_quote = '', boundary_reason = '', boundary_deadline = NULL, boundary_checked_at = NULL, boundary_checked_until_ms = NULL,
				speaker_status = 'none', speaker_stage = '', speaker_error = '', updated_at = now() WHERE id = $1`, change.ID); err != nil {
				return nil, err
			}
			kept, err := releaseTopicTranscript(ctx, tx, before)
			if err != nil {
				return nil, err
			}
			if kept {
				keptTranscripts = append(keptTranscripts, topicName(before))
			}
			outcomes = append(outcomes, outcome{Topic: topicName(before), Change: "did not run here; planned again"})
			continue
		}
		if !isTarget && before.Status == change.Status && sameOffset(before.StartedOffsetMs, change.Start) && sameOffset(before.EndedOffsetMs, change.End) {
			continue
		}
		detectedBy := before.DetectedBy
		if isTarget {
			detectedBy = "manual"
		}
		if _, err := tx.ExecContext(ctx, `UPDATE transcription_topics SET status = $2, started_offset_ms = $3, ended_offset_ms = $4, detected_by = $5,
			source_id = COALESCE(source_id, (SELECT source_id FROM transcription_segments WHERE session_id = $6 AND canonical AND start_offset_ms = $3 LIMIT 1)),
			summary = '', summary_status = CASE WHEN summary_status = 'processing' THEN summary_status ELSE 'none' END, summary_error = '',
			boundary_status = 'none', boundary_topic_id = NULL, boundary_offset_ms = NULL, boundary_quote = '', boundary_reason = '', boundary_deadline = NULL, boundary_checked_at = NULL, boundary_checked_until_ms = NULL,
			speaker_status = 'none', speaker_stage = '', speaker_error = '', updated_at = now() WHERE id = $1`,
			change.ID, change.Status, change.Start, change.End, detectedBy, plan.SessionID); err != nil {
			return nil, err
		}
		description := "runs from " + offsetClock(*change.Start)
		if change.End != nil {
			description += " to " + offsetClock(*change.End)
		} else {
			description += " (still running)"
		}
		outcomes = append(outcomes, outcome{Topic: topicName(before), Change: description})
		if change.Status == "done" {
			finished = append(finished, change.ID)
		} else if before.TranscriptSessionID != nil {
			rebuild = append(rebuild, change.ID)
		}
	}
	// Proposals of other items pointing at an item that moved are void.
	if _, err := tx.ExecContext(ctx, `UPDATE transcription_topics SET boundary_status = 'none', boundary_topic_id = NULL, boundary_offset_ms = NULL, boundary_quote = '', boundary_reason = '', boundary_deadline = NULL
		WHERE session_id = $1 AND boundary_status = 'pending'`, plan.SessionID); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	slog.Info("agenda item corrected", "by", by, "sessionId", plan.SessionID, "topicId", plan.Target.ID, "startMs", plan.Start)

	result := map[string]any{"changed": outcomes, "callLine": offsetClock(plan.Start)}
	if len(keptTranscripts) > 0 {
		result["keptTranscripts"] = "These items' own transcripts were edited by hand, so they were kept as separate transcripts: " + strings.Join(keptTranscripts, "; ")
	}
	if a.Live == nil {
		return result, nil
	}
	a.Live.logTopicEvent(plan.Target.ID, userID, eventTopicCorrected, ginData{"by": by, "startMs": plan.Start, "endMs": plan.End})
	// Each finished item gets its transcript, speakers and summary again; untouched
	// copies are rebuilt from the new range.
	for _, id := range finished {
		a.Live.topicFinished(plan.SessionID, id)
	}
	for _, id := range rebuild {
		a.Live.broadcastTopic(plan.SessionID, id)
	}
	for id := range plan.Topics {
		a.Live.broadcastTopic(plan.SessionID, id)
	}
	var sources []uuid.UUID
	_ = a.DB.QueryRowContext(ctx, `SELECT COALESCE(array_agg(id), '{}') FROM transcription_sources WHERE session_id = $1`, plan.SessionID).Scan(pq.Array(&sources))
	for _, sourceID := range sources {
		a.Live.applyTopicScope(ctx, plan.SessionID, sourceID)
	}
	return result, nil
}

// releaseTopicTranscript detaches the own transcript of an item that did not run. An
// untouched copy holds another item's lines and is removed; one somebody worked on is
// kept as a transcript of its own. It reports whether a copy was kept.
func releaseTopicTranscript(ctx context.Context, tx *sql.Tx, topic models.TranscriptionTopic) (bool, error) {
	if topic.TranscriptSessionID == nil {
		return false, nil
	}
	copyID := *topic.TranscriptSessionID
	var syncedAt sql.NullTime
	if err := tx.QueryRowContext(ctx, `SELECT transcript_synced_at FROM transcription_topics WHERE id = $1`, topic.ID).Scan(&syncedAt); err != nil {
		return false, err
	}
	touched := true
	if syncedAt.Valid {
		if err := tx.QueryRowContext(ctx, topicTranscriptTouchedQuery, copyID, syncedAt.Time).Scan(&touched); err != nil {
			return false, err
		}
	}
	if _, err := tx.ExecContext(ctx, `UPDATE transcription_topics SET transcript_session_id = NULL, transcript_synced_at = NULL WHERE id = $1`, topic.ID); err != nil {
		return false, err
	}
	if touched {
		return true, nil
	}
	_, err := tx.ExecContext(ctx, `DELETE FROM transcription_sessions WHERE id = $1`, copyID)
	return false, err
}

func (a *App) auditTopicCorrection(userID, organizationID uuid.UUID, plan topicCorrection, args map[string]any) {
	auditContext, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	details := map[string]any{"topicId": plan.Target.ID, "label": plan.Target.Label, "startMs": plan.Start, "endMs": plan.End, "quote": plan.Quote, "reason": stringToolArgument(args, "reason")}
	_, _ = a.DB.ExecContext(auditContext, `INSERT INTO audit_events (user_id, organization_id, action, resource_type, resource_id, details) VALUES ($1, $2, 'chat.transcription.topic_corrected', 'transcription_session', $3, $4)`, userID, organizationID, plan.SessionID, jsonRaw(details))
}

// resumeTopicCorrectionApproval applies or drops a correction the user decided on.
func (a *App) resumeTopicCorrectionApproval(ctx context.Context, userID, organizationID, conversationID, messageID uuid.UUID, event chatToolEvent, approved bool, reason string) (*chatToolEvent, uuid.UUID, error) {
	if !approved {
		event.Status = "declined"
		event.Error = firstAssistantUIString(reason, "declined by user")
		a.updateChatToolEvent(ctx, conversationID, messageID, event)
		return &event, messageID, nil
	}
	if !a.claimChatToolApproval(ctx, conversationID, messageID, event) {
		return nil, uuid.Nil, fmt.Errorf("approval is already being processed")
	}
	runContext, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Minute)
	defer cancel()
	result, callErr := a.applyTopicCorrection(runContext, userID, organizationID, conversationID, event.Arguments)
	if callErr != nil {
		event.Status = "failed"
		event.Error = callErr.Error()
	} else {
		event.Status = "completed"
		event.Result = string(result)
		event.ResultPreview = toolResultPreview(result)
		event.Error = ""
	}
	a.updateChatToolEvent(runContext, conversationID, messageID, event)
	return &event, messageID, nil
}
