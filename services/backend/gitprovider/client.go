// Package gitprovider reads GitHub and GitLab (including self-hosted GitLab)
// through their REST APIs on behalf of one connected account. It powers the
// git_* chat tools: repositories, issues, pull/merge requests, commits, files
// and code search are queried live, nothing is cloned or indexed.
//
// Reading uses GET requests only. The few changes it can make (write.go) are
// separate methods that the caller only uses after the person approved them.
package gitprovider

import (
	"bytes"
	"context"
	"encoding/base64"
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

type Provider string

const (
	GitHub Provider = "github"
	GitLab Provider = "gitlab"

	GitHubBaseURL = "https://github.com"
	GitLabBaseURL = "https://gitlab.com"

	maxResponseBytes = 8 * 1024 * 1024
)

// Connection is one connected account on one host.
type Connection struct {
	Provider Provider
	// BaseURL is the web address of the host, e.g. https://github.com or
	// https://git.example.com (a GitLab path prefix is allowed).
	BaseURL string
	Token   string
	// Login is the account's user name; GitHub code search without a
	// repository is limited to it.
	Login string
}

// ErrNotFound is returned when the host answers 404, which GitHub and GitLab
// also use for private resources the token cannot see.
var ErrNotFound = errors.New("not found, or the connected account has no access to it")

// NormalizeBaseURL validates the host address of a connection. GitHub is
// limited to github.com; GitLab accepts gitlab.com or any https host.
func NormalizeBaseURL(provider Provider, raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	switch provider {
	case GitHub:
		if raw == "" {
			return GitHubBaseURL, nil
		}
	case GitLab:
		if raw == "" {
			return GitLabBaseURL, nil
		}
	default:
		return "", fmt.Errorf("provider must be github or gitlab")
	}
	if len(raw) > 512 {
		return "", fmt.Errorf("the host address is too long")
	}
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Scheme != "https" || parsed.Hostname() == "" || parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" {
		return "", fmt.Errorf("the host address must be an https URL without credentials, query or fragment")
	}
	host := strings.ToLower(strings.TrimSuffix(parsed.Host, "."))
	path := strings.TrimRight(parsed.EscapedPath(), "/")
	if strings.Contains(path, "..") || strings.ContainsAny(path, "\\\x00\r\n") {
		return "", fmt.Errorf("the host address contains an invalid path")
	}
	normalized := "https://" + host + path
	if provider == GitHub && normalized != GitHubBaseURL && normalized != "https://www.github.com" {
		return "", fmt.Errorf("GitHub connections support github.com only")
	}
	if provider == GitHub {
		return GitHubBaseURL, nil
	}
	if strings.HasSuffix(path, "/api/v4") {
		normalized = strings.TrimSuffix(normalized, "/api/v4")
	}
	return normalized, nil
}

// APIBaseURL is the REST base of a connection's host.
func APIBaseURL(provider Provider, baseURL string) string {
	if provider == GitHub {
		return "https://api.github.com"
	}
	return strings.TrimRight(baseURL, "/") + "/api/v4"
}

// Client talks to one connection's host.
type Client struct {
	conn       Connection
	httpClient *http.Client
	// APIBase can be replaced in tests.
	APIBase string
}

// New builds a client. The HTTP client should enforce the deployment's
// outbound policy; New also strips the GitLab token header on redirects to
// another origin.
func New(conn Connection, httpClient *http.Client) *Client {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 30 * time.Second}
	}
	secured := *httpClient
	previous := httpClient.CheckRedirect
	secured.CheckRedirect = func(next *http.Request, via []*http.Request) error {
		if previous != nil {
			if err := previous(next, via); err != nil {
				return err
			}
		} else if len(via) >= 5 {
			return fmt.Errorf("too many redirects")
		}
		if len(via) > 0 {
			last := via[len(via)-1].URL
			if !strings.EqualFold(last.Scheme, next.URL.Scheme) || !strings.EqualFold(last.Host, next.URL.Host) {
				next.Header.Del("Authorization")
				next.Header.Del("PRIVATE-TOKEN")
			}
		}
		return nil
	}
	return &Client{conn: conn, httpClient: &secured, APIBase: APIBaseURL(conn.Provider, conn.BaseURL)}
}

func (c *Client) Provider() Provider { return c.conn.Provider }

// IsGitLabCom reports whether the connection points at the public gitlab.com.
func (c *Client) isGitLabCom() bool {
	return c.conn.Provider == GitLab && strings.EqualFold(strings.TrimRight(c.conn.BaseURL, "/"), GitLabBaseURL)
}

// ---------------------------------------------------------------------------
// Result types. Field names are what the model sees, so they stay short.

type Account struct {
	Login string `json:"login"`
	Name  string `json:"name,omitempty"`
}

type Repository struct {
	Name          string `json:"name"`
	Description   string `json:"description,omitempty"`
	Private       bool   `json:"private"`
	Archived      bool   `json:"archived,omitempty"`
	DefaultBranch string `json:"defaultBranch,omitempty"`
	Language      string `json:"language,omitempty"`
	URL           string `json:"url"`
	UpdatedAt     string `json:"updatedAt,omitempty"`
}

type IssueSummary struct {
	Repository string   `json:"repository"`
	Number     int      `json:"number"`
	Kind       string   `json:"kind"`
	Title      string   `json:"title"`
	State      string   `json:"state"`
	Author     string   `json:"author,omitempty"`
	Labels     []string `json:"labels,omitempty"`
	Comments   int      `json:"comments,omitempty"`
	UpdatedAt  string   `json:"updatedAt"`
	URL        string   `json:"url"`
}

type Comment struct {
	Author    string `json:"author"`
	CreatedAt string `json:"createdAt"`
	Body      string `json:"body"`
}

type Review struct {
	Author      string `json:"author"`
	State       string `json:"state"`
	SubmittedAt string `json:"submittedAt,omitempty"`
	Body        string `json:"body,omitempty"`
}

type ChangedFile struct {
	Path      string `json:"path"`
	Status    string `json:"status,omitempty"`
	Additions int    `json:"additions,omitempty"`
	Deletions int    `json:"deletions,omitempty"`
	Patch     string `json:"patch,omitempty"`
}

type IssueDetail struct {
	IssueSummary
	Body            string        `json:"body"`
	Assignees       []string      `json:"assignees,omitempty"`
	Reviewers       []string      `json:"reviewers,omitempty"`
	Milestone       string        `json:"milestone,omitempty"`
	DueDate         string        `json:"dueDate,omitempty"`
	Relations       []Relation    `json:"relations,omitempty"`
	CreatedAt       string        `json:"createdAt"`
	ClosedAt        string        `json:"closedAt,omitempty"`
	Draft           bool          `json:"draft,omitempty"`
	SourceBranch    string        `json:"sourceBranch,omitempty"`
	TargetBranch    string        `json:"targetBranch,omitempty"`
	MergedAt        string        `json:"mergedAt,omitempty"`
	Additions       int           `json:"additions,omitempty"`
	Deletions       int           `json:"deletions,omitempty"`
	Files           []ChangedFile `json:"files,omitempty"`
	FilesOmitted    int           `json:"filesOmitted,omitempty"`
	Reviews         []Review      `json:"reviews,omitempty"`
	Comments        []Comment     `json:"comments,omitempty"`
	CommentsOmitted int           `json:"earlierCommentsOmitted,omitempty"`
}

type CommitSummary struct {
	SHA    string `json:"sha"`
	Title  string `json:"title"`
	Author string `json:"author"`
	Date   string `json:"date"`
	URL    string `json:"url"`
}

