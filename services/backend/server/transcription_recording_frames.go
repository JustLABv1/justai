package server

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"github.com/google/uuid"
	"golang.org/x/image/draw"

	"justai-backend/streamrelay"
)

// Still images of a live TV source, captured beside its audio recording. They let
// the name caption analysis read who is speaking, as it does for uploaded videos.
// Each image is sealed with the recording's key and stored under its prefix, so it
// shares the recording's retention and deletion.

// liveFrameMaxDistanceMs is how far a requested moment may be from the nearest
// stored image. Images are taken once per relay segment (5 seconds by default).
const liveFrameMaxDistanceMs = 3_000

var errNoLiveFrame = errors.New("no still image was captured near this moment")

func recordingFrameName(offsetMs int64) string { return fmt.Sprintf("frame-%012d", offsetMs) }

// recordingSecret returns where a recording is stored and its unwrapped key.
func (m *TranscriptionManager) recordingSecret(ctx context.Context, recordingID uuid.UUID) (driver, storageKey string, key []byte, err error) {
	var wrapped []byte
	if err = m.DB.QueryRowContext(ctx, `SELECT storage_driver, storage_key, wrapped_key FROM transcription_recordings WHERE id = $1`, recordingID).Scan(&driver, &storageKey, &wrapped); err != nil {
		return
	}
	secret, err := m.Secrets.Decrypt(wrapped)
	if err != nil {
		return
	}
	key, err = base64.RawStdEncoding.DecodeString(secret)
	return
}

// storeRecordingFrame stores one still image at offsetMs of the session timeline.
// Storing the same moment twice keeps the first image.
func (m *TranscriptionManager) storeRecordingFrame(ctx context.Context, recordingID, sessionID uuid.UUID, offsetMs int64, data []byte) error {
	if offsetMs < 0 || !streamrelay.IsJPEG(data) {
		return fmt.Errorf("invalid still image")
	}
	driver, storageKey, key, err := m.recordingSecret(ctx, recordingID)
	if err != nil {
		return err
	}
	sealed, err := sealAudioChunk(key, data)
	if err != nil {
		return err
	}
	switch {
	case driver == "local" && !strings.HasSuffix(storageKey, ".enc"):
		path := filepath.Join(m.Config.Transcription.LocalStoragePath, storageKey, recordingFrameName(offsetMs)+".enc")
		if err := os.WriteFile(path, sealed, 0o600); err != nil {
			return err
		}
	case driver == "s3":
		storage, err := newS3Storage(m.Config)
		if err != nil {
			return err
		}
		if err := storage.put(ctx, storageKey+"/"+recordingFrameName(offsetMs), sealed, "application/octet-stream"); err != nil {
			return err
		}
	default:
		return fmt.Errorf("recording storage does not keep still images")
	}
	_, err = m.DB.ExecContext(ctx, `INSERT INTO transcription_recording_frames (recording_id, session_id, offset_ms, bytes) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`, recordingID, sessionID, offsetMs, len(data))
	return err
}

// liveFrameScope says where a session's still images are. A sitting keeps its own.
// An agenda item's transcript is a copy whose timeline starts at the item: it reads
// the sitting's images, shifted by the item's start and limited to the item.
type liveFrameScope struct {
	session  uuid.UUID
	shiftMs  int64
	from, to int64 // [from, to) on the sitting's timeline; to < 0 means open-ended
}

func loadLiveFrameScope(ctx context.Context, db *sql.DB, sessionID uuid.UUID) (liveFrameScope, error) {
	scope := liveFrameScope{session: sessionID, to: -1}
	var start, end sql.NullInt64
	err := db.QueryRowContext(ctx, `SELECT session_id, started_offset_ms, ended_offset_ms FROM transcription_topics WHERE transcript_session_id = $1 LIMIT 1`, sessionID).Scan(&scope.session, &start, &end)
	if errors.Is(err, sql.ErrNoRows) {
		return liveFrameScope{session: sessionID, to: -1}, nil
	}
	if err != nil {
		return scope, err
	}
	scope.shiftMs, scope.from = start.Int64, start.Int64
	if end.Valid {
		scope.to = end.Int64
	}
	return scope, nil
}

