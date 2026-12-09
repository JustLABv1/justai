package gitprovider

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

// Changes on the host. The caller is responsible for asking the person first;
// these methods only validate their input and never touch the default branch
// with a commit, never merge, delete or force-push.

const (
	maxTitleChars         = 256
	maxWriteBodyChars     = 60000
	maxCommitFiles        = 20
	maxCommitFileChars    = 200000
	maxCommitTotalChars   = 1000000
	maxCommitMessageChars = 5000
	maxWriteLabels        = 20
)

// ChangeResult describes what a change created or updated.
type ChangeResult struct {
	Repository string    `json:"repository"`
	Kind       string    `json:"kind,omitempty"`
	Number     int       `json:"number,omitempty"`
	Title      string    `json:"title,omitempty"`
	State      string    `json:"state,omitempty"`
	Labels     []string  `json:"labels,omitempty"`
	Assignees  []string  `json:"assignees,omitempty"`
	Reviewers  []string  `json:"reviewers,omitempty"`
	Milestone  string    `json:"milestone,omitempty"`
	DueDate    string    `json:"dueDate,omitempty"`
	Branch     string    `json:"branch,omitempty"`
	Base       string    `json:"base,omitempty"`
	SHA        string    `json:"sha,omitempty"`
	Files      []string  `json:"files,omitempty"`
	Relation   *Relation `json:"relation,omitempty"`
	Removed    bool      `json:"removed,omitempty"`
	URL        string    `json:"url,omitempty"`
}

// FileChange is one file of a commit: new content, or Delete.
type FileChange struct {
	Path    string `json:"path"`
	Content string `json:"content,omitempty"`
	Delete  bool   `json:"delete,omitempty"`
}

// IssueUpdate changes an issue or pull/merge request. Nil and empty fields
// stay as they are. User names may be "me" for the connected account.
type IssueUpdate struct {
	Title           *string
	Body            *string
	State           string // "", "open" or "closed"
	AddLabels       []string
	RemoveLabels    []string
	AddAssignees    []string
	RemoveAssignees []string
	// Milestone is a title; "" or "none" removes it.
	Milestone *string
	// DueDate is YYYY-MM-DD; "" or "none" removes it (GitLab issues only).
	DueDate *string
	// AddReviewers requests reviews on a pull/merge request.
	AddReviewers []string
}

// writeStatusError explains a rejected change, including the host's own
// reason for 400, 409 and 422 answers.
func (c *Client) writeStatusError(response *http.Response) error {
	raw, _ := io.ReadAll(io.LimitReader(response.Body, 64*1024))
	switch response.StatusCode {
	case http.StatusUnauthorized:
		return c.statusError(response)
	case http.StatusForbidden, http.StatusTooManyRequests:
		if response.Header.Get("X-RateLimit-Remaining") == "0" || response.Header.Get("RateLimit-Remaining") == "0" || response.StatusCode == http.StatusTooManyRequests {
			return c.statusError(response)
		}
		return fmt.Errorf("the connected %s account may not make this change (the token needs write access, or the branch is protected)%s", c.hostLabel(), hostReason(raw))
	case http.StatusNotFound:
		return fmt.Errorf("%w (for changes the token also needs write access)", ErrNotFound)
	case http.StatusBadRequest, http.StatusConflict, http.StatusUnprocessableEntity:
		return fmt.Errorf("%s did not accept the change%s", c.hostLabel(), hostReason(raw))
	default:
		return fmt.Errorf("%s returned %s", c.hostLabel(), response.Status)
	}
}

// hostReason extracts the message GitHub or GitLab gives with an error.
func hostReason(raw []byte) string {
	var payload struct {
		Message json.RawMessage `json:"message"`
		Error   string          `json:"error"`
		Errors  []struct {
			Message string `json:"message"`
			Code    string `json:"code"`
			Field   string `json:"field"`
		} `json:"errors"`
	}
	if json.Unmarshal(raw, &payload) != nil {
		return ""
	}
	var parts []string
	if len(payload.Message) > 0 {
		var text string
		if json.Unmarshal(payload.Message, &text) == nil {
			parts = append(parts, text)
		} else {
			parts = append(parts, string(payload.Message))
		}
	}
	if payload.Error != "" {
		parts = append(parts, payload.Error)
	}
	for _, item := range payload.Errors {
		switch {
		case item.Message != "":
			parts = append(parts, item.Message)
		case item.Code != "":
			parts = append(parts, strings.TrimSpace(item.Field+" "+item.Code))
		}
	}
	reason := strings.TrimSpace(strings.Join(parts, "; "))
	if reason == "" {
		return ""
	}
	return ": " + truncate(reason, 300)
}

func validateTitle(title string) (string, error) {
	title = strings.TrimSpace(title)
	if title == "" {
		return "", fmt.Errorf("a title is required")
	}
	if utf8.RuneCountInString(title) > maxTitleChars || strings.ContainsAny(title, "\r\n\x00") {
		return "", fmt.Errorf("the title must be one line of at most %d characters", maxTitleChars)
	}
	return title, nil
}

