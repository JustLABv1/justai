package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
)

// A sitting captured for selected topics only is separated topic by topic: each item
// gets its speakers right after it finished, and the sitting takes them over at the
// end. Sending the whole sitting (up to twelve hours of audio) to speaker separation
// once more would take long and can exceed what the provider accepts. Named voices
// are joined across items by their name; unnamed ones stay apart.

// sittingSeparatedByTopic: the capture recorded selected topics only.
func (m *TranscriptionManager) sittingSeparatedByTopic(ctx context.Context, sessionID uuid.UUID) (bool, error) {
	var yes bool
	err := m.DB.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM transcription_stream_sources st JOIN transcription_sources src ON src.id = st.source_id
		WHERE src.session_id = $1 AND st.capture_scope = 'topics')`, sessionID).Scan(&yes)
	return yes, err
}

// diarizeSittingByTopics separates the items that have no speakers yet and copies
// every item's speakers onto the sitting's lines.
func (m *TranscriptionManager) diarizeSittingByTopics(ctx context.Context, sessionID uuid.UUID) error {
	type item struct {
		id            uuid.UUID
		copyID        uuid.NullUUID
		start         int64
		end           sql.NullInt64
		sourceID      uuid.NullUUID
		label, status string
	}
	rows, err := m.DB.QueryContext(ctx, `SELECT id, transcript_session_id, started_offset_ms, ended_offset_ms, source_id, label, speaker_status
		FROM transcription_topics WHERE session_id = $1 AND status = 'done' AND detected_by <> 'missed' AND started_offset_ms IS NOT NULL
		ORDER BY started_offset_ms`, sessionID)
	if err != nil {
		return err
	}
	var items []item
	for rows.Next() {
		var it item
		if err := rows.Scan(&it.id, &it.copyID, &it.start, &it.end, &it.sourceID, &it.label, &it.status); err != nil {
			rows.Close()
			return err
		}
		items = append(items, it)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}

	next, err := m.nextGenericSpeakerNumber(ctx, sessionID)
	if err != nil {
		return err
	}
	var failed []string
	adopted := 0
	for _, it := range items {
		if !it.copyID.Valid {
			copyID, err := m.app.syncTopicTranscript(ctx, it.id, false)
			if errors.Is(err, errTopicNotRecorded) {
				continue
			}
			if err != nil {
				return err
			}
			it.copyID = uuid.NullUUID{UUID: copyID, Valid: true}
		}
		if it.status != "completed" {
			if err := m.diarizeTopicNow(ctx, sessionID, it.id); err != nil {
				if ctx.Err() != nil {
					return ctx.Err()
				}
				slog.Warn("topic speaker separation failed at the end of the sitting", "sessionId", sessionID, "topicId", it.id, "error", err)
				failed = append(failed, firstNonEmptyString(it.label, it.id.String()))
				continue
			}
		}
		n, err := m.adoptTopicSpeakers(ctx, sessionID, it.copyID.UUID, it.start, it.end, it.sourceID, &next)
		if err != nil {
			return err
		}
		if n > 0 {
			adopted++
		}
	}
	if _, err := m.DB.ExecContext(ctx, `DELETE FROM transcription_speakers sp WHERE sp.session_id = $1 AND sp.name_source <> 'manual'
		AND NOT EXISTS (SELECT 1 FROM transcription_segments seg WHERE seg.speaker_id = sp.id)
		AND NOT EXISTS (SELECT 1 FROM transcription_speakers other WHERE other.merged_into = sp.id)`, sessionID); err != nil {
		return err
	}
	if len(failed) > 0 && adopted == 0 {
		return fmt.Errorf("speaker separation failed for %s", strings.Join(failed, ", "))
	}
	return nil
}

// diarizeTopicNow separates one item and waits for it, also when the run started in
// the background after the item finished is still going.
func (m *TranscriptionManager) diarizeTopicNow(ctx context.Context, sessionID, topicID uuid.UUID) error {
	for {
		if _, running := topicDiarizations.LoadOrStore(topicID, struct{}{}); !running {
			break
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(2 * time.Second):
		}
	}
	defer topicDiarizations.Delete(topicID)
	runCtx, cancel := context.WithTimeout(ctx, topicDiarizationTimeout)
	defer cancel()
	if err := m.diarizeTopicTranscript(runCtx, topicID); err != nil {
		return err
	}
	m.broadcastTopic(sessionID, topicID)
	return nil
}

var genericSpeakerLabel = regexp.MustCompile(`(?i)^SPEAKER[_ -]?(\d+)$`)

// nextGenericSpeakerNumber is the first "SPEAKER_nn" number not used in the session.
func (m *TranscriptionManager) nextGenericSpeakerNumber(ctx context.Context, sessionID uuid.UUID) (int, error) {
	rows, err := m.DB.QueryContext(ctx, `SELECT label FROM transcription_speakers WHERE session_id = $1`, sessionID)
	if err != nil {
		return 0, err
	}
	defer rows.Close()
	next := 0
	for rows.Next() {
		var label string
		if err := rows.Scan(&label); err != nil {
			return 0, err
		}
		if match := genericSpeakerLabel.FindStringSubmatch(label); match != nil {
			if n, err := strconv.Atoi(match[1]); err == nil && n >= next {
				next = n + 1
			}
		}
	}
	return next, rows.Err()
}

// adoptTopicSpeakers gives the sitting's lines of one item the speakers of the item's
// own transcript. Lines are matched by their offset, which the copy keeps relative
// to the item's start. A named voice joins the sitting's speaker of the same name;
// an unnamed one gets a new generic label (numbered on from next), since voice 1 of
// one item need not be voice 1 of another. It returns how many lines it changed.
func (m *TranscriptionManager) adoptTopicSpeakers(ctx context.Context, sittingID, copyID uuid.UUID, startMs int64, endMs sql.NullInt64, sourceID uuid.NullUUID, next *int) (int, error) {
	type copySpeaker struct{ label, name, nameSource string }
	speakers := map[uuid.UUID]copySpeaker{}
	rows, err := m.DB.QueryContext(ctx, `SELECT sp.id, t.label, t.display_name, t.name_source FROM transcription_speakers sp
		JOIN transcription_speakers t ON t.id = COALESCE(sp.merged_into, sp.id) WHERE sp.session_id = $1`, copyID)
	if err != nil {
		return 0, err
	}
	for rows.Next() {
		var id uuid.UUID
		var s copySpeaker
		if err := rows.Scan(&id, &s.label, &s.name, &s.nameSource); err != nil {
			rows.Close()
			return 0, err
		}
		speakers[id] = s
	}
	rows.Close()

	// The copy's speaker per line, in order, keyed by the line's offset in the item.
	byOffset := map[int64][]uuid.NullUUID{}
	rows, err = m.DB.QueryContext(ctx, `SELECT start_offset_ms, speaker_id FROM transcription_segments WHERE session_id = $1 AND canonical ORDER BY start_offset_ms, created_at`, copyID)
	if err != nil {
		return 0, err
	}
	for rows.Next() {
		var offset int64
		var speaker uuid.NullUUID
		if err := rows.Scan(&offset, &speaker); err != nil {
			rows.Close()
			return 0, err
		}
		byOffset[offset] = append(byOffset[offset], speaker)
	}
	rows.Close()

	type line struct {
		id      uuid.UUID
		offset  int64
		speaker uuid.NullUUID
	}
	var lines []line
	rows, err = m.DB.QueryContext(ctx, `SELECT id, start_offset_ms, speaker_id FROM transcription_segments s
		WHERE s.session_id = $1 AND s.canonical AND s.start_offset_ms >= $2 AND ($3::bigint IS NULL OR s.start_offset_ms < $3) AND ($4::uuid IS NULL OR s.source_id IS NULL OR s.source_id = $4)
		ORDER BY s.start_offset_ms, s.created_at`, sittingID, startMs, endMs, sourceID)
	if err != nil {
		return 0, err
	}
	for rows.Next() {
		var l line
		if err := rows.Scan(&l.id, &l.offset, &l.speaker); err != nil {
			rows.Close()
			return 0, err
		}
		lines = append(lines, l)
	}
	rows.Close()

	resolved := map[uuid.UUID]uuid.UUID{}
	resolve := func(copySpeakerID uuid.UUID) (uuid.UUID, error) {
		if id, ok := resolved[copySpeakerID]; ok {
			return id, nil
		}
		s, ok := speakers[copySpeakerID]
		if !ok {
			return uuid.Nil, nil
		}
		var id uuid.UUID
		if name := strings.TrimSpace(s.name); name != "" {
			err := m.DB.QueryRowContext(ctx, `SELECT id FROM transcription_speakers WHERE session_id = $1 AND merged_into IS NULL AND lower(display_name) = lower($2) ORDER BY created_at LIMIT 1`, sittingID, name).Scan(&id)
			if errors.Is(err, sql.ErrNoRows) {
				label := "Name · " + name
				err = m.DB.QueryRowContext(ctx, `INSERT INTO transcription_speakers (session_id, label, color, display_name, name_source) VALUES ($1, $2, $3, $4, $5)
					ON CONFLICT (session_id, label) DO UPDATE SET label = EXCLUDED.label RETURNING id`,
					sittingID, label, speakerColor(label), name, firstNonEmptyString(s.nameSource, "ai")).Scan(&id)
			}
			if err != nil {
				return uuid.Nil, err
			}
		} else {
			label := fmt.Sprintf("SPEAKER_%02d", *next)
			*next++
			var err error
			if id, err = m.app.ensureTranscriptionSpeaker(ctx, sittingID, label); err != nil {
				return uuid.Nil, err
			}
		}
		// The sitting shows where the name comes from, too.
		if _, err := m.DB.ExecContext(ctx, `INSERT INTO transcription_speaker_sources(speaker_id,source,name,confidence,evidence,updated_at)
			SELECT $2,source,name,confidence,evidence,updated_at FROM transcription_speaker_sources WHERE speaker_id=$1 ON CONFLICT DO NOTHING`, copySpeakerID, id); err != nil {
			return uuid.Nil, err
		}
		if _, err := m.DB.ExecContext(ctx, `UPDATE transcription_speakers s SET voice_match=c.voice_match,voice_score=c.voice_score
			FROM transcription_speakers c WHERE c.id=$1 AND s.id=$2 AND s.voice_match IS NULL AND c.voice_match IS NOT NULL`, copySpeakerID, id); err != nil {
			return uuid.Nil, err
		}
		resolved[copySpeakerID] = id
		return id, nil
	}

	changed := 0
	for _, l := range lines {
		queue := byOffset[l.offset-startMs]
		if len(queue) == 0 {
			continue
		}
		byOffset[l.offset-startMs] = queue[1:]
		if !queue[0].Valid {
			continue
		}
		speakerID, err := resolve(queue[0].UUID)
		if err != nil {
			return changed, err
		}
		if speakerID == uuid.Nil || (l.speaker.Valid && l.speaker.UUID == speakerID) {
			continue
		}
		if _, err := m.DB.ExecContext(ctx, `UPDATE transcription_segments SET speaker_id = $2, updated_at = now() WHERE id = $1`, l.id, speakerID); err != nil {
			return changed, err
		}
		changed++
	}
	return changed, nil
}
