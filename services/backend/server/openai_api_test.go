package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"

	"justai-backend/provider"
)

func TestEndpointSlug(t *testing.T) {
	for name, want := range map[string]string{
		"Azure OpenAI (EU)":    "azure-openai-eu",
		"  LiteLLM  ":          "litellm",
		"Größere Modelle":      "groessere-modelle",
		"vLLM / Llama 3.1":     "vllm-llama-3.1",
		"***":                  "endpoint",
		"claude_sonnet.latest": "claude_sonnet.latest",
	} {
		if got := endpointSlug(name); got != want {
			t.Errorf("endpointSlug(%q) = %q, want %q", name, got, want)
		}
	}
}

func TestAssignRouteSlugsKeepsEarlierRoutesPlain(t *testing.T) {
	first, second := uuid.MustParse("11111111-1111-1111-1111-111111111111"), uuid.MustParse("abcdef12-0000-0000-0000-000000000000")
	routes := []openAIRoute{{ID: first, Name: "LiteLLM"}, {ID: second, Name: "litellm"}, {ID: uuid.New(), Name: "Default"}}
	assignRouteSlugs(routes)
	if routes[0].Slug != "litellm" || routes[1].Slug != "litellm-abcdef" {
		t.Fatalf("slugs = %q, %q", routes[0].Slug, routes[1].Slug)
	}
	// "default" is reserved for the workspace default model.
	if routes[2].Slug == openAIDefaultModelID {
		t.Fatalf("an endpoint took the reserved slug %q", routes[2].Slug)
	}
}

func TestResolveOpenAIModel(t *testing.T) {
	defaultRoute := openAIRoute{ID: uuid.New(), Slug: "litellm", ChatModel: "gpt-4o-mini"}
	other := openAIRoute{ID: uuid.New(), Slug: "ollama", ChatModel: "llama3.1"}
	routes := []openAIRoute{other, defaultRoute}
	cases := []struct {
		requested string
		route     uuid.UUID
		model     string
	}{
		{"", defaultRoute.ID, "gpt-4o-mini"},
		{"default", defaultRoute.ID, "gpt-4o-mini"},
		{"ollama", other.ID, "llama3.1"},
		{"ollama/qwen2.5:7b", other.ID, "qwen2.5:7b"},
		// Gateway model names may contain slashes themselves.
		{"litellm/openai/gpt-4.1", defaultRoute.ID, "openai/gpt-4.1"},
		// Plain names go to the workspace default.
		{"gpt-4o", defaultRoute.ID, "gpt-4o"},
		{"openai/gpt-4o", defaultRoute.ID, "openai/gpt-4o"},
	}
	for _, item := range cases {
		route, model, err := resolveOpenAIModel(routes, defaultRoute.ID, item.requested)
		if err != nil || route.ID != item.route || model != item.model {
			t.Errorf("resolve(%q) = %s %q %v, want %s %q", item.requested, route.Slug, model, err, item.route, item.model)
		}
	}
	// A default the API cannot use (a ChatGPT plan) falls back to the first route.
	route, _, err := resolveOpenAIModel(routes, uuid.New(), "default")
	if err != nil || route.ID != other.ID {
		t.Fatalf("fallback route = %s %v", route.Slug, err)
	}
	if _, _, err := resolveOpenAIModel(nil, uuid.Nil, "gpt-4o"); err == nil {
		t.Fatal("expected an error without endpoints")
	}
}

func decodeMessages(t *testing.T, raw string) []openAIChatMessage {
	t.Helper()
	var messages []openAIChatMessage
	if err := json.Unmarshal([]byte(raw), &messages); err != nil {
		t.Fatal(err)
	}
	return messages
}

func TestConvertOpenAIMessages(t *testing.T) {
	messages, hasImages, err := convertOpenAIMessages(decodeMessages(t, `[
		{"role":"developer","content":"Be brief."},
		{"role":"user","content":[{"type":"text","text":"What is this?"},{"type":"image_url","image_url":{"url":"data:image/png;base64,iVBORw0KGgo=","detail":"low"}}]},
		{"role":"assistant","content":"A logo."},
		{"role":"user","content":"Thanks"}
	]`))
	if err != nil {
		t.Fatal(err)
	}
	if !hasImages || len(messages) != 4 {
		t.Fatalf("hasImages=%v len=%d", hasImages, len(messages))
	}
	if messages[0].Role != "system" || messages[0].Content != "Be brief." {
		t.Fatalf("developer message = %+v", messages[0])
	}
	if len(messages[1].ContentParts) != 2 || messages[1].ContentParts[1].ImageURL.Detail != "low" || messages[1].Content != "What is this?" {
		t.Fatalf("multimodal message = %+v", messages[1])
	}

	for name, raw := range map[string]string{
		"empty":           `[]`,
		"no user":         `[{"role":"system","content":"x"}]`,
		"tool role":       `[{"role":"user","content":"x"},{"role":"tool","content":"y","tool_call_id":"1"}]`,
		"tool calls":      `[{"role":"user","content":"x"},{"role":"assistant","content":null,"tool_calls":[{"id":"1"}]}]`,
		"null content":    `[{"role":"user","content":null}]`,
		"remote image":    `[{"role":"user","content":[{"type":"image_url","image_url":{"url":"https://example.org/a.png"}}]}]`,
		"assistant image": `[{"role":"user","content":"x"},{"role":"assistant","content":[{"type":"image_url","image_url":"data:image/png;base64,AA=="}]}]`,
		"unknown part":    `[{"role":"user","content":[{"type":"input_audio"}]}]`,
		"unknown role":    `[{"role":"robot","content":"x"}]`,
		"object content":  `[{"role":"user","content":{"text":"x"}}]`,
	} {
		if _, _, err := convertOpenAIMessages(decodeMessages(t, raw)); err == nil {
			t.Errorf("%s: expected an error", name)
		}
	}
}

