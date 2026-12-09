package provider

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"
)

func chatGPTFake(t *testing.T, handler http.HandlerFunc) Endpoint {
	t.Helper()
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	chatGPTTestClient = server.Client()
	t.Cleanup(func() { chatGPTTestClient = nil })
	return Endpoint{ProviderType: ChatGPTProviderType, BaseURL: server.URL + "/v1", Credential: "access-token", ChatModel: "gpt-test", Capabilities: map[string]bool{"chat": true}}
}

func writeSSE(w http.ResponseWriter, events ...string) {
	w.Header().Set("Content-Type", "text/event-stream")
	for _, event := range events {
		var probe struct {
			Type string `json:"type"`
		}
		_ = json.Unmarshal([]byte(event), &probe)
		_, _ = io.WriteString(w, "event: "+probe.Type+"\ndata: "+event+"\n\n")
	}
}

func TestChatGPTStreamSendsPlanCompatibleRequest(t *testing.T) {
	var payload map[string]any
	endpoint := chatGPTFake(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/responses" || r.Header.Get("Authorization") != "Bearer access-token" {
			t.Errorf("unexpected request %s %s", r.URL.Path, r.Header.Get("Authorization"))
		}
		body, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(body, &payload)
		writeSSE(w,
			`{"type":"response.output_text.delta","delta":"Hel"}`,
			`{"type":"response.output_text.delta","delta":"lo"}`,
			`{"type":"response.completed","response":{"usage":{"input_tokens":5,"output_tokens":2,"total_tokens":7}}}`,
		)
	})
	endpoint.Temperature = 0.7
	endpoint.MaxOutputTokens = 99
	var text strings.Builder
	var usage Usage
	err := StreamChat(context.Background(), endpoint, ChatOptions{
		Messages: []Message{{Role: "system", Content: "Be brief."}, {Role: "user", Content: "Hi"}, {Role: "assistant", Content: "Hello"}, {Role: "user", Content: "Again"}},
		OnUsage:  func(value Usage) { usage = value },
	}, func(delta string) error {
		text.WriteString(delta)
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if text.String() != "Hello" || usage.TotalTokens != 7 {
		t.Fatalf("text %q usage %+v", text.String(), usage)
	}
	if payload["store"] != false || payload["stream"] != true || payload["instructions"] != "Be brief." || payload["model"] != "gpt-test" {
		t.Fatalf("unexpected payload %v", payload)
	}
	for _, rejected := range []string{"temperature", "max_output_tokens", "previous_response_id", "metadata"} {
		if _, ok := payload[rejected]; ok {
			t.Fatalf("payload must not contain %s", rejected)
		}
	}
	input := payload["input"].([]any)
	if len(input) != 3 {
		t.Fatalf("system message must become instructions, got %v", input)
	}
	for _, item := range input {
		if item.(map[string]any)["role"] == "system" {
			t.Fatal("system items are rejected by the plan route")
		}
	}
}

func TestChatGPTToolCallsRoundTrip(t *testing.T) {
	var payload map[string]any
	endpoint := chatGPTFake(t, func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(body, &payload)
		writeSSE(w,
			`{"type":"response.output_item.done","item":{"type":"function_call","call_id":"call_1","name":"light_off","arguments":"{\"area\":\"kitchen\"}"}}`,
			`{"type":"response.completed","response":{}}`,
		)
	})
	if !SupportsToolCalling(endpoint) {
		t.Fatal("ChatGPT endpoints support tools by default")
	}
	var calls []ToolCall
	err := StreamChatWithTools(context.Background(), endpoint, ToolChatOptions{
		Messages: []ToolMessage{
			{Role: "user", Content: "Turn off the kitchen light"},
			{Role: "assistant", ToolCalls: []ToolCall{{ID: "call_0", Name: "get_state", Arguments: "{}"}}},
			{Role: "tool", ToolCallID: "call_0", Content: "on"},
		},
		Tools: []ToolDefinition{{Name: "light_off", Description: "Turn a light off", Parameters: json.RawMessage(`{"type":"object"}`)}},
	}, func(event ToolChatEvent) error {
		calls = append(calls, event.ToolCalls...)
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(calls) != 1 || calls[0].ID != "call_1" || calls[0].Name != "light_off" {
		t.Fatalf("calls %+v", calls)
	}
	tools := payload["tools"].([]any)
	if tools[0].(map[string]any)["name"] != "light_off" || tools[0].(map[string]any)["type"] != "function" {
		t.Fatalf("tools %v", tools)
	}
	input := payload["input"].([]any)
	if input[1].(map[string]any)["type"] != "function_call" || input[2].(map[string]any)["type"] != "function_call_output" {
		t.Fatalf("tool history %v", input)
	}
}

func TestChatGPTStreamErrors(t *testing.T) {
	cases := map[string][]string{
		"usage limit":    {`{"type":"response.output_text.delta","delta":"x"}`, `{"type":"response.failed","response":{"error":{"code":"subscription_sharing_usage_limit_exceeded","message":"limit"}}}`},
		"not completed":  {`{"type":"response.output_text.delta","delta":"x"}`},
		"stream error":   {`{"type":"error","code":"server_error","message":"boom"}`},
		"incomplete run": {`{"type":"response.incomplete","response":{"incomplete_details":{"reason":"content_filter"}}}`},
	}
	for name, events := range cases {
		t.Run(name, func(t *testing.T) {
			endpoint := chatGPTFake(t, func(w http.ResponseWriter, r *http.Request) { writeSSE(w, events...) })
			err := StreamChat(context.Background(), endpoint, ChatOptions{Messages: []Message{{Role: "user", Content: "Hi"}}}, func(string) error { return nil })
			if err == nil {
				t.Fatal("expected an error")
			}
			if name == "usage limit" && !strings.Contains(err.Error(), "usage limit") {
				t.Fatalf("usage-limit error should be explained: %v", err)
			}
		})
	}
	endpoint := chatGPTFake(t, func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = io.WriteString(w, `{"error":{"code":"invalid_token","message":"expired"}}`)
	})
	err := StreamChat(context.Background(), endpoint, ChatOptions{Messages: []Message{{Role: "user", Content: "Hi"}}}, func(string) error { return nil })
	if !errors.Is(err, ErrChatGPTUnauthorized) {
		t.Fatalf("401 should be ErrChatGPTUnauthorized, got %v", err)
	}
}

func TestChatGPTModelCatalogKeepsListedModels(t *testing.T) {
	endpoint := chatGPTFake(t, func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.WriteString(w, `{"models":[{"slug":"gpt-a","display_name":"GPT A","visibility":"list"},{"slug":"gpt-hidden","visibility":"hide"}]}`)
	})
	models, err := DiscoverChatModels(context.Background(), endpoint)
	if err != nil {
		t.Fatal(err)
	}
	ids := []string{}
	for _, model := range models {
		ids = append(ids, model.ID)
	}
	if strings.Contains(strings.Join(ids, ","), "gpt-hidden") || !strings.Contains(strings.Join(ids, ","), "gpt-a") {
		t.Fatalf("models %v", ids)
	}
}