func validateBody(body string) (string, error) {
	if utf8.RuneCountInString(body) > maxWriteBodyChars || strings.ContainsRune(body, 0) {
		return "", fmt.Errorf("the text can be at most %d characters long", maxWriteBodyChars)
	}
	return body, nil
}

func validateLabels(labels []string) ([]string, error) {
	result := make([]string, 0, len(labels))
	seen := map[string]bool{}
	for _, label := range labels {
		label = strings.TrimSpace(label)
		if label == "" {
			continue
		}
		if utf8.RuneCountInString(label) > 100 || strings.ContainsAny(label, ",\r\n\x00") {
			return nil, fmt.Errorf("the label %q is invalid", label)
		}
		if !seen[strings.ToLower(label)] {
			seen[strings.ToLower(label)] = true
			result = append(result, label)
		}
	}
	if len(result) > maxWriteLabels {
		return nil, fmt.Errorf("at most %d labels are allowed", maxWriteLabels)
	}
	return result, nil
}

// ValidateBranchName checks a branch name against git's rules.
func ValidateBranchName(branch string) (string, error) {
	branch = strings.TrimSpace(branch)
	branch = strings.TrimPrefix(branch, "refs/heads/")
	invalid := branch == "" || len(branch) > 200 || branch == "HEAD" ||
		strings.HasPrefix(branch, "-") || strings.HasPrefix(branch, "/") || strings.HasSuffix(branch, "/") ||
		strings.HasSuffix(branch, ".lock") || strings.HasSuffix(branch, ".") ||
		strings.Contains(branch, "..") || strings.Contains(branch, "//") || strings.Contains(branch, "@{") ||
		strings.ContainsAny(branch, " ~^:?*[\\\x00\r\n\t\x7f")
	for _, part := range strings.Split(branch, "/") {
		if strings.HasPrefix(part, ".") {
			invalid = true
		}
	}
	if invalid {
		return "", fmt.Errorf("the branch name %q is invalid", branch)
	}
	return branch, nil
}

func validateFileChanges(changes []FileChange) ([]FileChange, error) {
	if len(changes) == 0 {
		return nil, fmt.Errorf("at least one file change is required")
	}
	if len(changes) > maxCommitFiles {
		return nil, fmt.Errorf("a commit can change at most %d files", maxCommitFiles)
	}
	seen := map[string]bool{}
	total := 0
	result := make([]FileChange, 0, len(changes))
	for _, change := range changes {
		path, err := validatePath(change.Path)
		if err != nil || path == "" {
			return nil, fmt.Errorf("the file path %q is invalid", change.Path)
		}
		for _, part := range strings.Split(path, "/") {
			if part == "." || part == ".git" {
				return nil, fmt.Errorf("the file path %q is invalid", change.Path)
			}
		}
		if seen[path] {
			return nil, fmt.Errorf("%s is changed twice", path)
		}
		seen[path] = true
		if change.Delete && change.Content != "" {
			return nil, fmt.Errorf("%s: a deleted file has no content", path)
		}
		size := utf8.RuneCountInString(change.Content)
		if size > maxCommitFileChars || !utf8.ValidString(change.Content) || strings.ContainsRune(change.Content, 0) {
			return nil, fmt.Errorf("%s: only text files of at most %d characters can be committed", path, maxCommitFileChars)
		}
		total += size
		result = append(result, FileChange{Path: path, Content: change.Content, Delete: change.Delete})
	}
	if total > maxCommitTotalChars {
		return nil, fmt.Errorf("a commit can contain at most %d characters", maxCommitTotalChars)
	}
	return result, nil
}

func validateCommitMessage(message string) (string, error) {
	message = strings.TrimSpace(message)
	if message == "" {
		return "", fmt.Errorf("a commit message is required")
	}
	if utf8.RuneCountInString(message) > maxCommitMessageChars || strings.ContainsRune(message, 0) {
		return "", fmt.Errorf("the commit message can be at most %d characters long", maxCommitMessageChars)
	}
	return message, nil
}

func (c *Client) webURL(repository string, parts ...string) string {
	return strings.TrimRight(c.conn.BaseURL, "/") + "/" + repository + "/" + strings.Join(parts, "/")
}

// branchSegments splits a branch so each part is escaped on its own; GitHub's
// ref endpoints expect the slashes of feature/x unescaped.
func branchSegments(branch string) []string {
	return strings.Split(branch, "/")
}

// DefaultBranch returns the repository's default branch.
func (c *Client) DefaultBranch(ctx context.Context, repository string) (string, error) {
	if c.conn.Provider == GitLab {
		return c.gitlabDefaultBranch(ctx, repository)
	}
	var repo struct {
		DefaultBranch string `json:"default_branch"`
	}
	if _, err := c.get(ctx, c.repoSegments(repository), nil, "", &repo); err != nil {
		return "", err
	}
	if repo.DefaultBranch == "" {
		return "", fmt.Errorf("the repository has no default branch (is it empty?)")
	}
	return repo.DefaultBranch, nil
}

