package server

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/lib/pq"
)

// A recognised call of the next item is logged twice: the running item finished, the
// called one started, each with its label and how it was found.
func TestTopicSwitchIsLoggedIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	m := &TranscriptionManager{DB: db}

	userID, orgID, sessionID := uuid.New(), uuid.New(), uuid.New()
	first, second, sourceID := uuid.New(), uuid.New(), uuid.New()
	start := time.Date(2026, 12, 10, 12, 30, 0, 0, time.UTC)
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, '115. Sitzung', 'live')`, []any{sessionID, userID, orgID}},
		{`INSERT INTO transcription_sources (id, session_id, name, kind) VALUES ($1, $2, 'Bundestag', 'stream')`, []any{sourceID, sessionID}},
		{`INSERT INTO transcription_topics (id, session_id, topic_key, sort_order, kind, label, numbers, title, planned_start_at, status, started_offset_ms) VALUES
			($1, $3, 's115-top-9', 0, 'TOP', 'TOP 9', $4, 'Bezahlkarte', $5, 'active', 0),
			($2, $3, 's115-top-28', 1, 'TOP', 'TOP 28, ZP 12', $6, 'Überweisungen', $5, 'planned', NULL)`,
			[]any{first, second, sessionID, pq.Array([]int64{9}), start, pq.Array([]int64{28})}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	m.switchTopic(ctx, sessionID, sourceID, second, 120_000, "announcement")

	rows, err := db.QueryContext(ctx, `SELECT kind, data FROM transcription_events WHERE session_id = $1 ORDER BY id`, sessionID)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var got []string
	for rows.Next() {
		var kind string
		var raw []byte
		if err := rows.Scan(&kind, &raw); err != nil {
			t.Fatal(err)
		}
		var data map[string]any
		_ = json.Unmarshal(raw, &data)
		got = append(got, kind+" "+data["label"].(string)+" "+data["by"].(string))
	}
	want := []string{"topic_finished TOP 9 next_topic", "topic_started TOP 28, ZP 12 announcement"}
	if len(got) != len(want) || got[0] != want[0] || got[1] != want[1] {
		t.Fatalf("events = %q, want %q", got, want)
	}
}

// An item's own transcript shows the sitting's entries about the item and about the
// capture while it ran (sitting 116: the log of TOP 27 was empty).
func TestTopicTranscriptShowsItsSittingsLogIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	userID, orgID, sessionID, copyID := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	topicID, otherID := uuid.New(), uuid.New()
	at := time.Date(2026, 12, 11, 12, 0, 0, 0, time.UTC)
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $3, $4, '116. Sitzung', 'completed'), ($2, $3, $4, 'Heizkosten (TOP 27)', 'completed')`, []any{sessionID, copyID, userID, orgID}},
		{`INSERT INTO transcription_topics (id, session_id, topic_key, sort_order, kind, label, title, status, started_offset_ms, ended_offset_ms, detected_by, transcript_session_id) VALUES
			($1, $3, 's116-top-27', 1, 'TOP', 'TOP 27', 'Heizkosten', 'done', 2095000, 5084000, 'manual', $4),
			($2, $3, 's116-top-26', 0, 'TOP', 'TOP 26', 'Wohngeld', 'planned', NULL, NULL, '', NULL)`, []any{topicID, otherID, sessionID, copyID}},
		{`INSERT INTO transcription_events (session_id, kind, data, created_at) VALUES
			($1, 'capture_started', '{}', $2),
			($1, 'topic_started', jsonb_build_object('topicId', $3::text), $2 + interval '40 minutes'),
			($1, 'connection_lost', '{}', $2 + interval '47 minutes'),
			($1, 'topic_moved', jsonb_build_object('topicId', $4::text), $2 + interval '48 minutes'),
			($1, 'topic_finished', jsonb_build_object('topicId', $3::text), $2 + interval '56 minutes'),
			($1, 'capture_finished', '{}', $2 + interval '56 minutes 1 second'),
			($1, 'reconnected', '{}', $2 + interval '70 minutes')`, []any{sessionID, at, topicID, otherID}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	kinds := func(id uuid.UUID) string {
		events, err := loadTranscriptionEvents(ctx, db, id)
		if err != nil {
			t.Fatal(err)
		}
		var out []string
		for _, e := range events {
			out = append(out, e.Kind)
		}
		return strings.Join(out, ",")
	}
	if got := kinds(copyID); got != "topic_started,connection_lost,topic_finished,capture_finished" {
		t.Fatalf("topic transcript log = %s", got)
	}
	if got := kinds(sessionID); strings.Count(got, ",") != 6 {
		t.Fatalf("the sitting's own log changed: %s", got)
	}
}

