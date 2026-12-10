package server

import (
	"context"
	"database/sql"
	"testing"

	"github.com/google/uuid"
)

func TestAdoptTopicSpeakersIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	a := &App{DB: db}
	m := &TranscriptionManager{DB: db, app: a}

	owner, org := uuid.New(), uuid.New()
	sitting, first, second := uuid.New(), uuid.New(), uuid.New()
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := db.ExecContext(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`INSERT INTO users (id, email, display_name) VALUES ($1, 'owner@example.org', 'Owner')`, owner)
	exec(`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, org)
	exec(`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $4, $5, 'Sitzung', 'completed'), ($2, $4, $5, 'TOP 1', 'completed'), ($3, $4, $5, 'TOP 2', 'completed')`, sitting, first, second, owner, org)
	// The sitting's lines: item 1 at 10 s, item 2 at 60 s.
	for _, offset := range []int64{10_000, 12_000, 14_000, 60_000, 62_000} {
		exec(`INSERT INTO transcription_segments (session_id, text, start_offset_ms, end_offset_ms) VALUES ($1, 'Text', $2::bigint, $2::bigint + 1500)`, sitting, offset)
	}
	speaker := func(session uuid.UUID, label, name string) uuid.UUID {
		t.Helper()
		var id uuid.UUID
		if err := db.QueryRowContext(ctx, `INSERT INTO transcription_speakers (session_id, label, color, display_name, name_source) VALUES ($1, $2, '#000', $3, CASE WHEN $3::text = '' THEN '' ELSE 'ai' END) RETURNING id`, session, label, name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	line := func(session, speakerID uuid.UUID, offset int64) {
		t.Helper()
		exec(`INSERT INTO transcription_segments (session_id, speaker_id, text, start_offset_ms, end_offset_ms) VALUES ($1, $2, 'Text', $3::bigint, $3::bigint + 1500)`, session, speakerID, offset)
	}
	// Each item's own separation: "Anna Beispiel" speaks in both, one unnamed voice each.
	anna1, voice1 := speaker(first, "SPEAKER_00", "Anna Beispiel"), speaker(first, "SPEAKER_01", "")
	line(first, anna1, 0)
	line(first, voice1, 2_000)
	line(first, anna1, 4_000)
	anna2, voice2 := speaker(second, "SPEAKER_00", "anna beispiel"), speaker(second, "SPEAKER_01", "")
	line(second, voice2, 0)
	line(second, anna2, 2_000)

	next := 0
	if n, err := m.adoptTopicSpeakers(ctx, sitting, first, 10_000, sql.NullInt64{Int64: 30_000, Valid: true}, uuid.NullUUID{}, &next); err != nil || n != 3 {
		t.Fatalf("first item: %d lines, %v", n, err)
	}
	if n, err := m.adoptTopicSpeakers(ctx, sitting, second, 60_000, sql.NullInt64{}, uuid.NullUUID{}, &next); err != nil || n != 2 {
		t.Fatalf("second item: %d lines, %v", n, err)
	}

	rows, err := db.QueryContext(ctx, `SELECT s.start_offset_ms, COALESCE(NULLIF(sp.display_name, ''), sp.label) FROM transcription_segments s JOIN transcription_speakers sp ON sp.id = s.speaker_id WHERE s.session_id = $1 ORDER BY s.start_offset_ms`, sitting)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	got := map[int64]string{}
	for rows.Next() {
		var offset int64
		var name string
		if err := rows.Scan(&offset, &name); err != nil {
			t.Fatal(err)
		}
		got[offset] = name
	}
	want := map[int64]string{10_000: "Anna Beispiel", 12_000: "SPEAKER_00", 14_000: "Anna Beispiel", 60_000: "SPEAKER_01", 62_000: "Anna Beispiel"}
	for offset, name := range want {
		if got[offset] != name {
			t.Fatalf("line at %d: %q, want %q (all: %v)", offset, got[offset], name, got)
		}
	}
}
