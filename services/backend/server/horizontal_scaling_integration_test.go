package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"net/url"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"justai-backend/config"
	"justai-backend/database"
	"justai-backend/models"
	"justai-backend/security"
)

// scalingTestDatabase creates a migrated scratch database and returns it with
// its connection URL, which the live fanout listener needs.
func scalingTestDatabase(t *testing.T, ctx context.Context) (*sql.DB, string) {
	t.Helper()
	base := os.Getenv("JUSTAI_DATABASE_URL")
	if base == "" {
		t.Skip("JUSTAI_DATABASE_URL is not configured")
	}
	admin, err := sql.Open("postgres", base)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = admin.Close() })
	name := "justai_scaling_test_" + strings.ReplaceAll(uuid.NewString()[:8], "-", "")
	if _, err := admin.ExecContext(ctx, `CREATE DATABASE `+name); err != nil {
		t.Skipf("cannot create a scratch database: %v", err)
	}
	t.Cleanup(func() { _, _ = admin.Exec(`DROP DATABASE IF EXISTS ` + name + ` WITH (FORCE)`) })
	parsed, err := url.Parse(base)
	if err != nil {
		t.Fatal(err)
	}
	parsed.Path = "/" + name
	db, err := database.Open(ctx, parsed.String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	if err := database.RunMigrations(ctx, db); err != nil {
		t.Fatal(err)
	}
	return db, parsed.String()
}

// scalingReplica builds one backend replica's transcription manager.
func scalingReplica(db *sql.DB, databaseURL string) *TranscriptionManager {
	cfg := config.Config{DatabaseURL: databaseURL}
	app := &App{DB: db, Config: cfg, instanceID: uuid.NewString()}
	manager := NewTranscriptionManager(cfg, db, security.NewSecretBox(make([]byte, 32)))
	manager.SetApp(app)
	app.Live = manager
	return manager
}

