package server

import (
	"context"
	"strings"
	"testing"

	"github.com/google/uuid"
)

// Sitting 114: the live detection missed "Wir kommen jetzt zum Tagesordnungspunkt. 3 a
// bis 3 d." and the AI fallback opened ZP 2 there. The user asks the chat to fix it.
func TestTopicCorrectionIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	a := &App{DB: db}

	userID, orgID, sessionID, sourceID, conversationID := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	top2, top3, zp2 := uuid.New(), uuid.New(), uuid.New()
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := db.ExecContext(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, userID)
	exec(`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, orgID)
	exec(`INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1, $2, 'owner')`, orgID, userID)
	exec(`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status, started_at) VALUES ($1, $2, $3, '114. Sitzung', 'live', '2026-12-09T13:00:00Z')`, sessionID, userID, orgID)
	exec(`INSERT INTO transcription_sources (id, session_id, name, kind) VALUES ($1, $2, 'Bundestag', 'stream')`, sourceID, sessionID)
	exec(`INSERT INTO transcription_segments (session_id, source_id, text, start_offset_ms, end_offset_ms) VALUES
		($1, $2, 'Ich rufe den Zusatzpunkt auf. Aktuelle Stunde zum Thema Schutz der Demokratie.', 6206000, 6230000),
		($1, $2, 'Damit schließe ich die Aussprache und beende die Aktuelle Stunde. Wir kommen jetzt zum Tagesordnungspunkt. 3 a bis 3 d. Ich bitte jetzt die Kolleginnen und Kollegen', 9040000, 9100000),
		($1, $2, 'Sehr geehrte Frau Präsidentin! Liebe Kolleginnen und Kollegen! Wir treffen heute eine Entscheidung von großer Tragweite.', 9112000, 9300000)`, sessionID, sourceID)
	exec(`INSERT INTO transcription_topics (id, session_id, source_id, topic_key, sort_order, kind, numbers, title, label, status, started_offset_ms, ended_offset_ms, detected_by) VALUES
		($1, $4, $5, 'top2', 2, 'TOP', '{2}', 'Fragestunde, Aktuelle Stunde', 'TOP 2', 'done', 6206000, 9040000, 'announcement'),
		($2, $4, NULL, 'top3', 3, 'TOP', '{3}', 'Änderung des Transplantationsgesetzes', 'TOP 3', 'planned', NULL, NULL, ''),
		($3, $4, $5, 'zp2', 4, 'ZP', '{2}', 'Lage von Kunst und Kultur in Deutschland', 'ZP 2', 'active', 9040000, NULL, 'ai')`, top2, top3, zp2, sessionID, sourceID)
	exec(`INSERT INTO conversations (id, user_id, organization_id) VALUES ($1, $2, $3)`, conversationID, userID, orgID)
	exec(`INSERT INTO conversation_transcription_sessions (conversation_id, session_id, added_by) VALUES ($1, $2, $3)`, conversationID, sessionID, userID)

	// ZP 2 with the wrong content got a transcript of its own; nobody edited it.
	exec(`UPDATE transcription_topics SET status = 'done', ended_offset_ms = 9300000 WHERE id = $1`, zp2)
	copyID, err := a.syncTopicTranscript(ctx, zp2, false)
	if err != nil {
		t.Fatal(err)
	}
	exec(`UPDATE transcription_topics SET status = 'active', ended_offset_ms = NULL WHERE id = $1`, zp2)

	args := func(topic, start, quote string) map[string]any {
		return map[string]any{"topic": topic, "start": start, "quote": quote}
	}
	call := "Wir kommen jetzt zum Tagesordnungspunkt. 3 a bis 3 d"

	// What the model got wrong in production is refused before the user is asked.
	if _, err := a.prepareTopicCorrection(ctx, userID, orgID, conversationID, args("ZP 2", "2:30:40", call)); err == nil || !strings.Contains(err.Error(), "names TOP 3") {
		t.Fatalf("a call of TOP 3 must not place ZP 2: %v", err)
	}
	if _, err := a.prepareTopicCorrection(ctx, userID, orgID, conversationID, args("TOP 3", "2:30:40", "Wir kommen jetzt zur Abstimmung über alles")); err == nil || !strings.Contains(err.Error(), "not found") {
		t.Fatalf("an invented quote must be refused: %v", err)
	}
	if _, err := a.prepareTopicCorrection(ctx, userID, orgID, conversationID, args("TOP 3", "1:00:00", call)); err == nil || !strings.Contains(err.Error(), "2:30:40") {
		t.Fatalf("a quote far from the given time must be refused with its real time: %v", err)
	}

	result, err := a.applyTopicCorrection(ctx, userID, orgID, conversationID, args("TOP 3", "9040000", call))
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("result: %s", result)

	var status, detectedBy string
	var start, end *int64
	var transcript *uuid.UUID
	if err := db.QueryRowContext(ctx, `SELECT status, started_offset_ms, ended_offset_ms, detected_by FROM transcription_topics WHERE id = $1`, top3).Scan(&status, &start, &end, &detectedBy); err != nil {
		t.Fatal(err)
	}
	if status != "active" || start == nil || *start != 9040000 || end != nil || detectedBy != "manual" {
		t.Fatalf("TOP 3: %s %v %v %s", status, start, end, detectedBy)
	}
	if err := db.QueryRowContext(ctx, `SELECT status, started_offset_ms, transcript_session_id FROM transcription_topics WHERE id = $1`, zp2).Scan(&status, &start, &transcript); err != nil {
		t.Fatal(err)
	}
	if status != "planned" || start != nil || transcript != nil {
		t.Fatalf("ZP 2 should be planned again without a transcript: %s %v %v", status, start, transcript)
	}
	var copies int
	_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_sessions WHERE id = $1`, copyID).Scan(&copies)
	if copies != 0 {
		t.Fatal("the untouched ZP 2 transcript held TOP 3's lines and should be removed")
	}
	if err := db.QueryRowContext(ctx, `SELECT status, ended_offset_ms FROM transcription_topics WHERE id = $1`, top2).Scan(&status, &end); err != nil {
		t.Fatal(err)
	}
	if status != "done" || end == nil || *end != 9040000 {
		t.Fatalf("TOP 2 must stay as it was: %s %v", status, end)
	}
	var audits int
	_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM audit_events WHERE action = 'chat.transcription.topic_corrected' AND resource_id = $1`, sessionID).Scan(&audits)
	if audits != 1 {
		t.Fatalf("the correction should be audited once, got %d", audits)
	}

	// Asking again changes nothing.
	if _, err := a.prepareTopicCorrection(ctx, userID, orgID, conversationID, args("TOP 3", "2:30:40", call)); err == nil || !strings.Contains(err.Error(), "nothing to change") {
		t.Fatalf("a repeated correction should change nothing: %v", err)
	}
}
