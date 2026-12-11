package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"sync"
	"time"

	"github.com/google/uuid"
)

// topicDiarizationTimeout bounds speaker separation of one agenda item.
const topicDiarizationTimeout = 30 * time.Minute

// topicDiarizationMinAudioMs skips items too short to tell voices apart.
const topicDiarizationMinAudioMs = 5_000

var topicDiarizations sync.Map

var errPCMRangeComplete = errors.New("the requested audio range is complete")

// pcmRangeWriter keeps the bytes [skip, skip+remaining) of a PCM stream written
// across several recordings and reports errPCMRangeComplete once it has them all.
type pcmRangeWriter struct {
	writer    io.Writer
	skip      int64
	remaining int64
}

func (w *pcmRangeWriter) Write(data []byte) (int, error) {
	n := len(data)
	if w.skip > 0 {
		k := min(w.skip, int64(len(data)))
		w.skip -= k
		data = data[k:]
	}
	if len(data) > 0 && w.remaining > 0 {
		k := min(w.remaining, int64(len(data)))
		if _, err := w.writer.Write(data[:k]); err != nil {
			return 0, err
		}
		w.remaining -= k
	}
	if w.remaining == 0 {
		return n, errPCMRangeComplete
	}
	return n, nil
}

// diarizeTopicTranscriptLater separates the speakers of a finished topic's own
// transcript in the background, once per topic at a time.
func (m *TranscriptionManager) diarizeTopicTranscriptLater(sessionID, topicID uuid.UUID) {
	m.startTopicDiarization(sessionID, topicID, false)
}

// startTopicDiarization runs a topic's separation in the background. force is an
// owner's explicit request: it runs although the sitting is processed already or the
// transcript was edited, and keeps the edits' names. It reports whether it started.
func (m *TranscriptionManager) startTopicDiarization(sessionID, topicID uuid.UUID, force bool) bool {
	if _, running := topicDiarizations.LoadOrStore(topicID, struct{}{}); running {
		return false
	}
	go func() {
		defer topicDiarizations.Delete(topicID)
		ctx, cancel := context.WithTimeout(context.Background(), topicDiarizationTimeout)
		defer cancel()
		if err := m.separateTopicSpeakers(ctx, topicID, force); err != nil {
			slog.Warn("topic speaker separation failed", "sessionId", sessionID, "topicId", topicID, "error", err)
			return
		}
		m.broadcastTopic(sessionID, topicID)
	}()
	return true
}

// diarizeTopicTranscript gives a finished topic's own transcript its speakers right
// away. The sitting itself is separated only once capture ends, which can be hours
// after an agenda item finished. The audio of the item is cut from the sitting's
// recording, separated, and its voices are named from the chair's announcements.
//
// The copy stays "untouched" afterwards, so the final processing of the sitting can
// still replace it with the sitting-wide result (consistent voices across items).
func (m *TranscriptionManager) diarizeTopicTranscript(ctx context.Context, topicID uuid.UUID) error {
	return m.separateTopicSpeakers(ctx, topicID, false)
}

