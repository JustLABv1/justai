package server

import (
	"context"
	"slices"
	"testing"

	"github.com/google/uuid"
)

func TestTranscriptionAccessIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	a := &App{DB: db}

	owner, colleague, guest, stranger := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	lab, other := uuid.New(), uuid.New()
	shared, private, copyID := uuid.New(), uuid.New(), uuid.New()
	for _, q := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'owner@example.org', 'Owner'), ($2, 'colleague@example.org', 'Colleague'), ($3, 'Guest@Example.org', 'Guest'), ($4, 'stranger@example.org', 'Stranger')`, []any{owner, colleague, guest, stranger}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab'), ($2, 'Elsewhere', 'elsewhere')`, []any{lab, other}},
		{`INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1, $3, 'owner'), ($1, $4, 'member'), ($2, $5, 'owner'), ($2, $6, 'member')`, []any{lab, other, owner, colleague, guest, stranger}},
		// New transcriptions are shared with the workspace; this one opted out.
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title) VALUES ($1, $3, $4, 'Sitzung'), ($2, $3, $4, 'Privat')`, []any{shared, private, owner, lab}},
		{`UPDATE transcription_sessions SET workspace_access = 'none' WHERE id = $1`, []any{private}},
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, 'TOP 1 · Sitzung', 'completed')`, []any{copyID, owner, lab}},
		{`UPDATE transcription_sessions SET workspace_access = 'none' WHERE id = $1`, []any{copyID}},
		{`INSERT INTO transcription_topics (session_id, topic_key, sort_order, kind, label, title, transcript_session_id) VALUES ($1, 'top1', 0, 'TOP', 'TOP 1', 'Haushalt', $2)`, []any{shared, copyID}},
	} {
		if _, err := db.ExecContext(ctx, q.query, q.args...); err != nil {
			t.Fatal(err)
		}
	}
	role := func(session, user uuid.UUID) string {
		t.Helper()
		r, err := a.transcriptionRole(ctx, session, user)
		if err != nil {
			t.Fatal(err)
		}
		return r
	}
	listed := func(user, org uuid.UUID) []uuid.UUID {
		t.Helper()
		rows, err := db.QueryContext(ctx, `SELECT id FROM transcription_listed($1, $2)`, user, org)
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		var ids []uuid.UUID
		for rows.Next() {
			var id uuid.UUID
			if err := rows.Scan(&id); err != nil {
				t.Fatal(err)
			}
			ids = append(ids, id)
		}
		return ids
	}

	if r := role(shared, owner); r != accessOwner {
		t.Fatalf("owner: %q", r)
	}
	if r := role(shared, colleague); r != accessView {
		t.Fatalf("workspace on a shared transcription: %q", r)
	}
	if r := role(private, colleague); r != "" {
		t.Fatalf("workspace on a private transcription: %q", r)
	}
	if r := role(shared, guest); r != "" {
		t.Fatalf("outside the workspace before an invitation: %q", r)
	}
	// A topic's transcript follows its sitting, not its own setting.
	if r := role(copyID, colleague); r != accessView {
		t.Fatalf("workspace on a topic transcript: %q", r)
	}

	// Inviting by address works across workspaces; the address is matched without case.
	if _, err := db.ExecContext(ctx, `INSERT INTO transcription_members (session_id, email, role) VALUES ($1, 'guest@example.org', 'edit'), ($2, 'colleague@example.org', 'view')`, shared, private); err != nil {
		t.Fatal(err)
	}
	if r := role(shared, guest); r != accessEdit {
		t.Fatalf("invited guest: %q", r)
	}
	if r := role(copyID, guest); r != accessEdit {
		t.Fatalf("invited guest on the topic transcript: %q", r)
	}
	if r := role(private, colleague); r != accessView {
		t.Fatalf("colleague invited to a private transcription: %q", r)
	}
	if r := role(shared, stranger); r != "" {
		t.Fatalf("stranger: %q", r)
	}
	// The workspace may edit; an invitation to view does not take that away.
	if _, err := db.ExecContext(ctx, `UPDATE transcription_sessions SET workspace_access = 'edit' WHERE id = $1`, private); err != nil {
		t.Fatal(err)
	}
	if r := role(private, colleague); r != accessEdit {
		t.Fatalf("the higher role wins: %q", r)
	}
	if err := a.authorizeTranscriptionAccess(ctx, shared, colleague, accessEdit); err == nil {
		t.Fatal("a viewer passed an edit check")
	}

	// Lists: the workspace's transcriptions in the workspace, and invitations from
	// elsewhere in the guest's own workspace, with the topic transcript.
	if got := listed(colleague, lab); !slices.Contains(got, shared) || !slices.Contains(got, private) || !slices.Contains(got, copyID) {
		t.Fatalf("colleague lists %v", got)
	}
	if got := listed(guest, other); len(got) != 2 || !slices.Contains(got, shared) || !slices.Contains(got, copyID) {
		t.Fatalf("guest lists %v", got)
	}
	if got := listed(stranger, other); len(got) != 0 {
		t.Fatalf("stranger lists %v", got)
	}

	// An invitation waits for an account with that address.
	if _, err := db.ExecContext(ctx, `INSERT INTO transcription_members (session_id, email) VALUES ($1, 'later@example.org')`, shared); err != nil {
		t.Fatal(err)
	}
	later := uuid.New()
	if _, err := db.ExecContext(ctx, `INSERT INTO users (id, email, display_name) VALUES ($1, 'later@example.org', 'Later')`, later); err != nil {
		t.Fatal(err)
	}
	if r := role(shared, later); r != accessView {
		t.Fatalf("invited before signing up: %q", r)
	}
}