// IssueFields are optional fields of a new issue.
type IssueFields struct {
	Labels    []string
	Assignees []string
	// Milestone is a title.
	Milestone string
	// DueDate is YYYY-MM-DD (GitLab only).
	DueDate string
}

// CreateIssue opens an issue.
func (c *Client) CreateIssue(ctx context.Context, repository, title, body string, fields IssueFields) (ChangeResult, error) {
	title, err := validateTitle(title)
	if err != nil {
		return ChangeResult{}, err
	}
	if body, err = validateBody(body); err != nil {
		return ChangeResult{}, err
	}
	labels, err := validateLabels(fields.Labels)
	if err != nil {
		return ChangeResult{}, err
	}
	assignees, err := c.validateUsers(fields.Assignees)
	if err != nil {
		return ChangeResult{}, err
	}
	milestone := strings.TrimSpace(fields.Milestone)
	due := strings.TrimSpace(fields.DueDate)
	if due != "" {
		if c.conn.Provider == GitHub {
			return ChangeResult{}, fmt.Errorf("GitHub issues have no due date; use a milestone instead")
		}
		if _, err := time.Parse("2006-01-02", due); err != nil {
			return ChangeResult{}, fmt.Errorf("the due date must be YYYY-MM-DD")
		}
	}
	result := ChangeResult{Repository: repository, Kind: "issue", Title: title, State: "open", Labels: labels, Assignees: assignees, Milestone: milestone, DueDate: due}
	if c.conn.Provider == GitHub {
		payload := map[string]any{"title": title, "body": body}
		if len(labels) > 0 {
			payload["labels"] = labels
		}
		if len(assignees) > 0 {
			payload["assignees"] = assignees
		}
		if milestone != "" {
			number, err := c.githubMilestone(ctx, repository, milestone)
			if err != nil {
				return ChangeResult{}, err
			}
			payload["milestone"] = number
		}
		var created struct {
			Number  int    `json:"number"`
			HTMLURL string `json:"html_url"`
		}
		if _, err := c.do(ctx, http.MethodPost, append(c.repoSegments(repository), "issues"), nil, "", payload, &created); err != nil {
			return ChangeResult{}, err
		}
		result.Number, result.URL = created.Number, created.HTMLURL
		return result, nil
	}
	payload := map[string]any{"title": title, "description": body}
	if len(labels) > 0 {
		payload["labels"] = strings.Join(labels, ",")
	}
	if len(assignees) > 0 {
		ids, err := c.gitlabUserIDs(ctx, nil, assignees, nil)
		if err != nil {
			return ChangeResult{}, err
		}
		payload["assignee_ids"] = ids
	}
	if milestone != "" {
		id, err := c.gitlabMilestone(ctx, repository, milestone)
		if err != nil {
			return ChangeResult{}, err
		}
		payload["milestone_id"] = id
	}
	if due != "" {
		payload["due_date"] = due
	}
	var created struct {
		IID    int    `json:"iid"`
		WebURL string `json:"web_url"`
	}
	if _, err := c.do(ctx, http.MethodPost, append(c.repoSegments(repository), "issues"), nil, "", payload, &created); err != nil {
		return ChangeResult{}, err
	}
	result.Number, result.URL = created.IID, created.WebURL
	return result, nil
}

func gitlabItemPath(kind string) (string, string, error) {
	normalized, err := normalizeKind(kind)
	if err != nil {
		return "", "", err
	}
	if normalized == "pull_request" {
		return "merge_requests", "pull_request", nil
	}
	return "issues", "issue", nil
}

// Comment adds a comment to an issue or pull/merge request. On GitLab kind
// pull_request addresses a merge request; GitHub needs no kind.
func (c *Client) Comment(ctx context.Context, repository string, number int, kind, body string) (ChangeResult, error) {
	if number <= 0 {
		return ChangeResult{}, fmt.Errorf("a positive issue or pull request number is required")
	}
	body, err := validateBody(body)
	if err != nil {
		return ChangeResult{}, err
	}
	if strings.TrimSpace(body) == "" {
		return ChangeResult{}, fmt.Errorf("the comment is empty")
	}
	if c.conn.Provider == GitHub {
		var created struct {
			HTMLURL string `json:"html_url"`
		}
		if _, err := c.do(ctx, http.MethodPost, append(c.repoSegments(repository), "issues", strconv.Itoa(number), "comments"), nil, "", map[string]any{"body": body}, &created); err != nil {
			return ChangeResult{}, err
		}
		return ChangeResult{Repository: repository, Number: number, URL: created.HTMLURL}, nil
	}
	collection, normalized, err := gitlabItemPath(kind)
	if err != nil {
		return ChangeResult{}, err
	}
	var created struct {
		ID int64 `json:"id"`
	}
	if _, err := c.do(ctx, http.MethodPost, append(c.repoSegments(repository), collection, strconv.Itoa(number), "notes"), nil, "", map[string]any{"body": body}, &created); err != nil {
		return ChangeResult{}, err
	}
	return ChangeResult{Repository: repository, Kind: normalized, Number: number, URL: c.webURL(repository, "-", collection, strconv.Itoa(number)) + "#note_" + strconv.FormatInt(created.ID, 10)}, nil
}