func TestApplyOpenAIGenerationOptions(t *testing.T) {
	intPtr := func(v int) *int { return &v }
	floatPtr := func(v float64) *float64 { return &v }
	endpoint := provider.Endpoint{MaxOutputTokens: 1000, Temperature: 0.7}
	if err := applyOpenAIGenerationOptions(&endpoint, openAIChatRequest{MaxTokens: intPtr(5000), Temperature: floatPtr(0.1)}); err != nil {
		t.Fatal(err)
	}
	if endpoint.MaxOutputTokens != 1000 || endpoint.Temperature != 0.1 {
		t.Fatalf("a request must not raise the administrator's limit: %+v", endpoint)
	}
	if err := applyOpenAIGenerationOptions(&endpoint, openAIChatRequest{MaxTokens: intPtr(5000), MaxCompletionTokens: intPtr(200)}); err != nil || endpoint.MaxOutputTokens != 200 {
		t.Fatalf("max_completion_tokens wins and lowers the limit: %d %v", endpoint.MaxOutputTokens, err)
	}
	unlimited := provider.Endpoint{}
	if err := applyOpenAIGenerationOptions(&unlimited, openAIChatRequest{MaxTokens: intPtr(4096)}); err != nil || unlimited.MaxOutputTokens != 4096 {
		t.Fatalf("unlimited endpoint = %d %v", unlimited.MaxOutputTokens, err)
	}
	for _, request := range []openAIChatRequest{{Temperature: floatPtr(3)}, {MaxTokens: intPtr(0)}} {
		copy := provider.Endpoint{}
		if err := applyOpenAIGenerationOptions(&copy, request); err == nil {
			t.Errorf("expected an error for %+v", request)
		}
	}
}

func TestOpenAIUpstreamError(t *testing.T) {
	status, kind, _, message := openAIUpstreamError(errors.New(`provider request failed (400): {"error":{"message":"maximum context length is 8192 tokens"}}`))
	if status != http.StatusBadRequest || kind != "invalid_request_error" || !strings.Contains(message, "maximum context length") {
		t.Fatalf("400 = %d %s %q", status, kind, message)
	}
	if status, _, _, _ := openAIUpstreamError(errors.New(`provider request failed (429): slow down`)); status != http.StatusTooManyRequests {
		t.Fatalf("429 = %d", status)
	}
	// Credential problems and server errors are the administrator's to fix and
	// may contain details about the gateway; they are not passed on.
	for _, raw := range []string{`provider request failed (401): invalid key sk-secret`, `provider request failed (500): internal trace at /srv/app.py`} {
		status, _, _, message := openAIUpstreamError(errors.New(raw))
		if status != http.StatusBadGateway || strings.Contains(message, "sk-secret") || strings.Contains(message, "/srv") {
			t.Errorf("%s -> %d %q", raw, status, message)
		}
	}
	if status, _, _, _ := openAIUpstreamError(fmt.Errorf("%w: length", provider.ErrNoChatContent)); status != http.StatusBadGateway {
		t.Fatalf("empty = %d", status)
	}
}

func TestAPITokenSecret(t *testing.T) {
	secret, hash, err := newAPITokenSecret()
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(secret, apiTokenPrefix) || len(secret) < 40 || hash != hashAPIToken(secret) || strings.Contains(hash, secret) {
		t.Fatalf("secret=%q hash=%q", secret, hash)
	}
	if prefix := apiTokenDisplayPrefix(secret); len(prefix) != len(apiTokenPrefix)+apiTokenVisiblePrefix || !strings.HasPrefix(secret, prefix) {
		t.Fatalf("prefix = %q", prefix)
	}
	other, _, _ := newAPITokenSecret()
	if other == secret {
		t.Fatal("secrets must be random")
	}
	for _, request := range []createAPITokenRequest{{Name: " "}, {Name: strings.Repeat("x", 81)}, {Name: "ok", ExpiresInDays: -1}, {Name: "ok", ExpiresInDays: 366}} {
		if err := validateAPITokenRequest(&request); err == nil {
			t.Errorf("expected an error for %+v", request)
		}
	}
	valid := createAPITokenRequest{Name: "  n8n  ", ExpiresInDays: 90}
	if err := validateAPITokenRequest(&valid); err != nil || valid.Name != "n8n" {
		t.Fatalf("valid = %+v %v", valid, err)
	}
}
