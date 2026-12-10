package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"justai-backend/mattermost"
)

func TestParseMattermostReference(t *testing.T) {
	const id = "abcdefghijklmnopqrstuvwxyz"
	cases := map[string]mattermostReference{
		"":                 {},
		"dev/town-square":  {team: "dev", channel: "town-square"},
		"dev/~town-square": {team: "dev", channel: "town-square"},
		"~releases":        {channel: "releases"},
		"Town Square":      {channel: "Town Square"},
		"@jane.doe":        {username: "jane.doe"},
		id:                 {channelID: id},
		"https://chat.example.com/dev/channels/releases": {rawURL: "https://chat.example.com/dev/channels/releases", team: "dev", channel: "releases"},
		"https://chat.example.com/mm/dev/messages/@jane": {rawURL: "https://chat.example.com/mm/dev/messages/@jane", team: "dev", username: "jane"},
		"https://chat.example.com/dev/pl/" + id:          {rawURL: "https://chat.example.com/dev/pl/" + id, team: "dev", postID: id},
	}
	for raw, want := range cases {
		got, err := parseMattermostReference(raw)
		if err != nil || got != want {
			t.Errorf("parseMattermostReference(%q) = %+v, %v; want %+v", raw, got, err, want)
		}
	}
	if _, err := parseMattermostReference("https://chat.example.com/dev"); err == nil {
		t.Error("an address without a channel must be rejected")
	}
}

func TestPickMattermostConnection(t *testing.T) {
	work := mattermostConnection{BaseURL: "https://chat.example.com", Host: "chat.example.com"}
	club := mattermostConnection{BaseURL: "https://club.example.org/mm", Host: "club.example.org/mm"}
	if _, err := pickMattermostConnection(nil, ""); err == nil {
		t.Fatal("no connection must fail")
	}
	if got, err := pickMattermostConnection([]mattermostConnection{work}, ""); err != nil || got.Host != work.Host {
		t.Fatalf("single connection: %+v, %v", got, err)
	}
	both := []mattermostConnection{work, club}
	if _, err := pickMattermostConnection(both, ""); err == nil || !strings.Contains(err.Error(), "several") {
		t.Fatalf("ambiguous connections must ask for server: %v", err)
	}
	if got, err := pickMattermostConnection(both, "https://club.example.org"); err != nil || got.Host != club.Host {
		t.Fatalf("server by host: %+v, %v", got, err)
	}
	if got, err := pickMattermostConnection(both, "", "https://club.example.org/mm/team/channels/x"); err != nil || got.Host != club.Host {
		t.Fatalf("server by URL: %+v, %v", got, err)
	}
	if _, err := pickMattermostConnection(both, "", "https://evil.example.net/team/channels/x"); err == nil {
		t.Fatal("a URL on another server must be rejected")
	}
	if _, err := pickMattermostConnection(both, "", "https://chat.example.com.evil.net/team/channels/x"); err == nil {
		t.Fatal("a look-alike host must be rejected")
	}
}

func TestResolveMattermostChannel(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v4/teams/name/dev/channels/name/town-square":
			_, _ = w.Write([]byte(`{"id":"c-dev","team_id":"t-dev","type":"O","name":"town-square","display_name":"Town Square"}`))
		case "/api/v4/teams/name/ops/channels/name/town-square":
			_, _ = w.Write([]byte(`{"id":"c-ops","team_id":"t-ops","type":"O","name":"town-square","display_name":"Town Square"}`))
		case "/api/v4/teams/name/dev/channels/name/secret":
			w.WriteHeader(http.StatusForbidden)
		case "/api/v4/users/me/teams/t-dev/channels":
			_, _ = w.Write([]byte(`[{"id":"c-rel","team_id":"t-dev","type":"P","name":"rel-2026","display_name":"Releases"}]`))
		case "/api/v4/users/me/teams/t-ops/channels":
			_, _ = w.Write([]byte(`[]`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer server.Close()
	ctx := context.Background()
	client := mattermost.New(server.URL, "t", server.Client())
	teams := []mattermost.Team{{ID: "t-dev", Name: "dev"}, {ID: "t-ops", Name: "ops"}}

	if channel, err := resolveMattermostChannel(ctx, client, teams, mattermostReference{team: "ops", channel: "town-square"}); err != nil || channel.ID != "c-ops" {
		t.Fatalf("team/channel: %+v, %v", channel, err)
	}
	if _, err := resolveMattermostChannel(ctx, client, teams, mattermostReference{channel: "town-square"}); err == nil || !strings.Contains(err.Error(), "dev/town-square") {
		t.Fatalf("a name in several teams must list them: %v", err)
	}
	if channel, err := resolveMattermostChannel(ctx, client, teams, mattermostReference{channel: "releases"}); err != nil || channel.ID != "c-rel" {
		t.Fatalf("display name: %+v, %v", channel, err)
	}
	if _, err := resolveMattermostChannel(ctx, client, teams, mattermostReference{channel: "secret"}); err == nil {
		t.Fatal("a channel the account cannot see must not resolve")
	}
}

func TestMattermostToolsRegistration(t *testing.T) {
	discovery := voiceToolDiscovery{Bindings: map[string]voiceToolBinding{}}
	addMattermostChatTools(&discovery)
	if !discovery.Bindings[mattermostSendMessageTool].RequiresApproval {
		t.Fatal("sending must need approval")
	}
	if discovery.Bindings[mattermostListChannelsTool].RequiresApproval {
		t.Fatal("listing channels only reads")
	}
	for _, name := range []string{mattermostSendMessageTool, mattermostListChannelsTool} {
		if !isAssistantBuiltInToolName(name) {
			t.Fatalf("%s must be a built-in tool", name)
		}
	}
	if _, err := (&App{}).executeBuiltInChatTool(context.Background(), [16]byte{}, [16]byte{}, [16]byte{}, mattermostSendMessageTool, map[string]any{"channel": "x", "message": "y"}, nil); err == nil {
		t.Fatal("sending without approval must be refused")
	}
}