// UpdateIssue changes an issue or pull/merge request: title, text, state,
// labels, assignees, milestone, due date (GitLab issues) and reviewers
// (pull/merge requests). Closing a pull request does not merge it.
func (c *Client) UpdateIssue(ctx context.Context, repository string, number int, kind string, update IssueUpdate) (ChangeResult, error) {
	if number <= 0 {
		return ChangeResult{}, fmt.Errorf("a positive issue or pull request number is required")
	}
	if update.Title != nil {
		title, err := validateTitle(*update.Title)
		if err != nil {
			return ChangeResult{}, err
		}
		update.Title = &title
	}
	if update.Body != nil {
		if _, err := validateBody(*update.Body); err != nil {
			return ChangeResult{}, err
		}
	}
	update.State = strings.ToLower(strings.TrimSpace(update.State))
	if update.State != "" && update.State != "open" && update.State != "closed" {
		return ChangeResult{}, fmt.Errorf("state must be open or closed")
	}
	var err error
	for _, list := range []*[]string{&update.AddLabels, &update.RemoveLabels} {
		if *list, err = validateLabels(*list); err != nil {
			return ChangeResult{}, err
		}
	}
	for _, list := range []*[]string{&update.AddAssignees, &update.RemoveAssignees, &update.AddReviewers} {
		if *list, err = c.validateUsers(*list); err != nil {
			return ChangeResult{}, err
		}
	}
	if update.Milestone != nil {
		milestone := strings.TrimSpace(*update.Milestone)
		if utf8.RuneCountInString(milestone) > 255 || strings.ContainsAny(milestone, "\r\n\x00") {
			return ChangeResult{}, fmt.Errorf("the milestone is invalid")
		}
		update.Milestone = &milestone
	}
	if update.DueDate != nil {
		due := strings.TrimSpace(*update.DueDate)
		if due != "" && !strings.EqualFold(due, "none") {
			if _, err := time.Parse("2006-01-02", due); err != nil {
				return ChangeResult{}, fmt.Errorf("the due date must be YYYY-MM-DD, or none to remove it")
			}
		}
		update.DueDate = &due
	}
	if update.empty() {
		return ChangeResult{}, fmt.Errorf("nothing to change: give a title, text, state, labels, assignees, milestone, due date or reviewers")
	}
	if c.conn.Provider == GitHub {
		return c.updateGitHubIssue(ctx, repository, number, update)
	}
	return c.updateGitLabIssue(ctx, repository, number, kind, update)
}

func (update IssueUpdate) empty() bool {
	return update.Title == nil && update.Body == nil && update.State == "" &&
		len(update.AddLabels) == 0 && len(update.RemoveLabels) == 0 &&
		len(update.AddAssignees) == 0 && len(update.RemoveAssignees) == 0 &&
		update.Milestone == nil && update.DueDate == nil && len(update.AddReviewers) == 0
}

// validateUsers checks user names; "me" stands for the connected account.
func (c *Client) validateUsers(users []string) ([]string, error) {
	result := make([]string, 0, len(users))
	seen := map[string]bool{}
	for _, user := range users {
		user = strings.TrimPrefix(strings.TrimSpace(user), "@")
		if user == "" {
			continue
		}
		if strings.EqualFold(user, "me") {
			if c.conn.Login == "" {
				return nil, fmt.Errorf("the connected account's user name is unknown; give the user name instead of me")
			}
			user = c.conn.Login
		}
		if len(user) > 255 || strings.ContainsAny(user, " /\\,\r\n\x00") {
			return nil, fmt.Errorf("the user name %q is invalid", user)
		}
		if !seen[strings.ToLower(user)] {
			seen[strings.ToLower(user)] = true
			result = append(result, user)
		}
	}
	if len(result) > maxWriteLabels {
		return nil, fmt.Errorf("at most %d people are allowed", maxWriteLabels)
	}
	return result, nil
}

// mergeNames applies additions and removals to a list, case-insensitively.
func mergeNames(current, add, remove []string) []string {
	removed := map[string]bool{}
	for _, name := range remove {
		removed[strings.ToLower(name)] = true
	}
	present := map[string]bool{}
	result := make([]string, 0, len(current)+len(add))
	for _, name := range current {
		if !removed[strings.ToLower(name)] && !present[strings.ToLower(name)] {
			present[strings.ToLower(name)] = true
			result = append(result, name)
		}
	}
	for _, name := range add {
		if !present[strings.ToLower(name)] {
			present[strings.ToLower(name)] = true
			result = append(result, name)
		}
	}
	return result
}

