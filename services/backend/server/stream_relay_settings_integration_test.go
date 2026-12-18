package server

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
	"justai-backend/security"
	"justai-backend/streamrelay"
)

func TestPlatformStreamRelaysIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	gin.SetMode(gin.TestMode)
	admin := uuid.New()
	if _, err := db.ExecContext(ctx, `INSERT INTO users (id, email, display_name, is_platform_admin) VALUES ($1, 'admin@example.org', 'Admin', TRUE)`, admin); err != nil {
		t.Fatal(err)
	}
	const token = "relay-token-with-more-than-32-characters"
	relay := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+token {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		_, _ = io.WriteString(w, `{"sources":[{"id":"radio","name":"Radio","status":"live","health":{"state":"unstable","interruptions":4}}]}`)
	}))
	defer relay.Close()
	previous := http.DefaultTransport
	http.DefaultTransport = relay.Client().Transport
	t.Cleanup(func() {
		http.DefaultTransport = previous
		_ = streamrelay.Configure(streamrelay.Endpoint{}, nil)
		streamrelay.SetManaged(nil)
	})
	if err := streamrelay.Configure(streamrelay.Endpoint{Name: "Pinned", URL: "https://pinned.example", Token: token}, nil); err != nil {
		t.Fatal(err)
	}
	a := &App{DB: db, Secrets: security.NewSecretBox(bytes.Repeat([]byte{7}, 32))}

	call := func(method, id string, isAdmin bool, body any, handler func(*gin.Context)) (int, streamRelaysResponse, string) {
		raw, _ := json.Marshal(body)
		recorder := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(recorder)
		c.Request = httptest.NewRequest(method, "/api/v1/admin/stream-relays/"+id, bytes.NewReader(raw))
		c.Request.Header.Set("Content-Type", "application/json")
		c.Params = gin.Params{{Key: "id", Value: id}}
		c.Set(middleware.PrincipalKey, middleware.Principal{UserID: admin, PlatformAdmin: isAdmin})
		handler(c)
		var result streamRelaysResponse
		_ = json.Unmarshal(recorder.Body.Bytes(), &result)
		return recorder.Code, result, recorder.Body.String()
	}

	if code, _, _ := call(http.MethodPost, "", false, map[string]any{}, a.createPlatformStreamRelay); code != http.StatusForbidden {
		t.Fatalf("a non-admin could add a relay: %d", code)
	}
	for _, body := range []map[string]any{
		{"name": "No token", "url": relay.URL, "enabled": true},
		{"name": "Short", "url": relay.URL, "token": "short", "enabled": true},
		{"name": "HTTP", "url": "http://relay.example", "token": token, "enabled": true},
		{"name": "Path", "url": "https://relay.example/v1", "token": token, "enabled": true},
		{"name": "Pinned twice", "url": "https://PINNED.example", "token": token, "enabled": true},
	} {
		if code, _, raw := call(http.MethodPost, "", true, body, a.createPlatformStreamRelay); code != http.StatusBadRequest {
			t.Fatalf("%v was saved: %d %s", body["name"], code, raw)
		}
	}

	code, list, raw := call(http.MethodPost, "", true, map[string]any{"name": "Studio", "url": relay.URL + "/", "token": token, "enabled": true}, a.createPlatformStreamRelay)
	if code != http.StatusCreated || len(list.Relays) != 1 || len(list.Configured) != 1 || list.Configured[0].Name != "Pinned" || strings.Contains(raw, token) {
		t.Fatalf("create = %d %s", code, raw)
	}
	added := list.Relays[0]
	if added.URL != relay.URL || !added.TokenSet || !added.Enabled {
		t.Fatalf("added = %+v", added)
	}
	var stored []byte
	_ = db.QueryRowContext(ctx, `SELECT token_ciphertext FROM platform_stream_relays`).Scan(&stored)
	if bytes.Contains(stored, []byte(token)) {
		t.Fatal("the token is stored in plain text")
	}
	sourceURL := relay.URL + "/v1/sources/radio"
	if id, ok := streamrelay.RelaySourceID(sourceURL); !ok || id != "radio" {
		t.Fatal("the new relay is not in use")
	}
	if code, _, _ := call(http.MethodPost, "", true, map[string]any{"url": relay.URL, "token": token, "enabled": true}, a.createPlatformStreamRelay); code != http.StatusConflict {
		t.Fatalf("a duplicate relay = %d", code)
	}
	if code, _, raw := call(http.MethodPost, added.ID.String(), true, nil, a.testPlatformStreamRelay); code != http.StatusOK || !strings.Contains(raw, `"sources":1`) {
		t.Fatalf("test = %d %s", code, raw)
	}
	if code, _, _ := call(http.MethodGet, "", false, nil, a.getPlatformStreamRelayHealth); code != http.StatusForbidden {
		t.Fatalf("a non-admin could read the relay health: %d", code)
	}
	var health struct{ Relays []streamrelay.RelayHealth }
	_, _, raw = call(http.MethodGet, "", true, nil, a.getPlatformStreamRelayHealth)
	if err := json.Unmarshal([]byte(raw), &health); err != nil || len(health.Relays) != 2 {
		t.Fatalf("health = %s (%v)", raw, err)
	}
	if pinned := health.Relays[0]; pinned.URL != "https://pinned.example" || pinned.Reachable || pinned.Sources == nil {
		t.Fatalf("unreachable relay = %+v", pinned)
	}
	if studio := health.Relays[1]; studio.URL != relay.URL || !studio.Reachable || len(studio.Sources) != 1 || studio.Sources[0].Health == nil || studio.Sources[0].Health.Interruptions != 4 {
		t.Fatalf("reachable relay = %+v", studio)
	}

	// Editing without a token keeps it; a wrong token fails the test and is recorded.
	if code, list, _ = call(http.MethodPut, added.ID.String(), true, map[string]any{"name": "Studio 2", "url": relay.URL, "enabled": true}, a.updatePlatformStreamRelay); code != http.StatusOK || list.Relays[0].Name != "Studio 2" {
		t.Fatalf("rename = %d %+v", code, list)
	}
	if code, _, _ := call(http.MethodPost, added.ID.String(), true, nil, a.testPlatformStreamRelay); code != http.StatusOK {
		t.Fatalf("the token was lost: %d", code)
	}
	if code, _, _ = call(http.MethodPut, added.ID.String(), true, map[string]any{"name": "Studio 2", "url": relay.URL, "token": strings.Repeat("w", 40), "enabled": true}, a.updatePlatformStreamRelay); code != http.StatusOK {
		t.Fatalf("token change = %d", code)
	}
	if code, _, raw := call(http.MethodPost, added.ID.String(), true, nil, a.testPlatformStreamRelay); code != http.StatusUnprocessableEntity || !strings.Contains(raw, "rejected the token") {
		t.Fatalf("test with a wrong token = %d %s", code, raw)
	}
	if _, list, _ = call(http.MethodGet, "", true, nil, a.getPlatformStreamRelays); list.Relays[0].LastError == "" {
		t.Fatalf("the failed test was not recorded: %+v", list.Relays[0])
	}

	// Turning it off removes it from use; so does a key change.
	if code, _, _ = call(http.MethodPut, added.ID.String(), true, map[string]any{"name": "Studio 2", "url": relay.URL, "enabled": false}, a.updatePlatformStreamRelay); code != http.StatusOK {
		t.Fatalf("disable = %d", code)
	}
	if _, ok := streamrelay.RelaySourceID(sourceURL); ok {
		t.Fatal("a disabled relay is still in use")
	}
	if code, _, _ = call(http.MethodPut, added.ID.String(), true, map[string]any{"name": "Studio 2", "url": relay.URL, "enabled": true}, a.updatePlatformStreamRelay); code != http.StatusOK {
		t.Fatalf("enable = %d", code)
	}
	a.Secrets = security.NewSecretBox(bytes.Repeat([]byte{8}, 32))
	if err := a.reloadStreamRelays(ctx); err != nil {
		t.Fatal(err)
	}
	if _, ok := streamrelay.RelaySourceID(sourceURL); ok {
		t.Fatal("a relay with an unreadable token is in use")
	}
	a.Secrets = security.NewSecretBox(bytes.Repeat([]byte{7}, 32))

	// The limit counts the configured relay: seven admin relays fit, the eighth not.
	for i := 2; i <= 7; i++ {
		body := map[string]any{"url": "https://relay" + string(rune('0'+i)) + ".example", "token": token, "enabled": true}
		if code, _, raw := call(http.MethodPost, "", true, body, a.createPlatformStreamRelay); code != http.StatusCreated {
			t.Fatalf("relay %d = %d %s", i, code, raw)
		}
	}
	if code, _, raw := call(http.MethodPost, "", true, map[string]any{"url": "https://relay9.example", "token": token, "enabled": true}, a.createPlatformStreamRelay); code != http.StatusBadRequest || !strings.Contains(raw, "at most 8") {
		t.Fatalf("over the limit = %d %s", code, raw)
	}
	if code, _, _ := call(http.MethodPost, "", true, map[string]any{"url": "https://relay9.example", "token": token, "enabled": false}, a.createPlatformStreamRelay); code != http.StatusCreated {
		t.Fatalf("a disabled relay over the limit = %d", code)
	}

	if code, list, _ = call(http.MethodDelete, added.ID.String(), true, nil, a.deletePlatformStreamRelay); code != http.StatusOK || len(list.Relays) != 7 {
		t.Fatalf("delete = %d %d", code, len(list.Relays))
	}
	if _, ok := streamrelay.RelaySourceID(sourceURL); ok {
		t.Fatal("a deleted relay is still in use")
	}
	if code, _, _ := call(http.MethodDelete, added.ID.String(), true, nil, a.deletePlatformStreamRelay); code != http.StatusNotFound {
		t.Fatalf("second delete = %d", code)
	}
}
