package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/middleware"
)

// A recorded sitting is linked with its protocol once the Bundestag publishes it,
// usually a day or two later. Sittings are checked for three weeks after they ended.

const (
	protocolLinkWindow   = 21 * 24 * time.Hour
	protocolLinkRecheck  = 2 * time.Hour
	protocolLinkBatch    = 10
	protocolLinkEvidence = "Plenarprotokoll %d/%d"
)

// protocolTermStarts: the constituent sitting of each electoral term, to tell which
// term a recorded sitting belongs to.
var protocolTermStarts = map[int]time.Time{
	19: time.Date(2017, 10, 24, 0, 0, 0, 0, time.UTC),
	20: time.Date(2021, 10, 26, 0, 0, 0, 0, time.UTC),
	21: time.Date(2025, 3, 25, 0, 0, 0, 0, time.UTC),
}

func protocolTermAt(at time.Time) int {
	term := 0
	for candidate, start := range protocolTermStarts {
		if !at.Before(start) && candidate > term {
			term = candidate
		}
	}
	return term
}

// errNoSitting: the session follows no Bundestag sitting.
var errNoSitting = publicError("no_sitting", "this session does not follow a Bundestag sitting")

// recordedSitting names the sitting a recorded session followed: from the plan the
// stream followed ("bundestag-sitzung-113") or the agenda items it loaded ("s113-…").
func (a *App) recordedSitting(ctx context.Context, sessionID uuid.UUID) (term, number int, err error) {
	var planKey string
	var startedAt sql.NullTime
	err = a.DB.QueryRowContext(ctx, `SELECT COALESCE((SELECT stream.plan_key FROM transcription_stream_sources stream JOIN transcription_sources src ON src.id = stream.source_id
			WHERE src.session_id = s.id AND stream.plan_key LIKE 'bundestag-sitzung-%' ORDER BY src.created_at LIMIT 1), ''), COALESCE(s.started_at, s.created_at)
		FROM transcription_sessions s WHERE s.id = $1`, sessionID).Scan(&planKey, &startedAt)
	if err != nil {
		return 0, 0, err
	}
	number = sittingNumberFromPlanKey(planKey)
	if number == 0 {
		if sittings := a.sessionSittings(ctx, sessionID); len(sittings) == 1 {
			number = sittings[0]
		}
	}
	term = protocolTermAt(startedAt.Time)
	if number == 0 || term == 0 {
		return 0, 0, errNoSitting
	}
	return term, number, nil
}

// protocolLink is what the session view shows about a sitting's protocol.
type protocolLink struct {
	Status            string     `json:"status"`
	Wahlperiode       int        `json:"wahlperiode"`
	Number            int        `json:"number"`
	ProtocolSessionID *uuid.UUID `json:"protocolSessionId,omitempty"`
	Anchors           int        `json:"anchors"`
	AlignedLines      int        `json:"alignedLines"`
	TotalLines        int        `json:"totalLines"`
	WordErrorRate     *float64   `json:"wordErrorRate,omitempty"`
	ComparedWords     int        `json:"comparedWords"`
	NamedSpeakers     int        `json:"namedSpeakers"`
	CheckedAt         time.Time  `json:"checkedAt"`
	LinkedAt          *time.Time `json:"linkedAt,omitempty"`
}

func (a *App) loadProtocolLink(ctx context.Context, sessionID uuid.UUID) (protocolLink, bool, error) {
	var link protocolLink
	var protocolSession uuid.NullUUID
	var wer sql.NullFloat64
	var linkedAt sql.NullTime
	err := a.DB.QueryRowContext(ctx, `SELECT status, wahlperiode, sitting_no, protocol_session_id, anchors, aligned_lines, total_lines, word_error_rate, compared_words, named_speakers, checked_at, linked_at FROM transcription_protocol_links WHERE session_id = $1`, sessionID).
		Scan(&link.Status, &link.Wahlperiode, &link.Number, &protocolSession, &link.Anchors, &link.AlignedLines, &link.TotalLines, &wer, &link.ComparedWords, &link.NamedSpeakers, &link.CheckedAt, &linkedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return link, false, nil
	}
	if err != nil {
		return link, false, err
	}
	if protocolSession.Valid {
		link.ProtocolSessionID = &protocolSession.UUID
	}
	if wer.Valid {
		link.WordErrorRate = &wer.Float64
	}
	if linkedAt.Valid {
		link.LinkedAt = &linkedAt.Time
	}
	return link, true, nil
}

