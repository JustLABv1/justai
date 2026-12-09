package gitprovider

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type route struct {
	check func(t *testing.T, r *http.Request)
	body  any
	code  int
}

// fakeHost serves fixed JSON per escaped request path and records requests.
func fakeHost(t *testing.T, routes map[string]route) (*httptest.Server, *[]string) {
	t.Helper()
	var seen []string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			t.Errorf("unexpected method %s", r.Method)
		}
		path := r.URL.EscapedPath()
		seen = append(seen, path+"?"+r.URL.RawQuery)
		item, ok := routes[path]
		if !ok {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"message":"Not Found"}`))
			return
		}
		if item.check != nil {
			item.check(t, r)
		}
		if item.code != 0 {
			w.WriteHeader(item.code)
		}
		_ = json.NewEncoder(w).Encode(item.body)
	}))
	t.Cleanup(server.Close)
	return server, &seen
}

func newTestClient(server *httptest.Server, provider Provider) *Client {
	base := GitHubBaseURL
	if provider == GitLab {
		base = "https://git.example.com"
	}
	client := New(Connection{Provider: provider, BaseURL: base, Token: "secret", Login: "me"}, server.Client())
	client.APIBase = server.URL
	return client
}

func TestNormalizeBaseURL(t *testing.T) {
	cases := []struct {
		provider Provider
		raw      string
		want     string
		wantErr  bool
	}{
		{GitHub, "", GitHubBaseURL, false},
		{GitHub, "https://github.com/", GitHubBaseURL, false},
		{GitHub, "https://ghe.example.com", "", true},
		{GitLab, "", GitLabBaseURL, false},
		{GitLab, "https://Git.Example.com/gitlab/", "https://git.example.com/gitlab", false},
		{GitLab, "https://git.example.com/api/v4", "https://git.example.com", false},
		{GitLab, "http://git.example.com", "", true},
		{GitLab, "https://user:pw@git.example.com", "", true},
		{GitLab, "https://git.example.com/?x=1", "", true},
		{"bitbucket", "", "", true},
	}
	for _, tc := range cases {
		got, err := NormalizeBaseURL(tc.provider, tc.raw)
		if (err != nil) != tc.wantErr || got != tc.want {
			t.Errorf("NormalizeBaseURL(%s, %q) = %q, %v; want %q, err=%v", tc.provider, tc.raw, got, err, tc.want, tc.wantErr)
		}
	}
}

func TestValidateRepository(t *testing.T) {
	if got, err := ValidateRepository(GitHub, " owner/name.git "); err != nil || got != "owner/name" {
		t.Fatalf("got %q, %v", got, err)
	}
	if _, err := ValidateRepository(GitHub, "a/b/c"); err == nil {
		t.Fatal("GitHub accepts only owner/name")
	}
	if got, err := ValidateRepository(GitLab, "group/sub/project"); err != nil || got != "group/sub/project" {
		t.Fatalf("got %q, %v", got, err)
	}
	for _, bad := range []string{"", "single", "a/../b", "a/b?x", "a/b#1"} {
		if _, err := ValidateRepository(GitLab, bad); err == nil {
			t.Errorf("%q should be rejected", bad)
		}
	}
}

func TestGitHubSearchIssuesBuildsQuery(t *testing.T) {
	server, _ := fakeHost(t, map[string]route{
		"/search/issues": {
			check: func(t *testing.T, r *http.Request) {
				if r.Header.Get("Authorization") != "Bearer secret" {
					t.Errorf("missing bearer token")
				}
				q := r.URL.Query().Get("q")
				for _, part := range []string{"login bug", "repo:acme/app", "is:pr", "is:merged", "author:alice", `label:"backend"`} {
					if !strings.Contains(q, part) {
						t.Errorf("query %q lacks %q", q, part)
					}
				}
			},
			body: map[string]any{"items": []map[string]any{{
				"number": 7, "title": "Fix login", "state": "closed", "html_url": "https://github.com/acme/app/pull/7",
				"repository_url": "https://api.github.com/repos/acme/app", "updated_at": "2026-12-01T10:00:00Z",
				"user": map[string]any{"login": "alice"}, "labels": []map[string]any{{"name": "backend"}},
				"pull_request": map[string]any{"merged_at": "2026-12-01T09:00:00Z"},
			}}},
		},
	})
	client := newTestClient(server, GitHub)
	items, err := client.SearchIssues(context.Background(), IssueQuery{Repository: "acme/app", Query: "login bug", State: "merged", Author: "alice", Labels: []string{"backend"}})
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 1 || items[0].Kind != "pull_request" || items[0].State != "merged" || items[0].Repository != "acme/app" {
		t.Fatalf("unexpected items: %+v", items)
	}
}

func TestGitHubSearchIssuesWithoutRepositoryInvolvesViewer(t *testing.T) {
	server, _ := fakeHost(t, map[string]route{
		"/search/issues": {
			check: func(t *testing.T, r *http.Request) {
				if q := r.URL.Query().Get("q"); !strings.Contains(q, "involves:@me") || !strings.Contains(q, "is:open") {
					t.Errorf("query %q", q)
				}
			},
			body: map[string]any{"items": []any{}},
		},
	})
	if _, err := newTestClient(server, GitHub).SearchIssues(context.Background(), IssueQuery{}); err != nil {
		t.Fatal(err)
	}
}

func TestGitHubGetPullRequest(t *testing.T) {
	comments := make([]map[string]any, 0, 35)
	for i := 0; i < 35; i++ {
		comments = append(comments, map[string]any{"user": map[string]any{"login": "bob"}, "body": "comment", "created_at": "2026-12-01T00:00:00Z"})
	}
	server, _ := fakeHost(t, map[string]route{
		"/repos/acme/app/issues/7": {body: map[string]any{
			"number": 7, "title": "Fix login", "state": "open", "body": "Body", "comments": 35,
			"user": map[string]any{"login": "alice"}, "pull_request": map[string]any{},
		}},
		"/repos/acme/app/issues/7/comments": {body: comments},
		"/repos/acme/app/pulls/7": {body: map[string]any{
			"draft": true, "head": map[string]any{"ref": "fix"}, "base": map[string]any{"ref": "main"},
			"additions": 3, "deletions": 1, "changed_files": 1,
		}},
		"/repos/acme/app/pulls/7/files":   {body: []map[string]any{{"filename": "a.go", "status": "modified", "additions": 3, "deletions": 1, "patch": "@@ -1 +1 @@"}}},
		"/repos/acme/app/pulls/7/reviews": {body: []map[string]any{{"user": map[string]any{"login": "carol"}, "state": "APPROVED"}}},
	})
	detail, err := newTestClient(server, GitHub).GetIssue(context.Background(), "acme/app", 7, "", false)
	if err != nil {
		t.Fatal(err)
	}
	if detail.Kind != "pull_request" || !detail.Draft || detail.SourceBranch != "fix" || detail.TargetBranch != "main" {
		t.Fatalf("unexpected detail: %+v", detail)
	}
	if len(detail.Comments) != maxComments || detail.CommentsOmitted != 5 {
		t.Fatalf("comments %d omitted %d", len(detail.Comments), detail.CommentsOmitted)
	}
	if len(detail.Files) != 1 || detail.Files[0].Patch != "" {
		t.Fatalf("patches must be dropped without includeDiff: %+v", detail.Files)
	}
	if len(detail.Reviews) != 1 || detail.Reviews[0].State != "approved" {
		t.Fatalf("reviews: %+v", detail.Reviews)
	}
}

func TestGitLabMergeRequestUsesEncodedProjectPath(t *testing.T) {
	server, _ := fakeHost(t, map[string]route{
		"/projects/group%2Fsub%2Fapp/merge_requests/3": {
			check: func(t *testing.T, r *http.Request) {
				if r.Header.Get("PRIVATE-TOKEN") != "secret" || r.Header.Get("Authorization") != "" {
					t.Errorf("GitLab must use PRIVATE-TOKEN")
				}
			},
			body: map[string]any{"iid": 3, "title": "Add cache", "state": "merged", "source_branch": "cache", "target_branch": "main", "references": map[string]any{"full": "group/sub/app!3"}},
		},
		"/projects/group%2Fsub%2Fapp/merge_requests/3/diffs": {body: []map[string]any{{"new_path": "cache.go", "new_file": true, "diff": "+a\n+b\n-c\n"}}},
		"/projects/group%2Fsub%2Fapp/merge_requests/3/notes": {body: []map[string]any{
			{"author": map[string]any{"username": "x"}, "body": "added 1 commit", "system": true},
			{"author": map[string]any{"username": "y"}, "body": "LGTM"},
		}},
	})
	detail, err := newTestClient(server, GitLab).GetIssue(context.Background(), "group/sub/app", 3, "pull_request", true)
	if err != nil {
		t.Fatal(err)
	}
	if detail.State != "merged" || detail.Repository != "group/sub/app" || detail.Additions != 2 || detail.Deletions != 1 {
		t.Fatalf("unexpected detail: %+v", detail)
	}
	if len(detail.Comments) != 1 || detail.Comments[0].Body != "LGTM" {
		t.Fatalf("system notes must be skipped: %+v", detail.Comments)
	}
	if detail.Files[0].Status != "added" || detail.Files[0].Patch == "" {
		t.Fatalf("files: %+v", detail.Files)
	}
}

func TestGitLabSearchWithoutRepositoryOnSelfHostedUsesScopeAll(t *testing.T) {
	server, seen := fakeHost(t, map[string]route{
		"/issues":         {body: []map[string]any{{"iid": 1, "title": "A", "state": "opened", "updated_at": "2026-12-02", "references": map[string]any{"full": "g/p#1"}}}},
		"/merge_requests": {body: []map[string]any{{"iid": 2, "title": "B", "state": "opened", "updated_at": "2026-12-03", "references": map[string]any{"full": "g/p!2"}}}},
	})
	items, err := newTestClient(server, GitLab).SearchIssues(context.Background(), IssueQuery{Query: "cache"})
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 2 || items[0].Number != 2 || items[0].Kind != "pull_request" || items[1].State != "open" || items[1].Repository != "g/p" {
		t.Fatalf("unexpected items: %+v", items)
	}
	for _, request := range *seen {
		if !strings.Contains(request, "scope=all") || !strings.Contains(request, "state=opened") {
			t.Errorf("request %s", request)
		}
	}
}

func TestReadPathFileAndDirectory(t *testing.T) {
	encoded := base64.StdEncoding.EncodeToString([]byte("package main\n"))
	server, _ := fakeHost(t, map[string]route{
		"/repos/acme/app/contents/cmd/main.go": {body: map[string]any{"type": "file", "size": 13, "encoding": "base64", "content": encoded[:8] + "\n" + encoded[8:]}},
		"/repos/acme/app/contents":             {body: []map[string]any{{"name": "cmd", "path": "cmd", "type": "dir"}}},
	})
	client := newTestClient(server, GitHub)
	file, err := client.ReadPath(context.Background(), "acme/app", "cmd/main.go", "")
	if err != nil || file.Type != "file" || file.Content != "package main\n" {
		t.Fatalf("file %+v, %v", file, err)
	}
	dir, err := client.ReadPath(context.Background(), "acme/app", "", "")
	if err != nil || dir.Type != "directory" || dir.Entries[0].Type != "directory" {
		t.Fatalf("dir %+v, %v", dir, err)
	}
	if _, err := client.ReadPath(context.Background(), "acme/app", "../etc/passwd", ""); err == nil {
		t.Fatal("path traversal must be rejected")
	}
}

func TestStatusErrors(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/user":
			w.WriteHeader(http.StatusUnauthorized)
		case "/rate":
			w.Header().Set("X-RateLimit-Remaining", "0")
			w.WriteHeader(http.StatusForbidden)
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer server.Close()
	client := newTestClient(server, GitHub)
	if _, err := client.Viewer(context.Background()); err == nil || !strings.Contains(err.Error(), "rejected the access token") {
		t.Fatalf("401: %v", err)
	}
	var target any
	if _, err := client.get(context.Background(), []string{"rate"}, nil, "", &target); err == nil || !strings.Contains(err.Error(), "rate limit") {
		t.Fatalf("rate limit: %v", err)
	}
	if _, err := client.get(context.Background(), []string{"missing"}, nil, "", &target); !errors.Is(err, ErrNotFound) {
		t.Fatalf("404: %v", err)
	}
}

func TestCrossOriginRedirectDropsTokens(t *testing.T) {
	var leaked bool
	other := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		leaked = r.Header.Get("PRIVATE-TOKEN") != "" || r.Header.Get("Authorization") != ""
		_, _ = w.Write([]byte(`{"username":"x"}`))
	}))
	defer other.Close()
	origin := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, other.URL+"/user", http.StatusFound)
	}))
	defer origin.Close()
	client := New(Connection{Provider: GitLab, BaseURL: "https://git.example.com", Token: "secret"}, origin.Client())
	client.APIBase = origin.URL
	if _, err := client.Viewer(context.Background()); err != nil {
		t.Fatal(err)
	}
	if leaked {
		t.Fatal("token was forwarded to another origin")
	}
}

func TestLimitPatchesBudget(t *testing.T) {
	files := []ChangedFile{{Patch: strings.Repeat("a", maxPatchChars*2)}, {Patch: "b"}}
	out := limitPatches(files, true)
	if len([]rune(out[0].Patch)) > maxPatchChars+20 || out[1].Patch != "b" {
		t.Fatalf("unexpected patches: %d %q", len(out[0].Patch), out[1].Patch)
	}
}

func TestSearchAcrossSeveralRepositories(t *testing.T) {
	github, _ := fakeHost(t, map[string]route{
		"/search/issues": {
			check: func(t *testing.T, r *http.Request) {
				q := r.URL.Query().Get("q")
				if !strings.Contains(q, "repo:a/one") || !strings.Contains(q, "repo:a/two") || strings.Contains(q, "involves:@me") {
					t.Errorf("query %q", q)
				}
			},
			body: map[string]any{"items": []any{}},
		},
		"/search/code": {
			check: func(t *testing.T, r *http.Request) {
				if q := r.URL.Query().Get("q"); q != "cache repo:a/one repo:a/two" {
					t.Errorf("code query %q", q)
				}
			},
			body: map[string]any{"items": []any{}},
		},
	})
	client := newTestClient(github, GitHub)
	if _, err := client.SearchIssues(context.Background(), IssueQuery{Repositories: []string{"a/one", "a/two"}}); err != nil {
		t.Fatal(err)
	}
	if _, err := client.SearchCode(context.Background(), []string{"a/one", "a/two"}, "cache", 5); err != nil {
		t.Fatal(err)
	}

	gitlab, seen := fakeHost(t, map[string]route{
		"/projects/g%2Fone/issues": {body: []map[string]any{{"iid": 1, "title": "old", "state": "opened", "updated_at": "2026-01-01"}}},
		"/projects/g%2Ftwo/issues": {body: []map[string]any{{"iid": 2, "title": "new", "state": "opened", "updated_at": "2026-02-01"}}},
	})
	items, err := newTestClient(gitlab, GitLab).SearchIssues(context.Background(), IssueQuery{Repositories: []string{"g/one", "g/two"}, Kind: "issue"})
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 2 || items[0].Title != "new" || items[0].Repository != "g/two" || items[1].Repository != "g/one" {
		t.Fatalf("merged items: %+v", items)
	}
	for _, request := range *seen {
		if strings.Contains(request, "scope=") {
			t.Errorf("per-repository searches must not use a global scope: %s", request)
		}
	}
}
