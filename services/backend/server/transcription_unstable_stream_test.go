package server

import (
	"context"
	"testing"

	"github.com/google/uuid"
)

// The note about an unstable stream is written once and never replaces another one.
func TestUnstableStreamNoteIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	m := &TranscriptionManager{DB: db}
	userID, orgID, sessionID, sourceID := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, 'Plenum', 'live')`, []any{sessionID, userID, orgID}},
		{`INSERT INTO transcription_sources (id, session_id, name, kind, status) VALUES ($1, $2, 'Plenum', 'stream', 'connected')`, []any{sourceID, sessionID}},
		{`INSERT INTO transcription_stream_sources (source_id, url_ciphertext, protocol, status) VALUES ($1, '\x00'::bytea, 'https', 'connected')`, []any{sourceID}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	alert := func() (text string) {
		if err := db.QueryRowContext(ctx, `SELECT alert FROM transcription_stream_sources WHERE source_id = $1`, sourceID).Scan(&text); err != nil {
			t.Fatal(err)
		}
		return text
	}
	m.noteUnstableStream(sessionID, sourceID)
	if got := alert(); got != unstableStreamAlert {
		t.Fatalf("alert = %q", got)
	}
	if _, err := db.ExecContext(ctx, `UPDATE transcription_stream_sources SET alert = 'Other' WHERE source_id = $1`, sourceID); err != nil {
		t.Fatal(err)
	}
	m.noteUnstableStream(sessionID, sourceID)
	if got := alert(); got != "Other" {
		t.Fatalf("another note was replaced by %q", got)
	}
}