type CommitDetail struct {
	SHA          string        `json:"sha"`
	Message      string        `json:"message"`
	Author       string        `json:"author"`
	Date         string        `json:"date"`
	Parents      []string      `json:"parents,omitempty"`
	Additions    int           `json:"additions"`
	Deletions    int           `json:"deletions"`
	Files        []ChangedFile `json:"files"`
	FilesOmitted int           `json:"filesOmitted,omitempty"`
	URL          string        `json:"url"`
}

type DirectoryEntry struct {
	Name string `json:"name"`
	Path string `json:"path"`
	Type string `json:"type"`
	Size int64  `json:"size,omitempty"`
}

type PathResult struct {
	Repository string           `json:"repository"`
	Path       string           `json:"path"`
	Ref        string           `json:"ref,omitempty"`
	Type       string           `json:"type"`
	Size       int64            `json:"size,omitempty"`
	Content    string           `json:"content,omitempty"`
	Truncated  bool             `json:"truncated,omitempty"`
	Binary     bool             `json:"binary,omitempty"`
	Entries    []DirectoryEntry `json:"entries,omitempty"`
	URL        string           `json:"url,omitempty"`
}

type CodeHit struct {
	Repository string   `json:"repository"`
	Path       string   `json:"path"`
	URL        string   `json:"url,omitempty"`
	Fragments  []string `json:"fragments,omitempty"`
}

// IssueQuery filters issue and pull/merge request searches.
type IssueQuery struct {
	// Repository limits the search to one repository; Repositories to
	// several. With neither, the search is account-wide.
	Repository   string
	Repositories []string
	Query        string
	// Kind is issue, pull_request or any.
	Kind string
	// State is open, closed, merged or all.
	State  string
	Author string
	Labels []string
	Limit  int
}

type CommitQuery struct {
	Repository string
	Ref        string
	Path       string
	Since      string
	Until      string
	Author     string
	Limit      int
}

// Limits keep tool results small enough for a model's context.
const (
	maxBodyChars         = 8000
	maxCommentChars      = 1500
	maxComments          = 30
	maxFiles             = 100
	maxPatchChars        = 4000
	maxTotalPatchChars   = 40000
	maxFileContentChars  = 60000
	maxFileBytes         = 1024 * 1024
	maxDirectoryEntries  = 300
	maxCodeFragmentChars = 400
)

// ---------------------------------------------------------------------------
// Validation helpers

// ValidateRepository checks an owner/name (GitHub) or group/…/project path
// (GitLab). It never contains a host; callers resolve URLs first.
func ValidateRepository(provider Provider, repository string) (string, error) {
	repository = strings.Trim(strings.TrimSpace(repository), "/")
	repository = strings.TrimSuffix(repository, ".git")
	if repository == "" || len(repository) > 300 {
		return "", fmt.Errorf("a repository such as owner/name is required")
	}
	parts := strings.Split(repository, "/")
	if len(parts) < 2 || (provider == GitHub && len(parts) != 2) {
		if provider == GitHub {
			return "", fmt.Errorf("GitHub repositories look like owner/name")
		}
		return "", fmt.Errorf("GitLab projects look like group/project or group/subgroup/project")
	}
	for _, part := range parts {
		if part == "" || part == "." || part == ".." || strings.ContainsAny(part, " \\\x00\r\n?#%") {
			return "", fmt.Errorf("the repository name %q is invalid", repository)
		}
	}
	return repository, nil
}

func validateRef(ref string) (string, error) {
	ref = strings.TrimSpace(ref)
	if len(ref) > 256 || strings.ContainsAny(ref, "\x00\r\n ") || strings.Contains(ref, "..") {
		return "", fmt.Errorf("the ref is invalid")
	}
	return ref, nil
}

func validatePath(path string) (string, error) {
	path = strings.Trim(strings.TrimSpace(path), "/")
	if len(path) > 1024 || strings.ContainsAny(path, "\\\x00\r\n") {
		return "", fmt.Errorf("the path is invalid")
	}
	for _, part := range strings.Split(path, "/") {
		if part == ".." {
			return "", fmt.Errorf("the path is invalid")
		}
	}
	return path, nil
}

func validateSHA(sha string) (string, error) {
	sha = strings.TrimSpace(sha)
	if len(sha) < 4 || len(sha) > 64 {
		return "", fmt.Errorf("a commit SHA is required")
	}
	for _, r := range sha {
		if !(r >= '0' && r <= '9' || r >= 'a' && r <= 'f' || r >= 'A' && r <= 'F') {
			// Branch and tag names are accepted too.
			if _, err := validateRef(sha); err != nil {
				return "", fmt.Errorf("the commit SHA is invalid")
			}
			return sha, nil
		}
	}
	return sha, nil
}

func validateDate(value string) (string, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return "", nil
	}
	if _, err := time.Parse("2006-01-02", value); err == nil {
		return value + "T00:00:00Z", nil
	}
	if _, err := time.Parse(time.RFC3339, value); err == nil {
		return value, nil
	}
	return "", fmt.Errorf("dates must be YYYY-MM-DD or RFC 3339")
}

func clampLimit(limit, fallback, maximum int) int {
	if limit <= 0 {
		return fallback
	}
	if limit > maximum {
		return maximum
	}
	return limit
}

// truncate shortens text to at most limit runes and marks the cut.
func truncate(text string, limit int) string {
	text = strings.TrimSpace(text)
	if utf8.RuneCountInString(text) <= limit {
		return text
	}
	runes := []rune(text)
	return string(runes[:limit]) + " …[truncated]"
}

func firstLine(text string) string {
	text = strings.TrimSpace(text)
	if index := strings.IndexByte(text, '\n'); index >= 0 {
		return strings.TrimSpace(text[:index])
	}
	return text
}

func shortSHA(sha string) string {
	if len(sha) > 12 {
		return sha[:12]
	}
	return sha
}

// ---------------------------------------------------------------------------
// HTTP

func (c *Client) endpoint(segments []string, query url.Values) string {
	base := strings.TrimRight(c.APIBase, "/")
	var builder strings.Builder
	builder.WriteString(base)
	for _, segment := range segments {
		builder.WriteByte('/')
		builder.WriteString(url.PathEscape(segment))
	}
	if len(query) > 0 {
		builder.WriteByte('?')
		builder.WriteString(query.Encode())
	}
	return builder.String()
}

// get fetches one API resource into target and returns the response headers.
func (c *Client) get(ctx context.Context, segments []string, query url.Values, accept string, target any) (http.Header, error) {
	return c.do(ctx, http.MethodGet, segments, query, accept, nil, target)
}

// do sends one API request. body, when not nil, is sent as JSON; target, when
// not nil, receives the JSON answer.
func (c *Client) do(ctx context.Context, method string, segments []string, query url.Values, accept string, body any, target any) (http.Header, error) {
	var reader io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			return nil, err
		}
		reader = bytes.NewReader(encoded)
	}
	request, err := http.NewRequestWithContext(ctx, method, c.endpoint(segments, query), reader)
	if err != nil {
		return nil, err
	}
	request.Header.Set("User-Agent", "JustAI git connector")
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	if c.conn.Provider == GitHub {
		if accept == "" {
			accept = "application/vnd.github+json"
		}
		request.Header.Set("X-GitHub-Api-Version", "2022-11-28")
		if c.conn.Token != "" {
			request.Header.Set("Authorization", "Bearer "+c.conn.Token)
		}
	} else if c.conn.Token != "" {
		request.Header.Set("PRIVATE-TOKEN", c.conn.Token)
	}
	if accept == "" {
		accept = "application/json"
	}
	request.Header.Set("Accept", accept)
	response, err := c.httpClient.Do(request)
	if err != nil {
		return nil, fmt.Errorf("%s could not be reached: %w", c.hostLabel(), err)
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		if method != http.MethodGet {
			return nil, c.writeStatusError(response)
		}
		_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 64*1024))
		return nil, c.statusError(response)
	}
	if target == nil || response.StatusCode == http.StatusNoContent {
		_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 64*1024))
		return response.Header, nil
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, maxResponseBytes)).Decode(target); err != nil {
		return nil, fmt.Errorf("%s sent an unreadable response", c.hostLabel())
	}
	return response.Header, nil
}