// sessionHasLiveFrames reports whether a session, or the sitting an agenda item's
// transcript was copied from, kept still images for its time.
func sessionHasLiveFrames(ctx context.Context, db *sql.DB, sessionID uuid.UUID) (bool, error) {
	scope, err := loadLiveFrameScope(ctx, db, sessionID)
	if err != nil {
		return false, err
	}
	var yes bool
	err = db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM transcription_recording_frames f JOIN transcription_recordings r ON r.id = f.recording_id
		WHERE f.session_id = $1 AND f.offset_ms >= $2 AND ($3 < 0 OR f.offset_ms < $3) AND (r.expires_at IS NULL OR r.expires_at > now()))`, scope.session, scope.from, scope.to).Scan(&yes)
	return yes, err
}

// liveFrameAt returns the stored still image nearest to offsetMs within
// liveFrameMaxDistanceMs and within [notBefore, notAfter], the speaker's turn, so an
// image never shows the previous or next speaker. notAfter <= notBefore means no
// turn limit.
func (m *TranscriptionManager) liveFrameAt(ctx context.Context, sessionID uuid.UUID, offsetMs, notBefore, notAfter int64) ([]byte, error) {
	scope, err := loadLiveFrameScope(ctx, m.DB, sessionID)
	if err != nil {
		return nil, err
	}
	sessionID, offsetMs = scope.session, offsetMs+scope.shiftMs
	low, high := offsetMs-liveFrameMaxDistanceMs, offsetMs+liveFrameMaxDistanceMs
	if notAfter > notBefore {
		low, high = max(low, notBefore+scope.shiftMs), min(high, notAfter+scope.shiftMs)
	}
	low = max(low, scope.from)
	if scope.to >= 0 {
		high = min(high, scope.to-1) // the next item starts at to
	}
	var recordingID uuid.UUID
	var at int64
	err = m.DB.QueryRowContext(ctx, `SELECT f.recording_id, f.offset_ms FROM transcription_recording_frames f JOIN transcription_recordings r ON r.id = f.recording_id
		WHERE f.session_id = $1 AND f.offset_ms BETWEEN $3 AND $4 AND (r.expires_at IS NULL OR r.expires_at > now())
		ORDER BY abs(f.offset_ms - $2), f.offset_ms LIMIT 1`, sessionID, offsetMs, low, high).Scan(&recordingID, &at)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, errNoLiveFrame
	}
	if err != nil {
		return nil, err
	}
	driver, storageKey, key, err := m.recordingSecret(ctx, recordingID)
	if err != nil {
		return nil, err
	}
	var sealed []byte
	switch driver {
	case "local":
		sealed, err = os.ReadFile(filepath.Join(m.Config.Transcription.LocalStoragePath, storageKey, recordingFrameName(at)+".enc"))
	case "s3":
		var storage *s3Storage
		if storage, err = newS3Storage(m.Config); err == nil {
			var object io.ReadCloser
			if object, err = storage.get(ctx, storageKey+"/"+recordingFrameName(at)); err == nil {
				sealed, err = io.ReadAll(io.LimitReader(object, streamrelay.MaxFrameBytes+64))
				_ = object.Close()
			}
		}
	default:
		err = fmt.Errorf("recording storage driver %q is not supported", driver)
	}
	if err != nil {
		return nil, fmt.Errorf("the still image is no longer available: %w", err)
	}
	return openAudioChunk(key, sealed)
}

// liveCaptionView prepares a stored still image like extractSpeakerCaptionView
// prepares a video frame: the lower half by default, the lower half enlarged for
// "sharp" (live images are small), the whole image for "full". Results stay within
// 1440×810.
func liveCaptionView(data []byte, view string) ([]byte, error) {
	img, err := jpeg.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("the still image could not be read")
	}
	source := img.Bounds()
	if view != "full" {
		source = image.Rect(source.Min.X, source.Min.Y+source.Dy()/2, source.Max.X, source.Max.Y)
	}
	scale := 1.0
	if view == "sharp" {
		scale = 2
	}
	scale = min(scale, 1440/float64(source.Dx()), 810/float64(source.Dy()))
	width, height := max(int(float64(source.Dx())*scale), 1), max(int(float64(source.Dy())*scale), 1)
	if view == "full" && scale == 1 {
		return data, nil
	}
	target := image.NewRGBA(image.Rect(0, 0, width, height))
	draw.CatmullRom.Scale(target, target.Bounds(), img, source, draw.Src, nil)
	var out bytes.Buffer
	if err := jpeg.Encode(&out, target, &jpeg.Options{Quality: 92}); err != nil {
		return nil, err
	}
	return out.Bytes(), nil
}

// liveFrame is a still image received with the audio, positioned by the number of
// PCM bytes the relay had delivered before it.
type liveFrame struct {
	pcmPosition int64
	jpeg        []byte
}

// framePlacer puts relay images on the session timeline while their audio is read.
type framePlacer struct {
	frames  <-chan liveFrame
	pending *liveFrame
}

// place handles the images that belong to the PCM bytes [start, end) of the attempt.
// offsetAtStart is the session offset of byte start. Images of chunks that did not
// advance the timeline (a paused session) or that arrived too late are dropped.
func (p *framePlacer) place(start, end, offsetAtStart int64, counted bool, store func(offsetMs int64, jpeg []byte)) {
	for {
		if p.pending == nil {
			select {
			case frame := <-p.frames:
				p.pending = &frame
			default:
				return
			}
		}
		if p.pending.pcmPosition >= end {
			return
		}
		if counted && store != nil && p.pending.pcmPosition >= start {
			store(offsetAtStart+(p.pending.pcmPosition-start)/32, p.pending.jpeg)
		}
		p.pending = nil
	}
}

// liveFrameStore saves still images in the background so storage latency never
// slows the audio. Images arriving while it is behind are dropped; after repeated
// failures it stops trying for the rest of the attempt.
type liveFrameStore struct {
	queue chan timedFrame
	done  chan struct{}
}

type timedFrame struct {
	offsetMs int64
	jpeg     []byte
}

func (m *TranscriptionManager) startLiveFrameStore(ctx context.Context, recordingID, sessionID uuid.UUID) *liveFrameStore {
	s := &liveFrameStore{queue: make(chan timedFrame, 8), done: make(chan struct{})}
	go func() {
		defer close(s.done)
		failures := 0
		for frame := range s.queue {
			if failures >= 3 || ctx.Err() != nil {
				continue
			}
			if err := m.storeRecordingFrame(ctx, recordingID, sessionID, frame.offsetMs, frame.jpeg); err != nil {
				failures++
				if failures == 3 {
					slog.Warn("still images of a live source are not stored", "sessionId", sessionID, "recordingId", recordingID, "error", err)
				}
				continue
			}
			failures = 0
		}
	}()
	return s
}

func (s *liveFrameStore) add(offsetMs int64, jpeg []byte) {
	select {
	case s.queue <- timedFrame{offsetMs: offsetMs, jpeg: jpeg}:
	default:
	}
}

func (s *liveFrameStore) close() {
	close(s.queue)
	<-s.done
}

// queueLiveCaptionRun starts the name caption analysis a live session asked for in
// its processing settings, once its voices are separated. It runs beside the rest of
// processing; the run is linked to the session's processing so it is queued once.
func (m *TranscriptionManager) queueLiveCaptionRun(ctx context.Context, sessionID uuid.UUID) error {
	options, err := loadSessionCaptionOptions(ctx, m.DB, sessionID)
	if err != nil || options == nil {
		return err
	}
	tx, err := m.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var linked uuid.NullUUID
	if err = tx.QueryRowContext(ctx, `SELECT caption_run_id FROM transcription_live_processing WHERE session_id=$1 FOR UPDATE`, sessionID).Scan(&linked); err != nil {
		return err
	}
	if linked.Valid {
		return nil
	}
	id, err := m.insertLiveCaptionRun(ctx, tx, sessionID, *options)
	if err != nil || id == uuid.Nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, `UPDATE transcription_live_processing SET caption_run_id=$2 WHERE session_id=$1`, sessionID, id); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	m.broadcast(sessionID, "transcription.processing", ginData{"refresh": true})
	return nil
}

// queueTopicCaptionRun reads the names of an agenda item's transcript as soon as its
// own voices are separated, when the sitting asked for names from the picture.
func (m *TranscriptionManager) queueTopicCaptionRun(ctx context.Context, sittingID, copyID uuid.UUID) error {
	options, err := loadSessionCaptionOptions(ctx, m.DB, sittingID)
	if err != nil || options == nil {
		return err
	}
	tx, err := m.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	id, err := m.insertLiveCaptionRun(ctx, tx, copyID, *options)
	if err != nil || id == uuid.Nil {
		return err
	}
	return tx.Commit()
}

// insertLiveCaptionRun queues an analysis of a session's still images. It returns
// uuid.Nil when there is nothing to read: no images, every voice already named, or
// an analysis already running.
func (m *TranscriptionManager) insertLiveCaptionRun(ctx context.Context, tx *sql.Tx, sessionID uuid.UUID, options videoCaptionOptions) (uuid.UUID, error) {
	frames, err := sessionHasLiveFrames(ctx, m.DB, sessionID)
	if err != nil || !frames {
		return uuid.Nil, err
	}
	speakers, err := loadTranscriptionSpeakers(ctx, m.DB, sessionID)
	if err != nil {
		return uuid.Nil, err
	}
	segments, err := loadTranscriptionSegments(ctx, m.DB, sessionID)
	if err != nil {
		return uuid.Nil, err
	}
	planned := planInitialSpeakerCaptionFrames(segments, speakers, options.FrameBudget)
	if len(planned) == 0 {
		return uuid.Nil, nil
	}
	encoded, _ := json.Marshal(planned)
	id := uuid.New()
	result, err := tx.ExecContext(ctx, `INSERT INTO transcription_speaker_caption_runs(id,session_id,endpoint_id,requested_by,organization_id,model,auto_apply,frame_budget,frames)
		SELECT $1,id,$3,user_id,organization_id,$4,$5,$6,$7 FROM transcription_sessions WHERE id=$2
		ON CONFLICT (session_id) WHERE status IN ('queued','processing') DO NOTHING`, id, sessionID, options.EndpointID, options.Model, options.AutoApply, options.FrameBudget, encoded)
	if err != nil {
		return uuid.Nil, err
	}
	if n, _ := result.RowsAffected(); n == 0 {
		return uuid.Nil, nil
	}
	return id, nil
}

// loadSessionCaptionOptions returns a session's saved automatic caption settings.
func loadSessionCaptionOptions(ctx context.Context, db *sql.DB, sessionID uuid.UUID) (*videoCaptionOptions, error) {
	var raw []byte
	if err := db.QueryRowContext(ctx, `SELECT caption_options FROM transcription_sessions WHERE id=$1`, sessionID).Scan(&raw); err != nil {
		return nil, err
	}
	if len(raw) == 0 || string(raw) == "null" {
		return nil, nil
	}
	var options videoCaptionOptions
	if err := json.Unmarshal(raw, &options); err != nil {
		return nil, nil
	}
	return &options, nil
}