func (c *Client) updateGitHubIssue(ctx context.Context, repository string, number int, update IssueUpdate) (ChangeResult, error) {
	if update.DueDate != nil {
		return ChangeResult{}, fmt.Errorf("GitHub issues have no due date; use a milestone instead")
	}
	segments := append(c.repoSegments(repository), "issues", strconv.Itoa(number))
	payload := map[string]any{}
	if update.Title != nil {
		payload["title"] = *update.Title
	}
	if update.Body != nil {
		payload["body"] = *update.Body
	}
	if update.State != "" {
		payload["state"] = update.State
	}
	var current githubIssue
	if len(update.AddLabels)+len(update.RemoveLabels)+len(update.AddAssignees)+len(update.RemoveAssignees)+len(update.AddReviewers) > 0 {
		if _, err := c.get(ctx, segments, nil, "", &current); err != nil {
			return ChangeResult{}, err
		}
	}
	if len(update.AddReviewers) > 0 && current.PullRequest == nil {
		return ChangeResult{}, fmt.Errorf("reviewers can only be requested on a pull request")
	}
	if len(update.AddLabels) > 0 || len(update.RemoveLabels) > 0 {
		names := make([]string, 0, len(current.Labels))
		for _, label := range current.Labels {
			names = append(names, label.Name)
		}
		payload["labels"] = mergeNames(names, update.AddLabels, update.RemoveLabels)
	}
	if len(update.AddAssignees) > 0 || len(update.RemoveAssignees) > 0 {
		names := make([]string, 0, len(current.Assignees))
		for _, assignee := range current.Assignees {
			names = append(names, assignee.Login)
		}
		payload["assignees"] = mergeNames(names, update.AddAssignees, update.RemoveAssignees)
	}
	if update.Milestone != nil {
		if *update.Milestone == "" || strings.EqualFold(*update.Milestone, "none") {
			payload["milestone"] = nil
		} else {
			milestone, err := c.githubMilestone(ctx, repository, *update.Milestone)
			if err != nil {
				return ChangeResult{}, err
			}
			payload["milestone"] = milestone
		}
	}
	var updated githubIssue
	if len(payload) > 0 {
		if _, err := c.do(ctx, http.MethodPatch, segments, nil, "", payload, &updated); err != nil {
			return ChangeResult{}, err
		}
	} else {
		updated = current
	}
	result := githubChangeResult(repository, number, updated)
	if len(update.AddReviewers) > 0 {
		if _, err := c.do(ctx, http.MethodPost, append(c.repoSegments(repository), "pulls", strconv.Itoa(number), "requested_reviewers"), nil, "", map[string]any{"reviewers": update.AddReviewers}, nil); err != nil {
			return result, err
		}
		result.Reviewers = update.AddReviewers
	}
	return result, nil
}

func githubChangeResult(repository string, number int, issue githubIssue) ChangeResult {
	summary := issue.summary(repository)
	result := ChangeResult{Repository: repository, Kind: summary.Kind, Number: number, Title: summary.Title, State: summary.State, Labels: summary.Labels, URL: summary.URL}
	for _, assignee := range issue.Assignees {
		result.Assignees = append(result.Assignees, assignee.Login)
	}
	if issue.Milestone != nil {
		result.Milestone = issue.Milestone.Title
	}
	return result
}

// githubMilestone finds an open or closed milestone by title.
func (c *Client) githubMilestone(ctx context.Context, repository, title string) (int, error) {
	var milestones []struct {
		Number int    `json:"number"`
		Title  string `json:"title"`
	}
	if _, err := c.get(ctx, append(c.repoSegments(repository), "milestones"), url.Values{"state": {"all"}, "per_page": {"100"}}, "", &milestones); err != nil {
		return 0, err
	}
	for _, milestone := range milestones {
		if strings.EqualFold(milestone.Title, title) {
			return milestone.Number, nil
		}
	}
	return 0, fmt.Errorf("the milestone %q does not exist in %s", title, repository)
}