func (c *Client) hostLabel() string {
	if c.conn.Provider == GitHub {
		return "GitHub"
	}
	if parsed, err := url.Parse(c.conn.BaseURL); err == nil && parsed.Host != "" {
		return "GitLab (" + parsed.Host + ")"
	}
	return "GitLab"
}

func (c *Client) statusError(response *http.Response) error {
	switch response.StatusCode {
	case http.StatusUnauthorized:
		return fmt.Errorf("%s rejected the access token; replace the token under Workspace settings → Tools & integrations → Git", c.hostLabel())
	case http.StatusForbidden, http.StatusTooManyRequests:
		if response.Header.Get("X-RateLimit-Remaining") == "0" || response.Header.Get("RateLimit-Remaining") == "0" || response.StatusCode == http.StatusTooManyRequests {
			reset := response.Header.Get("X-RateLimit-Reset")
			if reset == "" {
				reset = response.Header.Get("RateLimit-Reset")
			}
			if seconds, err := strconv.ParseInt(reset, 10, 64); err == nil {
				return fmt.Errorf("%s rate limit reached; try again after %s", c.hostLabel(), time.Unix(seconds, 0).UTC().Format(time.RFC3339))
			}
			return fmt.Errorf("%s rate limit reached; try again later", c.hostLabel())
		}
		return fmt.Errorf("the connected %s account is not allowed to read this (missing token scope?)", c.hostLabel())
	case http.StatusNotFound:
		return ErrNotFound
	case http.StatusUnprocessableEntity, http.StatusBadRequest:
		return fmt.Errorf("%s did not accept the request (check the query, ref or path)", c.hostLabel())
	default:
		return fmt.Errorf("%s returned %s", c.hostLabel(), response.Status)
	}
}

// repoSegments returns the API path segments that address a repository.
func (c *Client) repoSegments(repository string) []string {
	if c.conn.Provider == GitHub {
		parts := strings.SplitN(repository, "/", 2)
		return []string{"repos", parts[0], parts[1]}
	}
	// GitLab takes the URL-encoded full path as the project id.
	return []string{"projects", repository}
}

// ---------------------------------------------------------------------------
// Operations

// Viewer returns the account the token belongs to; it also verifies the token.
func (c *Client) Viewer(ctx context.Context) (Account, error) {
	var payload struct {
		Login    string `json:"login"`
		Username string `json:"username"`
		Name     string `json:"name"`
	}
	if _, err := c.get(ctx, []string{"user"}, nil, "", &payload); err != nil {
		if errors.Is(err, ErrNotFound) {
			return Account{}, fmt.Errorf("%s did not return the account; check the host address", c.hostLabel())
		}
		return Account{}, err
	}
	login := payload.Login
	if login == "" {
		login = payload.Username
	}
	if login == "" {
		return Account{}, fmt.Errorf("%s did not return the account", c.hostLabel())
	}
	return Account{Login: login, Name: payload.Name}, nil
}

// ListRepositories lists repositories the account can access, most recently
// active first, optionally filtered by words in the name or description.
func (c *Client) ListRepositories(ctx context.Context, query string, limit int) ([]Repository, error) {
	limit = clampLimit(limit, 30, 100)
	query = strings.TrimSpace(query)
	if c.conn.Provider == GitHub {
		var payload []struct {
			FullName      string `json:"full_name"`
			Description   string `json:"description"`
			Private       bool   `json:"private"`
			Archived      bool   `json:"archived"`
			DefaultBranch string `json:"default_branch"`
			Language      string `json:"language"`
			HTMLURL       string `json:"html_url"`
			PushedAt      string `json:"pushed_at"`
		}
		params := url.Values{"sort": {"pushed"}, "per_page": {"100"}, "affiliation": {"owner,collaborator,organization_member"}}
		if _, err := c.get(ctx, []string{"user", "repos"}, params, "", &payload); err != nil {
			return nil, err
		}
		words := strings.Fields(strings.ToLower(query))
		result := make([]Repository, 0, limit)
		for _, item := range payload {
			haystack := strings.ToLower(item.FullName + " " + item.Description)
			if !containsAll(haystack, words) {
				continue
			}
			result = append(result, Repository{Name: item.FullName, Description: truncate(item.Description, 200), Private: item.Private, Archived: item.Archived, DefaultBranch: item.DefaultBranch, Language: item.Language, URL: item.HTMLURL, UpdatedAt: item.PushedAt})
			if len(result) == limit {
				break
			}
		}
		return result, nil
	}
	var payload []struct {
		PathWithNamespace string `json:"path_with_namespace"`
		Description       string `json:"description"`
		Visibility        string `json:"visibility"`
		Archived          bool   `json:"archived"`
		DefaultBranch     string `json:"default_branch"`
		WebURL            string `json:"web_url"`
		LastActivityAt    string `json:"last_activity_at"`
	}
	params := url.Values{"membership": {"true"}, "order_by": {"last_activity_at"}, "per_page": {strconv.Itoa(limit)}}
	if query != "" {
		params.Set("search", query)
		params.Set("search_namespaces", "true")
	}
	if _, err := c.get(ctx, []string{"projects"}, params, "", &payload); err != nil {
		return nil, err
	}
	result := make([]Repository, 0, len(payload))
	for _, item := range payload {
		result = append(result, Repository{Name: item.PathWithNamespace, Description: truncate(item.Description, 200), Private: item.Visibility != "public", Archived: item.Archived, DefaultBranch: item.DefaultBranch, URL: item.WebURL, UpdatedAt: item.LastActivityAt})
	}
	return result, nil
}

func containsAll(haystack string, words []string) bool {
	for _, word := range words {
		if !strings.Contains(haystack, word) {
			return false
		}
	}
	return true
}

func normalizeKind(kind string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(kind)) {
	case "", "any", "all":
		return "any", nil
	case "issue", "issues":
		return "issue", nil
	case "pull_request", "pull_requests", "pr", "prs", "merge_request", "merge_requests", "mr":
		return "pull_request", nil
	default:
		return "", fmt.Errorf("kind must be issue, pull_request or any")
	}
}

func normalizeState(state string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(state)) {
	case "", "open", "opened":
		return "open", nil
	case "closed":
		return "closed", nil
	case "merged":
		return "merged", nil
	case "all", "any":
		return "all", nil
	default:
		return "", fmt.Errorf("state must be open, closed, merged or all")
	}
}

func cleanLabels(labels []string) []string {
	result := make([]string, 0, len(labels))
	for _, label := range labels {
		label = strings.TrimSpace(label)
		if label != "" && len(label) <= 100 && !strings.ContainsAny(label, "\"\r\n,") {
			result = append(result, label)
		}
		if len(result) == 10 {
			break
		}
	}
	return result
}