func (m *TranscriptionManager) separateTopicSpeakers(ctx context.Context, topicID uuid.UUID, force bool) (resultErr error) {
	var (
		parentID         uuid.UUID
		sourceID, copyID uuid.NullUUID
		start, end       sql.NullInt64
		syncedAt         sql.NullTime
	)
	err := m.DB.QueryRowContext(ctx, `SELECT session_id, source_id, started_offset_ms, ended_offset_ms, transcript_session_id, transcript_synced_at
		FROM transcription_topics WHERE id = $1 AND status = 'done' AND detected_by <> 'missed'`, topicID).
		Scan(&parentID, &sourceID, &start, &end, &copyID, &syncedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if !copyID.Valid || !syncedAt.Valid || !start.Valid || !end.Valid {
		return nil
	}

	// Only when speaker separation was asked for and the sitting has not done it yet;
	// afterwards the copy is rebuilt from the sitting's own result.
	var (
		diarizationID   uuid.NullUUID
		model, language string
		pending         bool
	)
	if err := m.DB.QueryRowContext(ctx, `SELECT s.diarization_endpoint_id, COALESCE(s.diarization_model, ''), s.language,
		COALESCE(p.diarization_status IN ('queued', 'failed', 'processing'), FALSE)
		FROM transcription_sessions s LEFT JOIN transcription_live_processing p ON p.session_id = s.id WHERE s.id = $1`, parentID).
		Scan(&diarizationID, &model, &language, &pending); err != nil {
		return err
	}
	if !diarizationID.Valid && force {
		m.setTopicSpeakerStatus(topicID, "skipped", "", "Speaker separation is not set up for this transcription.")
		return nil
	}
	if !diarizationID.Valid || (!pending && !force) {
		return nil
	}
	editedBefore, err := m.topicTranscriptTouched(ctx, copyID.UUID, syncedAt.Time)
	if err != nil || (editedBefore && !force) {
		return err
	}
	var minSpeakers, maxSpeakers sql.NullInt64
	if err := m.DB.QueryRowContext(ctx, `SELECT speaker_min, speaker_max FROM transcription_topics WHERE id = $1`, topicID).Scan(&minSpeakers, &maxSpeakers); err != nil {
		return err
	}

	// From here the item is separated on its own; its transcript shows each step, and
	// a run that cannot go on says why instead of leaving the item waiting.
	stage := ""
	step := func(next string) {
		stage = next
		m.setTopicSpeakerStatus(topicID, "processing", next, "")
	}
	step(topicSpeakerStageAudio)
	defer func() {
		var skip *topicSpeakersSkipped
		switch {
		case errors.As(resultErr, &skip):
			m.setTopicSpeakerStatus(topicID, "skipped", "", skip.reason)
			resultErr = nil
		case resultErr != nil:
			m.setTopicSpeakerStatus(topicID, "failed", stage, resultErr.Error()) // keeps the step that failed
		default:
			m.setTopicSpeakerStatus(topicID, "completed", "", "")
		}
	}()
	if end.Int64-start.Int64 < topicDiarizationMinAudioMs {
		return &topicSpeakersSkipped{"The topic is too short to tell voices apart."}
	}

	recordings, err := loadTranscriptionRecordings(ctx, m.DB, parentID)
	if err != nil {
		return err
	}
	// The recording of one source is cut; a topic over several sources waits for the
	// sitting's processing, which keeps their voices apart.
	var audioSource uuid.UUID
	for _, r := range recordings {
		if sourceID.Valid && r.SourceID != sourceID.UUID {
			continue
		}
		if audioSource == uuid.Nil {
			audioSource = r.SourceID
		} else if r.SourceID != audioSource {
			return &topicSpeakersSkipped{"The topic was recorded from several sources. Its speakers are separated with the whole sitting once capture ends."}
		}
	}
	if audioSource == uuid.Nil {
		return &topicSpeakersSkipped{"There is no audio recording of this topic to separate speakers from."}
	}

	endpoint, err := m.app.providerEndpoint(ctx, diarizationID.UUID)
	if err != nil {
		return err
	}
	endpoint.DiarizationModel = firstNonEmptyString(model, endpoint.DiarizationModel)
	endpoint.DiarizationMinSpeakers, endpoint.DiarizationMaxSpeakers = int(minSpeakers.Int64), int(maxSpeakers.Int64)

	file, err := os.CreateTemp("", "justai-topic-diarization-*.wav")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	defer file.Close()
	if _, err := file.Write(liveStreamWAVHeader()); err != nil {
		return err
	}
	spans, err := loadRecordingSpans(ctx, m.DB, parentID, audioSource)
	if err != nil {
		return err
	}
	got, audio, readErr := cutTimelinePCM(ctx, spans, start.Int64, end.Int64, file, m.decodeRecordingPCM)
	if readErr != nil {
		slog.Warn("recording skipped for topic speaker separation", "topicId", topicID, "error", readErr)
	}
	if audio < topicDiarizationMinAudioMs*32 {
		if readErr != nil {
			return fmt.Errorf("the topic's audio could not be read: %w", readErr)
		}
		return fmt.Errorf("the recording holds too little audio for this topic")
	}
	size := 44 + got
	if err := finalizeLiveWAV(file, size); err != nil {
		return err
	}
	step(topicSpeakerStageSeparation)
	turns, err := m.diarizeWAVFile(ctx, copyID.UUID, endpoint, file, size, language)
	if err != nil {
		return err
	}

	// The copy may have been rebuilt from the sitting meanwhile (the item's end rebuilds
	// an untouched copy once its last lines arrived), or somebody started working on it.
	// A rebuild is fine: the item's audio is the same, so its voices still fit.
	var nowCopy uuid.NullUUID
	if err := m.DB.QueryRowContext(ctx, `SELECT transcript_session_id, transcript_synced_at FROM transcription_topics WHERE id = $1`, topicID).Scan(&nowCopy, &syncedAt); err != nil {
		return err
	}
	if nowCopy != copyID || !syncedAt.Valid {
		return &topicSpeakersSkipped{"The topic's transcript was replaced while its speakers were separated."}
	}
	if !force {
		if touched, err := m.topicTranscriptTouched(ctx, copyID.UUID, syncedAt.Time); err != nil {
			return err
		} else if touched {
			return &topicSpeakersSkipped{"The topic's transcript was edited while its speakers were separated, so they were not applied."}
		}
	}
	step(topicSpeakerStageNames)
	segments, err := loadTranscriptionSegments(ctx, m.DB, copyID.UUID)
	if err != nil {
		return err
	}
	for i := range segments {
		segments[i].SourceID = nil
	}
	if err := m.applyVideoDiarizationTurns(ctx, copyID.UUID, segments, turns); err != nil {
		return err
	}
	if err := m.nameSpeakersFromTurns(ctx, copyID.UUID); err != nil {
		slog.Warn("topic speakers could not be named from the announcements", "topicId", topicID, "error", err)
	}
	if _, err := m.DB.ExecContext(ctx, `DELETE FROM transcription_speakers sp WHERE sp.session_id = $1 AND sp.name_source <> 'manual'
		AND NOT EXISTS (SELECT 1 FROM transcription_segments seg WHERE seg.speaker_id = sp.id)`, copyID.UUID); err != nil {
		return err
	}
	// Separation is not an edit: the copy may still be rebuilt from the sitting. A copy
	// somebody edited stays edited, so it is never rebuilt over their work.
	if editedBefore {
		if err := m.queueTopicCaptionRun(ctx, parentID, copyID.UUID); err != nil {
			slog.Warn("name caption analysis of a topic could not be queued", "topicId", topicID, "error", err)
		}
		return nil
	}
	result, err := m.DB.ExecContext(ctx, `UPDATE transcription_topics SET transcript_synced_at = clock_timestamp() WHERE id = $1 AND transcript_synced_at = $2`, topicID, syncedAt.Time)
	if err != nil {
		return err
	}
	if n, _ := result.RowsAffected(); n == 0 {
		// Rebuilt while the voices were placed: they went to lines that no longer exist.
		return fmt.Errorf("the topic's transcript was rebuilt while its speakers were applied")
	}
	// A TV capture can read the item's remaining names from the picture right away.
	if err := m.queueTopicCaptionRun(ctx, parentID, copyID.UUID); err != nil {
		slog.Warn("name caption analysis of a topic could not be queued", "topicId", topicID, "error", err)
	}
	return nil
}

// Steps of an item's own speaker separation, kept in speaker_stage while it runs.
const (
	topicSpeakerStageAudio      = "audio"      // cutting the item from the sitting's recording
	topicSpeakerStageSeparation = "separation" // the provider tells the voices apart
	topicSpeakerStageNames      = "names"      // voices are placed on lines and named
)

// topicSpeakersSkipped ends a run that cannot separate the item on its own, with the
// reason shown on the item's transcript.
type topicSpeakersSkipped struct{ reason string }

func (s *topicSpeakersSkipped) Error() string { return s.reason }

// setTopicSpeakerStatus records the progress of an item's own speaker separation and
// tells the item's transcript, which polls its snapshot, through the topic broadcast.
func (m *TranscriptionManager) setTopicSpeakerStatus(topicID uuid.UUID, status, stage, message string) {
	var sessionID uuid.UUID
	if err := m.DB.QueryRow(`UPDATE transcription_topics SET speaker_status = $2, speaker_stage = $3, speaker_error = $4, updated_at = now() WHERE id = $1 RETURNING session_id`,
		topicID, status, stage, truncateRunes(message, 1000)).Scan(&sessionID); err != nil {
		slog.Warn("topic speaker status could not be saved", "topicId", topicID, "error", err)
		return
	}
	m.broadcastTopic(sessionID, topicID)
}

// topicTranscriptTouched: has anybody worked on a topic's transcript since it was copied?
func (m *TranscriptionManager) topicTranscriptTouched(ctx context.Context, copyID uuid.UUID, syncedAt time.Time) (bool, error) {
	var touched bool
	err := m.DB.QueryRowContext(ctx, topicTranscriptTouchedQuery, copyID, syncedAt).Scan(&touched)
	return touched, err
}

// recordingSpan is one recording of a source and where it begins on the session's
// timeline. Recordings made before the start was kept have none.
type recordingSpan struct {
	id      uuid.UUID
	startMs sql.NullInt64
}

func loadRecordingSpans(ctx context.Context, db *sql.DB, sessionID, sourceID uuid.UUID) ([]recordingSpan, error) {
	rows, err := db.QueryContext(ctx, `SELECT id, start_offset_ms FROM transcription_recordings WHERE session_id = $1 AND source_id = $2 ORDER BY created_at`, sessionID, sourceID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var spans []recordingSpan
	for rows.Next() {
		var span recordingSpan
		if err := rows.Scan(&span.id, &span.startMs); err != nil {
			return nil, err
		}
		spans = append(spans, span)
	}
	return spans, rows.Err()
}

type pcmDecoder func(ctx context.Context, recordingID uuid.UUID, output io.Writer) (int64, error)

// cutTimelinePCM writes the audio of [startMs, endMs) on the session timeline as
// 16 kHz mono PCM (32 bytes per millisecond). Each recording is placed at its own
// start, so a pause or reconnect between recordings does not shift the cut; a gap
// becomes silence, so the result stays aligned with the item's offsets. Recordings
// without a known start are taken to continue each other from zero, as before.
// It returns the bytes written, the bytes of real audio among them, and the last
// read error of a recording that could not be read in full.
func cutTimelinePCM(ctx context.Context, spans []recordingSpan, startMs, endMs int64, output io.Writer, decode pcmDecoder) (written, audio int64, readErr error) {
	if endMs <= startMs || len(spans) == 0 {
		return 0, 0, nil
	}
	placed := true
	for _, span := range spans {
		placed = placed && span.startMs.Valid
	}
	if !placed {
		cut := &pcmRangeWriter{writer: output, skip: startMs * 32, remaining: (endMs - startMs) * 32}
		want := cut.remaining
		for _, span := range spans {
			if _, err := decode(ctx, span.id, cut); err != nil && cut.remaining > 0 {
				if ctx.Err() != nil {
					return want - cut.remaining, want - cut.remaining, ctx.Err()
				}
				readErr = err
			}
			if cut.remaining == 0 {
				break
			}
		}
		return want - cut.remaining, want - cut.remaining, readErr
	}
	pos := startMs // the timeline position the output has reached
	silence := make([]byte, 32_000)
	for i, span := range spans {
		begin := span.startMs.Int64
		if begin >= endMs {
			break
		}
		// A later recording begins before the cut: this one ends before it.
		if i+1 < len(spans) && spans[i+1].startMs.Int64 <= pos {
			continue
		}
		for gap := (begin - pos) * 32; gap > 0; {
			n := min(gap, int64(len(silence)))
			if _, err := output.Write(silence[:n]); err != nil {
				return written, audio, err
			}
			gap -= n
			written += n
			pos = max(pos, begin)
		}
		cut := &pcmRangeWriter{writer: output, skip: (pos - begin) * 32, remaining: (endMs - pos) * 32}
		want := cut.remaining
		_, err := decode(ctx, span.id, cut)
		got := want - cut.remaining
		written += got
		audio += got
		pos += got / 32
		if err != nil && cut.remaining > 0 {
			if ctx.Err() != nil {
				return written, audio, ctx.Err()
			}
			// A recording that ends before the item does is not an error by itself;
			// the next recording, or silence, continues it.
			if !errors.Is(err, errPCMRangeComplete) {
				readErr = err
			}
		}
		if pos >= endMs {
			break
		}
	}
	return written, audio, readErr
}
