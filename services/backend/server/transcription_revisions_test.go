package server

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/lib/pq"
)

func TestTranscriptionChangesAreKeptAndUndone(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	a := &App{DB: db}
	owner, orgID, sessionID := uuid.New(), uuid.New(), uuid.New()
	anna, bernd := uuid.New(), uuid.New()
	lines := []uuid.UUID{uuid.New(), uuid.New(), uuid.New()}
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := db.ExecContext(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`INSERT INTO users (id, email, display_name) VALUES ($1, 'o@example.org', 'Olga')`, owner)
	exec(`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, orgID)
	exec(`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, 'Sitzung', 'completed')`, sessionID, owner, orgID)
	exec(`INSERT INTO transcription_speakers (id, session_id, label) VALUES ($1, $3, 'Speaker 1'), ($2, $3, 'Speaker 2')`, anna, bernd, sessionID)
	for i, id := range lines {
		exec(`INSERT INTO transcription_segments (id, session_id, speaker_id, text, start_offset_ms, end_offset_ms) VALUES ($1, $2, $3, $4, $5, $6)`,
			id, sessionID, anna, "Zeile", i*1000, i*1000+900)
	}
	editedText := func(id uuid.UUID) any {
		var text *string
		if err := db.QueryRowContext(ctx, `SELECT edited_text FROM transcription_segments WHERE id = $1`, id).Scan(&text); err != nil {
			t.Fatal(err)
		}
		if text == nil {
			return nil
		}
		return *text
	}
	speakerOf := func(id uuid.UUID) uuid.UUID {
		var speaker uuid.UUID
		if err := db.QueryRowContext(ctx, `SELECT speaker_id FROM transcription_segments WHERE id = $1`, id).Scan(&speaker); err != nil {
			t.Fatal(err)
		}
		return speaker
	}
	revisions := func(change uuid.UUID) int {
		var n int
		if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_segment_revisions WHERE change_id = $1`, change).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	// A text edit is kept; saving the same text again is no change.
	textChange := uuid.New()
	exec(recordedTextUpdate, lines[0], sessionID, "Erste Zeile", textChange, owner)
	exec(recordedTextUpdate, lines[0], sessionID, "Erste Zeile", uuid.New(), owner)
	if revisions(textChange) != 1 {
		t.Fatalf("text change kept %d revisions", revisions(textChange))
	}
	// Two of Anna's lines given to Bernd: one change of two lines.
	speakerChange := uuid.New()
	exec(recordedSpeakerUpdate, pq.Array(lines[1:]), sessionID, bernd, speakerChange, owner)
	if revisions(speakerChange) != 2 {
		t.Fatalf("speaker change kept %d revisions", revisions(speakerChange))
	}
	// Line 3 is changed again later: undoing the first change leaves it.
	exec(recordedSpeakerUpdate, pq.Array([]uuid.UUID{lines[2]}), sessionID, nil, uuid.New(), owner)

	restored, total, err := a.undoChange(ctx, sessionID, speakerChange, owner)
	if err != nil || len(restored) != 1 || total != 2 || restored[0] != lines[1] {
		t.Fatalf("undo restored %v of %d (%v)", restored, total, err)
	}
	if speakerOf(lines[1]) != anna {
		t.Fatalf("line 2 is %v's, not Anna's", speakerOf(lines[1]))
	}
	if _, _, err := a.undoChange(ctx, sessionID, speakerChange, owner); err != errChangeUndone {
		t.Fatalf("second undo: %v", err)
	}

	if restored, _, err := a.undoChange(ctx, sessionID, textChange, owner); err != nil || len(restored) != 1 {
		t.Fatalf("text undo restored %v (%v)", restored, err)
	}
	if editedText(lines[0]) != nil {
		t.Fatalf("line 1 reads %v, not as transcribed", editedText(lines[0]))
	}
	if _, _, err := a.undoChange(ctx, uuid.New(), textChange, owner); err == nil {
		t.Fatal("a change was undone in another session")
	}
}