// SearchIssues finds issues and pull/merge requests, newest activity first.
// Without a repository it searches what involves the account (GitHub,
// gitlab.com) or everything visible on a self-hosted GitLab.
func (c *Client) SearchIssues(ctx context.Context, query IssueQuery) ([]IssueSummary, error) {
	kind, err := normalizeKind(query.Kind)
	if err != nil {
		return nil, err
	}
	state, err := normalizeState(query.State)
	if err != nil {
		return nil, err
	}
	if state == "merged" {
		kind = "pull_request"
	}
	query.Kind, query.State = kind, state
	query.Limit = clampLimit(query.Limit, 20, 50)
	query.Query = strings.TrimSpace(query.Query)
	if len(query.Query) > 256 {
		return nil, fmt.Errorf("the search text is too long")
	}
	query.Labels = cleanLabels(query.Labels)
	if query.Author != "" && !validUserName(query.Author) {
		return nil, fmt.Errorf("the author must be a user name")
	}
	if c.conn.Provider == GitHub {
		return c.searchGitHubIssues(ctx, query)
	}
	return c.searchGitLabIssues(ctx, query)
}

func validUserName(name string) bool {
	if len(name) == 0 || len(name) > 100 {
		return false
	}
	for _, r := range name {
		if !(r == '-' || r == '_' || r == '.' || r >= '0' && r <= '9' || r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z') {
			return false
		}
	}
	return true
}

type githubIssue struct {
	ID            int64  `json:"id"`
	Number        int    `json:"number"`
	Title         string `json:"title"`
	State         string `json:"state"`
	Body          string `json:"body"`
	HTMLURL       string `json:"html_url"`
	RepositoryURL string `json:"repository_url"`
	Comments      int    `json:"comments"`
	CreatedAt     string `json:"created_at"`
	UpdatedAt     string `json:"updated_at"`
	ClosedAt      string `json:"closed_at"`
	Draft         bool   `json:"draft"`
	User          struct {
		Login string `json:"login"`
	} `json:"user"`
	Labels []struct {
		Name string `json:"name"`
	} `json:"labels"`
	Assignees []struct {
		Login string `json:"login"`
	} `json:"assignees"`
	Milestone *struct {
		Title string `json:"title"`
	} `json:"milestone"`
	PullRequest *struct {
		MergedAt string `json:"merged_at"`
	} `json:"pull_request"`
	SubIssuesSummary *struct {
		Total int `json:"total"`
	} `json:"sub_issues_summary"`
	DependenciesSummary *struct {
		BlockedBy int `json:"total_blocked_by"`
		Blocking  int `json:"total_blocking"`
	} `json:"issue_dependencies_summary"`
}

func (issue githubIssue) summary(fallbackRepository string) IssueSummary {
	repository := fallbackRepository
	if index := strings.Index(issue.RepositoryURL, "/repos/"); index >= 0 {
		repository = issue.RepositoryURL[index+len("/repos/"):]
	}
	kind, state := "issue", issue.State
	if issue.PullRequest != nil {
		kind = "pull_request"
		if issue.PullRequest.MergedAt != "" {
			state = "merged"
		}
	}
	labels := make([]string, 0, len(issue.Labels))
	for _, label := range issue.Labels {
		labels = append(labels, label.Name)
	}
	return IssueSummary{Repository: repository, Number: issue.Number, Kind: kind, Title: issue.Title, State: state, Author: issue.User.Login, Labels: labels, Comments: issue.Comments, UpdatedAt: issue.UpdatedAt, URL: issue.HTMLURL}
}

func (c *Client) searchGitHubIssues(ctx context.Context, query IssueQuery) ([]IssueSummary, error) {
	terms := make([]string, 0, 8)
	if query.Query != "" {
		terms = append(terms, query.Query)
	}
	repositories := query.repositories()
	if len(repositories) > 0 {
		// Several repo: qualifiers are combined with OR.
		for _, repository := range repositories {
			terms = append(terms, "repo:"+repository)
		}
	} else {
		terms = append(terms, "involves:@me")
	}
	switch query.Kind {
	case "issue":
		terms = append(terms, "is:issue")
	case "pull_request":
		terms = append(terms, "is:pr")
	}
	switch query.State {
	case "open":
		terms = append(terms, "is:open")
	case "closed":
		terms = append(terms, "is:closed")
	case "merged":
		terms = append(terms, "is:merged")
	}
	if query.Author != "" {
		terms = append(terms, "author:"+query.Author)
	}
	for _, label := range query.Labels {
		terms = append(terms, `label:"`+label+`"`)
	}
	var payload struct {
		Items []githubIssue `json:"items"`
	}
	params := url.Values{"q": {strings.Join(terms, " ")}, "sort": {"updated"}, "order": {"desc"}, "per_page": {strconv.Itoa(query.Limit)}}
	if _, err := c.get(ctx, []string{"search", "issues"}, params, "", &payload); err != nil {
		return nil, err
	}
	result := make([]IssueSummary, 0, len(payload.Items))
	for _, item := range payload.Items {
		result = append(result, item.summary(query.Repository))
	}
	return result, nil
}

func (query IssueQuery) repositories() []string {
	if len(query.Repositories) > 0 {
		return query.Repositories
	}
	if query.Repository != "" {
		return []string{query.Repository}
	}
	return nil
}

type gitlabUser struct {
	ID       int64  `json:"id"`
	Username string `json:"username"`
}

type gitlabIssue struct {
	IID            int          `json:"iid"`
	Title          string       `json:"title"`
	Description    string       `json:"description"`
	State          string       `json:"state"`
	WebURL         string       `json:"web_url"`
	Author         gitlabUser   `json:"author"`
	Assignees      []gitlabUser `json:"assignees"`
	Reviewers      []gitlabUser `json:"reviewers"`
	DueDate        string       `json:"due_date"`
	Labels         []string     `json:"labels"`
	UserNotesCount int          `json:"user_notes_count"`
	CreatedAt      string       `json:"created_at"`
	UpdatedAt      string       `json:"updated_at"`
	ClosedAt       string       `json:"closed_at"`
	MergedAt       string       `json:"merged_at"`
	Draft          bool         `json:"draft"`
	WorkInProgress bool         `json:"work_in_progress"`
	SourceBranch   string       `json:"source_branch"`
	TargetBranch   string       `json:"target_branch"`
	Milestone      *struct {
		Title string `json:"title"`
	} `json:"milestone"`
	References struct {
		Full string `json:"full"`
	} `json:"references"`
}

func (issue gitlabIssue) summary(kind, fallbackRepository string) IssueSummary {
	repository := fallbackRepository
	if full := issue.References.Full; full != "" {
		if index := strings.LastIndexAny(full, "#!"); index > 0 {
			repository = full[:index]
		}
	}
	state := issue.State
	if state == "opened" {
		state = "open"
	}
	return IssueSummary{Repository: repository, Number: issue.IID, Kind: kind, Title: issue.Title, State: state, Author: issue.Author.Username, Labels: issue.Labels, Comments: issue.UserNotesCount, UpdatedAt: issue.UpdatedAt, URL: issue.WebURL}
}

