package server

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
)

type controlsFixture struct {
	t                                 *testing.T
	ctx                               context.Context
	a                                 *App
	owner, admin, member, org, sessID uuid.UUID
	source                            uuid.UUID
}

func newControlsFixture(t *testing.T, sessionStatus string) *controlsFixture {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	f := &controlsFixture{t: t, ctx: ctx, a: &App{DB: db, Live: &TranscriptionManager{DB: db}},
		owner: uuid.New(), admin: uuid.New(), member: uuid.New(), org: uuid.New(), sessID: uuid.New(), source: uuid.New()}
	f.exec(`INSERT INTO users (id, email, display_name) VALUES ($1, 'owner@example.com', 'Owner'), ($2, 'admin@example.com', 'Admin'), ($3, 'member@example.com', 'Member')`, f.owner, f.admin, f.member)
	f.exec(`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, f.org)
	f.exec(`INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1, $2, 'member'), ($1, $3, 'admin'), ($1, $4, 'member')`, f.org, f.owner, f.admin, f.member)
	f.exec(`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status, workspace_access) VALUES ($1, $2, $3, '116. Sitzung', $4, 'none')`, f.sessID, f.owner, f.org, sessionStatus)
	f.exec(`INSERT INTO transcription_sources (id, session_id, name, kind, status) VALUES ($1, $2, 'Plenum', 'stream', 'stopped')`, f.source, f.sessID)
	return f
}

func (f *controlsFixture) exec(query string, args ...any) {
	f.t.Helper()
	if _, err := f.a.DB.ExecContext(f.ctx, query, args...); err != nil {
		f.t.Fatal(err)
	}
}

func (f *controlsFixture) call(handler gin.HandlerFunc, user uuid.UUID, params gin.Params, body any) *httptest.ResponseRecorder {
	f.t.Helper()
	raw, _ := json.Marshal(body)
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodPost, "/", bytes.NewReader(raw))
	c.Request.Header.Set("Content-Type", "application/json")
	c.Params = params
	c.Set(middleware.PrincipalKey, middleware.Principal{UserID: user})
	c.Set(middleware.OrgIDKey, f.org)
	handler(c)
	return recorder
}

func (f *controlsFixture) role(user uuid.UUID) string {
	f.t.Helper()
	role, err := f.a.transcriptionRole(f.ctx, f.sessID, user)
	if err != nil {
		f.t.Fatal(err)
	}
	return role
}

func TestSupportAccessIntegration(t *testing.T) {
	f := newControlsFixture(t, "completed")
	if got := f.role(f.admin); got != "" {
		t.Fatalf("admin without support access has %q", got)
	}
	params := gin.Params{{Key: "id", Value: f.org.String()}, {Key: "sessionId", Value: f.sessID.String()}}
	if r := f.call(f.a.grantSupportAccess, f.admin, params, map[string]string{"reason": "x"}); r.Code != http.StatusBadRequest {
		t.Fatalf("grant without a reason = %d", r.Code)
	}
	if r := f.call(f.a.grantSupportAccess, f.admin, params, map[string]string{"reason": "Sprecher von TOP 27 korrigieren"}); r.Code != http.StatusOK {
		t.Fatalf("grant = %d %s", r.Code, r.Body.String())
	}
	if got := f.role(f.admin); got != "edit" {
		t.Fatalf("admin with support access has %q", got)
	}
	var logged int
	_ = f.a.DB.QueryRowContext(f.ctx, `SELECT COUNT(*) FROM transcription_events WHERE session_id = $1 AND kind = 'support_access' AND actor_user_id = $2`, f.sessID, f.admin).Scan(&logged)
	if logged != 1 {
		t.Fatalf("support access logged %d times", logged)
	}
	// A grant counts only while the person runs the workspace, and only until it ends.
	f.exec(`INSERT INTO transcription_support_access (session_id, user_id, reason, expires_at) VALUES ($1, $2, 'no admin', now() + interval '1 hour')`, f.sessID, f.member)
	if got := f.role(f.member); got != "" {
		t.Fatalf("member with a grant has %q", got)
	}
	f.exec(`UPDATE transcription_support_access SET expires_at = now() - interval '1 minute' WHERE user_id = $1`, f.admin)
	if got := f.role(f.admin); got != "" {
		t.Fatalf("admin after the grant ended has %q", got)
	}
}

func TestTopicDetectionModesIntegration(t *testing.T) {
	f := newControlsFixture(t, "live")
	running, called := uuid.New(), uuid.New()
	f.exec(`INSERT INTO transcription_topics (id, session_id, source_id, topic_key, sort_order, kind, label, title, status, started_offset_ms, detected_by) VALUES
		($1, $3, $4, 'top-1', 0, 'TOP', 'TOP 1', 'Wohngeld', 'active', 0, 'announcement'),
		($2, $3, NULL, 'top-2', 1, 'TOP', 'TOP 2', 'Heizkosten', 'planned', NULL, '')`, running, called, f.sessID, f.source)
	m := f.a.Live

	f.exec(`UPDATE transcription_sessions SET topic_detection = 'off' WHERE id = $1`, f.sessID)
	if m.switchTopic(f.ctx, f.sessID, f.source, called, 60000, "announcement", ginData{"call": "Ich rufe Tagesordnungspunkt 2 auf"}) {
		t.Fatal("switched with detection off")
	}

	f.exec(`UPDATE transcription_sessions SET topic_detection = 'confirm' WHERE id = $1`, f.sessID)
	if m.switchTopic(f.ctx, f.sessID, f.source, called, 60000, "announcement", ginData{"call": "Ich rufe Tagesordnungspunkt 2 auf"}) {
		t.Fatal("switched without confirmation")
	}
	holder, err := loadTopic(f.ctx, f.a.DB, running)
	if err != nil || holder.BoundaryProposal == nil || holder.BoundaryProposal.TopicID != called || holder.BoundaryProposal.Deadline != nil {
		t.Fatalf("proposal = %+v (%v)", holder, err)
	}
	m.applyDueBoundaryProposals(f.ctx)
	if next, _ := loadTopic(f.ctx, f.a.DB, called); next.Status != "planned" {
		t.Fatalf("proposal decided on its own: %s", next.Status)
	}
	if _, err := m.decideBoundaryProposal(f.ctx, running, true, "manual", f.owner); err != nil {
		t.Fatal(err)
	}
	if next, _ := loadTopic(f.ctx, f.a.DB, called); next.Status != "active" || next.StartedOffsetMs == nil || *next.StartedOffsetMs != 60000 {
		t.Fatalf("accepted call = %+v", next)
	}
}

func TestOwnerTranscriptControlsIntegration(t *testing.T) {
	f := newControlsFixture(t, "completed")
	sticky, chair := uuid.New(), uuid.New()
	f.exec(`INSERT INTO transcription_speakers (id, session_id, label, color, display_name) VALUES ($1, $3, 'live:a', '#111', 'Pasa Mavi'), ($2, $3, 'live:b', '#222', 'Präsidentin')`, sticky, chair, f.sessID)
	lines := []struct {
		at      int64
		text    string
		speaker uuid.UUID
	}{
		{0, "Ich rufe den Tagesordnungspunkt 1 auf: Wohngeld.", chair},
		{5000, "Herr Präsident, meine Damen und Herren, das Wohngeld hilft", sticky},
		{10000, "meine Damen und Herren, das Wohngeld hilft", sticky},
		{15000, "Vielen Dank. Das Wort hat jetzt die Kollegin", chair},
		{20000, "Ich rufe den Tagesordnungspunkt 2 auf: Heizkosten.", sticky},
		{25000, "Heizkosten sind für viele Rentnerinnen eine Last", sticky},
	}
	ids := make([]uuid.UUID, len(lines))
	for i, l := range lines {
		ids[i] = uuid.New()
		f.exec(`INSERT INTO transcription_segments (id, session_id, source_id, speaker_id, text, start_offset_ms, end_offset_ms) VALUES ($1, $2, $3, $4, $5, $6::bigint, $6::bigint + 5000)`, ids[i], f.sessID, f.source, l.speaker, l.text, l.at)
	}
	first, second := uuid.New(), uuid.New()
	f.exec(`INSERT INTO transcription_topics (id, session_id, topic_key, sort_order, kind, label, title, status, started_offset_ms, ended_offset_ms, detected_by, numbers) VALUES
		($1, $3, 'top-1', 0, 'TOP', 'TOP 1', 'Wohngeld', 'active', 0, NULL, 'announcement', '{1}'),
		($2, $3, 'top-2', 1, 'TOP', 'TOP 2', 'Heizkosten', 'done', NULL, NULL, 'missed', '{2}')`, first, second, f.sessID)
	session := gin.Params{{Key: "id", Value: f.sessID.String()}}

	// Others cannot use the controls.
	if r := f.call(f.a.repairTranscription, f.member, session, map[string]string{"action": "finish_open_topics"}); r.Code != http.StatusNotFound {
		t.Fatalf("member repair = %d", r.Code)
	}

	// The item still open after the capture ended is closed at the last line.
	if r := f.call(f.a.repairTranscription, f.owner, session, map[string]string{"action": "finish_open_topics"}); r.Code != http.StatusOK {
		t.Fatalf("repair = %d %s", r.Code, r.Body.String())
	}
	if topic, _ := loadTopic(f.ctx, f.a.DB, first); topic.Status != "done" || topic.EndedOffsetMs == nil || *topic.EndedOffsetMs != 30000 {
		t.Fatalf("open item after repair = %+v", topic)
	}

	// The missed TOP 2 is found in the transcript and recovered at its call.
	r := f.call(f.a.searchTopicCall, f.owner, gin.Params{{Key: "id", Value: second.String()}}, nil)
	var found struct {
		Candidates []topicCallCandidate `json:"candidates"`
	}
	if r.Code != http.StatusOK || json.Unmarshal(r.Body.Bytes(), &found) != nil || len(found.Candidates) != 1 || found.Candidates[0].StartMs != 20000 || found.Candidates[0].Kept {
		t.Fatalf("search = %d %s", r.Code, r.Body.String())
	}
	if r := f.call(f.a.recoverTopicAt, f.owner, gin.Params{{Key: "id", Value: second.String()}}, map[string]any{"startMs": 21000, "sourceId": f.source}); r.Code != http.StatusOK {
		t.Fatalf("recover = %d %s", r.Code, r.Body.String())
	}
	if topic, _ := loadTopic(f.ctx, f.a.DB, second); topic.Status != "done" || topic.DetectedBy != "manual" || topic.StartedOffsetMs == nil || *topic.StartedOffsetMs != 20000 {
		t.Fatalf("recovered item = %+v", topic)
	}
	if topic, _ := loadTopic(f.ctx, f.a.DB, first); topic.EndedOffsetMs == nil || *topic.EndedOffsetMs != 20000 {
		t.Fatalf("item before the recovered one = %+v", topic)
	}

	// "Ends here" on TOP 1.
	if r := f.call(f.a.setTopicRange, f.owner, gin.Params{{Key: "id", Value: first.String()}}, map[string]any{"endMs": 15000}); r.Code != http.StatusOK {
		t.Fatalf("ends here = %d %s", r.Code, r.Body.String())
	}
	if topic, _ := loadTopic(f.ctx, f.a.DB, first); topic.EndedOffsetMs == nil || *topic.EndedOffsetMs != 15000 {
		t.Fatalf("item after ends here = %+v", topic)
	}

	// The sticky speaker is replaced from 15 s on, only on her own lines.
	r = f.call(f.a.assignTranscriptionSegments, f.owner, session, map[string]any{"speakerId": chair.String(), "fromMs": 15000, "onlySpeakerId": sticky.String()})
	if r.Code != http.StatusOK || !bytes.Contains(r.Body.Bytes(), []byte(`"assigned":2`)) {
		t.Fatalf("range assign = %d %s", r.Code, r.Body.String())
	}
	var stillSticky int
	_ = f.a.DB.QueryRowContext(f.ctx, `SELECT COUNT(*) FROM transcription_segments WHERE session_id = $1 AND speaker_id = $2`, f.sessID, sticky).Scan(&stillSticky)
	if stillSticky != 2 {
		t.Fatalf("lines left with the sticky speaker = %d", stillSticky)
	}
	// Lines split off to a new speaker.
	r = f.call(f.a.assignTranscriptionSegments, f.owner, session, map[string]any{"newSpeakerName": "Kollegin Friese", "segmentIds": []string{ids[5].String()}})
	if r.Code != http.StatusOK {
		t.Fatalf("split = %d %s", r.Code, r.Body.String())
	}
	var named string
	_ = f.a.DB.QueryRowContext(f.ctx, `SELECT sp.display_name FROM transcription_segments seg JOIN transcription_speakers sp ON sp.id = seg.speaker_id WHERE seg.id = $1`, ids[5]).Scan(&named)
	if named != "Kollegin Friese" {
		t.Fatalf("split line speaker = %q", named)
	}

	// Repeats: the doubled line is found, hidden and restored.
	r = f.call(f.a.listRepeats, f.owner, session, nil)
	var repeats struct {
		Candidates []repeatCandidate `json:"candidates"`
	}
	if r.Code != http.StatusOK || json.Unmarshal(r.Body.Bytes(), &repeats) != nil || len(repeats.Candidates) != 1 || repeats.Candidates[0].SegmentID != ids[2] {
		t.Fatalf("repeats = %d %s", r.Code, r.Body.String())
	}
	if r := f.call(f.a.hideRepeats, f.owner, session, map[string]any{"segmentIds": []uuid.UUID{ids[2]}}); r.Code != http.StatusOK {
		t.Fatalf("hide = %d %s", r.Code, r.Body.String())
	}
	segments, _ := loadTranscriptionSegments(f.ctx, f.a.DB, f.sessID)
	if len(segments) != len(lines)-1 {
		t.Fatalf("lines after hiding = %d", len(segments))
	}
	if r := f.call(f.a.hideRepeats, f.owner, session, map[string]any{"restore": true}); r.Code != http.StatusOK {
		t.Fatalf("restore = %d %s", r.Code, r.Body.String())
	}
	if segments, _ := loadTranscriptionSegments(f.ctx, f.a.DB, f.sessID); len(segments) != len(lines) {
		t.Fatalf("lines after restoring = %d", len(segments))
	}
}

func TestSpeakerCountHint(t *testing.T) {
	n := func(v int) *int { return &v }
	if _, _, err := speakerCountHint(n(5), n(3)); err == nil {
		t.Error("maximum below minimum accepted")
	}
	if _, _, err := speakerCountHint(n(0), nil); err == nil {
		t.Error("zero speakers accepted")
	}
	if low, high, err := speakerCountHint(nil, n(8)); err != nil || low != nil || high != 8 {
		t.Errorf("only a maximum = %v %v %v", low, high, err)
	}
}

func TestForcedTopicSpeakersWithoutSeparationSetUpIntegration(t *testing.T) {
	f := newControlsFixture(t, "completed")
	copyID, topicID := uuid.New(), uuid.New()
	f.exec(`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status) VALUES ($1, $2, $3, 'TOP 27', 'completed')`, copyID, f.owner, f.org)
	f.exec(`INSERT INTO transcription_topics (id, session_id, source_id, topic_key, sort_order, kind, label, title, status, started_offset_ms, ended_offset_ms, detected_by, transcript_session_id, transcript_synced_at, speaker_min, speaker_max)
		VALUES ($1, $2, $3, 'top-27', 0, 'TOP', 'TOP 27', 'Heizkosten', 'done', 0, 600000, 'manual', $4, now(), 4, 12)`, topicID, f.sessID, f.source, copyID)
	if err := f.a.Live.separateTopicSpeakers(f.ctx, topicID, true); err != nil {
		t.Fatal(err)
	}
	var status, message string
	_ = f.a.DB.QueryRowContext(f.ctx, `SELECT speaker_status, speaker_error FROM transcription_topics WHERE id = $1`, topicID).Scan(&status, &message)
	if status != "skipped" || message == "" {
		t.Fatalf("forced run without separation set up: %s %q", status, message)
	}
	state, err := loadTopicSpeakerState(f.ctx, f.a.DB, copyID)
	if err != nil || state == nil || state.Status != "skipped" || state.MinSpeakers == nil || *state.MinSpeakers != 4 || *state.MaxSpeakers != 12 {
		t.Fatalf("state = %+v (%v)", state, err)
	}
}