func insertScalingStreamSource(t *testing.T, ctx context.Context, db *sql.DB) (uuid.UUID, uuid.UUID) {
	t.Helper()
	userID, orgID, sessionID, sourceID := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	for _, q := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, $2, 'Owner')`, []any{userID, userID.String() + "@example.org"}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', $2)`, []any{orgID, "lab-" + orgID.String()[:8]}},
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, 'Sitzung', 'live')`, []any{sessionID, userID, orgID}},
		{`INSERT INTO transcription_sources (id, session_id, name, kind) VALUES ($1, $2, 'Stream', 'stream')`, []any{sourceID, sessionID}},
		{`INSERT INTO transcription_stream_sources (source_id, url_ciphertext, protocol, status) VALUES ($1, '\x00', 'https', 'connected')`, []any{sourceID}},
	} {
		if _, err := db.ExecContext(ctx, q.query, q.args...); err != nil {
			t.Fatalf("%s: %v", q.query, err)
		}
	}
	return sessionID, sourceID
}

func TestStreamSourceLeaseAllowsOneReplicaIntegration(t *testing.T) {
	ctx := context.Background()
	db, databaseURL := scalingTestDatabase(t, ctx)
	first, second := scalingReplica(db, databaseURL), scalingReplica(db, databaseURL)
	_, sourceID := insertScalingStreamSource(t, ctx, db)

	if !first.claimStreamSourceLease(sourceID) {
		t.Fatal("the first replica could not claim a free source")
	}
	if !first.claimStreamSourceLease(sourceID) {
		t.Fatal("the lease holder could not renew its own claim")
	}
	if second.claimStreamSourceLease(sourceID) {
		t.Fatal("a second replica claimed a source that is already captured")
	}

	first.releaseStreamSourceLease(sourceID)
	if !second.claimStreamSourceLease(sourceID) {
		t.Fatal("a released source could not be claimed by another replica")
	}

	// A crashed holder never releases; its lease expires.
	if _, err := db.ExecContext(ctx, `UPDATE transcription_stream_sources SET lease_until = now() - interval '1 second' WHERE source_id = $1`, sourceID); err != nil {
		t.Fatal(err)
	}
	if !first.claimStreamSourceLease(sourceID) {
		t.Fatal("an expired lease was not taken over")
	}
}

func TestStreamSourceLeaseStopsCaptureStoppedElsewhereIntegration(t *testing.T) {
	ctx := context.Background()
	db, databaseURL := scalingTestDatabase(t, ctx)
	replica := scalingReplica(db, databaseURL)
	_, sourceID := insertScalingStreamSource(t, ctx, db)
	if !replica.claimStreamSourceLease(sourceID) {
		t.Fatal("claim failed")
	}
	// The stop request was handled by another replica.
	if _, err := db.ExecContext(ctx, `UPDATE transcription_stream_sources SET status = 'stopped' WHERE source_id = $1`, sourceID); err != nil {
		t.Fatal(err)
	}
	captureCtx, cancel := context.WithCancel(ctx)
	defer cancel()
	done := make(chan struct{})
	go replica.keepStreamSourceLease(captureCtx, sourceID, cancel, done)
	select {
	case <-captureCtx.Done():
	case <-time.After(streamSourceLeaseRenew + 5*time.Second):
		t.Fatal("the capture kept running after its source was stopped")
	}
	<-done
}

type recordingConnection struct {
	mu       sync.Mutex
	messages []models.SocketEnvelope
	closed   bool
}

func (c *recordingConnection) ReadMessage() (int, []byte, error) { select {} }
func (c *recordingConnection) WriteJSON(value any) error {
	encoded, err := json.Marshal(value)
	if err != nil {
		return err
	}
	var envelope models.SocketEnvelope
	if err := json.Unmarshal(encoded, &envelope); err != nil {
		return err
	}
	c.mu.Lock()
	c.messages = append(c.messages, envelope)
	c.mu.Unlock()
	return nil
}
func (c *recordingConnection) WriteControl(int, []byte, time.Time) error { return nil }
func (c *recordingConnection) SetWriteDeadline(time.Time) error          { return nil }
func (c *recordingConnection) SetReadDeadline(time.Time) error           { return nil }
func (c *recordingConnection) SetReadLimit(int64)                        {}
func (c *recordingConnection) SetPongHandler(func(string) error)         {}
func (c *recordingConnection) Close() error {
	c.mu.Lock()
	c.closed = true
	c.mu.Unlock()
	return nil
}

func (c *recordingConnection) snapshot() ([]models.SocketEnvelope, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	return append([]models.SocketEnvelope(nil), c.messages...), c.closed
}

func waitFor(t *testing.T, what string, condition func() bool) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		if condition() {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for %s", what)
}

func TestLiveFanoutReachesClientsOnOtherReplicasIntegration(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	db, databaseURL := scalingTestDatabase(t, ctx)
	producer, viewerReplica := scalingReplica(db, databaseURL), scalingReplica(db, databaseURL)
	producer.startLiveFanout(ctx)
	viewerReplica.startLiveFanout(ctx)

	sessionID, sourceID := uuid.New(), uuid.New()
	viewer := &recordingConnection{}
	capture := &recordingConnection{}
	viewerReplica.register(sessionID, &transcriptionClient{connection: viewer, role: "transcription-viewer"})
	viewerReplica.register(sessionID, &transcriptionClient{connection: capture, role: "transcription", sourceID: sourceID})

	// LISTEN is established asynchronously; repeat a probe until it arrives.
	waitFor(t, "the listener to subscribe", func() bool {
		producer.broadcast(sessionID, "probe", nil)
		time.Sleep(100 * time.Millisecond)
		messages, _ := viewer.snapshot()
		return len(messages) > 0
	})

	small := ginData{"text": "Guten Morgen"}
	large := ginData{"text": strings.Repeat("Bundestag ", 2000)} // above the NOTIFY limit
	producer.broadcast(sessionID, "transcription.segment", small)
	producer.broadcast(sessionID, "transcription.segment", large)
	waitFor(t, "both segments on the other replica", func() bool {
		messages, _ := viewer.snapshot()
		segments := 0
		for _, message := range messages {
			if message.Type == "transcription.segment" {
				segments++
			}
		}
		return segments == 2
	})
	messages, _ := viewer.snapshot()
	var texts []string
	for _, message := range messages {
		if message.Type != "transcription.segment" {
			continue
		}
		data, _ := message.Data.(map[string]any)
		text, _ := data["text"].(string)
		texts = append(texts, text)
		if message.Sequence == 0 {
			t.Fatal("a forwarded event has no hub sequence")
		}
	}
	if len(texts) != 2 || texts[0] != "Guten Morgen" || texts[1] != large["text"] {
		t.Fatalf("forwarded segments out of order or altered: %q", texts)
	}

	producer.closeSource(sessionID, sourceID)
	waitFor(t, "the capture connection to close on the other replica", func() bool {
		_, closed := capture.snapshot()
		return closed
	})
	if _, closed := viewer.snapshot(); closed {
		t.Fatal("closing a source closed a viewer")
	}

	// The producer must not deliver its own events twice.
	local := &recordingConnection{}
	producer.register(sessionID, &transcriptionClient{connection: local, role: "transcription-viewer"})
	producer.broadcast(sessionID, "transcription.segment", small)
	time.Sleep(500 * time.Millisecond)
	if messages, _ := local.snapshot(); len(messages) != 1 {
		t.Fatalf("the producing replica delivered %d copies of its own event", len(messages))
	}
}