func (a *App) saveProtocolLink(ctx context.Context, sessionID uuid.UUID, link protocolLink) error {
	var wer any
	if link.WordErrorRate != nil {
		wer = *link.WordErrorRate
	}
	_, err := a.DB.ExecContext(ctx, `INSERT INTO transcription_protocol_links (session_id, wahlperiode, sitting_no, protocol_session_id, status, anchors, aligned_lines, total_lines, word_error_rate, compared_words, named_speakers, checked_at, linked_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now(), CASE WHEN $5 IN ('linked', 'unaligned') THEN now() END)
		ON CONFLICT (session_id) DO UPDATE SET wahlperiode = EXCLUDED.wahlperiode, sitting_no = EXCLUDED.sitting_no, protocol_session_id = EXCLUDED.protocol_session_id, status = EXCLUDED.status,
			anchors = EXCLUDED.anchors, aligned_lines = EXCLUDED.aligned_lines, total_lines = EXCLUDED.total_lines, word_error_rate = EXCLUDED.word_error_rate,
			compared_words = EXCLUDED.compared_words, named_speakers = EXCLUDED.named_speakers, checked_at = now(), linked_at = COALESCE(EXCLUDED.linked_at, transcription_protocol_links.linked_at)`,
		sessionID, link.Wahlperiode, link.Number, link.ProtocolSessionID, link.Status, link.Anchors, link.AlignedLines, link.TotalLines, wer, link.ComparedWords, link.NamedSpeakers)
	return err
}

