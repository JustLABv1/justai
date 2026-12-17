package server

import (
	"context"
	"database/sql"
	"encoding/binary"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"justai-backend/middleware"
	"justai-backend/models"
)

// The stream worker saves 16 kHz mono PCM after a 44-byte streaming WAV header.
// Positions below are PCM bytes relative to the beginning of the requested transcript.
type streamPiece struct {
	id               uuid.UUID
	start, end, skip int64
}
type streamTrack struct {
	recording models.TranscriptionRecording
	pieces    []streamPiece
}

func loadStreamTracks(ctx context.Context, db *sql.DB, session uuid.UUID) (map[uuid.UUID]*streamTrack, error) {
	rows, err := db.QueryContext(ctx, `SELECT r.id,r.source_id,r.bytes,r.start_offset_ms,r.expires_at,r.completed_at,
 COALESCE(t.started_offset_ms,0),t.ended_offset_ms
 FROM transcription_recordings r JOIN transcription_sources s ON s.id=r.source_id
 LEFT JOIN transcription_topics t ON t.transcript_session_id=$1
 WHERE r.session_id=COALESCE(t.session_id,$1) AND (t.source_id IS NULL OR t.source_id=r.source_id)
 AND s.kind='stream' AND r.mime_type='audio/wav' AND r.bytes>44
 AND (r.expires_at IS NULL OR r.expires_at>now())
 ORDER BY r.created_at,r.id`, session)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	tracks := map[uuid.UUID]*streamTrack{}
	next := map[uuid.UUID]int64{}
	for rows.Next() {
		var r models.TranscriptionRecording
		var start, end sql.NullInt64
		var origin int64
		if err := rows.Scan(&r.ID, &r.SourceID, &r.Bytes, &start, &r.ExpiresAt, &r.CompletedAt, &origin, &end); err != nil {
			return nil, err
		}
		begin := next[r.SourceID]
		if start.Valid {
			begin = start.Int64 * 32
		}
		limit := begin + r.Bytes - 44
		next[r.SourceID] = limit
		begin -= origin * 32
		limit -= origin * 32
		if end.Valid {
			limit = min(limit, (end.Int64-origin)*32)
		}
		track := tracks[r.SourceID]
		pos := int64(0)
		if track != nil {
			pos = track.recording.Bytes - 44
		}
		from := max(pos, begin)
		if limit <= from {
			continue
		}
		if track == nil {
			r.SessionID = session
			r.PlaybackURL = fmt.Sprintf("/api/v1/transcription/sessions/%s/audio/%s", session, r.SourceID)
			track = &streamTrack{recording: r}
			tracks[r.SourceID] = track
		}
		track.pieces = append(track.pieces, streamPiece{r.ID, from, limit, from - begin})
		track.recording.Bytes = limit + 44
	}
	return tracks, rows.Err()
}

func (a *App) playStreamAudio(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	session, err := uuid.Parse(c.Param("id"))
	source, sourceErr := uuid.Parse(c.Param("sourceId"))
	ctx := c.Request.Context()
	if err != nil || sourceErr != nil || a.authorizeTranscriptionAccess(ctx, session, principal.UserID, accessView) != nil {
		c.Status(404)
		return
	}
	excluded, err := topicCopyNotSelected(ctx, a.DB, session)
	if err != nil || excluded {
		c.Status(404)
		return
	}
	tracks, err := loadStreamTracks(ctx, a.DB, session)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	track := tracks[source]
	if track == nil {
		c.Status(404)
		return
	}
	audio := newStreamWAV(track, func(id uuid.UUID, offset int64) (io.ReadCloser, error) {
		return a.Live.openRecordingAt(ctx, id, offset)
	})
	defer audio.close()
	c.Header("Content-Type", "audio/wav")
	c.Header("Cache-Control", "private, no-store")
	http.ServeContent(c.Writer, c.Request, "recording.wav", time.Time{}, audio)
}

// Jump to the encrypted part containing the requested byte. Legacy single-file
// recordings have no part index and can only be read sequentially.
func (m *TranscriptionManager) openRecordingAt(ctx context.Context, id uuid.UUID, offset int64) (io.ReadCloser, error) {
	r, _, err := m.recordingReader(ctx, id)
	if err != nil {
		return nil, err
	}
	switch r.(type) {
	case *localRecordingReader, *s3RecordingReader:
		var part int
		var before int64
		err = m.DB.QueryRowContext(ctx, `SELECT part, stop-payload_bytes FROM (
 SELECT part,payload_bytes,sum(payload_bytes) OVER (ORDER BY part) AS stop
 FROM transcription_recording_parts WHERE recording_id=$1) p WHERE stop>$2 ORDER BY part LIMIT 1`, id, offset).Scan(&part, &before)
		if err != nil && err != sql.ErrNoRows {
			r.Close()
			return nil, err
		}
		switch reader := r.(type) {
		case *localRecordingReader:
			reader.part = part
		case *s3RecordingReader:
			reader.part = part
		}
		offset -= before
	}
	if _, err = io.CopyN(io.Discard, r, offset); err != nil {
		r.Close()
		return nil, err
	}
	return r, nil
}

type streamWAV struct {
	header []byte
	track  *streamTrack
	pos    int64
	open   func(uuid.UUID, int64) (io.ReadCloser, error)
	reader io.ReadCloser
}

func newStreamWAV(track *streamTrack, open func(uuid.UUID, int64) (io.ReadCloser, error)) *streamWAV {
	h := liveStreamWAVHeader()
	size := track.recording.Bytes
	if size-8 <= 0xffffffff {
		binary.LittleEndian.PutUint32(h[4:], uint32(size-8))
		binary.LittleEndian.PutUint32(h[40:], uint32(size-44))
	}
	return &streamWAV{header: h, track: track, open: open}
}
func (w *streamWAV) close() {
	if w.reader != nil {
		w.reader.Close()
		w.reader = nil
	}
}
func (w *streamWAV) Seek(offset int64, whence int) (int64, error) {
	switch whence {
	case io.SeekStart:
	case io.SeekCurrent:
		offset += w.pos
	case io.SeekEnd:
		offset += w.track.recording.Bytes
	default:
		return 0, fmt.Errorf("invalid seek")
	}
	if offset < 0 {
		return 0, fmt.Errorf("negative position")
	}
	w.close()
	w.pos = offset
	return offset, nil
}
func (w *streamWAV) Read(p []byte) (int, error) {
	if w.pos < 44 {
		n := copy(p, w.header[w.pos:])
		w.pos += int64(n)
		return n, nil
	}
	pos := w.pos - 44
	for _, piece := range w.track.pieces {
		if pos >= piece.end {
			continue
		}
		if pos < piece.start {
			p = p[:min(int64(len(p)), piece.start-pos)]
			clear(p)
			w.pos += int64(len(p))
			return len(p), nil
		}
		if w.reader == nil {
			r, err := w.open(piece.id, 44+piece.skip+pos-piece.start)
			if err != nil {
				return 0, err
			}
			w.reader = r
		}
		n, err := w.reader.Read(p[:min(int64(len(p)), piece.end-pos)])
		w.pos += int64(n)
		if pos+int64(n) == piece.end {
			w.close()
			if err == io.EOF {
				err = nil
			}
		} else if err == io.EOF {
			err = io.ErrUnexpectedEOF
		}
		return n, err
	}
	return 0, io.EOF
}
