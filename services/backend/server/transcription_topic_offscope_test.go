package server

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/lib/pq"
)

func offscopeTopics() []topicRef {
	return []topicRef{
		{ID: uuid.New(), Kind: "TOP", Numbers: []int{28}, Label: "TOP 28, ZP 12", Title: "Überweisungen im vereinfachten Verfahren", Status: "planned"},
		{ID: uuid.New(), Kind: "TOP", Numbers: []int{29}, Label: "TOP 29, ZP 13", Title: "Abschließende Beratungen ohne Aussprache", Status: "active"},
		{ID: uuid.New(), Kind: "TOP", Numbers: []int{10}, Label: "TOP 10", Title: "Tage der Menschenrechte", Status: "planned"},
	}
}

// Sitting 115, as the live recognizer finalized it: the call is spread over lines.
func TestFindCallsAcrossLines(t *testing.T) {
	lines := []offscopeLine{
		{"Wir machen alle weiter. Herzlichen Dank.", 0, 2000},
		{"Damit ist die Aktuelle Stunde beendet.", 4000, 6000},
		{"Ich rufe auf den Tagesordnungspunkt.", 6000, 8000},
		{"10:", 8000, 10000},
		{"vereinbarte Debatte zum Tag der", 10000, 12000},
		{"Ich rufe auf den Tagesordnungspunkt 10.", 60000, 62000}, // repeated: found once
	}
	hits := findCalls(lines, offscopeTopics())
	if len(hits) != 1 || hits[0].Ref.Label != "TOP 10" || hits[0].At != 6000 {
		t.Fatalf("hits = %+v", hits)
	}
	// An item already running or done is never found again.
	if hits := findCalls(lines[:4], offscopeTopics()[1:2]); len(hits) != 0 {
		t.Fatalf("active item found: %+v", hits)
	}
	// Lines too far apart do not form one call.
	apart := []offscopeLine{{"Ich rufe auf den Tagesordnungspunkt.", 0, 2000}, {"10:", 40000, 42000}}
	if hits := findCalls(apart, offscopeTopics()); len(hits) != 0 {
		t.Fatalf("joined lines 38 s apart: %+v", hits)
	}
}

func TestFirstCallCutsBeforeTheNextCall(t *testing.T) {
	text := "Ich rufe Tagesordnungspunkt 28 auf. Wir kommen zur Abstimmung."
	if got := firstCall(text); got != "Ich rufe Tagesordnungspunkt 28 auf. " {
		t.Fatalf("firstCall = %q", got)
	}
	if detectTopicAnnouncement(firstCall(text), offscopeTopics()) != 0 {
		t.Fatal("the call before the vote was not found")
	}
}

func TestUnmatchedCall(t *testing.T) {
	refs := offscopeTopics()
	for text, want := range map[string]string{
		"Ich rufe auf den Tagesordnungspunkt 31.":                   "unknown_number",
		"Ich rufe auf die vereinbarte Debatte.":                     "no_number",
		"Wir kommen zur Abstimmung über den Tagesordnungspunkt 31.": "",
		"Wir kommen zu dem Ergebnis, dass das nicht reicht.":        "",
		"Das ist ein ganz normaler Satz.":                           "",
	} {
		if got := unmatchedCall(text, refs); got != want {
			t.Errorf("%q: got %q, want %q", text, got, want)
		}
	}
}

