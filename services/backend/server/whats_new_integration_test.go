package server

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/google/uuid"

	"justai-backend/config"
)

func TestWhatsNewIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	app := New(config.Config{JWTSecret: []byte("integration-secret-integration-secret"), EncryptionKey: []byte("0123456789abcdef0123456789abcdef")}, db)
	router := app.Router()

	userID := uuid.New()
	if _, err := db.ExecContext(ctx, `INSERT INTO users (id, email, display_name) VALUES ($1, 'grace@example.org', 'Grace')`, userID); err != nil {
		t.Fatal(err)
	}
	session, err := app.Tokens.Issue(userID, "grace@example.org", false)
	if err != nil {
		t.Fatal(err)
	}
	do := func(method, path, body string) (*httptest.ResponseRecorder, whatsNewState) {
		t.Helper()
		request := httptest.NewRequest(method, path, strings.NewReader(body))
		request.Header.Set("Content-Type", "application/json")
		request.Header.Set("Authorization", "Bearer "+session)
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, request)
		var state whatsNewState
		_ = json.Unmarshal(recorder.Body.Bytes(), &state)
		return recorder, state
	}

	rec, state := do(http.MethodGet, "/api/v1/whats-new", "")
	if rec.Code != http.StatusOK || len(state.SeenIDs) != 0 || state.AccountCreatedAt.IsZero() {
		t.Fatalf("initial state = %d %s", rec.Code, rec.Body.String())
	}
	if rec, _ := do(http.MethodPost, "/api/v1/whats-new/seen", `{"ids":["2026-12-api-tokens","a"]}`); rec.Code != http.StatusOK {
		t.Fatalf("mark seen = %d %s", rec.Code, rec.Body.String())
	}
	// Marking again is idempotent and keeps the order.
	_, state = do(http.MethodPost, "/api/v1/whats-new/seen", `{"ids":["a","b"]}`)
	if want := []string{"2026-12-api-tokens", "a", "b"}; !reflect.DeepEqual(state.SeenIDs, want) {
		t.Fatalf("seen = %v, want %v", state.SeenIDs, want)
	}
	if _, state = do(http.MethodGet, "/api/v1/whats-new", ""); len(state.SeenIDs) != 3 {
		t.Fatalf("seen after reload = %v", state.SeenIDs)
	}
	for _, body := range []string{`{"ids":[]}`, `{"ids":["Not Valid"]}`, `{}`} {
		if rec, _ := do(http.MethodPost, "/api/v1/whats-new/seen", body); rec.Code != http.StatusBadRequest {
			t.Fatalf("%s = %d", body, rec.Code)
		}
	}
	// Only the newest entries are kept.
	ids := make([]string, 0, 100)
	for round := 0; round < 3; round++ {
		ids = ids[:0]
		for index := 0; index < 100; index++ {
			ids = append(ids, "bulk-"+string(rune('a'+round))+"-"+uuid.NewString()[:8])
		}
		payload, _ := json.Marshal(map[string]any{"ids": ids})
		_, state = do(http.MethodPost, "/api/v1/whats-new/seen", string(payload))
	}
	if len(state.SeenIDs) != maxWhatsNewSeen || state.SeenIDs[len(state.SeenIDs)-1] != ids[len(ids)-1] {
		t.Fatalf("kept %d, last %q", len(state.SeenIDs), state.SeenIDs[len(state.SeenIDs)-1])
	}
}
