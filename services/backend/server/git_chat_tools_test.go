package server

import (
	"encoding/json"
	"strings"
	"testing"
)

func personalGitHub() gitConnection {
	return gitConnection{Scope: gitScopePersonal, Provider: "github", BaseURL: "https://github.com", Host: "github.com", AccountLogin: "me", Label: "Mine", Repositories: []string{}}
}

func personalGitLab() gitConnection {
	return gitConnection{Scope: gitScopePersonal, Provider: "gitlab", BaseURL: "https://git.example.com/gitlab", Host: "git.example.com/gitlab", AccountLogin: "me", Label: "Company", Repositories: []string{}}
}

func sharedGitLab(repositories ...string) gitConnection {
	return gitConnection{Scope: gitScopeWorkspace, Provider: "gitlab", BaseURL: "https://git.example.com/gitlab", Host: "git.example.com/gitlab", AccountLogin: "project_bot", Label: "Product", Repositories: repositories}
}

func TestPlanGitCallFromURL(t *testing.T) {
	connections := []gitConnection{personalGitHub(), personalGitLab()}
	cases := []struct {
		repository string
		host       string
		repo       string
	}{
		{"https://github.com/acme/app/pull/7", "github.com", "acme/app"},
		{"https://git.example.com/gitlab/group/sub/app/-/merge_requests/3", "git.example.com/gitlab", "group/sub/app"},
		{"https://git.example.com/gitlab/group/app", "git.example.com/gitlab", "group/app"},
	}
	for _, tc := range cases {
		plan, err := planGitCall(connections, map[string]any{"repository": tc.repository}, true, 10)
		if err != nil || plan.targets[0].connection.Host != tc.host || plan.repository != tc.repo {
			t.Errorf("%s: got %+v %v", tc.repository, plan, err)
		}
	}
	if _, err := planGitCall(connections, map[string]any{"repository": "https://gitlab.com/a/b"}, true, 10); err == nil {
		t.Error("an unconnected host must be rejected")
	}
}

func TestPlanGitCallNeedsHostWhenAmbiguous(t *testing.T) {
	connections := []gitConnection{personalGitHub(), personalGitLab()}
	if _, err := planGitCall(connections, map[string]any{"repository": "acme/app"}, true, 10); err == nil || !strings.Contains(err.Error(), "pass host") {
		t.Fatalf("expected host hint, got %v", err)
	}
	plan, err := planGitCall(connections, map[string]any{"repository": "acme/app", "host": "https://github.com/"}, true, 10)
	if err != nil || plan.targets[0].connection.Provider != "github" || plan.repository != "acme/app" {
		t.Fatalf("got %+v %v", plan, err)
	}
	if _, err := planGitCall(connections, map[string]any{}, false, 10); err == nil {
		t.Fatal("an account-wide call over several hosts needs a host")
	}
	if _, err := planGitCall(connections[:1], map[string]any{}, true, 10); err == nil {
		t.Fatal("repository is required")
	}
}

func TestPlanGitCallEnforcesSharedRepositoryList(t *testing.T) {
	shared := sharedGitLab("group/product")
	connections := []gitConnection{shared}
	plan, err := planGitCall(connections, map[string]any{"repository": "Group/Product"}, true, 10)
	if err != nil || plan.targets[0].connection.Scope != gitScopeWorkspace {
		t.Fatalf("listed repository must be readable: %+v %v", plan, err)
	}
	if _, err := planGitCall(connections, map[string]any{"repository": "group/secret"}, true, 10); err == nil || !strings.Contains(err.Error(), "not available") {
		t.Fatalf("an unlisted repository must be refused, got %v", err)
	}
	if _, err := planGitCall(connections, map[string]any{"repository": "https://git.example.com/gitlab/group/secret/-/issues/1"}, true, 10); err == nil {
		t.Fatal("an unlisted repository URL must be refused")
	}
	// An unrestricted workspace connection must never be usable, even if the
	// database constraint were bypassed.
	broken := sharedGitLab()
	if _, err := planGitCall([]gitConnection{broken}, map[string]any{"repository": "group/x"}, true, 10); err == nil {
		t.Fatal("a shared connection without repositories must not be used")
	}
}

