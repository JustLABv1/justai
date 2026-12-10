package server

import (
	"context"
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
