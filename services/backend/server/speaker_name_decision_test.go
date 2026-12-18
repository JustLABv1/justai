package server

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"

	"justai-backend/config"
)

func TestNameStandingDecide(t *testing.T) {
	ai := func(s nameStanding) nameStanding { s.current, s.nameSource = "Anna", "ai"; return s }
	for name, tc := range map[string]struct {
		s             nameStanding
		certain, auto bool
		want          nameOutcome
	}{
		"a certain name fills a gap":              {nameStanding{}, true, true, nameApplied},
		"an uncertain name waits":                 {nameStanding{}, false, true, nameSuggested},
		"two uncertain sources agree":             {nameStanding{forNew: 1}, false, true, nameApplied},
		"nothing is applied without permission":   {nameStanding{forNew: 1}, true, false, nameSuggested},
		"a person's name stays":                   {nameStanding{current: "Anna", nameSource: "manual", forNew: 3}, true, true, nameKept},
		"the same name agrees":                    {ai(nameStanding{same: true, forCurrent: 1}), true, true, nameAgrees},
		"one source against one keeps the first":  {ai(nameStanding{forCurrent: 1}), true, true, nameKept},
		"two sources against one win":             {ai(nameStanding{forCurrent: 1, forNew: 1}), true, true, nameApplied},
		"two against two keep the first":          {ai(nameStanding{forCurrent: 2, forNew: 1}), true, true, nameKept},
		"a source corrects itself":                {ai(nameStanding{own: true}), true, true, nameApplied},
		"an unrecorded origin counts as a source": {ai(nameStanding{}), true, true, nameKept},
		"the protocol stays":                      {ai(nameStanding{forCurrent: 1, forNew: 2, protocol: true}), true, true, nameKept},
		"the chair's role gives way":              {nameStanding{current: parliamentChairName, nameSource: "ai"}, true, true, nameApplied},
		"an uncertain other name is no reason":    {ai(nameStanding{forCurrent: 1}), false, true, nameKept},
	} {
		if got := tc.s.decide(tc.certain, tc.auto); got != tc.want {
			t.Errorf("%s: got %d, want %d", name, got, tc.want)
		}
	}
}

func TestSpeakerNamesFromSeveralSourcesIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := db.ExecContext(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	calls := 0
	model := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls++
		answer := `{"speakers":[{"label":"SPEAKER_00","name":"Anna Schmidt","confidence":0.95,"evidence":"Ich bin Anna Schmidt"},{"label":"SPEAKER_01","name":"Ben Kurz","confidence":0.95,"evidence":"Danke, Ben"},{"label":"SPEAKER_02","name":"Cem Aydin","confidence":0.5,"evidence":"Cem?"}]}`
		chunk, _ := json.Marshal(map[string]any{"choices": []any{map[string]any{"delta": map[string]any{"content": answer}}}})
		w.Header().Set("Content-Type", "text/event-stream")
		_, _ = w.Write([]byte("data: " + string(chunk) + "\n\ndata: [DONE]\n\n"))
	}))
	defer model.Close()
	a := &App{DB: db, Config: config.Config{AllowPrivate: true}}
	m := &TranscriptionManager{DB: db, app: a}
	a.Live = m

	user, org, session, endpoint := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	exec(`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, user)
	exec(`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, org)
	exec(`INSERT INTO endpoint_settings (id, scope_type, name, provider_type, base_url, chat_model, capabilities) VALUES ($1, 'global', 'Chat', 'openai-compatible', $2, 'test', '{"chat":true}')`, endpoint, model.URL)
	exec(`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status, grammar_endpoint_id) VALUES ($1, $2, $3, 'Meeting', 'completed', $4)`, session, user, org, endpoint)
	speakers := []uuid.UUID{uuid.New(), uuid.New(), uuid.New()}
	for i, id := range speakers {
		exec(`INSERT INTO transcription_speakers (id, session_id, label) VALUES ($1, $2, $3)`, id, session, "SPEAKER_0"+string(rune('0'+i)))
		exec(`INSERT INTO transcription_segments (session_id, speaker_id, text, start_offset_ms, end_offset_ms) VALUES ($1, $2, 'Guten Tag', $3, $4)`, session, id, i*1000, i*1000+900)
	}
	names := func(i int) (name, suggested string) {
		t.Helper()
		if err := db.QueryRowContext(ctx, `SELECT display_name, suggested_name FROM transcription_speakers WHERE id = $1`, speakers[i]).Scan(&name, &suggested); err != nil {
			t.Fatal(err)
		}
		return name, suggested
	}

	// Without name recognition the transcript is not sent anywhere.
	m.nameSpeakersFromTranscript(ctx, session)
	if calls != 0 {
		t.Fatal("the transcript was read without name recognition")
	}

	// The picture named the second speaker differently before.
	if outcome, err := applySourceName(ctx, db, session, speakers[1], speakerSourceCaption, "Bert Lang (SPD)", 0.9, "", true, true); err != nil || outcome != nameApplied {
		t.Fatalf("caption = %d %v", outcome, err)
	}
	exec(`UPDATE transcription_sessions SET caption_options = '{"autoApply":true}' WHERE id = $1`, session)
	m.nameSpeakersFromTranscript(ctx, session)
	if calls != 1 {
		t.Fatalf("the model was asked %d times", calls)
	}
	if name, _ := names(0); name != "Anna Schmidt" {
		t.Fatalf("introduction = %q", name)
	}
	if name, _ := names(1); name != "Bert Lang (SPD)" {
		t.Fatalf("a single source replaced another one's name: %q", name)
	}
	if name, suggested := names(2); name != "" || suggested != "Cem Aydin" {
		t.Fatalf("uncertain name = %q, suggestion %q", name, suggested)
	}
	var recorded int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM transcription_speaker_sources WHERE speaker_id = $1`, speakers[1]).Scan(&recorded); err != nil || recorded != 2 {
		t.Fatalf("recorded sources = %d %v", recorded, err)
	}

	// An uncertain caption agreeing with the uncertain transcript settles it.
	if outcome, err := applySourceName(ctx, db, session, speakers[2], speakerSourceCaption, "cem aydin", 0.7, "", false, true); err != nil || outcome != nameApplied {
		t.Fatalf("agreement = %d %v", outcome, err)
	}
	// The same name never loses its party.
	if outcome, err := applySourceName(ctx, db, session, speakers[1], speakerSourceCaption, "Bert Lang", 0.9, "", true, true); err != nil || outcome != nameAgrees {
		t.Fatalf("same name = %d %v", outcome, err)
	}
	if name, _ := names(1); name != "Bert Lang (SPD)" {
		t.Fatalf("the party was lost: %q", name)
	}

	// A Bundestag sitting is named from the chair's announcements instead.
	exec(`INSERT INTO transcription_topics (session_id, topic_key, title) VALUES ($1, 'top-1', 'TOP 1')`, session)
	parliamentSessions.Delete(session)
	m.nameSpeakersFromTranscript(ctx, session)
	if calls != 1 {
		t.Fatal("the model read a Bundestag sitting")
	}
}
