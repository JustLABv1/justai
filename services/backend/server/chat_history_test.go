package server

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
)

func longChat(turns int) []storedChatMessage {
	stored := []storedChatMessage{}
	for turn := 1; turn <= turns; turn++ {
		tool, _ := json.Marshal(chatToolEvent{Kind: "builtin_tool", CallID: fmt.Sprint(turn), ToolName: "web_search", Result: "found"})
		stored = append(stored,
			storedChatMessage{Role: "user", Content: fmt.Sprintf("question %d", turn)},
			storedChatMessage{Role: "tool", Content: string(tool)},
			storedChatMessage{Role: "assistant", Content: fmt.Sprintf("answer %d", turn)})
	}
	return stored
}

func TestHistoryCutStartsAtAQuestion(t *testing.T) {
	stored := append(longChat(13), storedChatMessage{Role: "user", Content: "latest"})
	cut := historyCut(stored, historyKeep)
	if stored[cut].Role != "user" {
		t.Fatalf("kept part starts with %q", stored[cut].Role)
	}
	if kept := plainMessageCount(stored[cut:]); kept < historyKeep || kept > historyKeep+1 {
		t.Fatalf("kept %d messages", kept)
	}
	if historyCut(stored[len(stored)-1:], historyKeep) != 0 {
		t.Fatal("a short chat must not be cut")
	}
}

func TestRecentChatMessagesKeepsTheNewest(t *testing.T) {
	recent := recentChatMessages(longChat(30), historyFallback)
	if plainMessageCount(recent) != historyFallback || recent[len(recent)-1].Content != "answer 30" || recent[0].Content != "question 21" {
		t.Fatalf("unexpected window: %d messages, first %q", plainMessageCount(recent), recent[0].Content)
	}
	if short := longChat(3); len(recentChatMessages(short, historyFallback)) != len(short) {
		t.Fatal("a short chat must stay complete")
	}
}

func TestHistoryTranscriptCoversEveryMessageWithinBounds(t *testing.T) {
	stored := longChat(300)
	for index := range stored {
		if stored[index].Role == "assistant" {
			stored[index].Content += " " + strings.Repeat("ä", 9000)
		}
	}
	chunks := historyTranscript(stored)
	if len(chunks) == 0 || len(chunks) > summaryMaxChunks+1 {
		t.Fatalf("%d chunks", len(chunks))
	}
	all := strings.Join(chunks, "")
	for _, want := range []string{"User: question 1\n", "Assistant: answer 300 ", "Tool web_search: found"} {
		if !strings.Contains(all, want) {
			t.Fatalf("%q is missing", want)
		}
	}
}

func TestReasoningStreamClosesItsBlock(t *testing.T) {
	kinds := []string{}
	stream := &reasoningStream{id: "r", send: func(value any) error {
		kinds = append(kinds, value.(map[string]any)["type"].(string))
		return nil
	}}
	_ = stream.delta("a")
	_ = stream.delta("b")
	_ = stream.write(map[string]any{"type": "text-start"})
	_ = stream.delta("c")
	_ = stream.write(map[string]any{"type": "finish"})
	want := "reasoning-start reasoning-delta reasoning-delta reasoning-end text-start reasoning-start reasoning-delta reasoning-end finish"
	if got := strings.Join(kinds, " "); got != want {
		t.Fatalf("got %s", got)
	}
	if parts := stream.parts(); len(parts) != 1 || parts[0]["text"] != "ab\n\nc" {
		t.Fatalf("stored parts: %v", parts)
	}
}

func TestChatExportMarkdown(t *testing.T) {
	message := `{"metadata":{"canvasId":"doc"},"parts":[{"type":"reasoning","text":"secret thought"},{"type":"text","text":"x"},{"type":"source-url","sourceId":"s","title":"A [b]","url":"https://example.org/a","providerMetadata":{"justai":{"kind":"web"}}},{"type":"source-document","sourceId":"foreign","title":"Hidden"}]}`
	answer, canvasID, ok := chatExportEntryFrom(storedChatMessage{Role: "assistant", Content: "Here:\n```go\nx", UIMessage: []byte(message)}, map[string]struct{}{"web:s": {}})
	if !ok || canvasID != "doc" {
		t.Fatalf("canvas %q, ok %v", canvasID, ok)
	}
	answer.Document = "# Plan"
	question, _, _ := chatExportEntryFrom(storedChatMessage{Role: "user", Content: "Ask :mcp[Jira]{name=mcp:1} now", UIMessage: []byte(`{"parts":[{"type":"file","filename":"a.pdf"}]}`)}, nil)
	if _, _, ok := chatExportEntryFrom(storedChatMessage{Role: "tool", Content: "{}"}, nil); ok {
		t.Fatal("tool rows must not be exported")
	}
	got := chatExportMarkdown([]chatExportEntry{question, answer}, chatExportLabelsFor("de-DE"), "22.12.2026")
	want := "Exportiert am 22.12.2026\n\n## Du\n\nAsk @Jira now\n\nAnhänge: a.pdf\n\n## JustAI\n\nHere:\n```go\nx\n```\n\n**Canvas**\n\n# Plan\n\nQuellen:\n\n- A [b] – https://example.org/a\n"
	if got != want {
		t.Fatalf("got:\n%s", got)
	}
}

func TestStoredAnswerLeavesOutThinking(t *testing.T) {
	message := map[string]any{"parts": []any{
		map[string]any{"type": "reasoning", "text": "secret thought"},
		map[string]any{"type": "text", "text": "Answer"},
	}}
	if got := assistantUIText(message); got != "Answer" {
		t.Fatalf("got %q", got)
	}
}