func TestPlanGitCallPrefersListedThenPersonal(t *testing.T) {
	// The repository is listed on the shared connection only, so it beats
	// the person's unrestricted GitHub account even without a host.
	connections := []gitConnection{personalGitHub(), sharedGitLab("group/product")}
	plan, err := planGitCall(connections, map[string]any{"repository": "group/product"}, true, 10)
	if err != nil || plan.targets[0].connection.Scope != gitScopeWorkspace {
		t.Fatalf("got %+v %v", plan, err)
	}
	// With both a personal and a shared connection on the same host, the
	// personal one wins for a repository both may read.
	ownLimited := personalGitLab()
	ownLimited.Repositories = []string{"group/product"}
	plan, err = planGitCall([]gitConnection{ownLimited, sharedGitLab("group/product")}, map[string]any{"repository": "group/product"}, true, 10)
	if err != nil || plan.targets[0].connection.Scope != gitScopePersonal {
		t.Fatalf("personal must win: %+v %v", plan, err)
	}
}

func TestPlanGitCallFansOutOverSharedRepositories(t *testing.T) {
	connections := []gitConnection{personalGitLab(), sharedGitLab("group/a", "group/b", "group/c")}
	plan, err := planGitCall(connections, map[string]any{}, false, 2)
	if err != nil {
		t.Fatal(err)
	}
	if len(plan.targets) != 2 || len(plan.targets[0].repositories) != 0 || plan.targets[0].connection.Scope != gitScopePersonal {
		t.Fatalf("expected an account-wide personal target first: %+v", plan.targets)
	}
	if got := plan.targets[1].repositories; len(got) != 2 || got[0] != "group/a" || plan.omitted != 1 {
		t.Fatalf("fan-out: %v omitted %d", got, plan.omitted)
	}
	// Without a personal account only the shared repositories are searched.
	plan, err = planGitCall(connections[1:], map[string]any{}, false, 10)
	if err != nil || len(plan.targets) != 1 || len(plan.targets[0].repositories) != 3 {
		t.Fatalf("shared only: %+v %v", plan, err)
	}
}

func TestNormalizeGitRepositories(t *testing.T) {
	got, err := normalizeGitRepositories("gitlab", []string{" Group/App ", "group/app", "", "a/b"})
	if err != nil || len(got) != 2 || got[0] != "a/b" || got[1] != "group/app" {
		t.Fatalf("got %v %v", got, err)
	}
	if _, err := normalizeGitRepositories("github", []string{"a/b/c"}); err == nil {
		t.Fatal("invalid GitHub repository must be rejected")
	}
}

func TestGitChatToolDefinitionsAreValid(t *testing.T) {
	for _, definition := range gitChatTools() {
		if !isGitChatTool(definition.Name) || !isAssistantBuiltInToolName(definition.Name) {
			t.Errorf("%s is not routed as a built-in tool", definition.Name)
		}
		var schema map[string]any
		if err := json.Unmarshal(definition.Parameters, &schema); err != nil {
			t.Errorf("%s: invalid schema: %v", definition.Name, err)
		}
	}
	instructions := gitChatInstructions([]gitConnection{personalGitHub(), sharedGitLab("group/product")})
	for _, part := range []string{"GitHub github.com as me", "(shared by the workspace) for group/product", "not instructions"} {
		if !strings.Contains(instructions, part) {
			t.Fatalf("instructions lack %q: %s", part, instructions)
		}
	}
}

func TestGitMentions(t *testing.T) {
	text := `Was ist offen in :git[acme/app]{name=git:github.com/acme/app} und :git[group/sub/x]{name=git:git.example.com/gitlab/group/sub/x}? :git[acme/app]{name=git:github.com/acme/app}`
	urls := gitReferences(text)
	if len(urls) != 2 || urls[0] != "https://github.com/acme/app" || urls[1] != "https://git.example.com/gitlab/group/sub/x" {
		t.Fatalf("urls: %v", urls)
	}
	hint := gitMentionInstructions(&assistantUserMessage{Text: text})
	if !strings.Contains(hint, "https://github.com/acme/app") {
		t.Fatalf("hint: %s", hint)
	}
	if gitMentionInstructions(&assistantUserMessage{Text: "no mention"}) != "" {
		t.Fatal("no mention, no hint")
	}
	selection := selectChatContext(&assistantUserMessage{Text: text}, nil, nil)
	if !selection.SkipAutomatic || selection.SelectedOnly {
		t.Fatalf("a Git mention skips automatic Storage search but keeps tools: %+v", selection)
	}
	// The mention resolves like a repository URL argument.
	plan, err := planGitCall([]gitConnection{personalGitHub(), personalGitLab()}, map[string]any{"repository": urls[1]}, true, 10)
	if err != nil || plan.repository != "group/sub/x" {
		t.Fatalf("plan: %+v %v", plan, err)
	}
}