func (c *Client) searchGitLabIssues(ctx context.Context, query IssueQuery) ([]IssueSummary, error) {
	params := url.Values{"order_by": {"updated_at"}, "sort": {"desc"}, "per_page": {strconv.Itoa(query.Limit)}}
	if query.Query != "" {
		params.Set("search", query.Query)
	}
	if query.Author != "" {
		params.Set("author_username", query.Author)
	}
	if len(query.Labels) > 0 {
		params.Set("labels", strings.Join(query.Labels, ","))
	}
	repositories := query.repositories()
	if len(repositories) > 1 {
		merged := make([]IssueSummary, 0, query.Limit)
		for _, repository := range repositories {
			single := query
			single.Repository, single.Repositories = repository, nil
			items, err := c.searchGitLabIssues(ctx, single)
			if err != nil {
				return nil, fmt.Errorf("%s: %w", repository, err)
			}
			merged = append(merged, items...)
		}
		sortByUpdated(merged)
		if len(merged) > query.Limit {
			merged = merged[:query.Limit]
		}
		return merged, nil
	}
	if len(repositories) == 1 {
		query.Repository = repositories[0]
	}
	scopes := []string{""}
	if query.Repository == "" {
		// On gitlab.com "all" means every public project; stay with what
		// involves the account there. A self-hosted instance is the company's
		// own, so searching everything visible is what people expect.
		if c.isGitLabCom() {
			scopes = []string{"created_by_me", "assigned_to_me"}
		} else {
			scopes = []string{"all"}
		}
	}
	type source struct {
		kind     string
		resource string
		state    string
	}
	var sources []source
	if query.Kind != "pull_request" {
		state := map[string]string{"open": "opened", "closed": "closed", "all": "all"}[query.State]
		sources = append(sources, source{"issue", "issues", state})
	}
	if query.Kind != "issue" {
		state := map[string]string{"open": "opened", "closed": "closed", "merged": "merged", "all": "all"}[query.State]
		sources = append(sources, source{"pull_request", "merge_requests", state})
	}
	seen := map[string]bool{}
	result := make([]IssueSummary, 0, query.Limit)
	for _, src := range sources {
		for _, scope := range scopes {
			current := url.Values{}
			for key, values := range params {
				current[key] = values
			}
			if src.state != "" && src.state != "all" {
				current.Set("state", src.state)
			}
			var segments []string
			if query.Repository != "" {
				segments = append(c.repoSegments(query.Repository), src.resource)
			} else {
				segments = []string{src.resource}
				current.Set("scope", scope)
			}
			var payload []gitlabIssue
			if _, err := c.get(ctx, segments, current, "", &payload); err != nil {
				return nil, err
			}
			for _, item := range payload {
				summary := item.summary(src.kind, query.Repository)
				key := summary.Kind + summary.URL
				if seen[key] {
					continue
				}
				seen[key] = true
				result = append(result, summary)
			}
		}
	}
	sortByUpdated(result)
	if len(result) > query.Limit {
		result = result[:query.Limit]
	}
	return result, nil
}

func sortByUpdated(items []IssueSummary) {
	// Insertion sort keeps this dependency-free; lists are at most ~200 items.
	for i := 1; i < len(items); i++ {
		for j := i; j > 0 && items[j].UpdatedAt > items[j-1].UpdatedAt; j-- {
			items[j], items[j-1] = items[j-1], items[j]
		}
	}
}

// GetIssue reads one issue or pull/merge request with its discussion. On
// GitLab issues and merge requests are numbered separately, so kind decides
// which one is meant (issue by default); GitHub detects it itself.
func (c *Client) GetIssue(ctx context.Context, repository string, number int, kind string, includeDiff bool) (IssueDetail, error) {
	if number <= 0 {
		return IssueDetail{}, fmt.Errorf("a positive issue or pull request number is required")
	}
	normalized, err := normalizeKind(kind)
	if err != nil {
		return IssueDetail{}, err
	}
	if c.conn.Provider == GitHub {
		return c.getGitHubIssue(ctx, repository, number, includeDiff)
	}
	if normalized == "pull_request" {
		return c.getGitLabMergeRequest(ctx, repository, number, includeDiff)
	}
	return c.getGitLabIssue(ctx, repository, number)
}

func (c *Client) getGitHubIssue(ctx context.Context, repository string, number int, includeDiff bool) (IssueDetail, error) {
	base := c.repoSegments(repository)
	var issue githubIssue
	if _, err := c.get(ctx, append(append([]string{}, base...), "issues", strconv.Itoa(number)), nil, "", &issue); err != nil {
		return IssueDetail{}, err
	}
	detail := IssueDetail{IssueSummary: issue.summary(repository), Body: truncate(issue.Body, maxBodyChars), CreatedAt: issue.CreatedAt, ClosedAt: issue.ClosedAt}
	for _, assignee := range issue.Assignees {
		detail.Assignees = append(detail.Assignees, assignee.Login)
	}
	if issue.Milestone != nil {
		detail.Milestone = issue.Milestone.Title
	}
	detail.Relations = c.githubIssueRelations(ctx, repository, issue)
	if issue.Comments > 0 {
		var comments []struct {
			User struct {
				Login string `json:"login"`
			} `json:"user"`
			Body      string `json:"body"`
			CreatedAt string `json:"created_at"`
		}
		// The first 100 comments; long threads keep their latest part.
		if _, err := c.get(ctx, append(append([]string{}, base...), "issues", strconv.Itoa(number), "comments"), url.Values{"per_page": {"100"}}, "", &comments); err != nil {
			return IssueDetail{}, err
		}
		for _, comment := range comments {
			detail.Comments = append(detail.Comments, Comment{Author: comment.User.Login, CreatedAt: comment.CreatedAt, Body: truncate(comment.Body, maxCommentChars)})
		}
		detail.Comments, detail.CommentsOmitted = keepLatestComments(detail.Comments)
	}
	if issue.PullRequest == nil {
		return detail, nil
	}
	var pull struct {
		Draft    bool   `json:"draft"`
		MergedAt string `json:"merged_at"`
		Head     struct {
			Ref string `json:"ref"`
		} `json:"head"`
		Base struct {
			Ref string `json:"ref"`
		} `json:"base"`
		Additions    int `json:"additions"`
		Deletions    int `json:"deletions"`
		ChangedFiles int `json:"changed_files"`
	}
	pullSegments := append(append([]string{}, base...), "pulls", strconv.Itoa(number))
	if _, err := c.get(ctx, pullSegments, nil, "", &pull); err != nil {
		return IssueDetail{}, err
	}
	detail.Draft, detail.MergedAt = pull.Draft, pull.MergedAt
	detail.SourceBranch, detail.TargetBranch = pull.Head.Ref, pull.Base.Ref
	detail.Additions, detail.Deletions = pull.Additions, pull.Deletions
	var files []struct {
		Filename  string `json:"filename"`
		Status    string `json:"status"`
		Additions int    `json:"additions"`
		Deletions int    `json:"deletions"`
		Patch     string `json:"patch"`
	}
	if _, err := c.get(ctx, append(append([]string{}, pullSegments...), "files"), url.Values{"per_page": {strconv.Itoa(maxFiles)}}, "", &files); err != nil {
		return IssueDetail{}, err
	}
	changed := make([]ChangedFile, 0, len(files))
	for _, file := range files {
		changed = append(changed, ChangedFile{Path: file.Filename, Status: file.Status, Additions: file.Additions, Deletions: file.Deletions, Patch: file.Patch})
	}
	detail.Files = limitPatches(changed, includeDiff)
	if pull.ChangedFiles > len(files) {
		detail.FilesOmitted = pull.ChangedFiles - len(files)
	}
	var reviews []struct {
		User struct {
			Login string `json:"login"`
		} `json:"user"`
		State       string `json:"state"`
		Body        string `json:"body"`
		SubmittedAt string `json:"submitted_at"`
	}
	if _, err := c.get(ctx, append(append([]string{}, pullSegments...), "reviews"), url.Values{"per_page": {"50"}}, "", &reviews); err == nil {
		for _, review := range reviews {
			detail.Reviews = append(detail.Reviews, Review{Author: review.User.Login, State: strings.ToLower(review.State), SubmittedAt: review.SubmittedAt, Body: truncate(review.Body, maxCommentChars)})
		}
	}
	return detail, nil
}