// A selected item whose call the live detection missed is found in the speech kept
// outside the selected topics, gets its range up to the next known call, and its lines
// move into the transcript.
func TestRecoverMissedTopicIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	app := &App{DB: db}
	m := &TranscriptionManager{DB: db, app: app}
	app.Live = m

	userID, orgID, sessionID, sourceID := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	missed, running, later := uuid.New(), uuid.New(), uuid.New()
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, '115. Sitzung', 'live')`, []any{sessionID, userID, orgID}},
		{`INSERT INTO transcription_sources (id, session_id, name, kind) VALUES ($1, $2, 'Bundestag', 'stream')`, []any{sourceID, sessionID}},
		{`INSERT INTO transcription_topics (id, session_id, source_id, topic_key, sort_order, kind, label, numbers, title, status, starred, started_offset_ms) VALUES
			($1, $4, $5, 's115-top-28', 0, 'TOP', 'TOP 28, ZP 12', $6, 'Überweisungen im vereinfachten Verfahren', 'planned', true, NULL),
			($2, $4, $5, 's115-top-29', 1, 'TOP', 'TOP 29, ZP 13', $7, 'Abschließende Beratungen ohne Aussprache', 'active', false, 200000),
			($3, $4, $5, 's115-zp-14', 2, 'ZP', 'ZP 14', $8, 'Aktuelle Stunde', 'planned', true, NULL)`,
			[]any{missed, running, later, sessionID, sourceID, pq.Array([]int64{28}), pq.Array([]int64{29}), pq.Array([]int64{14})}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	for _, l := range []offscopeLine{
		{"Der Entschließungsantrag ist damit abgelehnt.", 90000, 92000},
		{"Ich komme jetzt auf zu Tagesordnungspunkten 28a und c bis 28g", 100000, 102000},
		{"sowie zu Zusatztagesordnungspunkte 12a und 12b.", 102000, 104000},
		{"Es handelt sich um Überweisungen im vereinfachten Verfahren.", 104000, 106000},
		{"Tagesordnungspunkt 29 a bis 29 w sowie Zusatzpunkt 13.", 200000, 202000},
	} {
		m.keepOffscope(ctx, sessionID, sourceID, l.Text, "", l.Start, l.End)
	}
	topics, err := loadTopics(ctx, db, sessionID)
	if err != nil {
		t.Fatal(err)
	}
	if !m.recoverMissedTopics(ctx, sessionID, sourceID, topics) {
		t.Fatal("nothing recovered")
	}
	topic, err := loadTopic(ctx, db, missed)
	if err != nil {
		t.Fatal(err)
	}
	if topic.Status != "done" || topic.DetectedBy != "recovered" || *topic.StartedOffsetMs != 100000 || *topic.EndedOffsetMs != 200000 {
		t.Fatalf("topic = %s %s %v-%v", topic.Status, topic.DetectedBy, *topic.StartedOffsetMs, *topic.EndedOffsetMs)
	}
	var segments, kept, logged int
	_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_segments WHERE session_id = $1`, sessionID).Scan(&segments)
	_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_offscope_segments WHERE session_id = $1`, sessionID).Scan(&kept)
	_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_events WHERE session_id = $1 AND kind = 'topic_recovered'`, sessionID).Scan(&logged)
	if segments != 3 || kept != 2 || logged != 1 {
		t.Fatalf("segments %d, kept %d, logged %d", segments, kept, logged)
	}
	// A later selected item not yet reached is left alone.
	if next, _ := loadTopic(ctx, db, later); next.Status != "planned" {
		t.Fatalf("ZP 14 = %s", next.Status)
	}
}

