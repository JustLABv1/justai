package server

import (
	"context"
	"testing"

	"github.com/google/uuid"
)

// Sitting 115: the call of TOP 16 was heard as "Tagesordnungspunkt 10", an item the
// sitting had gone past. The title read out right after it decides.
func TestPickOutOfOrderItem(t *testing.T) {
	topics := []topicRef{
		{Label: "TOP 10", Title: "Tage der Menschenrechte", Status: "planned", Order: 7},
		{Label: "TOP 11", Title: "Bundesweiter Aktionsplan gegen Antifeminismus", Status: "planned", Order: 8},
		{Label: "TOP 15", Title: "Tier- und Pflanzenschutz", Status: "active", Order: 13},
		{Label: "TOP 16", Title: "Integration in Deutschland", Status: "planned", Order: 14},
		{Label: "TOP 17", Title: "Menschenrechte in Afghanistan", Status: "planned", Order: 15},
	}
	cases := []struct {
		name, text string
		want       int
	}{
		{"misheard number", `Ich rufe den Tagesordnungspunkt 10 auf. Drucksache 20/168 Beauftragten der Bundesregierung für Migration, Flüchtlinge und Integration mit dem Titel "Integration in Deutschland: ein wissenschaftsbasierter Lagebericht. Seit zwei Tagen haben wir`, 3},
		{"postponed item called later", "Ich rufe den Tagesordnungspunkt 10 auf. Beratung des Antrags zu den Tagen der Menschenrechte", 0},
		{"no title heard", "Ich rufe den Tagesordnungspunkt 10 auf. Ich eröffne die Aussprache.", 0},
	}
	for _, c := range cases {
		if got := pickOutOfOrderItem(c.text, topics, 0, 13); got != c.want {
			t.Errorf("%s: got %s, want %s", c.name, topics[got].Label, topics[c.want].Label)
		}
	}
}

func TestOutOfOrderCallIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	app := &App{DB: db}
	m := &TranscriptionManager{DB: db, app: app}
	app.Live = m

	userID, orgID, sessionID, sourceID := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	behind, running, next := uuid.New(), uuid.New(), uuid.New()
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, '115. Sitzung', 'live')`, []any{sessionID, userID, orgID}},
		{`INSERT INTO transcription_sources (id, session_id, name, kind) VALUES ($1, $2, 'Bundestag', 'stream')`, []any{sourceID, sessionID}},
		{`INSERT INTO transcription_stream_sources (source_id, url_ciphertext, protocol, status, capture_scope) VALUES ($1, '\x00', 'https', 'connected', 'topics')`, []any{sourceID}},
		{`INSERT INTO transcription_topics (id, session_id, source_id, topic_key, sort_order, kind, label, numbers, title, status, starred, started_offset_ms) VALUES
			($1, $4, $5, 's115-top-10', 7, 'TOP', 'TOP 10', '{10}', 'Tage der Menschenrechte', 'planned', false, NULL),
			($2, $4, $5, 's115-top-15', 13, 'TOP', 'TOP 15', '{15}', 'Tier- und Pflanzenschutz', 'active', false, 5947692),
			($3, $4, $5, 's115-top-16', 14, 'TOP', 'TOP 16', '{16}', 'Integration in Deutschland', 'planned', true, NULL)`,
			[]any{behind, running, next, sessionID, sourceID}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	if !m.isBehindPlan(ctx, sessionID, behind) || m.isBehindPlan(ctx, sessionID, next) {
		t.Fatal("wrong view of which item lies behind the plan")
	}
	for _, l := range []offscopeLine{
		{"Ich rufe den Tagesordnungspunkt 10 auf.", 7875692, 7877692},
		{"Integration mit dem Titel", 7883692, 7885692},
		{`"Integration in Deutschland:`, 7885692, 7887692},
		{"Lagebericht. Für die Aussprache wurde", 7893692, 7895692},
	} {
		m.keepOffscope(ctx, sessionID, sourceID, l.Text, "", l.Start, l.End)
	}
	m.placeOutOfOrderCall(ctx, sessionID, sourceID, behind, 7875692, "Ich rufe den Tagesordnungspunkt 10 auf.")

	status := func(id uuid.UUID) (s string, start *int64) {
		_ = db.QueryRowContext(ctx, `SELECT status, started_offset_ms FROM transcription_topics WHERE id = $1`, id).Scan(&s, &start)
		return
	}
	if s, _ := status(behind); s != "planned" {
		t.Fatalf("TOP 10 is %s", s)
	}
	if s, start := status(next); s != "active" || start == nil || *start != 7875692 {
		t.Fatalf("TOP 16 is %s from %v", s, start)
	}
	if s, _ := status(running); s != "done" {
		t.Fatalf("TOP 15 is %s", s)
	}
	var segments int
	_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_segments WHERE session_id = $1`, sessionID).Scan(&segments)
	if segments != 4 {
		t.Fatalf("%d lines in the transcript, want the call and what followed", segments)
	}
	// Placed once: a second check finds the item already started.
	m.placeOutOfOrderCall(ctx, sessionID, sourceID, behind, 7875692, "Ich rufe den Tagesordnungspunkt 10 auf.")
	if s, _ := status(behind); s != "planned" {
		t.Fatalf("TOP 10 is %s after a second check", s)
	}
}