func keepLatestComments(comments []Comment) ([]Comment, int) {
	if len(comments) <= maxComments {
		return comments, 0
	}
	return comments[len(comments)-maxComments:], len(comments) - maxComments
}

// limitPatches keeps per-file patches only when asked for, within a budget.
func limitPatches(files []ChangedFile, includeDiff bool) []ChangedFile {
	budget := maxTotalPatchChars
	for index := range files {
		if !includeDiff || budget <= 0 {
			files[index].Patch = ""
			continue
		}
		patch := truncate(files[index].Patch, maxPatchChars)
		if len(patch) > budget {
			patch = truncate(patch, budget)
		}
		budget -= len(patch)
		files[index].Patch = patch
	}
	return files
}

type gitlabNote struct {
	Author    gitlabUser `json:"author"`
	Body      string     `json:"body"`
	CreatedAt string     `json:"created_at"`
	System    bool       `json:"system"`
}

func (c *Client) gitlabNotes(ctx context.Context, segments []string) ([]Comment, int, error) {
	var notes []gitlabNote
	if _, err := c.get(ctx, append(segments, "notes"), url.Values{"sort": {"asc"}, "order_by": {"created_at"}, "per_page": {"100"}}, "", &notes); err != nil {
		return nil, 0, err
	}
	comments := make([]Comment, 0, len(notes))
	for _, note := range notes {
		if note.System {
			continue
		}
		comments = append(comments, Comment{Author: note.Author.Username, CreatedAt: note.CreatedAt, Body: truncate(note.Body, maxCommentChars)})
	}
	kept, omitted := keepLatestComments(comments)
	return kept, omitted, nil
}

func (issue gitlabIssue) detail(kind, repository string) IssueDetail {
	detail := IssueDetail{IssueSummary: issue.summary(kind, repository), Body: truncate(issue.Description, maxBodyChars), CreatedAt: issue.CreatedAt, ClosedAt: issue.ClosedAt}
	for _, assignee := range issue.Assignees {
		detail.Assignees = append(detail.Assignees, assignee.Username)
	}
	for _, reviewer := range issue.Reviewers {
		detail.Reviewers = append(detail.Reviewers, reviewer.Username)
	}
	if issue.Milestone != nil {
		detail.Milestone = issue.Milestone.Title
	}
	detail.DueDate = issue.DueDate
	return detail
}

func (c *Client) getGitLabIssue(ctx context.Context, repository string, number int) (IssueDetail, error) {
	segments := append(c.repoSegments(repository), "issues", strconv.Itoa(number))
	var issue gitlabIssue
	if _, err := c.get(ctx, segments, nil, "", &issue); err != nil {
		return IssueDetail{}, err
	}
	detail := issue.detail("issue", repository)
	detail.Relations = c.gitlabIssueLinks(ctx, repository, number)
	comments, omitted, err := c.gitlabNotes(ctx, segments)
	if err != nil {
		return IssueDetail{}, err
	}
	detail.Comments, detail.CommentsOmitted = comments, omitted
	return detail, nil
}

type gitlabDiff struct {
	OldPath     string `json:"old_path"`
	NewPath     string `json:"new_path"`
	NewFile     bool   `json:"new_file"`
	DeletedFile bool   `json:"deleted_file"`
	RenamedFile bool   `json:"renamed_file"`
	Diff        string `json:"diff"`
}

func (diff gitlabDiff) changedFile() ChangedFile {
	status := "modified"
	switch {
	case diff.NewFile:
		status = "added"
	case diff.DeletedFile:
		status = "removed"
	case diff.RenamedFile:
		status = "renamed"
	}
	additions, deletions := countDiffLines(diff.Diff)
	return ChangedFile{Path: diff.NewPath, Status: status, Additions: additions, Deletions: deletions, Patch: diff.Diff}
}

func countDiffLines(diff string) (int, int) {
	additions, deletions := 0, 0
	for _, line := range strings.Split(diff, "\n") {
		switch {
		case strings.HasPrefix(line, "+++"), strings.HasPrefix(line, "---"):
		case strings.HasPrefix(line, "+"):
			additions++
		case strings.HasPrefix(line, "-"):
			deletions++
		}
	}
	return additions, deletions
}

func (c *Client) getGitLabMergeRequest(ctx context.Context, repository string, number int, includeDiff bool) (IssueDetail, error) {
	segments := append(c.repoSegments(repository), "merge_requests", strconv.Itoa(number))
	var request gitlabIssue
	if _, err := c.get(ctx, segments, nil, "", &request); err != nil {
		return IssueDetail{}, err
	}
	detail := request.detail("pull_request", repository)
	if request.State == "merged" {
		detail.State = "merged"
	}
	detail.Draft = request.Draft || request.WorkInProgress
	detail.MergedAt = request.MergedAt
	detail.SourceBranch, detail.TargetBranch = request.SourceBranch, request.TargetBranch
	var diffs []gitlabDiff
	if _, err := c.get(ctx, append(append([]string{}, segments...), "diffs"), url.Values{"per_page": {strconv.Itoa(maxFiles)}}, "", &diffs); err != nil {
		if !errors.Is(err, ErrNotFound) {
			return IssueDetail{}, err
		}
		// GitLab before 15.7 only offers the deprecated /changes endpoint.
		var changes struct {
			Changes []gitlabDiff `json:"changes"`
		}
		if _, err := c.get(ctx, append(append([]string{}, segments...), "changes"), nil, "", &changes); err != nil {
			return IssueDetail{}, err
		}
		diffs = changes.Changes
	}
	files := make([]ChangedFile, 0, len(diffs))
	for _, diff := range diffs {
		file := diff.changedFile()
		detail.Additions += file.Additions
		detail.Deletions += file.Deletions
		files = append(files, file)
	}
	if len(files) > maxFiles {
		detail.FilesOmitted = len(files) - maxFiles
		files = files[:maxFiles]
	}
	detail.Files = limitPatches(files, includeDiff)
	comments, omitted, err := c.gitlabNotes(ctx, segments)
	if err != nil {
		return IssueDetail{}, err
	}
	detail.Comments, detail.CommentsOmitted = comments, omitted
	return detail, nil
}

