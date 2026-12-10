package server

import (
	"context"
	"encoding/json"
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
