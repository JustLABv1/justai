package server

import (
	"cmp"
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/middleware"
	"justai-backend/models"
)

// Controls for owners and editors to put a sitting right by hand, without the chat.

// setTopicRange: POST /transcription/topics/:id/range {"startMs": …, "endMs": …}
// moves an item to begin at a transcript line ("begins here") or to end with one
// ("ends here", startMs left out). Items around it shift as with a chat correction.
func (a *App) setTopicRange(c *gin.Context) {
	topic, ok := a.authorizeTopic(c, accessEdit)
	if !ok {
		return
	}
	var request struct {
		StartMs *int64 `json:"startMs"`
		EndMs   *int64 `json:"endMs"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	if request.StartMs == nil && request.EndMs == nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("give where the item begins or ends"))
		return
	}
	plan := topicCorrection{SessionID: topic.SessionID, Target: topic, Exact: true}
	switch {
	case request.StartMs != nil:
		start, err := a.lineStartAt(c, topic.SessionID, *request.StartMs)
		if err != nil {
			writeError(c, http.StatusBadRequest, err)
			return
		}
		plan.Start = start
	case topic.StartedOffsetMs != nil && topic.DetectedBy != "missed":
		plan.Start = *topic.StartedOffsetMs
	default:
		writeError(c, http.StatusConflict, fmt.Errorf("%s has not begun yet; set where it begins first", topicName(topic)))
		return
	}
	if request.EndMs != nil {
		if *request.EndMs <= plan.Start {
			writeError(c, http.StatusBadRequest, fmt.Errorf("the end must come after the beginning at %s", offsetClock(plan.Start)))
			return
		}
		end := *request.EndMs
		plan.End = &end
	}
	a.moveTopic(c, plan, "transcript")
}

// moveTopic plans and applies a manual range for plan.Target and answers the request.
func (a *App) moveTopic(c *gin.Context, plan topicCorrection, by string) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	topics, err := loadTopics(c, a.DB, plan.SessionID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if err := a.planTopicRange(c, &plan, topics); err != nil {
		writeError(c, http.StatusConflict, err)
		return
	}
	result, err := a.applyTopicPlan(c, principal.UserID, plan, by)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.auditTranscriptionControl(principal.UserID, organizationID, plan.SessionID, "transcription.topic_corrected", map[string]any{"topicId": plan.Target.ID, "label": plan.Target.Label, "startMs": plan.Start, "endMs": plan.End, "by": by})
	c.JSON(http.StatusOK, result)
}

// lineStartAt is the start of the transcript line at offset, so an item always
// begins with a whole line.
func (a *App) lineStartAt(ctx context.Context, sessionID uuid.UUID, offset int64) (int64, error) {
	var start int64
	err := a.DB.QueryRowContext(ctx, `SELECT start_offset_ms FROM transcription_segments WHERE session_id = $1 AND canonical AND start_offset_ms <= $2 AND end_offset_ms > $2 ORDER BY start_offset_ms DESC LIMIT 1`, sessionID, offset).Scan(&start)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, fmt.Errorf("there is no transcript line at %s", offsetClock(offset))
	}
	return start, err
}

// auditTranscriptionControl records a manual repair in the organization's audit log.
func (a *App) auditTranscriptionControl(userID, organizationID, sessionID uuid.UUID, action string, details map[string]any) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_, _ = a.DB.ExecContext(ctx, `INSERT INTO audit_events (user_id, organization_id, action, resource_type, resource_id, details) VALUES ($1, $2, $3, 'transcription_session', $4, $5)`, userID, organizationID, action, sessionID, jsonRaw(details))
}

// assignTranscriptionRange gives every line of a stretch to one speaker: "from here
// on it was …", for a live speaker name that stuck to the following lines.
func (a *App) assignTranscriptionRange(c *gin.Context, sessionID, speakerID uuid.UUID, request transcriptionSegmentAssignmentRequest) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	if *request.FromMs < 0 || (request.ToMs != nil && *request.ToMs <= *request.FromMs) {
		writeError(c, http.StatusBadRequest, fmt.Errorf("the range is invalid"))
		return
	}
	var only any
	if request.OnlySpeaker != "" {
		id, err := uuid.Parse(request.OnlySpeaker)
		if err != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("invalid onlySpeakerId"))
			return
		}
		only = id
	}
	var to any
	if request.ToMs != nil {
		to = *request.ToMs
	}
	var exists bool
	if err := a.DB.QueryRowContext(c, `SELECT EXISTS (SELECT 1 FROM transcription_speakers WHERE id = $1 AND session_id = $2 AND merged_into IS NULL)`, speakerID, sessionID).Scan(&exists); err != nil || !exists {
		writeError(c, http.StatusNotFound, fmt.Errorf("speaker not found"))
		return
	}
	rows, err := a.DB.QueryContext(c, `WITH old AS (
			SELECT id, speaker_id FROM transcription_segments
			WHERE session_id = $1 AND start_offset_ms >= $3 AND ($4::bigint IS NULL OR start_offset_ms < $4) AND ($5::uuid IS NULL OR speaker_id = $5)
			AND speaker_id IS DISTINCT FROM $2 FOR UPDATE
		), changed AS (
			UPDATE transcription_segments s SET speaker_id = $2, updated_at = now() FROM old WHERE s.id = old.id
			RETURNING s.id, old.speaker_id AS before
		)
		INSERT INTO transcription_segment_revisions (change_id, session_id, segment_id, user_id, kind, before_speaker_id, after_speaker_id)
		SELECT $6, $1, id, $7, 'speaker', before, $2 FROM changed RETURNING segment_id`, sessionID, speakerID, *request.FromMs, to, only, uuid.New(), principal.UserID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var ids []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if rows.Scan(&id) == nil {
			ids = append(ids, id)
		}
	}
	_ = rows.Close()
	if len(ids) > 0 {
		a.Live.broadcast(sessionID, "transcription.segments.assigned", ginData{"segmentIds": ids, "speakerId": speakerID})
		a.auditTranscriptionControl(principal.UserID, organizationID, sessionID, "transcription.speaker_range_assigned", map[string]any{"speakerId": speakerID, "fromMs": *request.FromMs, "toMs": request.ToMs, "onlySpeakerId": request.OnlySpeaker, "lines": len(ids)})
	}
	c.JSON(http.StatusOK, gin.H{"speakerId": speakerID, "assigned": len(ids)})
}

// createManualSpeaker adds a speaker the owner named, for lines split off another.
func (a *App) createManualSpeaker(ctx context.Context, sessionID uuid.UUID, name string) (uuid.UUID, error) {
	label := "manual:" + uuid.NewString()[:8]
	var speaker models.TranscriptionSpeaker
	err := a.DB.QueryRowContext(ctx, `INSERT INTO transcription_speakers (session_id, label, color, display_name, name_source) VALUES ($1, $2, $3, $4, 'manual')
		RETURNING id, session_id, label, display_name, color, name_source`, sessionID, label, speakerColor(label), name).
		Scan(&speaker.ID, &speaker.SessionID, &speaker.Label, &speaker.DisplayName, &speaker.Color, &speaker.NameSource)
	if err != nil {
		return uuid.Nil, err
	}
	a.Live.broadcast(sessionID, "transcription.speaker", ginData{"speakerId": speaker.ID, "displayName": speaker.DisplayName, "speaker": speaker})
	return speaker.ID, nil
}

// topicCallCandidate is a place where an item may have been called up.
type topicCallCandidate struct {
	StartMs  int64     `json:"startMs"`
	Text     string    `json:"text"`
	SourceID uuid.UUID `json:"sourceId"`
	// Kept: the call lies in speech outside the selected topics, which goes back into
	// the transcript when the item is recovered there.
	Kept bool `json:"kept"`
}

// searchTopicCall: POST /transcription/topics/:id/search looks for the calls of an item
// that was missed or never recognised, in the transcript and in the speech kept outside
// the selected topics.
func (a *App) searchTopicCall(c *gin.Context) {
	topic, ok := a.authorizeTopic(c, accessEdit)
	if !ok {
		return
	}
	if topic.Status == "active" || (topic.Status == "done" && topic.DetectedBy != "missed") {
		writeError(c, http.StatusConflict, fmt.Errorf("%s was recorded already; move it with “begins here” instead", topicName(topic)))
		return
	}
	ref, err := a.topicRefOf(c, topic)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	candidates := []topicCallCandidate{}
	rows, err := a.DB.QueryContext(c, `SELECT src.id FROM transcription_sources src WHERE src.session_id = $1`, topic.SessionID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var sources []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if rows.Scan(&id) == nil {
			sources = append(sources, id)
		}
	}
	_ = rows.Close()
	for _, sourceID := range sources {
		for _, kept := range []bool{false, true} {
			var lines []offscopeLine
			if kept {
				lines, err = a.Live.offscopeLines(c, topic.SessionID, sourceID, 0)
			} else {
				lines, err = a.transcriptLinesOf(c, topic.SessionID, sourceID)
			}
			if err != nil {
				writeError(c, http.StatusInternalServerError, err)
				return
			}
			for _, hit := range allCalls(lines, ref) {
				candidates = append(candidates, topicCallCandidate{StartMs: hit.At, Text: clipCall(hit.Text), SourceID: sourceID, Kept: kept})
			}
		}
	}
	slices.SortFunc(candidates, func(x, y topicCallCandidate) int { return cmp.Compare(x.StartMs, y.StartMs) })
	if len(candidates) > 20 {
		candidates = candidates[:20]
	}
	c.JSON(http.StatusOK, gin.H{"candidates": candidates})
}

// allCalls finds every call of one item, not only the first.
func allCalls(lines []offscopeLine, ref topicRef) []callHit {
	var hits []callHit
	for from := 0; from < len(lines); {
		found := findCalls(lines[from:], []topicRef{ref})
		if len(found) == 0 {
			break
		}
		hits = append(hits, found[0])
		next := from
		for next < len(lines) && lines[next].Start <= found[0].At {
			next++
		}
		from = next
	}
	return hits
}

func (a *App) transcriptLinesOf(ctx context.Context, sessionID, sourceID uuid.UUID) ([]offscopeLine, error) {
	rows, err := a.DB.QueryContext(ctx, `SELECT COALESCE(NULLIF(edited_text, ''), text), start_offset_ms, end_offset_ms FROM transcription_segments WHERE session_id = $1 AND canonical AND (source_id = $2 OR source_id IS NULL) ORDER BY start_offset_ms, created_at`, sessionID, sourceID)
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

func (a *App) topicRefOf(ctx context.Context, topic models.TranscriptionTopic) (topicRef, error) {
	ref := topicRef{ID: topic.ID, Kind: topic.Kind, Label: topic.Label, Title: topic.Title, Status: "planned", Order: topic.Order}
	var numbers pq.Int64Array
	if err := a.DB.QueryRowContext(ctx, `SELECT numbers FROM transcription_topics WHERE id = $1`, topic.ID).Scan(&numbers); err != nil {
		return ref, err
	}
	for _, n := range numbers {
		ref.Numbers = append(ref.Numbers, int(n))
	}
	return ref, nil
}

// recoverTopicAt: POST /transcription/topics/:id/recover {"startMs": …, "sourceId": …,
// "kept": true} makes a found call the item's beginning. A call in kept speech brings
// that speech back into the transcript up to the next recorded item.
func (a *App) recoverTopicAt(c *gin.Context) {
	topic, ok := a.authorizeTopic(c, accessEdit)
	if !ok {
		return
	}
	var request struct {
		StartMs  int64     `json:"startMs"`
		SourceID uuid.UUID `json:"sourceId"`
		Kept     bool      `json:"kept"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	if request.Kept {
		var end sql.NullInt64
		if err := a.DB.QueryRowContext(c, `SELECT MIN(started_offset_ms) FROM transcription_topics WHERE session_id = $1 AND status IN ('active', 'done') AND detected_by <> 'missed' AND started_offset_ms > $2`, topic.SessionID, request.StartMs).Scan(&end); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		a.Live.promoteOffscope(c, topic.SessionID, request.SourceID, request.StartMs, end.Int64)
	}
	start, err := a.lineStartAt(c, topic.SessionID, request.StartMs)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	a.moveTopic(c, topicCorrection{SessionID: topic.SessionID, Target: topic, Start: start, Exact: true}, "search")
}