// ListCommits lists commits, newest first.
func (c *Client) ListCommits(ctx context.Context, query CommitQuery) ([]CommitSummary, error) {
	limit := clampLimit(query.Limit, 20, 100)
	ref, err := validateRef(query.Ref)
	if err != nil {
		return nil, err
	}
	path, err := validatePath(query.Path)
	if err != nil {
		return nil, err
	}
	since, err := validateDate(query.Since)
	if err != nil {
		return nil, err
	}
	until, err := validateDate(query.Until)
	if err != nil {
		return nil, err
	}
	author := strings.TrimSpace(query.Author)
	if len(author) > 100 || strings.ContainsAny(author, "\r\n\x00") {
		return nil, fmt.Errorf("the author is invalid")
	}
	params := url.Values{"per_page": {strconv.Itoa(limit)}}
	if path != "" {
		params.Set("path", path)
	}
	if since != "" {
		params.Set("since", since)
	}
	if until != "" {
		params.Set("until", until)
	}
	if author != "" {
		params.Set("author", author)
	}
	if c.conn.Provider == GitHub {
		if ref != "" {
			params.Set("sha", ref)
		}
		var payload []struct {
			SHA     string `json:"sha"`
			HTMLURL string `json:"html_url"`
			Commit  struct {
				Message string `json:"message"`
				Author  struct {
					Name string `json:"name"`
					Date string `json:"date"`
				} `json:"author"`
			} `json:"commit"`
		}
		if _, err := c.get(ctx, append(c.repoSegments(query.Repository), "commits"), params, "", &payload); err != nil {
			return nil, err
		}
		result := make([]CommitSummary, 0, len(payload))
		for _, item := range payload {
			result = append(result, CommitSummary{SHA: shortSHA(item.SHA), Title: truncate(firstLine(item.Commit.Message), 200), Author: item.Commit.Author.Name, Date: item.Commit.Author.Date, URL: item.HTMLURL})
		}
		return result, nil
	}
	if ref != "" {
		params.Set("ref_name", ref)
	}
	var payload []struct {
		ID         string `json:"id"`
		Title      string `json:"title"`
		AuthorName string `json:"author_name"`
		CreatedAt  string `json:"created_at"`
		WebURL     string `json:"web_url"`
	}
	if _, err := c.get(ctx, append(c.repoSegments(query.Repository), "repository", "commits"), params, "", &payload); err != nil {
		return nil, err
	}
	result := make([]CommitSummary, 0, len(payload))
	for _, item := range payload {
		result = append(result, CommitSummary{SHA: shortSHA(item.ID), Title: truncate(item.Title, 200), Author: item.AuthorName, Date: item.CreatedAt, URL: item.WebURL})
	}
	return result, nil
}

// GetCommit reads one commit with its changed files.
func (c *Client) GetCommit(ctx context.Context, repository, sha string, includeDiff bool) (CommitDetail, error) {
	sha, err := validateSHA(sha)
	if err != nil {
		return CommitDetail{}, err
	}
	if c.conn.Provider == GitHub {
		var payload struct {
			SHA     string `json:"sha"`
			HTMLURL string `json:"html_url"`
			Commit  struct {
				Message string `json:"message"`
				Author  struct {
					Name string `json:"name"`
					Date string `json:"date"`
				} `json:"author"`
			} `json:"commit"`
			Parents []struct {
				SHA string `json:"sha"`
			} `json:"parents"`
			Stats struct {
				Additions int `json:"additions"`
				Deletions int `json:"deletions"`
			} `json:"stats"`
			Files []struct {
				Filename  string `json:"filename"`
				Status    string `json:"status"`
				Additions int    `json:"additions"`
				Deletions int    `json:"deletions"`
				Patch     string `json:"patch"`
			} `json:"files"`
		}
		if _, err := c.get(ctx, append(c.repoSegments(repository), "commits", sha), nil, "", &payload); err != nil {
			return CommitDetail{}, err
		}
		detail := CommitDetail{SHA: payload.SHA, Message: truncate(payload.Commit.Message, maxBodyChars), Author: payload.Commit.Author.Name, Date: payload.Commit.Author.Date, Additions: payload.Stats.Additions, Deletions: payload.Stats.Deletions, URL: payload.HTMLURL}
		for _, parent := range payload.Parents {
			detail.Parents = append(detail.Parents, shortSHA(parent.SHA))
		}
		files := make([]ChangedFile, 0, len(payload.Files))
		for _, file := range payload.Files {
			files = append(files, ChangedFile{Path: file.Filename, Status: file.Status, Additions: file.Additions, Deletions: file.Deletions, Patch: file.Patch})
		}
		if len(files) > maxFiles {
			detail.FilesOmitted = len(files) - maxFiles
			files = files[:maxFiles]
		}
		detail.Files = limitPatches(files, includeDiff)
		return detail, nil
	}
	segments := append(c.repoSegments(repository), "repository", "commits", sha)
	var payload struct {
		ID         string   `json:"id"`
		Message    string   `json:"message"`
		AuthorName string   `json:"author_name"`
		CreatedAt  string   `json:"created_at"`
		ParentIDs  []string `json:"parent_ids"`
		WebURL     string   `json:"web_url"`
		Stats      struct {
			Additions int `json:"additions"`
			Deletions int `json:"deletions"`
		} `json:"stats"`
	}
	if _, err := c.get(ctx, segments, nil, "", &payload); err != nil {
		return CommitDetail{}, err
	}
	detail := CommitDetail{SHA: payload.ID, Message: truncate(payload.Message, maxBodyChars), Author: payload.AuthorName, Date: payload.CreatedAt, Additions: payload.Stats.Additions, Deletions: payload.Stats.Deletions, URL: payload.WebURL}
	for _, parent := range payload.ParentIDs {
		detail.Parents = append(detail.Parents, shortSHA(parent))
	}
	var diffs []gitlabDiff
	if _, err := c.get(ctx, append(append([]string{}, segments...), "diff"), url.Values{"per_page": {strconv.Itoa(maxFiles)}}, "", &diffs); err != nil {
		return CommitDetail{}, err
	}
	files := make([]ChangedFile, 0, len(diffs))
	for _, diff := range diffs {
		files = append(files, diff.changedFile())
	}
	detail.Files = limitPatches(files, includeDiff)
	return detail, nil
}

// ReadPath returns a file's text or a directory listing. An empty path lists
// the repository root.
func (c *Client) ReadPath(ctx context.Context, repository, path, ref string) (PathResult, error) {
	path, err := validatePath(path)
	if err != nil {
		return PathResult{}, err
	}
	ref, err = validateRef(ref)
	if err != nil {
		return PathResult{}, err
	}
	if c.conn.Provider == GitHub {
		return c.readGitHubPath(ctx, repository, path, ref)
	}
	return c.readGitLabPath(ctx, repository, path, ref)
}

func (c *Client) readGitHubPath(ctx context.Context, repository, path, ref string) (PathResult, error) {
	segments := append(c.repoSegments(repository), "contents")
	if path != "" {
		segments = append(segments, strings.Split(path, "/")...)
	}
	params := url.Values{}
	if ref != "" {
		params.Set("ref", ref)
	}
	var raw json.RawMessage
	if _, err := c.get(ctx, segments, params, "", &raw); err != nil {
		return PathResult{}, err
	}
	result := PathResult{Repository: repository, Path: path, Ref: ref}
	type entry struct {
		Name     string `json:"name"`
		Path     string `json:"path"`
		Type     string `json:"type"`
		Size     int64  `json:"size"`
		Encoding string `json:"encoding"`
		Content  string `json:"content"`
		HTMLURL  string `json:"html_url"`
	}
	var entries []entry
	if json.Unmarshal(raw, &entries) == nil {
		result.Type = "directory"
		for index, item := range entries {
			if index == maxDirectoryEntries {
				result.Truncated = true
				break
			}
			kind := item.Type
			if kind == "dir" {
				kind = "directory"
			}
			result.Entries = append(result.Entries, DirectoryEntry{Name: item.Name, Path: item.Path, Type: kind, Size: item.Size})
		}
		return result, nil
	}
	var file entry
	if err := json.Unmarshal(raw, &file); err != nil {
		return PathResult{}, fmt.Errorf("GitHub sent an unreadable response")
	}
	result.Type, result.Size, result.URL = "file", file.Size, file.HTMLURL
	if file.Type != "file" {
		result.Type = file.Type
		return result, nil
	}
	if file.Size > maxFileBytes || file.Encoding != "base64" {
		return PathResult{}, fmt.Errorf("the file is larger than 1 MB and cannot be read here; open %s", file.HTMLURL)
	}
	return decodeFileContent(result, file.Content)
}

