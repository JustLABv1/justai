package server

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestGitWriteToolDefinitions(t *testing.T) {
	definitions := gitWriteTools()
	if len(definitions) != len(gitWriteToolNames) {
		t.Fatalf("%d definitions for %d names", len(definitions), len(gitWriteToolNames))
	}
	for _, definition := range definitions {
		if !isGitWriteTool(definition.Name) || !isGitChatTool(definition.Name) || !isAssistantBuiltInToolName(definition.Name) {
			t.Errorf("%s is not routed as a Git change tool", definition.Name)
		}
		var schema map[string]any
		if err := json.Unmarshal(definition.Parameters, &schema); err != nil {
			t.Errorf("%s: invalid schema: %v", definition.Name, err)
		}
	}
	for _, definition := range gitChatTools() {
		if isGitWriteTool(definition.Name) {
			t.Errorf("read tool %s is treated as a change", definition.Name)
		}
	}
	discovery := voiceToolDiscovery{Bindings: map[string]voiceToolBinding{}}
	addGitWriteTools(&discovery)
	for name, binding := range discovery.Bindings {
		if !binding.RequiresApproval || !binding.Builtin {
			t.Errorf("%s must be a built-in tool that requires approval", name)
		}
	}
}

func TestGitWriteToolsNeverRunWithoutApproval(t *testing.T) {
	app := &App{}
	for name := range gitWriteToolNames {
		if _, err := app.executeBuiltInChatTool(context.Background(), uuid.New(), uuid.New(), uuid.New(), name, map[string]any{"repository": "acme/app"}, nil); err == nil || !strings.Contains(err.Error(), "approval") {
			t.Errorf("%s ran without approval: %v", name, err)
		}
		raw := `{"action":"` + name + `","action_input":{"repository":"acme/app","title":"x"}}`
		if action, _, ok := parseAssistantBuiltinAction(raw); ok && action == name {
			t.Errorf("%s is accepted from the text action protocol", name)
		}
	}
	if action, _, ok := parseAssistantBuiltinAction(`{"action":"git_search_issues","action_input":{}}`); !ok || action != "git_search_issues" {
		t.Fatalf("read tools must stay available in the text protocol: %q %v", action, ok)
	}
}

func TestGitWritableConnections(t *testing.T) {
	own := personalGitHub()
	own.AllowWrites = true
	readOnly := personalGitLab()
	shared := sharedGitLab("group/product")
	shared.AllowWrites = true // never valid in the database, still ignored
	writable := gitWritableConnections([]gitConnection{own, readOnly, shared})
	if len(writable) != 1 || writable[0].Host != "github.com" {
		t.Fatalf("writable = %+v", writable)
	}
	if _, err := planGitCall(writable, map[string]any{"repository": "https://git.example.com/gitlab/group/product"}, true, 0); err == nil {
		t.Fatal("a shared repository was planned for a change")
	}
	instructions := gitWriteInstructions([]gitConnection{own, shared})
	if !strings.Contains(instructions, "github.com as me") || strings.Contains(instructions, "project_bot") {
		t.Fatalf("instructions = %s", instructions)
	}
	if gitWriteInstructions([]gitConnection{readOnly, shared}) != gitReadOnlyInstructions {
		t.Fatal("without writable accounts the read-only note is expected")
	}
}

func TestGitFileChangesArgument(t *testing.T) {
	files, err := gitFileChangesArgument(map[string]any{"files": []any{
		map[string]any{"path": "a.md", "content": "  keep\n"},
		map[string]any{"path": "b.md", "delete": true},
	}})
	if err != nil || len(files) != 2 || files[0].Content != "  keep\n" || !files[1].Delete {
		t.Fatalf("files = %+v, %v", files, err)
	}
	if _, err := gitFileChangesArgument(map[string]any{"files": []any{map[string]any{"path": "a.md"}}}); err == nil {
		t.Fatal("a file without content or delete was accepted")
	}
	if _, err := gitFileChangesArgument(map[string]any{}); err == nil {
		t.Fatal("missing files accepted")
	}
}