// Sitting 115: the session was stopped while the capture paused between selected
// items, and the item running before the pause stayed open for good.
func TestStoppingAPausedCaptureFinishesItsTopicIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	m := &TranscriptionManager{DB: db}
	userID, orgID, sessionID, sourceID, topicID := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, '115. Sitzung', 'completed')`, []any{sessionID, userID, orgID}},
		{`INSERT INTO transcription_sources (id, session_id, name, kind, status) VALUES ($1, $2, 'Bundestag', 'stream', 'stopped')`, []any{sourceID, sessionID}},
		{`INSERT INTO transcription_stream_sources (source_id, url_ciphertext, protocol, status, capture_scope) VALUES ($1, '\x00'::bytea, 'https', 'scheduled', 'topics')`, []any{sourceID}},
		{`INSERT INTO transcription_segments (session_id, source_id, text, start_offset_ms, end_offset_ms) VALUES ($1, $2, 'Letzte Zeile', 21000000, 21135000)`, []any{sessionID, sourceID}},
		{`INSERT INTO transcription_topics (id, session_id, source_id, topic_key, sort_order, kind, label, title, status, started_offset_ms, detected_by) VALUES ($1, $2, $3, 's115-top-18', 0, 'TOP', 'TOP 18', 'Luftverkehrsgesetz', 'active', 21000000, 'announcement')`, []any{topicID, sessionID, sourceID}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	m.finishTopicsOfStoppedSession(ctx, sessionID)
	topic, err := loadTopic(ctx, db, topicID)
	if err != nil || topic.Status != "done" || topic.EndedOffsetMs == nil || *topic.EndedOffsetMs != 21135000 {
		t.Fatalf("topic after stop = %+v (%v)", topic, err)
	}
}

func TestSelectedTopicsNotCalledAreMissedWhenTheCaptureEndsIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	m := &TranscriptionManager{DB: db}
	userID, orgID, sessionID, sourceID, otherID := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	selected, unselected, shared := uuid.New(), uuid.New(), uuid.New()
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, '116. Sitzung', 'live')`, []any{sessionID, userID, orgID}},
		{`INSERT INTO transcription_sources (id, session_id, name, kind, status) VALUES ($1, $2, 'Plenum', 'stream', 'connected'), ($3, $2, 'Ausschuss', 'stream', 'connected')`, []any{sourceID, sessionID, otherID}},
		{`INSERT INTO transcription_stream_sources (source_id, url_ciphertext, protocol, status, capture_scope) VALUES ($1, '\x00'::bytea, 'https', 'connected', 'topics'), ($2, '\x00'::bytea, 'https', 'connected', 'topics')`, []any{sourceID, otherID}},
		{`INSERT INTO transcription_topics (id, session_id, source_id, topic_key, sort_order, kind, label, title, status, starred) VALUES
			($1, $4, $5, 's116-top-30', 0, 'TOP', 'TOP 30', 'Wohngeld', 'planned', true),
			($2, $4, $5, 's116-top-31', 1, 'TOP', 'TOP 31', 'Mietpreisbremse', 'planned', false),
			($3, $4, NULL, 's116-top-32', 2, 'TOP', 'TOP 32', 'Heizkosten', 'planned', true)`, []any{selected, unselected, shared, sessionID, sourceID}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	status := func(id uuid.UUID) string {
		topic, err := loadTopic(ctx, db, id)
		if err != nil {
			t.Fatal(err)
		}
		return topic.Status + "/" + topic.DetectedBy
	}

	m.finishTopicsAtStreamEnd(sessionID, sourceID)
	if got := status(selected); got != "done/missed" {
		t.Fatalf("selected item of the ended stream = %s", got)
	}
	if got := status(unselected); got != "planned/" {
		t.Fatalf("unselected item = %s", got)
	}
	if got := status(shared); got != "planned/" {
		t.Fatalf("item shared with a stream still running = %s", got)
	}
	var uncalled bool
	if err := db.QueryRowContext(ctx, `SELECT (data->>'uncalled')::boolean FROM transcription_events WHERE session_id = $1 AND kind = 'topic_missed' AND data->>'topicId' = $2`, sessionID, selected.String()).Scan(&uncalled); err != nil || !uncalled {
		t.Fatalf("missed event uncalled=%v (%v)", uncalled, err)
	}
	var alert string
	_ = db.QueryRowContext(ctx, `SELECT alert FROM transcription_stream_sources WHERE source_id = $1`, sourceID).Scan(&alert)
	if !strings.Contains(alert, "ended before a selected topic was called") {
		t.Fatalf("alert = %q", alert)
	}

	if _, err := db.ExecContext(ctx, `UPDATE transcription_stream_sources SET status = 'stopped' WHERE source_id = $1`, sourceID); err != nil {
		t.Fatal(err)
	}
	m.finishTopicsAtStreamEnd(sessionID, otherID)
	if got := status(shared); got != "done/missed" {
		t.Fatalf("shared item after the last stream ended = %s", got)
	}
}