func TestChatGPTRefreshRotatesToken(t *testing.T) {
	var form url.Values
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = r.ParseForm()
		form = r.PostForm
		_, _ = io.WriteString(w, `{"access_token":"new-access","refresh_token":"new-refresh","token_type":"Bearer","expires_in":3600,"scope":"openid chatgpt.tokens.use.direct offline_access"}`)
	}))
	defer server.Close()
	chatGPTTestClient = server.Client()
	chatGPTTokenURL = server.URL
	defer func() { chatGPTTestClient = nil; chatGPTTokenURL = ChatGPTTokenURL }()

	now := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	stale := ChatGPTCredential{ClientID: "oaiapp_1", AccessToken: "old", RefreshToken: "old-refresh", ExpiresIn: 3600, SavedAt: now.Add(-58 * time.Minute).Format(time.RFC3339)}
	if !stale.NeedsRefresh(now) {
		t.Fatal("a token two minutes from expiry should be refreshed")
	}
	fresh, err := RefreshChatGPTCredential(context.Background(), stale, now)
	if err != nil {
		t.Fatal(err)
	}
	if form.Get("grant_type") != "refresh_token" || form.Get("client_id") != "oaiapp_1" || form.Get("resource") != ChatGPTResource || form.Has("scope") {
		t.Fatalf("refresh form %v", form)
	}
	if fresh.AccessToken != "new-access" || fresh.RefreshToken != "new-refresh" || fresh.NeedsRefresh(now) {
		t.Fatalf("fresh %+v", fresh)
	}
}

func TestChatGPTRefreshReportsRevokedGrant(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
		_, _ = io.WriteString(w, `{"error":"refresh_token_reused","error_description":"reused"}`)
	}))
	defer server.Close()
	chatGPTTestClient = server.Client()
	chatGPTTokenURL = server.URL
	defer func() { chatGPTTestClient = nil; chatGPTTokenURL = ChatGPTTokenURL }()
	_, err := RefreshChatGPTCredential(context.Background(), ChatGPTCredential{ClientID: "oaiapp_1", RefreshToken: "r"}, time.Now())
	var authErr *ChatGPTAuthError
	if !errors.As(err, &authErr) || !authErr.Reauthenticate {
		t.Fatalf("expected a re-authentication error, got %v", err)
	}
}

