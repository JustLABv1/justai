package server

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/lib/pq"
)

// A plan read by an older parser keyed "TOP 29, ZP 13" as s115-top-29-13 with the ZP
// number among the TOP numbers. Syncing the corrected plan must move that topic (and its
// selection) to the new key and fix its numbers, not add a second one.
func TestSyncTopicsRekeysAnOlderReadingIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)

	userID, orgID, sessionID := uuid.New(), uuid.New(), uuid.New()
	start := time.Date(2026, 12, 10, 12, 45, 0, 0, time.UTC)
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, '115. Sitzung', 'waiting')`, []any{sessionID, userID, orgID}},
		{`INSERT INTO transcription_topics (session_id, topic_key, sort_order, kind, label, numbers, title, planned_start_at, starred) VALUES
			($1, 's115-top-29-13', 4, 'TOP', 'TOP 29, 13', $2, 'ZP Abschließende Beratungen ohne Aussprache', $3, TRUE)`, []any{sessionID, pq.Array([]int64{29, 13}), start}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	items := []planItem{{Key: "s115-top-29", SessionNo: 115, Kind: "TOP", Numbers: []int{29}, Label: "TOP 29, ZP 13",
		Title: "Abschließende Beratungen ohne Aussprache", StartAt: start, EndAt: start.Add(20 * time.Minute)}}
	if _, err := syncTopics(ctx, db, sessionID, uuid.Nil, items); err != nil {
		t.Fatal(err)
	}
	var count int
	var key, label, title string
	var starred bool
	var numbers pq.Int64Array
	if err := db.QueryRowContext(ctx, `SELECT count(*) OVER (), topic_key, label, numbers, title, starred FROM transcription_topics WHERE session_id = $1`, sessionID).
		Scan(&count, &key, &label, &numbers, &title, &starred); err != nil {
		t.Fatal(err)
	}
	if count != 1 || key != "s115-top-29" || label != "TOP 29, ZP 13" || len(numbers) != 1 || numbers[0] != 29 || !starred || title != items[0].Title {
		t.Fatalf("topic = %d %s %q %v %q starred=%v", count, key, label, numbers, title, starred)
	}
}

// The Bundestag renumbered an item after the session was created ("TOP 23" became
// "TOP 28, ZP 12"). The old topic goes, and its selection moves to the current item;
// a stale topic that is already running stays.
func TestSyncTopicsPrunesRenumberedItemsIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)

	userID, orgID, sessionID := uuid.New(), uuid.New(), uuid.New()
	start := time.Date(2026, 12, 10, 12, 30, 0, 0, time.UTC)
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, '115. Sitzung', 'waiting')`, []any{sessionID, userID, orgID}},
		{`INSERT INTO transcription_topics (session_id, topic_key, sort_order, kind, label, numbers, title, planned_start_at, starred) VALUES
			($1, 's115-top-23', 3, 'TOP', 'TOP 23', $2, 'Überweisungen im vereinfachten Verfahren', $3, TRUE),
			($1, 's115-top-6', 0, 'TOP', 'TOP 6', $4, 'Modernisierung des Städtebaurechts', $3, FALSE)`,
			[]any{sessionID, pq.Array([]int64{23}), start, pq.Array([]int64{6})}},
		{`INSERT INTO transcription_topics (session_id, topic_key, sort_order, kind, label, numbers, title, planned_start_at, status, started_offset_ms) VALUES
			($1, 's115-top-14', 9, 'TOP', 'TOP 14', $2, 'Chipproduktion in Deutschland', $3, 'active', 0)`,
			[]any{sessionID, pq.Array([]int64{14}), start}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	later := start.Add(70 * time.Minute)
	items := []planItem{{Key: "s115-top-28", SessionNo: 115, Kind: "TOP", Numbers: []int{28}, Label: "TOP 28, ZP 12",
		Title: "Überweisungen im vereinfachten Verfahren", StartAt: later, EndAt: later.Add(5 * time.Minute)}}
	synced, err := syncTopics(ctx, db, sessionID, uuid.Nil, items)
	if err != nil {
		t.Fatal(err)
	}
	if len(synced.Removed) != 2 || len(synced.Selected) != 1 {
		t.Fatalf("removed %d, selected %d", len(synced.Removed), len(synced.Selected))
	}
	rows, err := db.QueryContext(ctx, `SELECT topic_key, starred FROM transcription_topics WHERE session_id = $1 ORDER BY topic_key`, sessionID)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var got []string
	for rows.Next() {
		var key string
		var starred bool
		if err := rows.Scan(&key, &starred); err != nil {
			t.Fatal(err)
		}
		if starred {
			key += "*"
		}
		got = append(got, key)
	}
	if strings.Join(got, " ") != "s115-top-14 s115-top-28*" {
		t.Fatalf("topics = %v", got)
	}
}