func decodeFileContent(result PathResult, encoded string) (PathResult, error) {
	content, err := decodeBase64(encoded)
	if err != nil {
		return PathResult{}, fmt.Errorf("the file content could not be decoded")
	}
	if !utf8.Valid(content) || strings.IndexByte(string(content), 0) >= 0 {
		result.Binary = true
		return result, nil
	}
	text := string(content)
	if utf8.RuneCountInString(text) > maxFileContentChars {
		text = string([]rune(text)[:maxFileContentChars])
		result.Truncated = true
	}
	result.Content = text
	return result, nil
}

func (c *Client) gitlabDefaultBranch(ctx context.Context, repository string) (string, error) {
	var project struct {
		DefaultBranch string `json:"default_branch"`
	}
	if _, err := c.get(ctx, c.repoSegments(repository), nil, "", &project); err != nil {
		return "", err
	}
	if project.DefaultBranch == "" {
		return "", fmt.Errorf("the project has no default branch (is it empty?)")
	}
	return project.DefaultBranch, nil
}

func (c *Client) readGitLabPath(ctx context.Context, repository, path, ref string) (PathResult, error) {
	if ref == "" {
		branch, err := c.gitlabDefaultBranch(ctx, repository)
		if err != nil {
			return PathResult{}, err
		}
		ref = branch
	}
	result := PathResult{Repository: repository, Path: path, Ref: ref}
	if path != "" {
		var file struct {
			Size     int64  `json:"size"`
			Encoding string `json:"encoding"`
			Content  string `json:"content"`
		}
		_, err := c.get(ctx, append(c.repoSegments(repository), "repository", "files", path), url.Values{"ref": {ref}}, "", &file)
		if err == nil {
			result.Type, result.Size = "file", file.Size
			result.URL = strings.TrimRight(c.conn.BaseURL, "/") + "/" + repository + "/-/blob/" + ref + "/" + path
			if file.Size > maxFileBytes || file.Encoding != "base64" {
				return PathResult{}, fmt.Errorf("the file is larger than 1 MB and cannot be read here; open %s", result.URL)
			}
			return decodeFileContent(result, file.Content)
		}
		if !errors.Is(err, ErrNotFound) {
			return PathResult{}, err
		}
	}
	params := url.Values{"ref": {ref}, "per_page": {"100"}}
	if path != "" {
		params.Set("path", path)
	}
	var entries []struct {
		Name string `json:"name"`
		Path string `json:"path"`
		Type string `json:"type"`
	}
	headers, err := c.get(ctx, append(c.repoSegments(repository), "repository", "tree"), params, "", &entries)
	if err != nil {
		return PathResult{}, err
	}
	if len(entries) == 0 && path != "" {
		return PathResult{}, ErrNotFound
	}
	result.Type = "directory"
	for _, item := range entries {
		kind := item.Type
		switch kind {
		case "tree":
			kind = "directory"
		case "blob":
			kind = "file"
		}
		result.Entries = append(result.Entries, DirectoryEntry{Name: item.Name, Path: item.Path, Type: kind})
	}
	if headers.Get("X-Next-Page") != "" {
		result.Truncated = true
	}
	return result, nil
}

// SearchCode finds code. Without a repository GitHub searches the account's
// own repositories; GitLab needs its advanced search for that.
func (c *Client) SearchCode(ctx context.Context, repositories []string, query string, limit int) ([]CodeHit, error) {
	query = strings.TrimSpace(query)
	if query == "" || len(query) > 256 {
		return nil, fmt.Errorf("a search text between 1 and 256 characters is required")
	}
	limit = clampLimit(limit, 10, 30)
	if c.conn.Provider == GitHub {
		scope := ""
		for _, repository := range repositories {
			scope += " repo:" + repository
		}
		if len(repositories) == 0 {
			if c.conn.Login == "" {
				return nil, fmt.Errorf("name a repository for code search")
			}
			scope = " user:" + c.conn.Login
		}
		var payload struct {
			Items []struct {
				Path       string `json:"path"`
				HTMLURL    string `json:"html_url"`
				Repository struct {
					FullName string `json:"full_name"`
				} `json:"repository"`
				TextMatches []struct {
					Fragment string `json:"fragment"`
				} `json:"text_matches"`
			} `json:"items"`
		}
		params := url.Values{"q": {query + scope}, "per_page": {strconv.Itoa(limit)}}
		if _, err := c.get(ctx, []string{"search", "code"}, params, "application/vnd.github.text-match+json", &payload); err != nil {
			return nil, err
		}
		hits := make([]CodeHit, 0, len(payload.Items))
		for _, item := range payload.Items {
			hit := CodeHit{Repository: item.Repository.FullName, Path: item.Path, URL: item.HTMLURL}
			for _, match := range item.TextMatches {
				hit.Fragments = append(hit.Fragments, truncate(match.Fragment, maxCodeFragmentChars))
			}
			hits = append(hits, hit)
		}
		return hits, nil
	}
	if len(repositories) > 1 {
		merged := make([]CodeHit, 0, limit)
		for _, repository := range repositories {
			hits, err := c.searchGitLabCode(ctx, repository, query, limit)
			if err != nil {
				return nil, fmt.Errorf("%s: %w", repository, err)
			}
			merged = append(merged, hits...)
		}
		if len(merged) > limit {
			merged = merged[:limit]
		}
		return merged, nil
	}
	repository := ""
	if len(repositories) == 1 {
		repository = repositories[0]
	}
	return c.searchGitLabCode(ctx, repository, query, limit)
}

func (c *Client) searchGitLabCode(ctx context.Context, repository, query string, limit int) ([]CodeHit, error) {
	segments := []string{"search"}
	if repository != "" {
		segments = append(c.repoSegments(repository), "search")
	}
	var payload []struct {
		Path      string `json:"path"`
		Filename  string `json:"filename"`
		Ref       string `json:"ref"`
		Data      string `json:"data"`
		ProjectID int    `json:"project_id"`
		Startline int    `json:"startline"`
	}
	params := url.Values{"scope": {"blobs"}, "search": {query}, "per_page": {strconv.Itoa(limit)}}
	if _, err := c.get(ctx, segments, params, "", &payload); err != nil {
		if repository == "" {
			return nil, fmt.Errorf("code search across all projects needs GitLab advanced search; name a project instead (%v)", err)
		}
		return nil, err
	}
	hits := make([]CodeHit, 0, len(payload))
	for _, item := range payload {
		path := item.Path
		if path == "" {
			path = item.Filename
		}
		hit := CodeHit{Repository: repository, Path: path, Fragments: []string{truncate(item.Data, maxCodeFragmentChars)}}
		if repository != "" && item.Ref != "" {
			hit.URL = strings.TrimRight(c.conn.BaseURL, "/") + "/" + repository + "/-/blob/" + item.Ref + "/" + path
			if item.Startline > 0 {
				hit.URL += "#L" + strconv.Itoa(item.Startline)
			}
		}
		if hit.Repository == "" {
			hit.Repository = "project " + strconv.Itoa(item.ProjectID)
		}
		hits = append(hits, hit)
	}
	return hits, nil
}

// decodeBase64 decodes API file content, which GitHub wraps across lines.
func decodeBase64(encoded string) ([]byte, error) {
	cleaned := strings.Map(func(r rune) rune {
		if r == '\n' || r == '\r' || r == ' ' {
			return -1
		}
		return r
	}, encoded)
	return base64.StdEncoding.DecodeString(cleaned)
}
