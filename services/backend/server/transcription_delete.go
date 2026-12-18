package server

import (
	"context"
	"database/sql"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/lib/pq"
)

const (
	transcriptionDeleteAttempts = 5
	transcriptionDeleteTimeout  = 5 * time.Minute
)

type storedTranscriptionFile struct {
	driver, key, multipartID string
	video, uploaded          bool
}

// deleteSession removes a transcription in any state, including while a worker
// is processing it. The rows go first: that is the point after which no worker
// can add anything, so the running work is stopped and the files are removed
// only then. A file that cannot be removed is logged, as nothing refers to it.
func (m *TranscriptionManager) deleteSession(ctx context.Context, sessionID uuid.UUID) error {
	// Leaving the page must not stop the cleanup halfway.
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), transcriptionDeleteTimeout)
	defer cancel()
	m.clearPCMForSession(sessionID)
	// Stop active capture/viewer sockets before deleting the session. This
	// prevents a late audio frame from recreating state after cleanup.
	m.closeSession(sessionID)
	var files []storedTranscriptionFile
	for attempt := 1; ; attempt++ {
		var err error
		if files, err = m.deleteSessionRows(ctx, sessionID); err == nil {
			break
		}
		// Workers lock an upload or analysis before its session, the cascade does
		// the opposite, so Postgres may pick this delete to resolve a deadlock.
		var postgresError *pq.Error
		if attempt == transcriptionDeleteAttempts || !errors.As(err, &postgresError) || postgresError.Code != "40P01" {
			return err
		}
	}
	m.cancelSessionWork(sessionID)
	m.publishLive(liveFanoutEvent{Kind: liveFanoutCancelWork, SessionID: sessionID}, nil)
	for _, file := range files {
		if err := m.deleteStoredFile(ctx, file); err != nil {
			slog.Error("file of a deleted transcription could not be removed", "sessionId", sessionID, "driver", file.driver, "key", file.key, "error", err)
		}
	}
	return nil
}

func (m *TranscriptionManager) deleteSessionRows(ctx context.Context, sessionID uuid.UUID) ([]storedTranscriptionFile, error) {
	tx, err := m.DB.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	// The lock keeps new recordings and uploads from being added after they are listed.
	var locked uuid.UUID
	if err := tx.QueryRowContext(ctx, `SELECT id FROM transcription_sessions WHERE id = $1 FOR UPDATE`, sessionID).Scan(&locked); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	rows, err := tx.QueryContext(ctx, `
		SELECT storage_driver, storage_key, '', false, true FROM transcription_recordings WHERE session_id = $1
		UNION ALL
		SELECT storage_driver, storage_key, multipart_upload_id, true, status NOT IN ('uploading', 'cancelled') FROM transcription_video_uploads WHERE session_id = $1`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var files []storedTranscriptionFile
	for rows.Next() {
		var file storedTranscriptionFile
		if err := rows.Scan(&file.driver, &file.key, &file.multipartID, &file.video, &file.uploaded); err != nil {
			return nil, err
		}
		files = append(files, file)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM transcription_sessions WHERE id = $1`, sessionID); err != nil {
		return nil, err
	}
	return files, tx.Commit()
}

func (m *TranscriptionManager) deleteStoredFile(ctx context.Context, file storedTranscriptionFile) error {
	if !file.video {
		return m.deleteRecordingFiles(ctx, file.driver, file.key)
	}
	storage, err := newS3Storage(m.Config)
	if err != nil {
		return err
	}
	if !file.uploaded {
		// Cancelling can race with completing the upload, so remove both the
		// loose parts and an object that was completed after all.
		if err := storage.abortMultipart(ctx, file.key, file.multipartID); err != nil && !s3ErrorHasStatus(err, http.StatusNotFound) {
			return err
		}
	}
	return storage.delete(ctx, file.key)
}

// sessionWorkContext returns a context that ends when the session is deleted,
// on this or any other replica.
func (m *TranscriptionManager) sessionWorkContext(ctx context.Context, sessionID uuid.UUID) (context.Context, context.CancelFunc) {
	workCtx, cancel := context.WithCancel(ctx)
	key := new(byte)
	m.sessionWorkMu.Lock()
	defer m.sessionWorkMu.Unlock()
	if m.sessionWork == nil {
		m.sessionWork = make(map[uuid.UUID]map[*byte]context.CancelFunc)
	}
	if m.sessionWork[sessionID] == nil {
		m.sessionWork[sessionID] = make(map[*byte]context.CancelFunc)
	}
	m.sessionWork[sessionID][key] = cancel
	return workCtx, func() {
		cancel()
		m.sessionWorkMu.Lock()
		defer m.sessionWorkMu.Unlock()
		delete(m.sessionWork[sessionID], key)
		if len(m.sessionWork[sessionID]) == 0 {
			delete(m.sessionWork, sessionID)
		}
	}
}

func (m *TranscriptionManager) cancelSessionWork(sessionID uuid.UUID) {
	m.sessionWorkMu.Lock()
	defer m.sessionWorkMu.Unlock()
	for _, cancel := range m.sessionWork[sessionID] {
		cancel()
	}
}
