package provider

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestThinkSplitterSeparatesLeadingBlock(t *testing.T) {
	for name, test := range map[string]struct{ input, thought, answer string }{
		"block":        {"<think>\nfirst <b> second</think>\n\nHello", "first <b> second", "Hello"},
		"plain":        {"Hello <think>x</think>", "", "Hello <think>x</think>"},
		"short prefix": {"<th", "", "<th"},
		"unclosed":     {"<think>still going</thi", "still going</thi", ""},
		"space first":  {"  <think>a</think>b", "a", "b"},
	} {
		for size := 1; size <= len(test.input); size++ {
			var thought, answer strings.Builder
			splitter := &thinkSplitter{
				reason: func(text string) error { thought.WriteString(text); return nil },
				answer: func(text string) error { answer.WriteString(text); return nil },
			}
			for rest := test.input; rest != ""; {
				part := rest[:min(size, len(rest))]
				rest = rest[len(part):]
				if err := splitter.write(part); err != nil {
					t.Fatal(err)
				}
			}
			if err := splitter.flush(); err != nil {
				t.Fatal(err)
			}
			if thought.String() != test.thought || answer.String() != test.answer {
				t.Fatalf("%s in pieces of %d: thought %q, answer %q", name, size, thought.String(), answer.String())
			}
		}
	}
}

func reasoningServer(t *testing.T, refuse bool, requests *[]map[string]any) Endpoint {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var payload map[string]any
		_ = json.NewDecoder(r.Body).Decode(&payload)
		*requests = append(*requests, payload)
		if _, asked := payload["reasoning_effort"]; asked && refuse {
			http.Error(w, `{"error":{"message":"UnsupportedParamsError: reasoning_effort"}}`, http.StatusBadRequest)
			return
		}
		fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"Let me \",\"reasoning\":\"Let me \"}}]}\n\n")
		fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"reasoning\":\"see.\"}}]}\n\n")
		fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"Done.\"}}]}\n\ndata: [DONE]\n\n")
	}))
	t.Cleanup(server.Close)
	return Endpoint{ProviderType: "openai-compatible", BaseURL: server.URL, ChatModel: "m", AllowPrivate: true, TimeoutSeconds: 5, ReasoningEffort: "high", Capabilities: map[string]bool{"tool-calling": true}}
}

func TestReasoningIsStreamedAndRefusedEffortRetried(t *testing.T) {
	for _, tools := range []bool{false, true} {
		for _, refuse := range []bool{false, true} {
			requests := []map[string]any{}
			endpoint := reasoningServer(t, refuse, &requests)
			var thought, answer strings.Builder
			endpoint.OnReasoning = func(text string) error { thought.WriteString(text); return nil }
			var err error
			if tools {
				err = StreamChatWithTools(context.Background(), endpoint, ToolChatOptions{Messages: []ToolMessage{{Role: "user", Content: "hi"}}}, func(event ToolChatEvent) error {
					answer.WriteString(event.Delta)
					return nil
				})
			} else {
				err = StreamChat(context.Background(), endpoint, ChatOptions{Messages: []Message{{Role: "user", Content: "hi"}}}, func(text string) error {
					answer.WriteString(text)
					return nil
				})
			}
			if err != nil {
				t.Fatal(err)
			}
			if thought.String() != "Let me see." || answer.String() != "Done." {
				t.Fatalf("tools %v: thought %q, answer %q", tools, thought.String(), answer.String())
			}
			want := 1
			if refuse {
				want = 2
			}
			if len(requests) != want || requests[0]["reasoning_effort"] != "high" {
				t.Fatalf("tools %v, refuse %v: %d requests: %v", tools, refuse, len(requests), requests)
			}
		}
	}
}
