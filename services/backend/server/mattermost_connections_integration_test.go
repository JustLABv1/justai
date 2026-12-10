package server

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/google/uuid"

	"justai-backend/config"
	"justai-backend/security"
)

// fakeMattermost answers the API calls the chat tools make for the account
// "ada" (id me...) in the team "dev".
func fakeMattermost(t *testing.T, directOpened, posted *atomic.Int32, lastPost *atomic.Value) *httptest.Server {
	t.Helper()
	const me = "meeeeeeeeeeeeeeeeeeeeeeeee"
	const bob = "bobbbbbbbbbbbbbbbbbbbbbbbb"
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer mm-token" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		switch r.Method + " " + r.URL.Path {
		case "GET /api/v4/users/me/teams":
			_, _ = w.Write([]byte(`[{"id":"t-dev","name":"dev","display_name":"Dev"}]`))
		case "GET /api/v4/users/me/teams/t-dev/channels":
			_, _ = w.Write([]byte(`[{"id":"c-rel","team_id":"t-dev","type":"O","name":"releases","display_name":"Releases","last_post_at":2},` +
				`{"id":"c-dm","team_id":"","type":"D","name":"` + me + `__` + bob + `","last_post_at":3}]`))
		case "POST /api/v4/users/ids":
			_, _ = w.Write([]byte(`[{"id":"` + bob + `","username":"bob","first_name":"Bob"}]`))
		case "GET /api/v4/teams/name/dev/channels/name/releases":
			_, _ = w.Write([]byte(`{"id":"c-rel","team_id":"t-dev","type":"O","name":"releases","display_name":"Releases"}`))
		case "GET /api/v4/users/username/bob":
			_, _ = w.Write([]byte(`{"id":"` + bob + `","username":"bob"}`))
		case "POST /api/v4/channels/direct":
			directOpened.Add(1)
			_, _ = w.Write([]byte(`{"id":"c-dm","type":"D"}`))
		case "POST /api/v4/posts":
			posted.Add(1)
			var body map[string]any
			_ = json.NewDecoder(r.Body).Decode(&body)
			lastPost.Store(body)
			_, _ = w.Write([]byte(`{"id":"post11111111111111111111ab","channel_id":"c-rel"}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
}

func TestMattermostSendIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	userID, otherUserID, orgID := uuid.New(), uuid.New(), uuid.New()
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'bob@example.com', 'Bob')`, []any{otherUserID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	var directOpened, posted atomic.Int32
	var lastPost atomic.Value
	server := fakeMattermost(t, &directOpened, &posted, &lastPost)
	defer server.Close()

	// The test server is local, which only an operator setting allows.
	app := &App{DB: db, Secrets: security.NewSecretBox([]byte("0123456789abcdef0123456789abcdef")), Config: config.Config{AllowPrivate: true}}
	encrypted, err := app.Secrets.Encrypt("mm-token")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO mattermost_connections (organization_id, user_id, base_url, label, account_id, account_username, encrypted_token)
		VALUES ($1, $2, $3, 'Work', 'meeeeeeeeeeeeeeeeeeeeeeeee', 'ada', $4)`, orgID, userID, server.URL, encrypted); err != nil {
		t.Fatal(err)
	}

	if _, ok := app.mattermostToolsForUser(ctx, otherUserID, orgID); ok {
		t.Fatal("another member must not get the tools through someone else's account")
	}
	if _, err := app.prepareMattermostSend(ctx, otherUserID, orgID, map[string]any{"channel": "dev/releases", "message": "hi"}); err == nil {
		t.Fatal("another member must not send with someone else's account")
	}

	listed, err := app.mattermostChatTool(ctx, userID, orgID, mattermostListChannelsTool, map[string]any{})
	if err != nil || !strings.Contains(string(listed), `"channel":"@bob"`) || !strings.Contains(string(listed), `"channel":"dev/releases"`) {
		t.Fatalf("list channels: %s %v", listed, err)
	}
	if strings.Index(string(listed), "@bob") > strings.Index(string(listed), "dev/releases") {
		t.Fatalf("the most recently active channel comes first: %s", listed)
	}

	if _, err := app.prepareMattermostSend(ctx, userID, orgID, map[string]any{"channel": "dev/nope", "message": "hi"}); err == nil {
		t.Fatal("an unknown channel must be refused before the approval")
	}
	plan, err := app.prepareMattermostSend(ctx, userID, orgID, map[string]any{"user": "@bob", "message": "hi"})
	if err != nil || plan.label != "@bob" || directOpened.Load() != 0 || posted.Load() != 0 {
		t.Fatalf("the check before approval only reads: %+v %v (direct %d, posts %d)", plan.label, err, directOpened.Load(), posted.Load())
	}

	result, connection, err := app.sendMattermostMessage(ctx, userID, orgID, map[string]any{"channel": "~releases", "message": "Release **2.0** ist live"})
	if err != nil || connection.AccountUsername != "ada" {
		t.Fatalf("send: %v", err)
	}
	var sent struct {
		Channel string `json:"channel"`
		URL     string `json:"url"`
	}
	_ = json.Unmarshal(result, &sent)
	if sent.Channel != "dev/releases" || sent.URL != server.URL+"/dev/pl/post11111111111111111111ab" || posted.Load() != 1 {
		t.Fatalf("unexpected result %s", result)
	}
	if body := lastPost.Load().(map[string]any); body["channel_id"] != "c-rel" || body["message"] != "Release **2.0** ist live" {
		t.Fatalf("unexpected post %v", body)
	}

	if _, _, err := app.sendMattermostMessage(ctx, userID, orgID, map[string]any{"user": "bob", "message": "Kurze Frage"}); err != nil || directOpened.Load() != 1 || posted.Load() != 2 {
		t.Fatalf("direct message: %v (direct %d, posts %d)", err, directOpened.Load(), posted.Load())
	}
	var lastUsed bool
	if err := db.QueryRowContext(ctx, `SELECT last_used_at IS NOT NULL FROM mattermost_connections WHERE user_id = $1`, userID).Scan(&lastUsed); err != nil || !lastUsed {
		t.Fatalf("last use must be recorded: %v", err)
	}
}