func (c *Client) updateGitLabIssue(ctx context.Context, repository string, number int, kind string, update IssueUpdate) (ChangeResult, error) {
	collection, normalized, err := gitlabItemPath(kind)
	if err != nil {
		return ChangeResult{}, err
	}
	if update.DueDate != nil && collection != "issues" {
		return ChangeResult{}, fmt.Errorf("only GitLab issues have a due date")
	}
	if len(update.AddReviewers) > 0 && collection != "merge_requests" {
		return ChangeResult{}, fmt.Errorf("reviewers can only be requested on a merge request (kind pull_request)")
	}
	segments := append(c.repoSegments(repository), collection, strconv.Itoa(number))
	payload := map[string]any{}
	if update.Title != nil {
		payload["title"] = *update.Title
	}
	if update.Body != nil {
		payload["description"] = *update.Body
	}
	switch update.State {
	case "open":
		payload["state_event"] = "reopen"
	case "closed":
		payload["state_event"] = "close"
	}
	if len(update.AddLabels) > 0 {
		payload["add_labels"] = strings.Join(update.AddLabels, ",")
	}
	if len(update.RemoveLabels) > 0 {
		payload["remove_labels"] = strings.Join(update.RemoveLabels, ",")
	}
	if len(update.AddAssignees)+len(update.RemoveAssignees)+len(update.AddReviewers) > 0 {
		var current gitlabIssue
		if _, err := c.get(ctx, segments, nil, "", &current); err != nil {
			return ChangeResult{}, err
		}
		if len(update.AddAssignees) > 0 || len(update.RemoveAssignees) > 0 {
			ids, err := c.gitlabUserIDs(ctx, current.Assignees, update.AddAssignees, update.RemoveAssignees)
			if err != nil {
				return ChangeResult{}, err
			}
			payload["assignee_ids"] = ids
		}
		if len(update.AddReviewers) > 0 {
			ids, err := c.gitlabUserIDs(ctx, current.Reviewers, update.AddReviewers, nil)
			if err != nil {
				return ChangeResult{}, err
			}
			payload["reviewer_ids"] = ids
		}
	}
	if update.Milestone != nil {
		if *update.Milestone == "" || strings.EqualFold(*update.Milestone, "none") {
			payload["milestone_id"] = 0
		} else {
			id, err := c.gitlabMilestone(ctx, repository, *update.Milestone)
			if err != nil {
				return ChangeResult{}, err
			}
			payload["milestone_id"] = id
		}
	}
	if update.DueDate != nil {
		if *update.DueDate == "" || strings.EqualFold(*update.DueDate, "none") {
			payload["due_date"] = ""
		} else {
			payload["due_date"] = *update.DueDate
		}
	}
	var updated gitlabIssue
	if _, err := c.do(ctx, http.MethodPut, segments, nil, "", payload, &updated); err != nil {
		return ChangeResult{}, err
	}
	detail := updated.detail(normalized, repository)
	return ChangeResult{Repository: repository, Kind: normalized, Number: number, Title: detail.Title, State: detail.State, Labels: detail.Labels, Assignees: detail.Assignees, Reviewers: detail.Reviewers, Milestone: detail.Milestone, DueDate: detail.DueDate, URL: detail.URL}, nil
}

// gitlabUserIDs turns the current users plus additions minus removals into
// GitLab user ids, looking up new user names.
func (c *Client) gitlabUserIDs(ctx context.Context, current []gitlabUser, add, remove []string) ([]int64, error) {
	ids := map[string]int64{}
	names := make([]string, 0, len(current))
	for _, user := range current {
		ids[strings.ToLower(user.Username)] = user.ID
		names = append(names, user.Username)
	}
	result := []int64{}
	for _, name := range mergeNames(names, add, remove) {
		id, ok := ids[strings.ToLower(name)]
		if !ok {
			var users []gitlabUser
			if _, err := c.get(ctx, []string{"users"}, url.Values{"username": {name}}, "", &users); err != nil {
				return nil, err
			}
			if len(users) == 0 {
				return nil, fmt.Errorf("there is no GitLab user %q", name)
			}
			id = users[0].ID
		}
		result = append(result, id)
	}
	return result, nil
}

// gitlabMilestone finds a project or group milestone by title.
func (c *Client) gitlabMilestone(ctx context.Context, repository, title string) (int64, error) {
	type milestone struct {
		ID    int64  `json:"id"`
		Title string `json:"title"`
	}
	var found []milestone
	if _, err := c.get(ctx, append(c.repoSegments(repository), "milestones"), url.Values{"title": {title}}, "", &found); err != nil {
		return 0, err
	}
	if len(found) == 0 {
		// Group milestones apply to the group's projects too.
		group := repository[:strings.LastIndex(repository, "/")]
		var groupMilestones []milestone
		if _, err := c.get(ctx, []string{"groups", group, "milestones"}, url.Values{"title": {title}}, "", &groupMilestones); err == nil {
			found = groupMilestones
		}
	}
	for _, item := range found {
		if strings.EqualFold(item.Title, title) {
			return item.ID, nil
		}
	}
	return 0, fmt.Errorf("the milestone %q does not exist in %s", title, repository)
}

// resolveCommit returns the commit SHA a branch, tag or SHA points to.
func (c *Client) resolveCommit(ctx context.Context, repository, ref string) (string, error) {
	ref, err := validateRef(ref)
	if err != nil || ref == "" {
		return "", fmt.Errorf("the ref %q is invalid", ref)
	}
	var commit struct {
		SHA string `json:"sha"`
		ID  string `json:"id"`
	}
	if c.conn.Provider == GitHub {
		if _, err := c.get(ctx, append(append(c.repoSegments(repository), "commits"), branchSegments(ref)...), nil, "", &commit); err != nil {
			return "", err
		}
		return commit.SHA, nil
	}
	if _, err := c.get(ctx, append(c.repoSegments(repository), "repository", "commits", ref), nil, "", &commit); err != nil {
		return "", err
	}
	return commit.ID, nil
}

