package server

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"justai-backend/provider"
	"justai-backend/security"
)

func TestChatGPTEndpointIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	app := &App{DB: db, Secrets: security.NewSecretBox([]byte("0123456789abcdef0123456789abcdef"))}

	var enabled bool
	var hostID string
	if err := db.QueryRowContext(ctx, `SELECT chatgpt_enabled, chatgpt_host_id FROM platform_settings WHERE id = TRUE`).Scan(&enabled, &hostID); err != nil {
		t.Fatal(err)
	}
	if enabled {
		t.Fatal("the ChatGPT integration must be off until an administrator turns it on")
	}
	if got, err := app.chatGPTHostID(ctx); err != nil || got != hostID || len(hostID) < len("urn:uuid:") {
		t.Fatalf("host id %q %q %v", hostID, got, err)
	}

	userID := uuid.New()
	if _, err := db.ExecContext(ctx, `INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, userID); err != nil {
		t.Fatal(err)
	}
	record := provider.ChatGPTCredential{ClientID: "oaiapp_1", RefreshToken: "refresh", Scopes: []string{provider.ChatGPTPlanScope}}
	record.Apply(provider.ChatGPTTokenResponse{AccessToken: "fresh-access", RefreshToken: "refresh", ExpiresIn: 3600}, time.Now())
	encoded, _ := record.Encode()
	sealed, err := app.Secrets.Encrypt(encoded)
	if err != nil {
		t.Fatal(err)
	}

	// A finished sign-in waits in its flow until the endpoint is saved, and only
	// its owner can use it.
	var flowID uuid.UUID
	if err := db.QueryRowContext(ctx, `INSERT INTO chatgpt_auth_flows (user_id, state, code_verifier, nonce, redirect_uri, credential_ciphertext, expires_at) VALUES ($1, 'state', 'v', 'n', $2, $3, now() + interval '1 hour') RETURNING id`, userID, chatGPTRedirectURI, sealed).Scan(&flowID); err != nil {
		t.Fatal(err)
	}
	if token, err := app.chatGPTFlowAccessToken(ctx, userID, chatGPTFlowHandle(flowID)); err != nil || token != "fresh-access" {
		t.Fatalf("flow token %q %v", token, err)
	}
	if _, _, err := app.chatGPTFlowCredential(ctx, uuid.New(), chatGPTFlowHandle(flowID)); err == nil {
		t.Fatal("another user must not use this sign-in")
	}

	var endpointID uuid.UUID
	if err := db.QueryRowContext(ctx, `INSERT INTO endpoint_settings (scope_type, scope_id, provider_type, name, base_url, chat_model, capabilities, credential_ciphertext) VALUES ('user', $1, 'chatgpt', 'ChatGPT', $2, 'gpt-test', '{"chat":true,"tool-calling":true}', $3) RETURNING id`, userID, provider.ChatGPTBaseURL, sealed).Scan(&endpointID); err != nil {
		t.Fatal(err)
	}
	if _, err := app.providerEndpoint(ctx, endpointID); !errors.Is(err, errChatGPTDisabled) {
		t.Fatalf("a disabled integration must stop ChatGPT endpoints, got %v", err)
	}
	if _, err := db.ExecContext(ctx, `UPDATE platform_settings SET chatgpt_enabled = TRUE WHERE id = TRUE`); err != nil {
		t.Fatal(err)
	}
	endpoint, err := app.providerEndpoint(ctx, endpointID)
	if err != nil {
		t.Fatal(err)
	}
	if endpoint.Credential != "fresh-access" || endpoint.AllowPrivate || !provider.SupportsToolCalling(endpoint) {
		t.Fatalf("endpoint %+v", endpoint)
	}

	if endpoint.ChatGPTPlan == nil {
		t.Fatal("ChatGPT endpoints must report plan usage")
	}

	// JustAI counts its own use of the plan and marks a reached usage limit
	// until a later request goes through.
	now := time.Now()
	limitAt := now.Add(-time.Second)
	if err := app.recordChatGPTPlanEvent(ctx, endpointID, provider.ChatGPTPlanEvent{Usage: &provider.Usage{InputTokens: 100, OutputTokens: 20}}, now.Add(-2*time.Second)); err != nil {
		t.Fatal(err)
	}
	if err := app.recordChatGPTPlanEvent(ctx, endpointID, provider.ChatGPTPlanEvent{LimitReached: true}, limitAt); err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO chatgpt_plan_usage (endpoint_id, day, requests, input_tokens, output_tokens) VALUES ($1, (now() AT TIME ZONE 'UTC')::date - 10, 4, 1000, 200), ($1, (now() AT TIME ZONE 'UTC')::date - 40, 9, 9000, 900)`, endpointID); err != nil {
		t.Fatal(err)
	}
	item, err := app.getEndpoint(ctx, endpointID)
	if err != nil {
		t.Fatal(err)
	}
	plan := item.ChatGPTPlan
	if plan == nil || plan.LimitReachedAt == nil {
		t.Fatalf("plan status %+v", plan)
	}
	if plan.Today.Requests != 1 || plan.Today.InputTokens != 100 || plan.Last7Days.OutputTokens != 20 || plan.Last30Days.Requests != 5 || plan.Last30Days.InputTokens != 1100 {
		t.Fatalf("plan usage %+v", plan)
	}
	if err := app.recordChatGPTPlanEvent(ctx, endpointID, provider.ChatGPTPlanEvent{Usage: &provider.Usage{InputTokens: 1, OutputTokens: 1}}, now); err != nil {
		t.Fatal(err)
	}
	if item, err = app.getEndpoint(ctx, endpointID); err != nil || item.ChatGPTPlan.LimitReachedAt != nil || item.ChatGPTPlan.Today.Requests != 2 {
		t.Fatalf("a successful request should clear the limit: %+v %v", item.ChatGPTPlan, err)
	}
}
