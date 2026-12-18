//go:build integration

package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"github.com/gin-gonic/gin"
	"justai-backend/middleware"
	"justai-backend/models"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"justai-backend/provider"
	"justai-backend/security"
)

func TestVoicePostgres(t *testing.T) {
	dsn := os.Getenv("JUSTAI_VOICE_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set JUSTAI_VOICE_TEST_DATABASE_URL for a test database")
	}
	db, err := sql.Open("postgres", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	ctx := context.Background()
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := db.Exec(query, args...); err != nil {
			t.Fatal(err)
		}
	}
	// Use a private schema and never touch deployment tables.
	schema := "voice_" + uuid.New().String()[:8]
	exec("CREATE SCHEMA " + schema)
	defer exec("DROP SCHEMA " + schema + " CASCADE")
	exec("SET search_path TO " + schema)
	exec(`CREATE TABLE users(id UUID PRIMARY KEY);CREATE TABLE organizations(id UUID PRIMARY KEY);
 CREATE TABLE transcription_sessions(id UUID PRIMARY KEY,organization_id UUID,user_id UUID,title text default 'Test',started_at timestamptz,created_at timestamptz default now());
 CREATE TABLE transcription_segments(id UUID PRIMARY KEY DEFAULT gen_random_uuid(),session_id UUID,speaker_id UUID,text TEXT,polished_text TEXT,edited_text TEXT,start_offset_ms BIGINT,end_offset_ms BIGINT,canonical BOOLEAN DEFAULT true,created_at timestamptz default now());
 CREATE TABLE transcription_topics(session_id UUID,title TEXT,started_offset_ms BIGINT,ended_offset_ms BIGINT,transcript_session_id UUID);
 CREATE TABLE transcription_protocol_links(session_id UUID,protocol_session_id UUID,status TEXT);
 CREATE TABLE transcription_video_uploads(session_id uuid);
 CREATE TABLE transcription_speakers(id UUID PRIMARY KEY,session_id UUID,display_name TEXT DEFAULT '',name_source TEXT,suggested_name TEXT DEFAULT '',suggestion_confidence real DEFAULT 0,suggestion_evidence TEXT DEFAULT '',merged_into UUID,updated_at TIMESTAMPTZ)`)
	migration, err := os.ReadFile("../database/migrations/122_speaker_library.sql")
	if err != nil {
		t.Fatal(err)
	}
	exec(string(migration))
	migration, err = os.ReadFile("../database/migrations/123_speaker_profiles.sql")
	if err != nil {
		t.Fatal(err)
	}
	exec(string(migration))
	migration, err = os.ReadFile("../database/migrations/124_speaker_profile_links.sql")
	if err != nil {
		t.Fatal(err)
	}
	exec(string(migration))
	for _, name := range []string{"125_speaker_imports.sql", "126_platform_bundestag_library.sql", "127_speaker_voice_scores.sql", "128_speaker_name_sources.sql", "129_speaker_import_schedule.sql"} {
		if migration, err = os.ReadFile("../database/migrations/" + name); err != nil {
			t.Fatal(err)
		}
		exec(string(migration))
	}
	exec(`CREATE FUNCTION transcription_access(s uuid,u uuid) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN user_id=u THEN 'owner' END FROM transcription_sessions WHERE id=s $$`)
	org, user := uuid.New(), uuid.New()
	exec("INSERT INTO users VALUES($1)", user)
	exec("INSERT INTO organizations(id) VALUES ($1)", org)
	app := App{DB: db, Secrets: security.NewSecretBox(make([]byte, 32)), Live: &TranscriptionManager{}}
	policy, err := app.voicePolicy(ctx, org, uuid.Nil)
	if err != nil || policy.Platform.Enabled {
		t.Fatalf("default settings: %v %v", policy, err)
	}
	exec(`UPDATE speaker_library_settings SET settings='{"enabled":true}'`)
	newVoice := func(owner uuid.UUID, save, auto bool) uuid.UUID {
		t.Helper()
		sid, id := uuid.New(), uuid.New()
		exec(`INSERT INTO transcription_sessions(id,organization_id,user_id,voice_options) VALUES ($1,$2,$3,jsonb_build_object('scope','personal','save',$4::boolean,'auto',$5::boolean,'recognize',true,'review',true))`, sid, org, owner, save, auto)
		exec("INSERT INTO transcription_speakers(id,session_id) VALUES ($1,$2)", id, sid)
		p := app.sessionVoicePolicy(ctx, sid)
		if !p.Options.active() {
			t.Fatal("missing policy")
		}
		vec := make([]float64, 16)
		vec[0] = 1
		if err := app.storeSpeakerPrints(ctx, sid, p, map[string]uuid.UUID{"A": id}, []provider.DiarizationSegment{{Speaker: "A", VoiceModel: "test", Voiceprint: vec, End: 12}}); err != nil {
			t.Fatal(err)
		}
		return id
	}
	source := newVoice(user, true, false)
	var sid uuid.UUID
	if err = db.QueryRow("SELECT session_id FROM transcription_speakers WHERE id=$1", source).Scan(&sid); err != nil {
		t.Fatal(err)
	}
	if err = enrollVoice(ctx, db, org, user, sid, source, "personal", "Ada", true); err != nil {
		t.Fatal(err)
	}
	exec("DELETE FROM transcription_speakers WHERE id=$1", source)
	for _, tc := range []struct {
		owner     uuid.UUID
		automatic bool
		want      string
		hint      bool
	}{{user, true, "Ada", true}, {user, false, "", true}, {uuid.New(), true, "", false}} {
		id := newVoice(tc.owner, false, tc.automatic)
		var name string
		var hint, stored bool
		err = db.QueryRow("SELECT display_name,voice_match IS NOT NULL,EXISTS(SELECT 1 FROM transcription_voiceprints WHERE source_id=$1) FROM transcription_speakers WHERE id=$1", id).Scan(&name, &hint, &stored)
		if err != nil || name != tc.want || hint != tc.hint || stored {
			t.Fatalf("name=%q hint=%v stored=%v err=%v", name, hint, stored, err)
		}
	}
	callAs := func(method, path, body string, who middleware.Principal, workspace uuid.UUID, handler gin.HandlerFunc, params gin.Params) *httptest.ResponseRecorder {
		r := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(r)
		c.Request = httptest.NewRequest(method, path, strings.NewReader(body))
		c.Request.Header.Set("Content-Type", "application/json")
		c.Set(middleware.PrincipalKey, who)
		c.Set(middleware.OrgIDKey, workspace)
		c.Params = params
		handler(c)
		c.Writer.WriteHeaderNow()
		return r
	}
	call := func(method, path, body string, owner uuid.UUID, handler gin.HandlerFunc, params gin.Params) *httptest.ResponseRecorder {
		return callAs(method, path, body, middleware.Principal{UserID: owner}, org, handler, params)
	}
	path := "/?scope=personal"
	read := call("GET", path, "", user, app.voiceDirectory, nil)
	if read.Code != 200 || !strings.Contains(read.Body.String(), "Ada") {
		t.Fatalf("profile listing %d %s", read.Code, read.Body.String())
	}
	if other := call("GET", path, "", uuid.New(), app.voiceDirectory, nil); other.Code != 200 || strings.Contains(other.Body.String(), "Ada") {
		t.Fatalf("profile isolation %d", other.Code)
	}
	// Paging, server-side search and per-profile detail.
	for i := 0; i < 5; i++ {
		exec(`INSERT INTO speaker_profiles(organization_id,owner_id,scope,name,details) VALUES($1,$2,'personal',$3,'{"role":"Abgeordnete_r"}')`, org, user, "Zed "+string(rune('a'+i)))
	}
	type listing struct {
		Profiles []struct {
			ID    uuid.UUID `json:"id"`
			Name  string    `json:"name"`
			Links int       `json:"links"`
		} `json:"profiles"`
		Total int `json:"total"`
	}
	list := func(query string) listing {
		t.Helper()
		r := call("GET", path+query, "", user, app.voiceDirectory, nil)
		var l listing
		if r.Code != 200 || json.Unmarshal(r.Body.Bytes(), &l) != nil {
			t.Fatalf("listing %s: %d %s", query, r.Code, r.Body.String())
		}
		return l
	}
	if first, second := list("&limit=4"), list("&limit=4&offset=4"); first.Total != 6 || len(first.Profiles) != 4 || len(second.Profiles) != 2 || first.Profiles[0].Name != "Ada" || first.Profiles[0].Links != 2 {
		t.Fatalf("paging %+v %+v", first, second)
	}
	if found := list("&q=zed%20C"); found.Total != 1 || found.Profiles[0].Name != "Zed c" {
		t.Fatalf("search %+v", found)
	}
	if found := list("&q=abgeordnete_"); found.Total != 5 {
		t.Fatalf("details search %+v", found)
	}
	if found := list("&q=role"); found.Total != 0 {
		t.Fatalf("search matched detail keys %+v", found)
	}
	ada := gin.Params{{Key: "profile", Value: list("").Profiles[0].ID.String()}}
	if detail := call("GET", path, "", user, app.voiceProfile, ada); detail.Code != 200 || !strings.Contains(detail.Body.String(), `"title":"Test"`) {
		t.Fatalf("detail %d %s", detail.Code, detail.Body.String())
	}
	if detail := call("GET", path, "", uuid.New(), app.voiceProfile, ada); detail.Code != 404 {
		t.Fatalf("detail leaked %d", detail.Code)
	}
	if names := call("GET", path, "", user, app.voiceProfileNames, nil); !strings.Contains(names.Body.String(), "Zed e") {
		t.Fatalf("names %s", names.Body.String())
	}
	exec("DELETE FROM speaker_profiles WHERE name LIKE 'Zed %'")
	var sourceProfile, sample uuid.UUID
	if err = db.QueryRow("SELECT profile_id,speaker_id FROM transcription_voiceprints").Scan(&sourceProfile, &sample); err != nil {
		t.Fatal(err)
	}
	audio, err := app.Secrets.Encrypt("RIFF-test")
	if err != nil {
		t.Fatal(err)
	}
	exec("UPDATE transcription_voiceprints SET audio=$1", audio)
	params := gin.Params{{Key: "sample", Value: sample.String()}}
	if play := call("GET", path, "", user, app.playVoiceSample, params); play.Body.String() != "RIFF-test" {
		t.Fatal("playback", play.Code)
	}
	if play := call("GET", path, "", uuid.New(), app.playVoiceSample, params); play.Code != 404 {
		t.Fatal("sample leaked")
	}
	created := call("POST", path, `{"name":"Target"}`, user, app.changeVoiceProfile, nil)
	var response struct {
		ID uuid.UUID `json:"id"`
	}
	if json.Unmarshal(created.Body.Bytes(), &response) != nil || response.ID == uuid.Nil {
		t.Fatalf("create %s", created.Body.String())
	}
	merged := call("PATCH", path, `{"target":"`+response.ID.String()+`"}`, user, app.changeVoiceProfile, gin.Params{{Key: "profile", Value: sourceProfile.String()}})
	if merged.Code != 200 {
		t.Fatalf("merge %d %s", merged.Code, merged.Body.String())
	}
	var linked int
	if err = db.QueryRow("SELECT count(*) FROM speaker_profile_links WHERE profile_id=$1", response.ID).Scan(&linked); err != nil || linked != 2 {
		t.Fatalf("links %d %v", linked, err)
	}
	// Transcript speakers resolve to profiles by confirmed link, by name
	// without a trailing "(Party)", or by alias; strangers see none of it.
	exec(`INSERT INTO speaker_profiles(organization_id,owner_id,scope,name,details) VALUES($1,$2,'personal','Grace Hopper','{"aliases":"Amazing Grace; Hoppi"}')`, org, user)
	topic := uuid.New()
	exec("INSERT INTO transcription_sessions(id,organization_id,user_id) VALUES($1,$2,$3)", topic, org, user)
	byName, byAlias, stranger := uuid.New(), uuid.New(), uuid.New()
	exec("INSERT INTO transcription_speakers(id,session_id,display_name) VALUES($1,$4,'Grace Hopper (SPD)'),($2,$4,'hoppi'),($3,$4,'Grace Hopperin')", byName, byAlias, stranger, topic)
	resolve := func(viewer uuid.UUID) []models.TranscriptionSpeaker {
		speakers := []models.TranscriptionSpeaker{{ID: byName}, {ID: byAlias}, {ID: stranger}}
		app.addSpeakerProfiles(ctx, map[string]any{"speakers": speakers}, topic, viewer)
		return speakers
	}
	got := resolve(user)
	if got[0].Profile == nil || got[1].Profile == nil || got[0].Profile.ID != got[1].Profile.ID || got[0].Profile.Confirmed || got[2].Profile != nil {
		t.Fatalf("resolution %+v %+v %+v", got[0].Profile, got[1].Profile, got[2].Profile)
	}
	if other := resolve(uuid.New()); other[0].Profile != nil {
		t.Fatal("personal profile leaked to another viewer")
	}
	speakerParams := gin.Params{{Key: "id", Value: topic.String()}, {Key: "speakerId", Value: stranger.String()}}
	if r := call("POST", "/", `{"scope":"personal","profileId":"`+got[0].Profile.ID.String()+`"}`, user, app.linkSpeakerProfile, speakerParams); r.Code != 200 {
		t.Fatalf("link %d %s", r.Code, r.Body.String())
	}
	if got = resolve(user); got[2].Profile == nil || !got[2].Profile.Confirmed {
		t.Fatalf("confirmed link %+v", got[2].Profile)
	}
	if r := call("POST", "/", `{"scope":"personal","profileId":"`+got[0].Profile.ID.String()+`"}`, uuid.New(), app.linkSpeakerProfile, speakerParams); r.Code != 404 {
		t.Fatalf("foreign link %d", r.Code)
	}
	if r := call("POST", "/", `{"scope":"personal","name":"Rear Admiral","details":{"organization":"Navy"}}`, user, app.linkSpeakerProfile, speakerParams); r.Code != 200 {
		t.Fatalf("create and link %d %s", r.Code, r.Body.String())
	}
	var stale int
	if err = db.QueryRow("SELECT count(*) FROM speaker_profile_links l JOIN speaker_profiles p ON p.id=l.profile_id WHERE l.session_id=$1 AND p.name='Grace Hopper'", topic).Scan(&stale); err != nil || stale != 0 {
		t.Fatalf("previous link kept %d %v", stale, err)
	}
	if r := call("PATCH", "/", `{"displayName":"Someone Else"}`, user, app.renameTranscriptionSpeaker, speakerParams); r.Code != 204 {
		t.Fatalf("rename %d %s", r.Code, r.Body.String())
	}
	var cleared bool
	if err = db.QueryRow("SELECT profile_id IS NULL FROM transcription_speakers WHERE id=$1", stranger).Scan(&cleared); err != nil || !cleared {
		t.Fatalf("rename kept the confirmed profile %v", err)
	}
	// The Bundestag library is platform data: every workspace reads the same
	// profile, imported samples belong to no workspace, and a workspace's own
	// contributions stay with it. Only platform admins add people.
	other, member, admin := uuid.New(), uuid.New(), uuid.New()
	exec("INSERT INTO users VALUES($1),($2)", member, admin)
	exec("INSERT INTO organizations(id) VALUES ($1)", other)
	exec(`UPDATE organizations SET speaker_policy='{"shared":true,"membersManage":true}'`)
	exec(`UPDATE speaker_library_settings SET settings='{"enabled":true,"storage":true}'`)
	exec(`INSERT INTO speaker_profiles(organization_id,owner_id,scope,name) VALUES(NULL,$1,'bundestag','Bodo Ramelow')`, admin)
	exec(`INSERT INTO transcription_voiceprints(profile_id,organization_id,scope,owner_id,library_name,model,audio)
 SELECT id,NULL::uuid,'bundestag',$1::uuid,name,'test',$3::bytea FROM speaker_profiles WHERE scope='bundestag'
 UNION ALL SELECT id,$2::uuid,'bundestag',$1::uuid,name,'test',$3::bytea FROM speaker_profiles WHERE scope='bundestag'`, admin, org, audio)
	if _, err = db.Exec(`INSERT INTO speaker_profiles(organization_id,owner_id,scope,name) VALUES($1,$2,'bundestag','Copy')`, org, user); err == nil {
		t.Fatal("workspace copy of a Bundestag profile accepted")
	}
	bundestag := "/?scope=bundestag"
	samples := func(workspace uuid.UUID) int {
		t.Helper()
		r := callAs("GET", bundestag, "", middleware.Principal{UserID: member}, workspace, app.voiceDirectory, nil)
		var l listing
		if r.Code != 200 || json.Unmarshal(r.Body.Bytes(), &l) != nil || l.Total != 1 || l.Profiles[0].Name != "Bodo Ramelow" {
			t.Fatalf("bundestag listing %d %s", r.Code, r.Body.String())
		}
		d := callAs("GET", bundestag, "", middleware.Principal{UserID: member}, workspace, app.voiceProfile, gin.Params{{Key: "profile", Value: l.Profiles[0].ID.String()}})
		var detail struct {
			Samples []json.RawMessage `json:"samples"`
		}
		if d.Code != 200 || json.Unmarshal(d.Body.Bytes(), &detail) != nil {
			t.Fatalf("bundestag detail %d %s", d.Code, d.Body.String())
		}
		return len(detail.Samples)
	}
	if mine, theirs := samples(org), samples(other); mine != 2 || theirs != 1 {
		t.Fatalf("bundestag samples %d %d", mine, theirs)
	}
	if r := callAs("POST", bundestag, `{"name":"Neu"}`, middleware.Principal{UserID: member}, other, app.changeVoiceProfile, nil); r.Code != 403 {
		t.Fatalf("member created a Bundestag profile %d", r.Code)
	}
	if r := callAs("POST", bundestag, `{"name":"Neu"}`, middleware.Principal{UserID: admin, PlatformAdmin: true}, other, app.changeVoiceProfile, nil); r.Code != 200 {
		t.Fatalf("admin create %d %s", r.Code, r.Body.String())
	}
	var global bool
	if err = db.QueryRow("SELECT organization_id IS NULL FROM speaker_profiles WHERE name='Neu'").Scan(&global); err != nil || !global {
		t.Fatalf("admin profile not global %v", err)
	}
	plenary, mdb := uuid.New(), uuid.New()
	exec("INSERT INTO transcription_sessions(id,organization_id,user_id) VALUES($1,$2,$3)", plenary, other, member)
	exec("INSERT INTO transcription_speakers(id,session_id,display_name) VALUES($1,$2,'Bodo Ramelow (Die Linke)')", mdb, plenary)
	speakers := []models.TranscriptionSpeaker{{ID: mdb}}
	app.addSpeakerProfiles(ctx, map[string]any{"speakers": speakers}, plenary, member)
	if speakers[0].Profile == nil || speakers[0].Profile.Scope != "bundestag" {
		t.Fatalf("bundestag resolution %+v", speakers[0].Profile)
	}
	mdbParams := gin.Params{{Key: "id", Value: plenary.String()}, {Key: "speakerId", Value: mdb.String()}}
	if r := callAs("POST", "/", `{"scope":"bundestag","name":"Unbekannt"}`, middleware.Principal{UserID: member}, other, app.linkSpeakerProfile, mdbParams); r.Code != 403 {
		t.Fatalf("member created a Bundestag profile from a transcript %d", r.Code)
	}
	if r := callAs("POST", "/", `{"scope":"bundestag","profileId":"`+speakers[0].Profile.ID.String()+`"}`, middleware.Principal{UserID: member}, other, app.linkSpeakerProfile, mdbParams); r.Code != 200 {
		t.Fatalf("bundestag link %d %s", r.Code, r.Body.String())
	}
	// A recognized voice confirms the profile a name from another source points
	// to; a voice that disagrees is only reported, for review.
	var ramelowSample uuid.UUID
	if err = db.QueryRow("SELECT speaker_id FROM transcription_voiceprints WHERE organization_id IS NULL AND scope='bundestag' LIMIT 1").Scan(&ramelowSample); err != nil {
		t.Fatal(err)
	}
	agree, disagree := uuid.New(), uuid.New()
	exec(`UPDATE transcription_sessions SET voice_options='{"scope":"bundestag","recognize":true,"review":true}' WHERE id=$1`, plenary)
	exec(`INSERT INTO transcription_speakers(id,session_id,display_name,voice_match,voice_score) VALUES($1,$3,'Bodo Ramelow (Die Linke)',$4,0.91),($2,$3,'Julia Klöckner',$4,0.88)`, agree, disagree, plenary, ramelowSample)
	if err = app.confirmVoiceAgreement(ctx, plenary); err != nil {
		t.Fatal(err)
	}
	var agreed, disputed bool
	if err = db.QueryRow("SELECT (SELECT profile_id IS NOT NULL FROM transcription_speakers WHERE id=$1),(SELECT profile_id IS NOT NULL FROM transcription_speakers WHERE id=$2)", agree, disagree).Scan(&agreed, &disputed); err != nil || !agreed || disputed {
		t.Fatalf("voice agreement %v %v %v", agreed, disputed, err)
	}
	voices := []models.TranscriptionSpeaker{{ID: agree, DisplayName: "Bodo Ramelow (Die Linke)"}, {ID: disagree, DisplayName: "Julia Klöckner"}}
	app.addVoiceHints(ctx, map[string]any{"speakers": voices}, plenary, uuid.New())
	if voices[1].Voice == nil || voices[1].Voice.Name != "Bodo Ramelow" || voices[1].Voice.Score != 0.88 || voices[1].VoiceHint != "" {
		t.Fatalf("voice for review %+v hint %q", voices[1].Voice, voices[1].VoiceHint)
	}
	// Every source keeps its name; a speech where voice and protocol agree
	// becomes a sample of the person.
	if err = recordSpeakerSource(ctx, db, agree, speakerSourceProtocol, "Bodo Ramelow (Die Linke)", 0, "Plenarprotokoll 21/1"); err != nil {
		t.Fatal(err)
	}
	if err = recordSpeakerSource(ctx, db, agree, speakerSourceCaption, "Bodo Ramelow", 0.8, "Einblendung"); err != nil {
		t.Fatal(err)
	}
	sourced := []models.TranscriptionSpeaker{{ID: agree}}
	app.addSpeakerSources(ctx, map[string]any{"speakers": sourced}, plenary)
	if len(sourced[0].Sources) != 2 || sourced[0].Sources[0].Source != "protocol" || sourced[0].Sources[1].Confidence != 0.8 {
		t.Fatalf("sources %+v", sourced[0].Sources)
	}
	exec(`INSERT INTO transcription_voiceprints(source_id,organization_id,scope,owner_id,model,ciphertext,quality,seconds) VALUES($1,$2,'bundestag',$3,'test','x','good',30),($4,$2,'bundestag',$3,'test','x','good',30)`, agree, other, member, disagree)
	if err = app.confirmVoiceAgreement(ctx, plenary); err != nil {
		t.Fatal(err)
	}
	var enrolled, untouched bool
	if err = db.QueryRow(`SELECT (SELECT profile_id IS NOT NULL FROM transcription_voiceprints WHERE source_id=$1),(SELECT profile_id IS NULL FROM transcription_voiceprints WHERE source_id=$2)`, agree, disagree).Scan(&enrolled, &untouched); err != nil || !enrolled || !untouched {
		t.Fatalf("agreed sample %v %v %v", enrolled, untouched, err)
	}
	// History: contributions are runs of a speaker's lines, counted once.
	exec(`UPDATE transcription_sessions SET started_at='2026-11-05 09:00Z' WHERE id=$1`, plenary)
	exec(`INSERT INTO transcription_segments(session_id,speaker_id,text,start_offset_ms,end_offset_ms) VALUES
 ($1,$2,'Sehr geehrte Damen und Herren',0,5000),($1,$2,'die Rente ist sicher',5000,9000),($1,$3,'Zwischenfrage',9000,12000),($1,$2,'Thüringen braucht Investitionen',12000,15000)`, plenary, agree, disagree)
	exec(`INSERT INTO transcription_topics(session_id,title,started_offset_ms,ended_offset_ms) VALUES($1,'TOP 1 Rente',0,10000),($1,'TOP 2 Länder',10000,NULL)`, plenary)
	var ramelow uuid.UUID
	if err = db.QueryRow("SELECT id FROM speaker_profiles WHERE name='Bodo Ramelow'").Scan(&ramelow); err != nil {
		t.Fatal(err)
	}
	keys, err := app.speakerKeys(ctx, ramelow)
	if err != nil {
		t.Fatal(err)
	}
	type history struct {
		Stats struct {
			Contributions int `json:"contributions"`
			Sessions      int `json:"sessions"`
			SpeakingMs    int `json:"speakingMs"`
			Words         int `json:"words"`
		} `json:"stats"`
		Timeline []struct {
			Month string `json:"month"`
		} `json:"timeline"`
		Topics []struct {
			Title string `json:"title"`
		} `json:"topics"`
		Contributions []struct {
			StartMs int    `json:"startMs"`
			Text    string `json:"text"`
		} `json:"contributions"`
	}
	readHistory := func(raw json.RawMessage, err error) history {
		t.Helper()
		var h history
		if err != nil || json.Unmarshal(raw, &h) != nil {
			t.Fatalf("history %v %s", err, raw)
		}
		return h
	}
	h := readHistory(app.speakerHistory(ctx, uuid.NullUUID{UUID: ramelow, Valid: true}, keys, member, other, "", 10, 0, 600))
	if h.Stats.Contributions != 2 || h.Stats.SpeakingMs != 12000 || h.Stats.Words != 12 || len(h.Topics) != 2 || len(h.Timeline) != 1 || h.Timeline[0].Month != "2026-11" ||
		h.Contributions[0].StartMs != 12000 || h.Contributions[1].Text != "Sehr geehrte Damen und Herren die Rente ist sicher" {
		t.Fatalf("history %+v", h)
	}
	if h = readHistory(app.speakerHistory(ctx, uuid.NullUUID{UUID: ramelow, Valid: true}, keys, member, other, "rente", 10, 0, 600)); h.Stats.Contributions != 1 {
		t.Fatalf("history search %+v", h)
	}
	if h = readHistory(app.speakerHistory(ctx, uuid.NullUUID{UUID: ramelow, Valid: true}, keys, uuid.New(), other, "", 10, 0, 600)); h.Stats.Contributions != 0 {
		t.Fatalf("history leaked %+v", h)
	}
	archive, err := app.speakerArchiveTool(ctx, member, other, map[string]any{"name": "Bodo Ramelow (Die Linke)"})
	if err != nil || !strings.Contains(string(archive), "Thüringen braucht Investitionen") || !strings.Contains(string(archive), `"library":"bundestag"`) {
		t.Fatalf("archive tool %v %s", err, archive)
	}
	// Part of a name is enough while it means one person; otherwise chat asks.
	chatTool := func(tool func(context.Context, uuid.UUID, uuid.UUID, map[string]any) (json.RawMessage, error), viewer uuid.UUID, args map[string]any) string {
		t.Helper()
		raw, err := tool(ctx, viewer, other, args)
		if err != nil {
			t.Fatalf("chat tool %v: %v", args, err)
		}
		return string(raw)
	}
	if got := chatTool(app.speakerArchiveTool, member, map[string]any{"name": "ramelow"}); !strings.Contains(got, "Thüringen braucht Investitionen") {
		t.Fatalf("last name %s", got)
	}
	exec(`INSERT INTO speaker_profiles(organization_id,owner_id,scope,name,details) VALUES
 (NULL,$1,'bundestag','Berta Ramelow-Test','{"organization":"SPD","role":"MdB","photo":"secret"}'),
 ($2,$1,'personal','Privat Person','{"organization":"SPD"}')`, admin, other)
	if got := chatTool(app.speakerArchiveTool, member, map[string]any{"name": "Ramelow"}); !strings.Contains(got, `"candidates"`) || !strings.Contains(got, "Bodo Ramelow") || !strings.Contains(got, "Berta Ramelow-Test") || strings.Contains(got, `"history"`) {
		t.Fatalf("candidates %s", got)
	}
	if got := chatTool(app.speakerArchiveTool, member, map[string]any{"name": "Bodo Ramelow"}); !strings.Contains(got, `"history"`) {
		t.Fatalf("exact name %s", got)
	}
	if got := chatTool(app.speakerArchiveTool, member, map[string]any{"name": "melow"}); strings.Contains(got, "Ramelow") {
		t.Fatalf("matched inside a word %s", got)
	}
	if got := chatTool(app.speakerLibraryTool, member, map[string]any{"organization": "spd"}); !strings.Contains(got, "Berta Ramelow-Test") || strings.Contains(got, "Bodo") || strings.Contains(got, "Privat") || strings.Contains(got, "secret") {
		t.Fatalf("library by party %s", got)
	}
	if got := chatTool(app.speakerLibraryTool, admin, map[string]any{"query": "person privat", "library": "personal"}); !strings.Contains(got, "Privat Person") {
		t.Fatalf("own personal library %s", got)
	}
	if got := chatTool(app.speakerLibraryTool, member, map[string]any{"query": "100%"}); !strings.Contains(strings.ReplaceAll(got, " ", ""), `"total":0`) {
		t.Fatalf("wildcard %s", got)
	}
	exec(`DELETE FROM speaker_profiles WHERE name IN ('Berta Ramelow-Test','Privat Person')`)
	// Rematching an older transcript finds people added to the library later.
	vector, _ := json.Marshal([]float64{0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0})
	sealed, err := app.Secrets.Encrypt(string(vector))
	if err != nil {
		t.Fatal(err)
	}
	exec(`UPDATE transcription_voiceprints SET ciphertext=$1 WHERE ciphertext='x'`, sealed)
	exec(`INSERT INTO transcription_voiceprints(profile_id,organization_id,scope,owner_id,library_name,model,ciphertext) VALUES($1,NULL,'bundestag',$2,'Bodo Ramelow','test',$3)`, ramelow, admin, sealed)
	older, olderSpeaker := uuid.New(), uuid.New()
	exec(`INSERT INTO transcription_sessions(id,organization_id,user_id,voice_options) VALUES($1,$2,$3,'{"scope":"bundestag","recognize":true}')`, older, other, member)
	exec(`INSERT INTO transcription_speakers(id,session_id,display_name) VALUES($1,$2,'Bodo Ramelow')`, olderSpeaker, older)
	exec(`INSERT INTO transcription_voiceprints(source_id,organization_id,scope,owner_id,model,ciphertext,quality,seconds) VALUES($1,$2,'bundestag',$3,'test',$4,'good',20)`, olderSpeaker, other, member, sealed)
	if r := callAs("POST", "/", "", middleware.Principal{UserID: member}, other, app.rematchVoices, gin.Params{{Key: "id", Value: older.String()}}); r.Code != 200 || !strings.Contains(r.Body.String(), `"matched":1`) {
		t.Fatalf("rematch %d %s", r.Code, r.Body.String())
	}
	var rematched bool
	if err = db.QueryRow("SELECT profile_id=$2 AND voice_score>0.99 FROM transcription_speakers WHERE id=$1", olderSpeaker, ramelow).Scan(&rematched); err != nil || !rematched {
		t.Fatalf("rematch did not confirm %v", err)
	}
	if r := callAs("POST", "/", "", middleware.Principal{UserID: uuid.New()}, other, app.rematchVoices, gin.Params{{Key: "id", Value: older.String()}}); r.Code != 404 {
		t.Fatalf("foreign rematch %d", r.Code)
	}
	exec("UPDATE transcription_voiceprints SET created_at=now()-interval '366 days'")
	(&TranscriptionManager{DB: db}).expireVoices(ctx)
	var count int
	if err := db.QueryRow("SELECT count(*) FROM transcription_voiceprints").Scan(&count); err != nil || count != 0 {
		t.Fatalf("retention: %d %v", count, err)
	}
	// The nightly import: only platform admins plan it, and each night is
	// claimed once however many instances check.
	if r := callAs("PUT", "/", `{"enabled":false,"limit":50,"hour":3}`, middleware.Principal{UserID: member}, other, app.bundestagImportSchedule, nil); r.Code != 403 {
		t.Fatalf("schedule as member %d", r.Code)
	}
	if r := callAs("PUT", "/", `{"enabled":false,"limit":900,"hour":3}`, middleware.Principal{UserID: admin, PlatformAdmin: true}, other, app.bundestagImportSchedule, nil); r.Code != 400 {
		t.Fatalf("schedule limit %d", r.Code)
	}
	if r := callAs("PUT", "/", `{"enabled":false,"limit":80,"hour":2}`, middleware.Principal{UserID: admin, PlatformAdmin: true}, other, app.bundestagImportSchedule, nil); r.Code != 200 || !strings.Contains(r.Body.String(), `"limit":80`) {
		t.Fatalf("schedule %d %s", r.Code, r.Body.String())
	}
	night := time.Date(2026, 12, 18, 2, 30, 0, 0, berlinTime)
	if app.runScheduledVoiceImport(ctx, night) {
		t.Fatal("a switched-off schedule ran")
	}
	exec(`UPDATE speaker_library_settings SET settings = settings || '{"storage":false}', import_schedule = import_schedule || $1::jsonb`, fmt.Sprintf(`{"enabled":true,"endpointId":%q,"armedAt":"2026-12-17T15:00:00Z"}`, uuid.New()))
	if app.runScheduledVoiceImport(ctx, night.Add(-time.Hour)) {
		t.Fatal("ran before its hour")
	}
	app.runScheduledVoiceImport(ctx, night)
	var lastError, lastStarted string
	if err := db.QueryRow(`SELECT import_schedule->>'lastError', import_schedule->>'lastStarted' FROM speaker_library_settings`).Scan(&lastError, &lastStarted); err != nil || !strings.Contains(lastError, "switched off") {
		t.Fatalf("nightly claim %q %v", lastError, err)
	}
	exec(`UPDATE speaker_library_settings SET import_schedule = import_schedule || '{"lastError":"kept"}'`)
	app.runScheduledVoiceImport(ctx, night.Add(time.Hour))
	if err := db.QueryRow(`SELECT import_schedule->>'lastError' FROM speaker_library_settings`).Scan(&lastError); err != nil || lastError != "kept" {
		t.Fatalf("the night ran twice: %q %v", lastError, err)
	}
}