// branchExists reports whether a branch exists.
func (c *Client) branchExists(ctx context.Context, repository, branch string) (bool, error) {
	var ignored json.RawMessage
	var err error
	if c.conn.Provider == GitHub {
		_, err = c.get(ctx, append(append(c.repoSegments(repository), "git", "ref", "heads"), branchSegments(branch)...), nil, "", &ignored)
	} else {
		_, err = c.get(ctx, append(c.repoSegments(repository), "repository", "branches", branch), nil, "", &ignored)
	}
	if err == nil {
		return true, nil
	}
	if errors.Is(err, ErrNotFound) {
		return false, nil
	}
	return false, err
}

// CreateBranch creates a branch from another branch, tag or commit (the
// default branch when from is empty).
func (c *Client) CreateBranch(ctx context.Context, repository, branch, from string) (ChangeResult, error) {
	branch, err := ValidateBranchName(branch)
	if err != nil {
		return ChangeResult{}, err
	}
	if strings.TrimSpace(from) == "" {
		if from, err = c.DefaultBranch(ctx, repository); err != nil {
			return ChangeResult{}, err
		}
	}
	exists, err := c.branchExists(ctx, repository, branch)
	if err != nil {
		return ChangeResult{}, err
	}
	if exists {
		return ChangeResult{}, fmt.Errorf("the branch %s already exists", branch)
	}
	sha, err := c.resolveCommit(ctx, repository, from)
	if err != nil {
		return ChangeResult{}, fmt.Errorf("%s: %w", from, err)
	}
	if c.conn.Provider == GitHub {
		if _, err := c.do(ctx, http.MethodPost, append(c.repoSegments(repository), "git", "refs"), nil, "", map[string]any{"ref": "refs/heads/" + branch, "sha": sha}, nil); err != nil {
			return ChangeResult{}, err
		}
		return ChangeResult{Repository: repository, Branch: branch, Base: from, SHA: sha, URL: c.webURL(repository, "tree", branch)}, nil
	}
	if _, err := c.do(ctx, http.MethodPost, append(c.repoSegments(repository), "repository", "branches"), url.Values{"branch": {branch}, "ref": {sha}}, "", nil, nil); err != nil {
		return ChangeResult{}, err
	}
	return ChangeResult{Repository: repository, Branch: branch, Base: from, SHA: sha, URL: c.webURL(repository, "-", "tree", branch)}, nil
}

// CommitFiles writes one commit with the given file changes to a branch. A
// missing branch is created from `from` (the default branch when empty). It
// refuses to commit to the default branch: changes go through a pull/merge
// request.
func (c *Client) CommitFiles(ctx context.Context, repository, branch, from, message string, changes []FileChange) (ChangeResult, error) {
	branch, err := ValidateBranchName(branch)
	if err != nil {
		return ChangeResult{}, err
	}
	if message, err = validateCommitMessage(message); err != nil {
		return ChangeResult{}, err
	}
	if changes, err = validateFileChanges(changes); err != nil {
		return ChangeResult{}, err
	}
	defaultBranch, err := c.DefaultBranch(ctx, repository)
	if err != nil {
		return ChangeResult{}, err
	}
	if strings.EqualFold(branch, defaultBranch) {
		return ChangeResult{}, fmt.Errorf("JustAI does not commit to the default branch %s; commit to a new branch and open a pull/merge request", defaultBranch)
	}
	exists, err := c.branchExists(ctx, repository, branch)
	if err != nil {
		return ChangeResult{}, err
	}
	base := ""
	if !exists {
		base = strings.TrimSpace(from)
		if base == "" {
			base = defaultBranch
		}
		if _, err := c.CreateBranch(ctx, repository, branch, base); err != nil {
			return ChangeResult{}, err
		}
	}
	paths := make([]string, len(changes))
	for index, change := range changes {
		paths[index] = change.Path
	}
	if c.conn.Provider == GitHub {
		result, err := c.commitGitHubFiles(ctx, repository, branch, message, changes)
		result.Base, result.Files = base, paths
		return result, err
	}
	result, err := c.commitGitLabFiles(ctx, repository, branch, message, changes)
	result.Base, result.Files = base, paths
	return result, err
}

