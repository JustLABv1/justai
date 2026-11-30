package server

import (
	"bytes"
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"justai-backend/security"
)

func TestMatchPlanItems(t *testing.T) {
	items := []planItem{
		{Key: "s115-top-5", Label: "TOP 5", Title: "Rentenpaket II"},
		{Key: "s115-epl-04", Label: "EPL 04", Title: "Bundeskanzler und Bundeskanzleramt"},
		{Key: "s115-zp-3", Label: "ZP 3", Title: "Rente mit 70"},
	}
	got, err := matchPlanItems(items, []string{"Einzelplan 4", "top 5", "TOP 5"})
	if err != nil || len(got) != 2 || got[0].Key != "s115-epl-04" || got[1].Key != "s115-top-5" {
		t.Fatalf("matched %+v, %v (labels in any spelling, each item once)", got, err)
	}
	if got, err := matchPlanItems(items, []string{"Kanzleramt"}); err != nil || got[0].Key != "s115-epl-04" {
		t.Fatalf("title words: %+v, %v", got, err)
	}
	if _, err := matchPlanItems(items, []string{"Rente"}); err == nil || !strings.Contains(err.Error(), "matches 2") {
		t.Fatalf("an ambiguous title must not pick one: %v", err)
	}
	if _, err := matchPlanItems(items, []string{"TOP 9"}); err == nil {
		t.Fatal("an unknown item must be an error")
	}
}

func TestBundestagChatToolsIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	a := &App{DB: db, Secrets: security.NewSecretBox(bytes.Repeat([]byte{7}, 32))}
	owner, orgID := uuid.New(), uuid.New()
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := db.ExecContext(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`INSERT INTO users (id, email, display_name) VALUES ($1, 'o@example.org', 'O')`, owner)
	exec(`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, orgID)
	call := func(name string, args map[string]any) (map[string]any, error) {
		t.Helper()
		raw, err := a.executeBuiltInChatTool(ctx, owner, orgID, uuid.Nil, name, args, nil)
		if err != nil {
			return nil, err
		}
		var out map[string]any
		if err := json.Unmarshal(raw, &out); err != nil {
			t.Fatal(err)
		}
		return out, nil
	}

	// Off: the tools are neither offered nor run.
	if _, offered := a.builtInToolDiscovery(ctx).Bindings["bundestag_search_debates"]; offered {
		t.Fatal("Bundestag tools are offered while the module is off")
	}
	if _, err := call("bundestag_my_sittings", nil); err == nil || !strings.Contains(err.Error(), "not enabled") {
		t.Fatalf("a disabled tool ran: %v", err)
	}
	exec(`UPDATE platform_settings SET bundestag_enabled = TRUE WHERE id = TRUE`)
	discovery := a.builtInToolDiscovery(ctx)
	for _, definition := range bundestagChatTools() {
		binding, offered := discovery.Bindings[definition.Name]
		if !offered || !binding.Builtin || !isAssistantBuiltInToolName(definition.Name) {
			t.Fatalf("%s is not offered as a built-in tool", definition.Name)
		}
		var schema map[string]any
		if err := json.Unmarshal(definition.Parameters, &schema); err != nil {
			t.Fatalf("%s has an invalid schema: %v", definition.Name, err)
		}
	}

	// A past debate: found in the index, opened as the agenda item's own transcript and
	// readable with get_transcription.
	p, err := parsePlenaryProtocol([]byte(protocolFixture))
	if err != nil {
		t.Fatal(err)
	}
	protocolCache.Lock()
	protocolCache.protocols[protocolURL(20, 100)] = protocolCacheEntry{protocol: p, at: time.Now()}
	protocolCache.Unlock()
	t.Cleanup(func() {
		protocolCache.Lock()
		delete(protocolCache.protocols, protocolURL(20, 100))
		protocolCache.Unlock()
	})
	if err := a.indexPlenaryProtocol(ctx, p); err != nil {
		t.Fatal(err)
	}
	found, err := call("bundestag_search_debates", map[string]any{"query": "Fachkräfte Faeser"})
	if err != nil || len(found["items"].([]any)) != 1 {
		t.Fatalf("search = %v, %v", found, err)
	}
	agenda, err := call("bundestag_sitting_agenda", map[string]any{"wahlperiode": 20, "sitting": 100})
	if err != nil || len(agenda["items"].([]any)) != 2 || agenda["sessionId"] != nil {
		t.Fatalf("agenda = %v, %v", agenda, err)
	}
	opened, err := call("bundestag_open_debate", map[string]any{"wahlperiode": 20, "sitting": 100, "item": "TOP 6"})
	if err != nil || opened["status"] != "opened" || !strings.HasPrefix(opened["action"].(map[string]any)["href"].(string), "/bundestag/") {
		t.Fatalf("open = %v, %v", opened, err)
	}
	transcript, err := call("get_transcription", map[string]any{"sessionId": opened["sessionId"]})
	if err != nil || !strings.Contains(transcript["transcript"].(string), "Einwanderungsland") || strings.Contains(transcript["transcript"].(string), "Antrag ist angenommen") {
		t.Fatalf("the item's transcript = %v, %v", transcript, err)
	}
	if _, err := call("bundestag_open_debate", map[string]any{"wahlperiode": 20, "sitting": 100, "item": "TOP 99"}); err == nil {
		t.Fatal("an unknown item was opened")
	}
	again, err := call("bundestag_open_debate", map[string]any{"wahlperiode": 20, "sitting": 100})
	if err != nil {
		t.Fatal(err)
	}
	mine, err := call("bundestag_my_sittings", nil)
	if err != nil || len(mine["sittings"].([]any)) != 1 || mine["sittings"].([]any)[0].(map[string]any)["sessionId"] != again["sessionId"] {
		t.Fatalf("my sittings = %v, %v (the sitting once, not its item's transcript)", mine, err)
	}

	// Planning needs an earlier Bundestag recording to take its stream and settings from.
	berlin := protocolLocation
	start := time.Now().In(berlin).Add(48 * time.Hour).Truncate(time.Hour)
	agendaCache.Lock()
	previousItems, previousAt := agendaCache.items, agendaCache.at
	agendaCache.items = []planItem{
		{Key: "s200-top-1", SessionNo: 200, Kind: "TOP", Label: "TOP 1", Title: "Haushalt", StartAt: start, EndAt: start.Add(time.Hour)},
		{Key: "s200-top-2", SessionNo: 200, Kind: "TOP", Label: "TOP 2", Title: "Rentenpaket", StartAt: start.Add(time.Hour), EndAt: start.Add(2 * time.Hour)},
	}
	agendaCache.at = time.Now()
	agendaCache.Unlock()
	t.Cleanup(func() {
		agendaCache.Lock()
		agendaCache.items, agendaCache.at = previousItems, previousAt
		agendaCache.Unlock()
	})
	setup, err := call("bundestag_schedule_recording", map[string]any{"sitting": 200, "items": []any{"Rentenpaket"}})
	if err != nil || setup["status"] != "needs_setup" {
		t.Fatalf("without an earlier recording = %v, %v", setup, err)
	}
	var endpointID uuid.UUID
	if err := db.QueryRowContext(ctx, `INSERT INTO endpoint_settings (scope_type, scope_id, provider_type, name, base_url) VALUES ('organization', $1, 'openai-compatible', 'Whisper', 'http://whisper.local') RETURNING id`, orgID).Scan(&endpointID); err != nil {
		t.Fatal(err)
	}
	ciphertext, err := a.Secrets.Encrypt("https://www.bundestag.de/mediathek/live")
	if err != nil {
		t.Fatal(err)
	}
	earlier, source := uuid.New(), uuid.New()
	exec(`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status, transcription_endpoint_id, language) VALUES ($1, $2, $3, '199. Sitzung', 'completed', $4, 'de')`, earlier, owner, orgID, endpointID)
	exec(`INSERT INTO transcription_sources (id, session_id, name, kind, status) VALUES ($1, $2, 'Bundestag', 'stream', 'stopped')`, source, earlier)
	exec(`INSERT INTO transcription_stream_sources (source_id, url_ciphertext, protocol, status) VALUES ($1, $2, 'https', 'stopped')`, source, ciphertext)

	planned, err := call("bundestag_schedule_recording", map[string]any{"sitting": 200, "items": []any{"Rentenpaket"}})
	if err != nil || planned["status"] != "planned" || len(planned["items"].([]any)) != 1 {
		t.Fatalf("plan = %v, %v", planned, err)
	}
	plannedID := uuid.MustParse(planned["sessionId"].(string))
	var scope string
	var starred int
	if err := db.QueryRowContext(ctx, `SELECT stream.capture_scope, (SELECT COUNT(*) FROM transcription_topics t WHERE t.session_id = $1 AND t.starred)
		FROM transcription_stream_sources stream JOIN transcription_sources src ON src.id = stream.source_id WHERE src.session_id = $1`, plannedID).Scan(&scope, &starred); err != nil || scope != "topics" || starred != 1 {
		t.Fatalf("planned capture scope %q with %d selected items (%v)", scope, starred, err)
	}
	if session, err := loadTranscriptionSession(ctx, db, plannedID); err != nil || session.UserID != owner || session.TranscriptionEndpoint == nil || *session.TranscriptionEndpoint != endpointID || !session.Bundestag {
		t.Fatalf("planned session = %+v, %v", session, err)
	}
	twice, err := call("bundestag_schedule_recording", map[string]any{"sitting": 200})
	if err != nil || twice["status"] != "already_planned" || twice["sessionId"] != plannedID.String() {
		t.Fatalf("planning the sitting again = %v, %v", twice, err)
	}

	subscribed, err := call("bundestag_subscribe_topics", map[string]any{"keywords": []any{"Rente"}})
	if err != nil || subscribed["status"] != "subscribed" {
		t.Fatalf("subscribe = %v, %v", subscribed, err)
	}
	list, err := call("bundestag_list_subscriptions", nil)
	if err != nil || len(list["subscriptions"].([]any)) != 1 {
		t.Fatalf("subscriptions = %v, %v", list, err)
	}
	if _, err := call("bundestag_subscribe_topics", map[string]any{"keywords": []any{"ab"}}); err == nil {
		t.Fatal("a too short keyword was accepted")
	}
}