// An item started by hand after its call was heard but not placed begins at that call.
func TestLastUnmatchedCallIntegration(t *testing.T) {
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
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, '115. Sitzung', 'live')`, []any{sessionID, userID, orgID}},
		{`INSERT INTO transcription_sources (id, session_id, name, kind) VALUES ($1, $2, 'Bundestag', 'stream')`, []any{sourceID, sessionID}},
		{`INSERT INTO transcription_topics (session_id, source_id, topic_key, sort_order, kind, label, numbers, title, status, started_offset_ms) VALUES
			($1, $2, 's115-zp-38', 0, 'ZP', 'ZP 38', '{38}', 'Einspruch gegen Ordnungsmaßnahme', 'active', 1452096)`, []any{sessionID, sourceID}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	if _, _, ok := m.lastUnmatchedCall(ctx, sessionID, 1600000); ok {
		t.Fatal("found a call where none was heard")
	}
	// Before the running item: that call belonged to it.
	m.logEvent(sessionID, eventCallUnmatched, ginData{"call": "Ich rufe auf, den", "reason": "no_number", "offsetMs": 1450096})
	if _, _, ok := m.lastUnmatchedCall(ctx, sessionID, 1600000); ok {
		t.Fatal("took a call from before the running item")
	}
	m.logEvent(sessionID, eventCallUnmatched, ginData{"call": "Ich rufe jetzt auf den Tagesordnungspunkt 3.", "reason": "unknown_number", "offsetMs": 1519144})
	call, at, ok := m.lastUnmatchedCall(ctx, sessionID, 1600000)
	if !ok || at != 1519144 || call != "Ich rufe jetzt auf den Tagesordnungspunkt 3." {
		t.Fatalf("got %q at %d (%v)", call, at, ok)
	}
	// Not a call from later than the position being started at.
	if _, _, ok := m.lastUnmatchedCall(ctx, sessionID, 1500000); ok {
		t.Fatal("took a call from after the start position")
	}
}

// The AI check reads the speech kept outside the selected items, and an accepted call
// takes that speech into the transcript only for an item that is recorded.
func TestKeptSpeechForTheAICheckIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	app := &App{DB: db}
	m := &TranscriptionManager{DB: db, app: app}
	app.Live = m

	userID, orgID, sessionID, sourceID := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	running, selected, other := uuid.New(), uuid.New(), uuid.New()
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
			($1, $4, $5, 's115-zp-38', 0, 'ZP', 'ZP 38', '{38}', 'Einspruch gegen Ordnungsmaßnahme', 'active', false, 1452096),
			($2, $4, $5, 's115-top-13', 1, 'TOP', 'TOP 13', '{13}', 'Kinder- und Jugendschutz, Schulpolitik', 'planned', true, NULL),
			($3, $4, $5, 's115-top-15', 2, 'TOP', 'TOP 15', '{15}', 'Tier- und Pflanzenschutz', 'planned', false, NULL)`,
			[]any{running, selected, other, sessionID, sourceID}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	for _, l := range []offscopeLine{
		{"damit zurückgewiesen.", 1512096, 1514596},
		{"Ich rufe jetzt auf den Tagesordnungspunkt 3.", 1519144, 1521644},
		{"Unsere Jugend vor Gewalt und", 1525144, 1527644},
	} {
		m.keepOffscope(ctx, sessionID, sourceID, l.Text, "", l.Start, l.End)
	}
	topic, err := loadTopic(ctx, db, running)
	if err != nil {
		t.Fatal(err)
	}
	following, err := m.followingTopics(ctx, topic)
	if err != nil {
		t.Fatal(err)
	}
	lines, err := m.topicAILines(ctx, topic, 1452096, 1600000, following)
	if err != nil {
		t.Fatal(err)
	}
	if len(lines) != 3 || lines[1].StartMs != 1519144 {
		t.Fatalf("lines = %+v", lines)
	}

	count := func() (segments, kept int) {
		_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_segments WHERE session_id = $1`, sessionID).Scan(&segments)
		_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_offscope_segments WHERE session_id = $1`, sessionID).Scan(&kept)
		return
	}
	// An item that is not selected keeps its speech out of the transcript.
	m.promoteForTopic(ctx, sessionID, sourceID, other, 1519144, 0)
	if segments, kept := count(); segments != 0 || kept != 3 {
		t.Fatalf("unselected: segments %d, kept %d", segments, kept)
	}
	m.promoteForTopic(ctx, sessionID, sourceID, selected, 1519144, 0)
	if segments, kept := count(); segments != 2 || kept != 1 {
		t.Fatalf("selected: segments %d, kept %d", segments, kept)
	}
}