func (c *Client) commitGitHubFiles(ctx context.Context, repository, branch, message string, changes []FileChange) (ChangeResult, error) {
	base := c.repoSegments(repository)
	refSegments := append(append(append([]string{}, base...), "git", "ref", "heads"), branchSegments(branch)...)
	var ref struct {
		Object struct {
			SHA string `json:"sha"`
		} `json:"object"`
	}
	if _, err := c.get(ctx, refSegments, nil, "", &ref); err != nil {
		return ChangeResult{}, err
	}
	var parent struct {
		Tree struct {
			SHA string `json:"sha"`
		} `json:"tree"`
	}
	if _, err := c.get(ctx, append(append([]string{}, base...), "git", "commits", ref.Object.SHA), nil, "", &parent); err != nil {
		return ChangeResult{}, err
	}
	entries := make([]map[string]any, 0, len(changes))
	for _, change := range changes {
		entry := map[string]any{"path": change.Path, "mode": "100644", "type": "blob"}
		if change.Delete {
			entry["sha"] = nil
		} else {
			entry["content"] = change.Content
		}
		entries = append(entries, entry)
	}
	var tree struct {
		SHA string `json:"sha"`
	}
	if _, err := c.do(ctx, http.MethodPost, append(append([]string{}, base...), "git", "trees"), nil, "", map[string]any{"base_tree": parent.Tree.SHA, "tree": entries}, &tree); err != nil {
		return ChangeResult{}, err
	}
	var commit struct {
		SHA     string `json:"sha"`
		HTMLURL string `json:"html_url"`
	}
	if _, err := c.do(ctx, http.MethodPost, append(append([]string{}, base...), "git", "commits"), nil, "", map[string]any{"message": message, "tree": tree.SHA, "parents": []string{ref.Object.SHA}}, &commit); err != nil {
		return ChangeResult{}, err
	}
	updateSegments := append(append(append([]string{}, base...), "git", "refs", "heads"), branchSegments(branch)...)
	if _, err := c.do(ctx, http.MethodPatch, updateSegments, nil, "", map[string]any{"sha": commit.SHA, "force": false}, nil); err != nil {
		return ChangeResult{}, err
	}
	return ChangeResult{Repository: repository, Branch: branch, SHA: commit.SHA, URL: commit.HTMLURL}, nil
}

func (c *Client) commitGitLabFiles(ctx context.Context, repository, branch, message string, changes []FileChange) (ChangeResult, error) {
	base := c.repoSegments(repository)
	actions := make([]map[string]any, 0, len(changes))
	for _, change := range changes {
		if change.Delete {
			actions = append(actions, map[string]any{"action": "delete", "file_path": change.Path})
			continue
		}
		// GitLab needs to know whether a file is new.
		var ignored json.RawMessage
		_, err := c.get(ctx, append(append([]string{}, base...), "repository", "files", change.Path), url.Values{"ref": {branch}}, "", &ignored)
		action := "update"
		if errors.Is(err, ErrNotFound) {
			action = "create"
		} else if err != nil {
			return ChangeResult{}, err
		}
		actions = append(actions, map[string]any{"action": action, "file_path": change.Path, "content": change.Content})
	}
	var commit struct {
		ID     string `json:"id"`
		WebURL string `json:"web_url"`
	}
	if _, err := c.do(ctx, http.MethodPost, append(append([]string{}, base...), "repository", "commits"), nil, "", map[string]any{"branch": branch, "commit_message": message, "actions": actions}, &commit); err != nil {
		return ChangeResult{}, err
	}
	return ChangeResult{Repository: repository, Branch: branch, SHA: commit.ID, URL: commit.WebURL}, nil
}

// CreatePullRequest opens a pull request (GitHub) or merge request (GitLab)
// from head into base (the default branch when empty).
func (c *Client) CreatePullRequest(ctx context.Context, repository, head, base, title, body string, draft bool) (ChangeResult, error) {
	head, err := ValidateBranchName(head)
	if err != nil {
		return ChangeResult{}, err
	}
	if title, err = validateTitle(title); err != nil {
		return ChangeResult{}, err
	}
	if body, err = validateBody(body); err != nil {
		return ChangeResult{}, err
	}
	if strings.TrimSpace(base) == "" {
		if base, err = c.DefaultBranch(ctx, repository); err != nil {
			return ChangeResult{}, err
		}
	} else if base, err = ValidateBranchName(base); err != nil {
		return ChangeResult{}, err
	}
	if head == base {
		return ChangeResult{}, fmt.Errorf("the source and target branch are the same")
	}
	if c.conn.Provider == GitHub {
		var created struct {
			Number  int    `json:"number"`
			HTMLURL string `json:"html_url"`
		}
		if _, err := c.do(ctx, http.MethodPost, append(c.repoSegments(repository), "pulls"), nil, "", map[string]any{"title": title, "body": body, "head": head, "base": base, "draft": draft}, &created); err != nil {
			return ChangeResult{}, err
		}
		return ChangeResult{Repository: repository, Kind: "pull_request", Number: created.Number, Title: title, State: "open", Branch: head, Base: base, URL: created.HTMLURL}, nil
	}
	if draft && !strings.HasPrefix(strings.ToLower(title), "draft:") {
		title = "Draft: " + title
	}
	var created struct {
		IID    int    `json:"iid"`
		WebURL string `json:"web_url"`
	}
	if _, err := c.do(ctx, http.MethodPost, append(c.repoSegments(repository), "merge_requests"), nil, "", map[string]any{"title": title, "description": body, "source_branch": head, "target_branch": base}, &created); err != nil {
		return ChangeResult{}, err
	}
	return ChangeResult{Repository: repository, Kind: "pull_request", Number: created.IID, Title: title, State: "open", Branch: head, Base: base, URL: created.WebURL}, nil
}
