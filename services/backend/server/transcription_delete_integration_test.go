package server

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/config"
	"justai-backend/middleware"
)

// Deleting a transcription must win against the worker that is processing it:
// the worker locks the upload before the session, the delete the other way round.
func TestDeleteTranscriptionWhileProcessing(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	db, databaseURL := scalingTestDatabase(t, ctx)
	manager := scalingReplica(db, databaseURL)
	sessionID, _ := insertScalingStreamSource(t, ctx, db)
	var userID, orgID uuid.UUID
	if err := db.QueryRowContext(ctx, `SELECT user_id, organization_id FROM transcription_sessions WHERE id=$1`, sessionID).Scan(&userID, &orgID); err != nil {
		t.Fatal(err)
	}
	uploadID := uuid.New()
	if _, err := db.ExecContext(ctx, `INSERT INTO transcription_video_uploads (id, session_id, storage_driver, storage_key, multipart_upload_id, file_name, mime_type, expected_bytes, part_size, part_count, status) VALUES ($1,$2,'s3',$3,'m','a.mp4','video/mp4',1,5242880,1,'processing')`, uploadID, sessionID, "video/"+uploadID.String()); err != nil {
		t.Fatal(err)
	}

	var removed atomic.Value
	s3 := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodDelete {
			removed.Store(r.URL.Path)
		}
	}))
	defer s3.Close()
	manager.Config.Transcription = config.TranscriptionConfig{S3Endpoint: s3.URL, S3Region: "us-east-1", S3Bucket: "media", S3AccessKey: "access", S3SecretKey: "secret"}
	workCtx, stopWork := manager.sessionWorkContext(ctx, sessionID)
	defer stopWork()

	worker, err := db.BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer worker.Rollback()
	if _, err := worker.ExecContext(ctx, `SELECT 1 FROM transcription_video_uploads WHERE id=$1 FOR UPDATE`, uploadID); err != nil {
		t.Fatal(err)
	}
	recorder := httptest.NewRecorder()
	done := make(chan struct{})
	go func() {
		defer close(done)
		c, _ := gin.CreateTestContext(recorder)
		c.Request = httptest.NewRequest(http.MethodDelete, "/", nil).WithContext(ctx)
		c.Params = gin.Params{{Key: "id", Value: sessionID.String()}}
		c.Set(middleware.PrincipalKey, middleware.Principal{UserID: userID})
		c.Set(middleware.OrgIDKey, orgID)
		manager.app.deleteTranscriptionSession(c)
		c.Writer.WriteHeaderNow()
	}()
	// Wait until the delete holds the session and is blocked by the upload. It
	// then detects the deadlock first, because it has waited longer.
	for {
		var waiting bool
		if err := db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock')`).Scan(&waiting); err != nil {
			t.Fatal(err)
		}
		if waiting {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	if _, err := worker.ExecContext(ctx, `UPDATE transcription_sessions SET updated_at=now() WHERE id=$1`, sessionID); err != nil {
		t.Logf("worker lost the deadlock: %v", err)
	}
	_ = worker.Commit()
	<-done
	if recorder.Code != http.StatusNoContent {
		t.Fatalf("delete = %d %s", recorder.Code, recorder.Body)
	}
	var left int
	if err := db.QueryRowContext(ctx, `SELECT (SELECT count(*) FROM transcription_sessions WHERE id=$1) + (SELECT count(*) FROM transcription_video_uploads WHERE id=$2)`, sessionID, uploadID).Scan(&left); err != nil || left != 0 {
		t.Fatalf("rows left = %d, %v", left, err)
	}
	if workCtx.Err() == nil {
		t.Fatal("the worker keeps processing a deleted transcription")
	}
	if path, _ := removed.Load().(string); !strings.HasSuffix(path, "/video/"+uploadID.String()) {
		t.Fatalf("stored video was not removed, got %q", path)
	}
	if err := manager.finishVideoJob(ctx, uuid.New(), uploadID, workCtx.Err()); !errors.Is(err, errVideoTranscriptionCancelled) {
		t.Fatalf("finishing a deleted job = %v", err)
	}
}