func TestParseChatGPTCredentialRequiresPlanRecord(t *testing.T) {
	if _, err := ParseChatGPTCredential(`{"client_id":"dynamic_agent_client","refresh_token":"r"}`); err == nil {
		t.Fatal("the registration entrypoint is not an issued client id")
	}
	if _, err := ParseChatGPTCredential(`{"client_id":"oaiapp_1","refresh_token":"r","scopes":["openid"]}`); err == nil {
		t.Fatal("a record without plan scope must be rejected")
	}
	if _, err := ParseChatGPTCredential(`{"client_id":"oaiapp_1","refresh_token":"r","scopes":["chatgpt.tokens.use.direct"]}`); err != nil {
		t.Fatal(err)
	}
}

func TestChatGPTReportsPlanUsage(t *testing.T) {
	cases := []struct {
		name    string
		events  []string
		status  int
		limited bool
		tokens  int64
	}{
		{name: "completed", events: []string{`{"type":"response.output_text.delta","delta":"Hi"}`, `{"type":"response.completed","response":{"usage":{"input_tokens":12,"output_tokens":3,"total_tokens":15}}}`}, tokens: 15},
		{name: "limit in stream", events: []string{`{"type":"response.failed","response":{"error":{"code":"subscription_sharing_usage_limit_exceeded","message":"limit"}}}`}, limited: true},
		{name: "limit before stream", status: http.StatusTooManyRequests, limited: true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			endpoint := chatGPTFake(t, func(w http.ResponseWriter, r *http.Request) {
				if tc.status != 0 {
					w.WriteHeader(tc.status)
					_, _ = io.WriteString(w, `{"error":{"code":"subscription_sharing_usage_limit_exceeded","message":"limit"}}`)
					return
				}
				writeSSE(w, tc.events...)
			})
			var events []ChatGPTPlanEvent
			endpoint.ChatGPTPlan = func(event ChatGPTPlanEvent) { events = append(events, event) }
			var reported Usage
			err := StreamChat(context.Background(), endpoint, ChatOptions{Messages: []Message{{Role: "user", Content: "Hi"}}, OnUsage: func(usage Usage) { reported = usage }}, func(string) error { return nil })
			if tc.limited != errors.Is(err, ErrChatGPTUsageLimit) {
				t.Fatalf("error %v", err)
			}
			if tc.limited && !strings.Contains(err.Error(), "usage limit") {
				t.Fatalf("usage-limit error should be explained: %v", err)
			}
			if len(events) != 1 || events[0].LimitReached != tc.limited {
				t.Fatalf("events %+v", events)
			}
			if tc.tokens > 0 && (events[0].Usage == nil || events[0].Usage.TotalTokens != tc.tokens || reported.TotalTokens != tc.tokens) {
				t.Fatalf("usage %+v, caller saw %+v", events[0].Usage, reported)
			}
		})
	}
}

func TestChatGPTSendsCacheKeyAndReportsCachedTokens(t *testing.T) {
	var payload map[string]any
	endpoint := chatGPTFake(t, func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(body, &payload)
		writeSSE(w,
			`{"type":"response.output_text.delta","delta":"Hi"}`,
			`{"type":"response.completed","response":{"usage":{"input_tokens":1000,"input_tokens_details":{"cached_tokens":900},"output_tokens":3,"total_tokens":1003}}}`,
		)
	})
	var usage Usage
	err := StreamChatWithTools(context.Background(), endpoint, ToolChatOptions{
		Messages: []ToolMessage{{Role: "user", Content: "Hi"}},
		CacheKey: "conversation:abc",
		OnUsage:  func(value Usage) { usage = value },
	}, func(ToolChatEvent) error { return nil })
	if err != nil {
		t.Fatal(err)
	}
	if payload["prompt_cache_key"] != "conversation:abc" {
		t.Fatalf("prompt_cache_key %v", payload["prompt_cache_key"])
	}
	if usage.InputTokens != 1000 || usage.CachedInputTokens != 900 {
		t.Fatalf("usage %+v", usage)
	}
}

func TestChatGPTOmitsEmptyCacheKey(t *testing.T) {
	var payload map[string]any
	endpoint := chatGPTFake(t, func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(body, &payload)
		writeSSE(w, `{"type":"response.output_text.delta","delta":"Hi"}`, `{"type":"response.completed","response":{}}`)
	})
	if err := StreamChatWithTools(context.Background(), endpoint, ToolChatOptions{Messages: []ToolMessage{{Role: "user", Content: "Hi"}}}, func(ToolChatEvent) error { return nil }); err != nil {
		t.Fatal(err)
	}
	if _, ok := payload["prompt_cache_key"]; ok {
		t.Fatalf("an empty cache key must not be sent: %v", payload)
	}
}