// recordedSegments reads the recording's lines as they read now (edited, else
// polished, else as heard), with merged speakers resolved.
func (a *App) recordedSegments(ctx context.Context, sessionID uuid.UUID) ([]alignSegment, error) {
	rows, err := a.DB.QueryContext(ctx, `SELECT COALESCE(sp.merged_into, sp.id), COALESCE(NULLIF(s.edited_text, ''), NULLIF(s.polished_text, ''), s.text), s.start_offset_ms, s.end_offset_ms
		FROM transcription_segments s LEFT JOIN transcription_speakers sp ON sp.id = s.speaker_id
		WHERE s.session_id = $1 AND s.canonical ORDER BY s.start_offset_ms, s.created_at`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []alignSegment
	for rows.Next() {
		var segment alignSegment
		var speaker uuid.NullUUID
		if err := rows.Scan(&speaker, &segment.Text, &segment.StartMs, &segment.EndMs); err != nil {
			return nil, err
		}
		segment.SpeakerID = speaker.UUID
		out = append(out, segment)
	}
	return out, rows.Err()
}

// linkSessionProtocol links a recorded sitting with its protocol when it is published:
// imports it for the session's owner, gives it the recording's times and names the
// recording's unnamed voices.
func (a *App) linkSessionProtocol(ctx context.Context, sessionID uuid.UUID) (protocolLink, error) {
	term, number, err := a.recordedSitting(ctx, sessionID)
	if err != nil {
		return protocolLink{}, err
	}
	link := protocolLink{Status: "waiting", Wahlperiode: term, Number: number}
	p, err := a.loadPlenaryProtocol(ctx, term, number)
	if errors.Is(err, errProtocolNotPublished) {
		return link, a.saveProtocolLink(ctx, sessionID, link)
	}
	if err != nil {
		var exposed PublicError
		if errors.As(err, &exposed) {
			link.Status = "failed"
			return link, errors.Join(err, a.saveProtocolLink(ctx, sessionID, link))
		}
		return link, err // a network problem: the next check tries again
	}

	var owner, organization uuid.UUID
	var startedAt sql.NullTime
	if err := a.DB.QueryRowContext(ctx, `SELECT user_id, organization_id, started_at FROM transcription_sessions WHERE id = $1`, sessionID).Scan(&owner, &organization, &startedAt); err != nil {
		return link, err
	}
	protocolSession, _, err := a.importPlenaryProtocol(ctx, owner, organization, p)
	if err != nil {
		return link, err
	}
	link.ProtocolSessionID = &protocolSession
	// People the recording is shared with read the official text too: access to the
	// protocol follows the sitting (see transcription_access).

	segments, err := a.recordedSegments(ctx, sessionID)
	if err != nil {
		return link, err
	}
	alignment := alignProtocol(p.Lines, segments)
	link.Anchors, link.AlignedLines, link.TotalLines = alignment.Anchors, alignment.AlignedLines, len(p.Lines)
	if alignment.Anchors < alignMinAnchors {
		link.Status = "unaligned"
		return link, a.saveProtocolLink(ctx, sessionID, link)
	}
	if alignment.WordErrorRate >= 0 {
		link.WordErrorRate = &alignment.WordErrorRate
	}
	link.ComparedWords = alignment.ComparedWords
	if startedAt.Valid {
		if err := a.applyProtocolTimes(ctx, protocolSession, p, alignment, startedAt.Time); err != nil {
			return link, err
		}
	}
	named, err := a.nameSpeakersFromProtocol(ctx, sessionID, p, alignment)
	if err != nil {
		return link, err
	}
	link.NamedSpeakers = named
	link.Status = "linked"
	return link, a.saveProtocolLink(ctx, sessionID, link)
}

// applyProtocolTimes gives the imported protocol the recording's times instead of the
// estimated ones. The protocol starts with its first line: when the recording began
// mid-sitting, that is before the recording did.
func (a *App) applyProtocolTimes(ctx context.Context, protocolSession uuid.UUID, p plenaryProtocol, alignment protocolAlignment, startedAt time.Time) error {
	tx, err := a.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	ids, err := protocolLineIDs(ctx, tx, protocolSession, p)
	if err != nil || ids == nil {
		return err // without ids the lines were changed since the import; leave them be
	}
	lead := max(-alignment.LineStarts[0], 0)
	starts := make([]int64, len(ids))
	ends := make([]int64, len(ids))
	for i := range ids {
		starts[i] = alignment.LineStarts[i] + lead
		ends[i] = alignment.LineEnds[i] + lead
	}
	if _, err := tx.ExecContext(ctx, `UPDATE transcription_segments s SET start_offset_ms = t.start_ms, end_offset_ms = t.end_ms
		FROM unnest($2::uuid[], $3::bigint[], $4::bigint[]) AS t(id, start_ms, end_ms) WHERE s.id = t.id AND s.session_id = $1`,
		protocolSession, pq.Array(ids), pq.Array(starts), pq.Array(ends)); err != nil {
		return err
	}
	for i, item := range p.Items {
		first, last := -1, -1
		for l, line := range p.Lines {
			if line.Item == i {
				if first < 0 {
					first = l
				}
				last = l
			}
		}
		if first < 0 {
			continue
		}
		if _, err := tx.ExecContext(ctx, `UPDATE transcription_topics SET started_offset_ms = $3, ended_offset_ms = $4, updated_at = now() WHERE session_id = $1 AND topic_key = $2`,
			protocolSession, item.Key, starts[first], ends[last]); err != nil {
			return err
		}
	}
	begin := startedAt.Add(-time.Duration(lead) * time.Millisecond)
	end := ends[len(ends)-1]
	if _, err := tx.ExecContext(ctx, `UPDATE transcription_sessions SET started_at = $2, ended_at = $3, updated_at = now() WHERE id = $1`,
		protocolSession, begin, begin.Add(time.Duration(end)*time.Millisecond)); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	a.refreshTopicTranscripts(ctx, protocolSession)
	return nil
}

// protocolLineIDs returns the segment of each protocol line, in the protocol's order,
// or nil when the imported lines no longer match the protocol's. Lines are matched by
// their text and speaker: an earlier link may have left lines sharing a time, which
// the database returns in any order.
func protocolLineIDs(ctx context.Context, tx *sql.Tx, protocolSession uuid.UUID, p plenaryProtocol) ([]string, error) {
	rows, err := tx.QueryContext(ctx, `SELECT s.id, s.text, COALESCE(sp.label, '') FROM transcription_segments s
		LEFT JOIN transcription_speakers sp ON sp.id = s.speaker_id
		WHERE s.session_id = $1 ORDER BY s.start_offset_ms, s.created_at, s.id`, protocolSession)
	if err != nil {
		return nil, err
	}
	type stored struct{ id, text, label string }
	var segments []stored
	for rows.Next() {
		var segment stored
		if err := rows.Scan(&segment.id, &segment.text, &segment.label); err != nil {
			rows.Close()
			return nil, err
		}
		segments = append(segments, segment)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(segments) != len(p.Lines) {
		return nil, nil
	}
	key := func(text, label string) string { return label + "\x00" + text }
	waiting := map[string][]string{}
	for _, segment := range segments {
		k := key(segment.text, segment.label)
		waiting[k] = append(waiting[k], segment.id)
	}
	ids := make([]string, len(p.Lines))
	for i, line := range p.Lines {
		label := ""
		if line.Speaker >= 0 && line.Speaker < len(p.Speakers) {
			label = parliamentSpeakerPrefix + p.Speakers[line.Speaker].displayName()
		}
		k := key(line.Text, label)
		if len(waiting[k]) == 0 {
			// A line was edited: only the stored order is left to go by.
			ids = ids[:0]
			for _, segment := range segments {
				ids = append(ids, segment.id)
			}
			return ids, nil
		}
		ids[i] = waiting[k][0]
		waiting[k] = waiting[k][1:]
	}
	return ids, nil
}

// nameSpeakersFromProtocol names the recording's voices the protocol identifies.
// Names a user gave are kept; names guessed from the chair's announcements give way
// to the protocol.
func (a *App) nameSpeakersFromProtocol(ctx context.Context, sessionID uuid.UUID, p plenaryProtocol, alignment protocolAlignment) (int, error) {
	evidence := fmt.Sprintf(protocolLinkEvidence, p.Wahlperiode, p.Number)
	named := 0
	for speaker, protocolSpeaker := range speakerNamesFromVotes(alignment.Votes) {
		name := p.Speakers[protocolSpeaker].displayName()
		// Kept even where a person named the speaker, to compare.
		if err := recordSpeakerSource(ctx, a.DB, speaker, speakerSourceProtocol, name, 0, evidence); err != nil {
			return named, err
		}
		result, err := a.DB.ExecContext(ctx, `UPDATE transcription_speakers SET profile_id = CASE WHEN display_name = $3 THEN profile_id END, display_name = $3, name_source = 'ai', suggested_name = '', suggestion_evidence = $4, updated_at = now()
			WHERE id = $1 AND session_id = $2 AND name_source IN ('', 'ai') AND display_name IS DISTINCT FROM $3`, speaker, sessionID, name, evidence)
		if err != nil {
			return named, err
		}
		if changed, _ := result.RowsAffected(); changed > 0 {
			named++
		}
	}
	// A recognized voice that agrees with the protocol confirms the profile.
	return named, a.confirmVoiceAgreement(ctx, sessionID)
}

// ---- background ----

// runProtocolLinks checks the recently recorded sittings for their protocols.
func (a *App) runProtocolLinks(ctx context.Context) {
	if a.DB == nil {
		return
	}
	rows, err := a.DB.QueryContext(ctx, `SELECT s.id FROM transcription_sessions s
		LEFT JOIN transcription_protocol_links link ON link.session_id = s.id
		WHERE s.status = 'completed' AND s.archived_at IS NULL AND s.ended_at > now() - $1 * interval '1 second'
		AND (link.session_id IS NULL OR (link.status = 'waiting' AND link.checked_at < now() - $2 * interval '1 second'))
		AND NOT EXISTS (SELECT 1 FROM transcription_protocol_imports imp WHERE imp.session_id = s.id)
		AND NOT EXISTS (SELECT 1 FROM transcription_topics copy WHERE copy.transcript_session_id = s.id)
		AND NOT EXISTS (SELECT 1 FROM transcription_live_processing p WHERE p.session_id = s.id AND p.status IN ('queued', 'processing'))
		AND (EXISTS (SELECT 1 FROM transcription_stream_sources stream JOIN transcription_sources src ON src.id = stream.source_id WHERE src.session_id = s.id AND stream.plan_key LIKE 'bundestag-sitzung-%')
			OR EXISTS (SELECT 1 FROM transcription_topics t WHERE t.session_id = s.id AND t.topic_key ~ '^s[0-9]+-'))
		ORDER BY s.ended_at DESC LIMIT $3`, protocolLinkWindow.Seconds(), protocolLinkRecheck.Seconds(), protocolLinkBatch)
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
		if ctx.Err() != nil {
			return
		}
		link, err := a.linkSessionProtocol(ctx, id)
		if err != nil && !errors.Is(err, errNoSitting) {
			slog.Warn("protocol link failed", "sessionId", id, "error", err)
			continue
		}
		if link.Status == "linked" {
			liveStreamEvents.inc("protocol_linked")
			a.Live.logEvent(id, eventProtocolLinked, ginData{"sittingNo": link.Number, "wordErrorRate": link.WordErrorRate, "namedSpeakers": link.NamedSpeakers})
		}
	}
}

// ---- handlers ----

func (a *App) authorizedProtocolSession(c *gin.Context, need string) (uuid.UUID, bool) {
	sessionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return uuid.Nil, false
	}
	principal, _ := middleware.GetPrincipal(c)
	if err := a.authorizeTranscriptionAccess(c, sessionID, principal.UserID, need); err != nil {
		writeError(c, http.StatusNotFound, err)
		return uuid.Nil, false
	}
	return sessionID, true
}