// Accepting by hand that an unselected item began selects it: its speech kept so far
// comes into the transcript and the rest of it is recorded. The AI accepting the same
// does not change the selection. A copy of an unselected item says it is partial.
func TestAcceptedItemIsSelectedIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	app := &App{DB: db}
	m := &TranscriptionManager{DB: db, app: app}
	app.Live = m

	userID, orgID, sessionID, sourceID := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	running, byHand, byAI := uuid.New(), uuid.New(), uuid.New()
	runningCopy, byHandCopy := uuid.New(), uuid.New()
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, '116. Sitzung', 'live'), ($4, $2, $3, 'TOP 23', 'completed'), ($5, $2, $3, 'ZP 33', 'completed')`, []any{sessionID, userID, orgID, runningCopy, byHandCopy}},
		{`INSERT INTO transcription_sources (id, session_id, name, kind) VALUES ($1, $2, 'Bundestag', 'stream')`, []any{sourceID, sessionID}},
		{`INSERT INTO transcription_stream_sources (source_id, url_ciphertext, protocol, status, capture_scope) VALUES ($1, '\x00', 'https', 'connected', 'topics')`, []any{sourceID}},
		{`INSERT INTO transcription_topics (id, session_id, source_id, topic_key, sort_order, kind, label, numbers, title, status, starred, started_offset_ms) VALUES
			($1, $4, $5, 's116-top-23', 0, 'TOP', 'TOP 23', '{23}', 'Wehrdienst', 'active', true, 6000000),
			($2, $4, $5, 's116-zp-33', 1, 'ZP', 'ZP 33', '{33}', 'Zusatzpunkte', 'planned', false, NULL),
			($3, $4, $5, 's116-top-25', 2, 'TOP', 'TOP 25', '{25}', 'Haushalt', 'planned', false, NULL)`,
			[]any{running, byHand, byAI, sessionID, sourceID}},
		{`UPDATE transcription_topics SET boundary_status = 'pending', boundary_topic_id = $2, boundary_offset_ms = 6230000 WHERE id = $1`, []any{running, byHand}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	for _, l := range []offscopeLine{
		{"Ich rufe auf die Zusatzpunkte 33 bis 37.", 6230000, 6233000},
		{"Das Wort hat der Kollege.", 6240000, 6243000},
	} {
		m.keepOffscope(ctx, sessionID, sourceID, l.Text, "", l.Start, l.End)
	}
	if _, err := m.decideBoundaryProposal(ctx, running, true, "manual", userID); err != nil {
		t.Fatal(err)
	}
	var starred bool
	var segments, kept, selectedEvents int
	_ = db.QueryRowContext(ctx, `SELECT starred FROM transcription_topics WHERE id = $1`, byHand).Scan(&starred)
	_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_segments WHERE session_id = $1`, sessionID).Scan(&segments)
	_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_offscope_segments WHERE session_id = $1`, sessionID).Scan(&kept)
	_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_events WHERE session_id = $1 AND kind = $2 AND data->>'by' = 'started' AND data->>'topicId' = $3`, sessionID, eventTopicSelected, byHand.String()).Scan(&selectedEvents)
	if !starred || segments != 2 || kept != 0 || selectedEvents != 1 {
		t.Fatalf("accepted by hand: starred %v, segments %d, kept %d, events %d", starred, segments, kept, selectedEvents)
	}

	if _, err := db.ExecContext(ctx, `UPDATE transcription_topics SET boundary_status = 'pending', boundary_topic_id = $2, boundary_offset_ms = 6500000 WHERE id = $1`, byHand, byAI); err != nil {
		t.Fatal(err)
	}
	if _, err := m.decideBoundaryProposal(ctx, byHand, true, "ai", uuid.Nil); err != nil {
		t.Fatal(err)
	}
	_ = db.QueryRowContext(ctx, `SELECT starred FROM transcription_topics WHERE id = $1`, byAI).Scan(&starred)
	if starred {
		t.Fatal("the AI accepting a start selected the item")
	}

	if _, err := db.ExecContext(ctx, `UPDATE transcription_topics SET starred = false, transcript_session_id = $2 WHERE id = $1`, running, runningCopy); err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, `UPDATE transcription_topics SET transcript_session_id = $2 WHERE id = $1`, byHand, byHandCopy); err != nil {
		t.Fatal(err)
	}
	for copyID, want := range map[uuid.UUID]bool{runningCopy: true, byHandCopy: false, sessionID: false} {
		got, err := topicCopyNotSelected(ctx, db, copyID)
		if err != nil {
			t.Fatal(err)
		}
		if got != want {
			t.Fatalf("copy %s not selected = %v, want %v", copyID, got, want)
		}
	}
}
