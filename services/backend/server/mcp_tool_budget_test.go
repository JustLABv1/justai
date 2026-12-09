package server

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/google/uuid"

	"justai-backend/provider"
)

func budgetTestCatalog(serverID uuid.UUID, serverName string, names ...string) ([]provider.ToolDefinition, map[string]voiceToolBinding) {
	definitions := []provider.ToolDefinition{}
	bindings := map[string]voiceToolBinding{}
	builtin := provider.ToolDefinition{Name: "web_search", Description: "Search the web", Parameters: json.RawMessage(`{"type":"object"}`)}
	definitions = append(definitions, builtin)
	bindings[builtin.Name] = voiceToolBinding{ToolName: builtin.Name, Builtin: true, Definition: builtin}
	for _, name := range names {
		providerName := "mcp_" + strings.ToLower(name)
		definition := provider.ToolDefinition{Name: providerName, Description: "Home control intent " + name, Parameters: json.RawMessage(`{"type":"object"}`)}
		definitions = append(definitions, definition)
		bindings[providerName] = voiceToolBinding{ServerID: serverID, ServerName: serverName, ToolName: name, Definition: definition}
	}
	return definitions, bindings
}

func definitionNames(definitions []provider.ToolDefinition) map[string]bool {
	names := map[string]bool{}
	for _, definition := range definitions {
		names[definition.Name] = true
	}
	return names
}

func TestDeferLargeMCPServerToolsKeepsSmallServers(t *testing.T) {
	definitions, bindings := budgetTestCatalog(uuid.New(), "Small", "ListIssues", "CreateIssue")
	listed, deferred := deferLargeMCPServerTools(definitions, bindings, "anything", nil)
	if len(listed) != len(definitions) || deferred != nil {
		t.Fatalf("small server should be listed in full: %d of %d, deferred %+v", len(listed), len(definitions), deferred)
	}
}

func TestDeferLargeMCPServerToolsListsMatchesAndUsedTools(t *testing.T) {
	names := []string{"HassTurnOn", "HassTurnOff", "GetLiveContext"}
	for i := 0; i < 40; i++ {
		names = append(names, fmt.Sprintf("HassIntent%02d", i))
	}
	definitions, bindings := budgetTestCatalog(uuid.New(), "Home Assistant", names...)
	listed, deferred := deferLargeMCPServerTools(definitions, bindings, "turn the kitchen light on", map[string]bool{"mcp_getlivecontext": true})
	got := definitionNames(listed)
	for _, want := range []string{"web_search", "mcp_hassturnon", "mcp_hassturnoff", "mcp_getlivecontext"} {
		if !got[want] {
			t.Fatalf("%s should stay listed; listed %v", want, got)
		}
	}
	if got["mcp_hassintent05"] {
		t.Fatal("unrelated tools of a large server should be deferred")
	}
	if len(deferred) != 1 || deferred[0].ServerName != "Home Assistant" || len(deferred[0].Tools) != 40 {
		t.Fatalf("deferred %+v", deferred)
	}
	// Deferred tools stay bound so a direct call still resolves.
	if _, ok := bindings["mcp_hassintent05"]; !ok {
		t.Fatal("deferred tools must remain callable")
	}
	prompt := deferredMCPToolsPrompt(deferred)
	if !strings.Contains(prompt, "discover_mcp_tools") || !strings.Contains(prompt, "HassIntent05") {
		t.Fatalf("prompt %q", prompt)
	}
}

func TestDeferLargeMCPServerToolsBySchemaSize(t *testing.T) {
	definitions, bindings := budgetTestCatalog(uuid.New(), "Big", "Alpha", "Beta")
	for index := range definitions {
		if definitions[index].Name == "mcp_beta" {
			definitions[index].Parameters = json.RawMessage(`{"type":"object","description":"` + strings.Repeat("x", maxEagerMCPServerSchemaBytes) + `"}`)
		}
	}
	listed, deferred := deferLargeMCPServerTools(definitions, bindings, "alpha", nil)
	got := definitionNames(listed)
	if !got["mcp_alpha"] || got["mcp_beta"] || len(deferred) != 1 {
		t.Fatalf("listed %v deferred %+v", got, deferred)
	}
}

func TestMatchDeferredMCPToolsFindsHiddenTools(t *testing.T) {
	names := []string{"HassTurnOn", "HassTurnOff", "HassLightSet"}
	definitions, bindings := budgetTestCatalog(uuid.New(), "Home Assistant", names...)
	listed := definitions[:2] // web_search and HassTurnOn
	matched := matchDeferredMCPTools("HassLightSet", listed, bindings)
	if len(matched.Definitions) != 1 || matched.Definitions[0].Name != "mcp_hasslightset" {
		t.Fatalf("matched %+v", matched.Definitions)
	}
	if _, ok := matched.Bindings["mcp_hasslightset"]; !ok {
		t.Fatal("matched tool needs its binding")
	}
	if none := matchDeferredMCPTools("HassTurnOn", listed, bindings); len(none.Definitions) != 0 {
		t.Fatalf("listed tools must not be returned again: %+v", none.Definitions)
	}
}

func TestBoundedToolResult(t *testing.T) {
	if got := boundedToolResult("short", 10); got != "short" {
		t.Fatalf("got %q", got)
	}
	long := strings.Repeat("ä", 100) // 200 bytes
	got := boundedToolResult(long, 51)
	if !utf8.ValidString(got) || !strings.HasPrefix(got, strings.Repeat("ä", 25)+"\n…") || !strings.Contains(got, "shortened from 200 to 50 bytes") {
		t.Fatalf("got %q", got)
	}
}

func TestConversationToolHistoryShortensEarlierTurnResults(t *testing.T) {
	event := func(callID, result string, round int) storedChatMessage {
		content, _ := json.Marshal(chatToolEvent{Kind: "mcp_tool", Status: "completed", Round: round, ToolName: "GetLiveContext", CallID: callID, Result: result})
		return storedChatMessage{Role: "tool", Content: string(content)}
	}
	big := strings.Repeat("x", 10*1024)
	history := buildConversationToolHistory([]storedChatMessage{
		{Role: "user", Content: "first"},
		event("call_old", big, 1),
		{Role: "assistant", Content: "answer"},
		{Role: "user", Content: "second"},
		event("call_new", big, 1),
	})
	results := map[string]int{}
	for _, message := range history {
		if message.Role == "tool" {
			results[message.ToolCallID] = len(message.Content)
		}
	}
	if results["call_old"] >= 3*1024 {
		t.Fatalf("earlier turn result should be shortened, got %d bytes", results["call_old"])
	}
	if results["call_new"] != len(big) {
		t.Fatalf("current turn result should be kept, got %d bytes", results["call_new"])
	}
}