// getSessionProtocol: GET /transcription/sessions/:id/protocol says whether the
// sitting's protocol is linked, and how well the recording matched it.
func (a *App) getSessionProtocol(c *gin.Context) {
	sessionID, ok := a.authorizedProtocolSession(c, accessView)
	if !ok {
		return
	}
	link, found, err := a.loadProtocolLink(c, sessionID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if found {
		c.JSON(http.StatusOK, gin.H{"eligible": true, "link": link})
		return
	}
	var imported bool
	_ = a.DB.QueryRowContext(c, `SELECT EXISTS (SELECT 1 FROM transcription_protocol_imports WHERE session_id = $1)`, sessionID).Scan(&imported)
	term, number, err := a.recordedSitting(c, sessionID)
	if imported || err != nil {
		c.JSON(http.StatusOK, gin.H{"eligible": false})
		return
	}
	c.JSON(http.StatusOK, gin.H{"eligible": true, "wahlperiode": term, "number": number})
}

// linkSessionProtocolNow: POST /transcription/sessions/:id/protocol checks for the
// protocol right away and links it when it is published.
func (a *App) linkSessionProtocolNow(c *gin.Context) {
	sessionID, ok := a.authorizedProtocolSession(c, accessEdit)
	if !ok {
		return
	}
	ctx, cancel := context.WithTimeout(c, 2*time.Minute)
	defer cancel()
	link, err := a.linkSessionProtocol(ctx, sessionID)
	switch {
	case errors.Is(err, errNoSitting):
		writeError(c, http.StatusUnprocessableEntity, err)
		return
	case err != nil:
		writeProtocolError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"eligible": true, "link": link})
}
