package gitprovider

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type writeRoute struct {
	body any
	code int
}

type recordedRequest struct {
	key  string
	body map[string]any
}

// fakeWriteHost serves JSON per "METHOD escaped-path" and records every
// request with its decoded JSON body.
func fakeWriteHost(t *testing.T, routes map[string]writeRoute) (*httptest.Server, *[]recordedRequest) {
	t.Helper()
	var seen []recordedRequest
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		key := r.Method + " " + r.URL.EscapedPath()
		var body map[string]any
		raw, _ := io.ReadAll(r.Body)
		if len(raw) > 0 {
			if err := json.Unmarshal(raw, &body); err != nil {
				t.Errorf("%s: invalid JSON body", key)
			}
		}
		seen = append(seen, recordedRequest{key: key, body: body})
		item, ok := routes[key]
		if !ok {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"message":"Not Found"}`))
			return
		}
		if item.code != 0 {
			w.WriteHeader(item.code)
		}
		_ = json.NewEncoder(w).Encode(item.body)
	}))
	t.Cleanup(server.Close)
	return server, &seen
}

func TestGitHubCreateIssueAndComment(t *testing.T) {
	server, seen := fakeWriteHost(t, map[string]writeRoute{
		"POST /repos/acme/app/issues":            {body: map[string]any{"number": 7, "html_url": "https://github.com/acme/app/issues/7"}, code: 201},
		"POST /repos/acme/app/issues/7/comments": {body: map[string]any{"html_url": "https://github.com/acme/app/issues/7#issuecomment-1"}, code: 201},
	})
	client := newTestClient(server, GitHub)
	created, err := client.CreateIssue(context.Background(), "acme/app", " Login fails ", "Steps", IssueFields{Labels: []string{"bug", "Bug", ""}})
	if err != nil {
		t.Fatal(err)
	}
	if created.Number != 7 || created.URL == "" || created.Title != "Login fails" {
		t.Fatalf("created = %+v", created)
	}
	if labels := (*seen)[0].body["labels"].([]any); len(labels) != 1 {
		t.Fatalf("labels not de-duplicated: %v", labels)
	}
	if _, err := client.Comment(context.Background(), "acme/app", 7, "", "Thanks"); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Comment(context.Background(), "acme/app", 7, "", "  "); err == nil {
		t.Fatal("empty comment accepted")
	}
	if _, err := client.CreateIssue(context.Background(), "acme/app", "two\nlines", "", IssueFields{}); err == nil {
		t.Fatal("multi-line title accepted")
	}
}

func TestGitHubUpdateIssueMergesLabels(t *testing.T) {
	server, seen := fakeWriteHost(t, map[string]writeRoute{
		"GET /repos/acme/app/issues/3":   {body: map[string]any{"number": 3, "labels": []any{map[string]any{"name": "bug"}, map[string]any{"name": "triage"}}}},
		"PATCH /repos/acme/app/issues/3": {body: map[string]any{"number": 3, "title": "T", "state": "closed", "html_url": "https://github.com/acme/app/issues/3", "labels": []any{map[string]any{"name": "bug"}, map[string]any{"name": "done"}}}},
	})
	client := newTestClient(server, GitHub)
	result, err := client.UpdateIssue(context.Background(), "acme/app", 3, "", IssueUpdate{State: "closed", AddLabels: []string{"done"}, RemoveLabels: []string{"TRIAGE"}})
	if err != nil {
		t.Fatal(err)
	}
	if result.State != "closed" {
		t.Fatalf("result = %+v", result)
	}
	patch := (*seen)[1].body
	labels, _ := json.Marshal(patch["labels"])
	if string(labels) != `["bug","done"]` || patch["state"] != "closed" {
		t.Fatalf("patch = %v", patch)
	}
	if _, err := client.UpdateIssue(context.Background(), "acme/app", 3, "", IssueUpdate{}); err == nil {
		t.Fatal("empty update accepted")
	}
	if _, err := client.UpdateIssue(context.Background(), "acme/app", 3, "", IssueUpdate{State: "merged"}); err == nil {
		t.Fatal("state merged accepted")
	}
}

func TestGitHubCreateBranch(t *testing.T) {
	server, seen := fakeWriteHost(t, map[string]writeRoute{
		"GET /repos/acme/app":                    {body: map[string]any{"default_branch": "main"}},
		"GET /repos/acme/app/commits/main":       {body: map[string]any{"sha": "base1"}},
		"POST /repos/acme/app/git/refs":          {body: map[string]any{}, code: 201},
		"GET /repos/acme/app/git/ref/heads/main": {body: map[string]any{"object": map[string]any{"sha": "base1"}}},
	})
	client := newTestClient(server, GitHub)
	result, err := client.CreateBranch(context.Background(), "acme/app", "feature/new", "")
	if err != nil {
		t.Fatal(err)
	}
	if result.Base != "main" || result.SHA != "base1" || result.URL != "https://github.com/acme/app/tree/feature/new" {
		t.Fatalf("result = %+v", result)
	}
	last := (*seen)[len(*seen)-1]
	if last.key != "POST /repos/acme/app/git/refs" || last.body["ref"] != "refs/heads/feature/new" || last.body["sha"] != "base1" {
		t.Fatalf("request = %+v", last)
	}
	if _, err := client.CreateBranch(context.Background(), "acme/app", "main", ""); err == nil {
		t.Fatal("existing branch was created again")
	}
}

func TestGitHubCommitFilesOnExistingBranch(t *testing.T) {
	server, seen := fakeWriteHost(t, map[string]writeRoute{
		"GET /repos/acme/app":                               {body: map[string]any{"default_branch": "main"}},
		"GET /repos/acme/app/git/ref/heads/feature/docs":    {body: map[string]any{"object": map[string]any{"sha": "base1"}}},
		"GET /repos/acme/app/git/commits/base1":             {body: map[string]any{"tree": map[string]any{"sha": "tree1"}}},
		"POST /repos/acme/app/git/trees":                    {body: map[string]any{"sha": "tree2"}, code: 201},
		"POST /repos/acme/app/git/commits":                  {body: map[string]any{"sha": "commit2", "html_url": "https://github.com/acme/app/commit/commit2"}, code: 201},
		"PATCH /repos/acme/app/git/refs/heads/feature/docs": {body: map[string]any{}},
	})
	client := newTestClient(server, GitHub)
	result, err := client.CommitFiles(context.Background(), "acme/app", "feature/docs", "", "Update docs", []FileChange{{Path: "README.md", Content: "Hello"}, {Path: "old.txt", Delete: true}})
	if err != nil {
		t.Fatal(err)
	}
	if result.SHA != "commit2" || result.Branch != "feature/docs" || len(result.Files) != 2 {
		t.Fatalf("result = %+v", result)
	}
	var tree map[string]any
	var update map[string]any
	for _, request := range *seen {
		switch request.key {
		case "POST /repos/acme/app/git/refs":
			t.Fatal("an existing branch was created again")
		case "POST /repos/acme/app/git/trees":
			tree = request.body
		case "PATCH /repos/acme/app/git/refs/heads/feature/docs":
			update = request.body
		}
	}
	entries := tree["tree"].([]any)
	if tree["base_tree"] != "tree1" || len(entries) != 2 {
		t.Fatalf("tree = %v", tree)
	}
	deleted := entries[1].(map[string]any)
	if value, ok := deleted["sha"]; !ok || value != nil {
		t.Fatalf("deletion must send sha null: %v", deleted)
	}
	if update["force"] != false || update["sha"] != "commit2" {
		t.Fatalf("ref update = %v", update)
	}
}

func TestCommitFilesRefusesDefaultBranchAndBadInput(t *testing.T) {
	server, seen := fakeWriteHost(t, map[string]writeRoute{
		"GET /repos/acme/app": {body: map[string]any{"default_branch": "main"}},
	})
	client := newTestClient(server, GitHub)
	ctx := context.Background()
	if _, err := client.CommitFiles(ctx, "acme/app", "main", "", "msg", []FileChange{{Path: "a", Content: "b"}}); err == nil || !strings.Contains(err.Error(), "default branch") {
		t.Fatalf("err = %v", err)
	}
	for _, changes := range [][]FileChange{
		nil,
		{{Path: "../etc/passwd", Content: "x"}},
		{{Path: ".git/config", Content: "x"}},
		{{Path: "a", Content: "x"}, {Path: "a/", Content: "y"}},
		{{Path: "a", Content: "x", Delete: true}},
	} {
		if _, err := client.CommitFiles(ctx, "acme/app", "feature", "", "msg", changes); err == nil {
			t.Fatalf("changes %v accepted", changes)
		}
	}
	for _, branch := range []string{"", "-x", "a..b", "a b", "x.lock", "a/.b", "a~1"} {
		if _, err := ValidateBranchName(branch); err == nil {
			t.Fatalf("branch %q accepted", branch)
		}
	}
	for _, request := range *seen {
		if !strings.HasPrefix(request.key, "GET ") {
			t.Fatalf("a refused commit sent %s", request.key)
		}
	}
}

func TestGitLabWrites(t *testing.T) {
	server, seen := fakeWriteHost(t, map[string]writeRoute{
		"GET /projects/group%2Fsub%2Fapp":                                 {body: map[string]any{"default_branch": "main"}},
		"GET /projects/group%2Fsub%2Fapp/repository/branches/feature%2Fx": {body: map[string]any{"name": "feature/x"}},
		"GET /projects/group%2Fsub%2Fapp/repository/files/docs%2Fa.md":    {body: map[string]any{"file_path": "docs/a.md"}},
		"POST /projects/group%2Fsub%2Fapp/repository/commits":             {body: map[string]any{"id": "abc", "web_url": "https://git.example.com/group/sub/app/-/commit/abc"}, code: 201},
		"PUT /projects/group%2Fsub%2Fapp/merge_requests/4":                {body: map[string]any{"iid": 4, "state": "opened", "title": "T", "web_url": "u"}},
		"POST /projects/group%2Fsub%2Fapp/merge_requests/4/notes":         {body: map[string]any{"id": 99}, code: 201},
		"POST /projects/group%2Fsub%2Fapp/merge_requests":                 {body: map[string]any{"iid": 5, "web_url": "https://git.example.com/group/sub/app/-/merge_requests/5"}, code: 201},
	})
	client := newTestClient(server, GitLab)
	ctx := context.Background()
	repo := "group/sub/app"

	if _, err := client.CommitFiles(ctx, repo, "feature/x", "", "msg", []FileChange{{Path: "docs/a.md", Content: "1"}, {Path: "docs/b.md", Content: "2"}, {Path: "c.md", Delete: true}}); err != nil {
		t.Fatal(err)
	}
	var commit map[string]any
	for _, request := range *seen {
		if request.key == "POST /projects/group%2Fsub%2Fapp/repository/commits" {
			commit = request.body
		}
	}
	actions, _ := json.Marshal(commit["actions"])
	want := `[{"action":"update","content":"1","file_path":"docs/a.md"},{"action":"create","content":"2","file_path":"docs/b.md"},{"action":"delete","file_path":"c.md"}]`
	if string(actions) != want {
		t.Fatalf("actions = %s", actions)
	}

	result, err := client.UpdateIssue(ctx, repo, 4, "pull_request", IssueUpdate{State: "closed", AddLabels: []string{"a"}})
	if err != nil || result.State != "open" {
		t.Fatalf("result = %+v, %v", result, err)
	}
	comment, err := client.Comment(ctx, repo, 4, "pull_request", "LGTM")
	if err != nil || comment.URL != "https://git.example.com/group/sub/app/-/merge_requests/4#note_99" {
		t.Fatalf("comment = %+v, %v", comment, err)
	}
	pr, err := client.CreatePullRequest(ctx, repo, "feature/x", "", "Docs", "", true)
	if err != nil || pr.Number != 5 || pr.Base != "main" || pr.Title != "Draft: Docs" {
		t.Fatalf("pr = %+v, %v", pr, err)
	}
}

func TestWriteErrorsIncludeHostReason(t *testing.T) {
	server, _ := fakeWriteHost(t, map[string]writeRoute{
		"POST /repos/acme/app/pulls":  {body: map[string]any{"message": "Validation Failed", "errors": []any{map[string]any{"message": "A pull request already exists for acme:feature."}}}, code: 422},
		"POST /repos/acme/app/issues": {body: map[string]any{"message": "Resource not accessible by personal access token"}, code: 403},
	})
	client := newTestClient(server, GitHub)
	_, err := client.CreatePullRequest(context.Background(), "acme/app", "feature", "main", "T", "", false)
	if err == nil || !strings.Contains(err.Error(), "already exists") {
		t.Fatalf("err = %v", err)
	}
	_, err = client.CreateIssue(context.Background(), "acme/app", "T", "", IssueFields{})
	if err == nil || !strings.Contains(err.Error(), "write access") || !strings.Contains(err.Error(), "not accessible") {
		t.Fatalf("err = %v", err)
	}
}

func requestBody(t *testing.T, seen []recordedRequest, key string) map[string]any {
	t.Helper()
	for _, request := range seen {
		if request.key == key {
			return request.body
		}
	}
	t.Fatalf("no request %s; got %v", key, seen)
	return nil
}

func TestGitHubUpdateAssigneesMilestoneReviewers(t *testing.T) {
	server, seen := fakeWriteHost(t, map[string]writeRoute{
		"GET /repos/acme/app/issues/9":                     {body: map[string]any{"number": 9, "pull_request": map[string]any{}, "assignees": []any{map[string]any{"login": "ada"}}}},
		"GET /repos/acme/app/milestones":                   {body: []any{map[string]any{"number": 3, "title": "v1.0"}}},
		"PATCH /repos/acme/app/issues/9":                   {body: map[string]any{"number": 9, "pull_request": map[string]any{}, "assignees": []any{map[string]any{"login": "me"}}, "milestone": map[string]any{"title": "v1.0"}}},
		"POST /repos/acme/app/pulls/9/requested_reviewers": {body: map[string]any{}, code: 201},
	})
	client := newTestClient(server, GitHub)
	milestone := "V1.0"
	result, err := client.UpdateIssue(context.Background(), "acme/app", 9, "", IssueUpdate{AddAssignees: []string{"me"}, RemoveAssignees: []string{"@Ada"}, Milestone: &milestone, AddReviewers: []string{"bob"}})
	if err != nil {
		t.Fatal(err)
	}
	patch := requestBody(t, *seen, "PATCH /repos/acme/app/issues/9")
	assignees, _ := json.Marshal(patch["assignees"])
	if string(assignees) != `["me"]` || patch["milestone"] != float64(3) {
		t.Fatalf("patch = %v", patch)
	}
	if reviewers, _ := json.Marshal(requestBody(t, *seen, "POST /repos/acme/app/pulls/9/requested_reviewers")["reviewers"]); string(reviewers) != `["bob"]` {
		t.Fatalf("reviewers = %s", reviewers)
	}
	if result.Milestone != "v1.0" || len(result.Reviewers) != 1 {
		t.Fatalf("result = %+v", result)
	}
	none := "none"
	if _, err := client.UpdateIssue(context.Background(), "acme/app", 9, "", IssueUpdate{DueDate: &none}); err == nil {
		t.Fatal("GitHub accepted a due date")
	}
	unknown := "v9"
	if _, err := client.UpdateIssue(context.Background(), "acme/app", 9, "", IssueUpdate{Milestone: &unknown}); err == nil || !strings.Contains(err.Error(), "does not exist") {
		t.Fatalf("unknown milestone: %v", err)
	}
}

func TestGitLabUpdateAssigneesMilestoneDueDate(t *testing.T) {
	server, seen := fakeWriteHost(t, map[string]writeRoute{
		"GET /projects/group%2Fapp/issues/2":   {body: map[string]any{"iid": 2, "assignees": []any{map[string]any{"id": 11, "username": "ada"}}}},
		"GET /users":                           {body: []any{map[string]any{"id": 42, "username": "me"}}},
		"GET /projects/group%2Fapp/milestones": {body: []any{}},
		"GET /groups/group/milestones":         {body: []any{map[string]any{"id": 7, "title": "Sprint 3"}}},
		"PUT /projects/group%2Fapp/issues/2":   {body: map[string]any{"iid": 2, "state": "opened", "due_date": "2027-01-31", "assignees": []any{map[string]any{"id": 11, "username": "ada"}, map[string]any{"id": 42, "username": "me"}}}},
	})
	client := newTestClient(server, GitLab)
	milestone, due := "sprint 3", "2027-01-31"
	result, err := client.UpdateIssue(context.Background(), "group/app", 2, "issue", IssueUpdate{AddAssignees: []string{"me"}, Milestone: &milestone, DueDate: &due})
	if err != nil {
		t.Fatal(err)
	}
	put := requestBody(t, *seen, "PUT /projects/group%2Fapp/issues/2")
	ids, _ := json.Marshal(put["assignee_ids"])
	if string(ids) != `[11,42]` || put["milestone_id"] != float64(7) || put["due_date"] != "2027-01-31" {
		t.Fatalf("put = %v", put)
	}
	if len(result.Assignees) != 2 || result.DueDate != "2027-01-31" {
		t.Fatalf("result = %+v", result)
	}
	if _, err := client.UpdateIssue(context.Background(), "group/app", 2, "pull_request", IssueUpdate{DueDate: &due}); err == nil {
		t.Fatal("a merge request accepted a due date")
	}
	if _, err := client.UpdateIssue(context.Background(), "group/app", 2, "issue", IssueUpdate{AddReviewers: []string{"bob"}}); err == nil {
		t.Fatal("an issue accepted reviewers")
	}
}

func TestGitHubLinkIssues(t *testing.T) {
	server, seen := fakeWriteHost(t, map[string]writeRoute{
		"GET /repos/acme/app/issues/1":                                 {body: map[string]any{"id": 1001, "number": 1}},
		"GET /repos/acme/app/issues/2":                                 {body: map[string]any{"id": 1002, "number": 2}},
		"POST /repos/acme/app/issues/2/sub_issues":                     {body: map[string]any{}, code: 201},
		"POST /repos/acme/app/issues/1/dependencies/blocked_by":        {body: map[string]any{}, code: 201},
		"DELETE /repos/acme/app/issues/1/dependencies/blocked_by/1002": {code: 204},
		"GET /repos/acme/app/issues/3":                                 {body: map[string]any{"id": 1003, "number": 3, "pull_request": map[string]any{}}},
	})
	client := newTestClient(server, GitHub)
	ctx := context.Background()
	// #2 becomes the parent of #1.
	if _, err := client.LinkIssues(ctx, "acme/app", 1, "parent", "", 2, false); err != nil {
		t.Fatal(err)
	}
	if body := requestBody(t, *seen, "POST /repos/acme/app/issues/2/sub_issues"); body["sub_issue_id"] != float64(1001) {
		t.Fatalf("sub issue = %v", body)
	}
	if _, err := client.LinkIssues(ctx, "acme/app", 1, "blocked_by", "", 2, false); err != nil {
		t.Fatal(err)
	}
	if body := requestBody(t, *seen, "POST /repos/acme/app/issues/1/dependencies/blocked_by"); body["issue_id"] != float64(1002) {
		t.Fatalf("dependency = %v", body)
	}
	if _, err := client.LinkIssues(ctx, "acme/app", 2, "blocks", "", 1, true); err != nil {
		t.Fatal(err)
	}
	if _, err := client.LinkIssues(ctx, "acme/app", 1, "relates_to", "", 2, false); err == nil {
		t.Fatal("GitHub accepted relates_to")
	}
	if _, err := client.LinkIssues(ctx, "acme/app", 1, "parent", "", 1, false); err == nil {
		t.Fatal("an issue was linked to itself")
	}
	if _, err := client.LinkIssues(ctx, "acme/app", 3, "parent", "", 2, false); err == nil || !strings.Contains(err.Error(), "pull request") {
		t.Fatalf("pull request linked: %v", err)
	}
}

func TestGitLabLinkIssues(t *testing.T) {
	server, seen := fakeWriteHost(t, map[string]writeRoute{
		"GET /projects/group%2Fother":                     {body: map[string]any{"id": 77}},
		"POST /projects/group%2Fapp/issues/1/links":       {body: map[string]any{}, code: 201},
		"GET /projects/group%2Fapp/issues/1/links":        {body: []any{map[string]any{"iid": 5, "issue_link_id": 300, "link_type": "relates_to", "references": map[string]any{"full": "group/other#5"}}}},
		"DELETE /projects/group%2Fapp/issues/1/links/300": {body: map[string]any{}},
	})
	client := newTestClient(server, GitLab)
	ctx := context.Background()
	if _, err := client.LinkIssues(ctx, "group/app", 1, "blocked_by", "group/other", 5, false); err != nil {
		t.Fatal(err)
	}
	body := requestBody(t, *seen, "POST /projects/group%2Fapp/issues/1/links")
	if body["target_project_id"] != float64(77) || body["target_issue_iid"] != float64(5) || body["link_type"] != "is_blocked_by" {
		t.Fatalf("link = %v", body)
	}
	if _, err := client.LinkIssues(ctx, "group/app", 1, "relates_to", "group/other", 5, true); err != nil {
		t.Fatal(err)
	}
	if _, err := client.LinkIssues(ctx, "group/app", 1, "relates_to", "group/other", 6, true); err == nil {
		t.Fatal("removing a missing link succeeded")
	}
	if _, err := client.LinkIssues(ctx, "group/app", 1, "parent", "", 2, false); err == nil || !strings.Contains(err.Error(), "epics") {
		t.Fatalf("GitLab parent: %v", err)
	}
	if relations := client.gitlabIssueLinks(ctx, "group/app", 1); len(relations) != 1 || relations[0].Repository != "group/other" || relations[0].Type != "relates_to" {
		t.Fatalf("relations = %+v", relations)
	}
}
