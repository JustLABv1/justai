package server

import (
	"context"
	"testing"

	"github.com/google/uuid"
)

func TestTopicSpeakerStateIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	a := &App{DB: db}

	userID, orgID, sessionID, sourceID, topicID := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	var endpointID uuid.UUID
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	if err := db.QueryRowContext(ctx, `INSERT INTO endpoint_settings (scope_type, scope_id, provider_type, name, base_url) VALUES ('organization', $1, 'openai-compatible', 'Pyannote', 'http://pyannote.local') RETURNING id`, orgID).Scan(&endpointID); err != nil {
		t.Fatal(err)
	}
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status, started_at, diarization_endpoint_id) VALUES ($1, $2, $3, '114. Sitzung', 'live', '2026-12-09T13:00:00Z', $4)`, []any{sessionID, userID, orgID, endpointID}},
		{`INSERT INTO transcription_live_processing (session_id, diarization_status, polish_status) VALUES ($1, 'queued', 'skipped')`, []any{sessionID}},
		{`INSERT INTO transcription_sources (id, session_id, name, kind) VALUES ($1, $2, 'Bundestag', 'stream')`, []any{sourceID, sessionID}},
		{`INSERT INTO transcription_segments (session_id, source_id, text, start_offset_ms, end_offset_ms) VALUES ($1, $2, 'Ich rufe den Zusatzpunkt 1 auf', 10000, 20000)`, []any{sessionID, sourceID}},
		{`INSERT INTO transcription_topics (id, session_id, source_id, topic_key, title, label, status, started_offset_ms, ended_offset_ms, detected_by) VALUES ($1, $2, $3, 'zp1', 'Aktuelle Stunde', 'ZP 1', 'done', 10000, 30000, 'announcement')`, []any{topicID, sessionID, sourceID}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	copyID, err := a.syncTopicTranscript(ctx, topicID, false)
	if err != nil {
		t.Fatal(err)
	}
	expect := func(step, want, wantError string) {
		t.Helper()
		state, err := loadTopicSpeakerState(ctx, db, copyID)
		if err != nil {
			t.Fatalf("%s: %v", step, err)
		}
		got, gotError := "", ""
		if state != nil {
			got, gotError = state.Status, state.Error
			if state.TopicID != topicID {
				t.Fatalf("%s: topic %s, want %s", step, state.TopicID, topicID)
			}
		}
		if got != want || (wantError != "" && gotError != wantError) {
			t.Fatalf("%s: got %q (%q), want %q (%q)", step, got, gotError, want, wantError)
		}
	}
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := db.ExecContext(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}

	expect("before the item is separated", "waiting", "")
	exec(`UPDATE transcription_topics SET speaker_status = 'processing' WHERE id = $1`, topicID)
	expect("running", "processing", "")
	exec(`UPDATE transcription_topics SET updated_at = now() - interval '2 hours' WHERE id = $1`, topicID)
	expect("interrupted run", "failed", "The speaker separation was interrupted.")
	exec(`UPDATE transcription_topics SET speaker_status = 'failed', speaker_stage = 'separation', speaker_error = 's3 request failed with status 403' WHERE id = $1`, topicID)
	expect("failed run", "failed", "s3 request failed with status 403")
	if state, _ := loadTopicSpeakerState(ctx, db, copyID); state == nil || state.Stage != "separation" {
		t.Fatalf("failed run: the failed step is lost: %+v", state)
	}
	exec(`UPDATE transcription_topics SET speaker_status = 'skipped', speaker_stage = '', speaker_error = 'The topic is too short to tell voices apart.' WHERE id = $1`, topicID)
	expect("skipped item", "skipped", "The topic is too short to tell voices apart.")
	exec(`UPDATE transcription_topics SET speaker_status = 'completed', speaker_error = '' WHERE id = $1`, topicID)
	expect("separated item", "", "")
	exec(`UPDATE transcription_topics SET speaker_status = 'none' WHERE id = $1`, topicID)
	if state, _ := loadTopicSpeakerState(ctx, db, copyID); state == nil || state.Status != "waiting" || state.Stage != "" || state.Since == nil {
		t.Fatalf("fresh item: %+v", state)
	}
	// The copy was made ten minutes ago and nobody worked on it since.
	exec(`UPDATE transcription_topics SET transcript_synced_at = transcript_synced_at - interval '10 minutes' WHERE id = $1`, topicID)
	exec(`UPDATE transcription_sessions SET updated_at = updated_at - interval '10 minutes' WHERE id = $1`, copyID)
	exec(`UPDATE transcription_segments SET updated_at = updated_at - interval '10 minutes' WHERE session_id = $1`, copyID)
	exec(`UPDATE transcription_speakers SET updated_at = updated_at - interval '10 minutes' WHERE session_id = $1`, copyID)
	if state, _ := loadTopicSpeakerState(ctx, db, copyID); state == nil || state.Status != "waiting" || state.Stage != "sitting" {
		t.Fatalf("item whose own run never started: %+v", state)
	}
	exec(`UPDATE transcription_live_processing SET diarization_status = 'failed' WHERE session_id = $1`, sessionID)
	expect("sitting failed", "failed", "The speaker separation of the sitting failed.")
	exec(`UPDATE transcription_segments SET edited_text = 'Ich rufe den Zusatzpunkt 1 auf.', updated_at = now() + interval '1 second' WHERE session_id = $1`, copyID)
	expect("edited copy", "edited", "")
	exec(`UPDATE transcription_live_processing SET diarization_status = 'completed' WHERE session_id = $1`, sessionID)
	expect("sitting separated", "", "")
}
