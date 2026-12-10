// Package mattermost talks to a Mattermost server's REST API (v4) on behalf of
// one connected account. It powers the mattermost_* chat tools: listing the
// channels the account belongs to and, after the person approved it, posting
// a message to a channel, a direct message or a thread.
package mattermost

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strings"
	"time"
)

const (
	maxResponseBytes = 4 * 1024 * 1024
	// MaxMessageRunes is Mattermost's limit for one post.
	MaxMessageRunes = 16383
)

// ErrNotFound is returned when the server answers 404, which Mattermost also
// uses for channels and posts the account cannot see.
var ErrNotFound = errors.New("not found, or the connected account has no access to it")

// ErrForbidden is returned when the server answers 403.
var ErrForbidden = errors.New("Mattermost denied this for the connected account")

var idPattern = regexp.MustCompile(`^[a-z0-9]{26}$`)

// IsID reports whether value looks like a Mattermost ID.
func IsID(value string) bool {
	return idPattern.MatchString(value)
}

// NormalizeBaseURL validates the web address of a Mattermost server. It must
// be https, without credentials, query or fragment; a path prefix is kept for
// servers that run under a subpath.
func NormalizeBaseURL(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", fmt.Errorf("enter the address of your Mattermost server")
	}
	if !strings.Contains(raw, "://") {
		raw = "https://" + raw
	}
	if len(raw) > 512 {
		return "", fmt.Errorf("the server address is too long")
	}
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Scheme != "https" || parsed.Hostname() == "" || parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" {
		return "", fmt.Errorf("the server address must be an https URL without credentials, query or fragment")
	}
	host := strings.ToLower(strings.TrimSuffix(parsed.Host, "."))
	path := strings.TrimRight(parsed.EscapedPath(), "/")
	if strings.Contains(path, "..") || strings.ContainsAny(path, "\\\x00\r\n") {
		return "", fmt.Errorf("the server address contains an invalid path")
	}
	path = strings.TrimSuffix(path, "/api/v4")
	return "https://" + host + path, nil
}

// Host is the server's host and path prefix, used to tell connections apart.
func Host(baseURL string) string {
	if parsed, err := url.Parse(baseURL); err == nil && parsed.Host != "" {
		return strings.ToLower(parsed.Host) + strings.TrimRight(parsed.EscapedPath(), "/")
	}
	return baseURL
}

// User is a Mattermost account.
type User struct {
	ID        string `json:"id"`
	Username  string `json:"username"`
	FirstName string `json:"first_name"`
	LastName  string `json:"last_name"`
	Nickname  string `json:"nickname"`
	DeleteAt  int64  `json:"delete_at"`
}

// DisplayName is the full name, the nickname or the user name.
func (u User) DisplayName() string {
	if name := strings.TrimSpace(u.FirstName + " " + u.LastName); name != "" {
		return name
	}
	if u.Nickname != "" {
		return u.Nickname
	}
	return u.Username
}

type Team struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	DisplayName string `json:"display_name"`
}

// Channel types: O public, P private, D direct message, G group message.
type Channel struct {
	ID          string `json:"id"`
	TeamID      string `json:"team_id"`
	Type        string `json:"type"`
	Name        string `json:"name"`
	DisplayName string `json:"display_name"`
	Purpose     string `json:"purpose"`
	LastPostAt  int64  `json:"last_post_at"`
	DeleteAt    int64  `json:"delete_at"`
}

type Post struct {
	ID        string `json:"id"`
	ChannelID string `json:"channel_id"`
	RootID    string `json:"root_id"`
	UserID    string `json:"user_id"`
	Message   string `json:"message"`
	CreateAt  int64  `json:"create_at"`
}

// Client talks to one server with one account's token.
type Client struct {
	baseURL    string
	token      string
	httpClient *http.Client
	// APIBase can be replaced in tests.
	APIBase string
}

// New builds a client. The HTTP client should enforce the deployment's
// outbound policy. The token never follows a redirect to another origin.
func New(baseURL, token string, httpClient *http.Client) *Client {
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
			}
		}
		return nil
	}
	return &Client{baseURL: strings.TrimRight(baseURL, "/"), token: token, httpClient: &secured, APIBase: strings.TrimRight(baseURL, "/") + "/api/v4"}
}

// BaseURL is the server's web address.
func (c *Client) BaseURL() string { return c.baseURL }

// Me returns the account the token belongs to.
func (c *Client) Me(ctx context.Context) (User, error) {
	var user User
	err := c.do(ctx, http.MethodGet, []string{"users", "me"}, nil, nil, &user)
	return user, err
}

// Teams lists the teams the account belongs to.
func (c *Client) Teams(ctx context.Context) ([]Team, error) {
	var teams []Team
	err := c.do(ctx, http.MethodGet, []string{"users", "me", "teams"}, nil, nil, &teams)
	return teams, err
}

// TeamChannels lists the account's channels in a team, including its direct
// and group messages.
func (c *Client) TeamChannels(ctx context.Context, teamID string) ([]Channel, error) {
	var channels []Channel
	err := c.do(ctx, http.MethodGet, []string{"users", "me", "teams", teamID, "channels"}, nil, nil, &channels)
	return channels, err
}

// Channel reads one channel by ID.
func (c *Client) Channel(ctx context.Context, id string) (Channel, error) {
	var channel Channel
	err := c.do(ctx, http.MethodGet, []string{"channels", id}, nil, nil, &channel)
	return channel, err
}

// ChannelByName reads a channel by its team and channel URL names.
func (c *Client) ChannelByName(ctx context.Context, teamName, channelName string) (Channel, error) {
	var channel Channel
	err := c.do(ctx, http.MethodGet, []string{"teams", "name", teamName, "channels", "name", channelName}, nil, nil, &channel)
	return channel, err
}

// UserByUsername reads a user by user name (without @).
func (c *Client) UserByUsername(ctx context.Context, username string) (User, error) {
	var user User
	err := c.do(ctx, http.MethodGet, []string{"users", "username", username}, nil, nil, &user)
	return user, err
}

// UsersByIDs reads several users at once.
func (c *Client) UsersByIDs(ctx context.Context, ids []string) ([]User, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	var users []User
	err := c.do(ctx, http.MethodPost, []string{"users", "ids"}, nil, ids, &users)
	return users, err
}

// DirectChannel opens (or finds) the direct message channel of two users.
func (c *Client) DirectChannel(ctx context.Context, userID, otherUserID string) (Channel, error) {
	var channel Channel
	err := c.do(ctx, http.MethodPost, []string{"channels", "direct"}, nil, []string{userID, otherUserID}, &channel)
	return channel, err
}

// Post reads one post.
func (c *Client) Post(ctx context.Context, id string) (Post, error) {
	var post Post
	err := c.do(ctx, http.MethodGet, []string{"posts", id}, nil, nil, &post)
	return post, err
}

// CreatePost posts a message to a channel, as a reply when rootID is set.
func (c *Client) CreatePost(ctx context.Context, channelID, message, rootID string) (Post, error) {
	body := map[string]any{"channel_id": channelID, "message": message}
	if rootID != "" {
		body["root_id"] = rootID
	}
	var post Post
	err := c.do(ctx, http.MethodPost, []string{"posts"}, nil, body, &post)
	return post, err
}

// Permalink is the web address of a post. Any team of the account works.
func (c *Client) Permalink(teamName, postID string) string {
	return c.baseURL + "/" + url.PathEscape(teamName) + "/pl/" + url.PathEscape(postID)
}

// DirectPartnerID returns the other member of a direct message channel,
// whose name is "<id>__<id>".
func DirectPartnerID(channel Channel, selfID string) string {
	first, second, ok := strings.Cut(channel.Name, "__")
	if !ok {
		return ""
	}
	if first == selfID {
		return second
	}
	return first
}

// SortByActivity orders channels by their latest post, newest first.
func SortByActivity(channels []Channel) {
	sort.SliceStable(channels, func(i, j int) bool { return channels[i].LastPostAt > channels[j].LastPostAt })
}

func (c *Client) endpoint(segments []string, query url.Values) string {
	escaped := make([]string, len(segments))
	for index, segment := range segments {
		escaped[index] = url.PathEscape(segment)
	}
	target := c.APIBase + "/" + strings.Join(escaped, "/")
	if len(query) > 0 {
		target += "?" + query.Encode()
	}
	return target
}

func (c *Client) do(ctx context.Context, method string, segments []string, query url.Values, body any, target any) error {
	var reader io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(encoded)
	}
	request, err := http.NewRequestWithContext(ctx, method, c.endpoint(segments, query), reader)
	if err != nil {
		return err
	}
	request.Header.Set("User-Agent", "JustAI Mattermost connector")
	request.Header.Set("Accept", "application/json")
	request.Header.Set("Authorization", "Bearer "+c.token)
	// Mattermost requires this header on token-authenticated writes from
	// outside a browser to rule out CSRF.
	request.Header.Set("X-Requested-With", "XMLHttpRequest")
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	response, err := c.httpClient.Do(request)
	if err != nil {
		var urlErr *url.Error
		if errors.As(err, &urlErr) && urlErr.Timeout() {
			return fmt.Errorf("the Mattermost server did not answer in time")
		}
		return fmt.Errorf("the Mattermost server could not be reached")
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return statusError(response)
	}
	if target == nil {
		_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 64*1024))
		return nil
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, maxResponseBytes)).Decode(target); err != nil {
		return fmt.Errorf("the Mattermost server sent an unexpected answer")
	}
	return nil
}

// statusError turns an error answer into a message that is safe to show.
func statusError(response *http.Response) error {
	var payload struct {
		Message string `json:"message"`
	}
	_ = json.NewDecoder(io.LimitReader(response.Body, 64*1024)).Decode(&payload)
	detail := strings.TrimSpace(payload.Message)
	if len([]rune(detail)) > 200 {
		detail = string([]rune(detail)[:200]) + "…"
	}
	switch response.StatusCode {
	case http.StatusUnauthorized:
		return fmt.Errorf("Mattermost rejected the access token; it may have been revoked or expired")
	case http.StatusForbidden:
		if detail != "" {
			return fmt.Errorf("%w: %s", ErrForbidden, detail)
		}
		return ErrForbidden
	case http.StatusNotFound:
		return ErrNotFound
	case http.StatusTooManyRequests:
		return fmt.Errorf("Mattermost limits requests right now; try again in a moment")
	}
	if detail != "" {
		return fmt.Errorf("Mattermost answered with HTTP %d: %s", response.StatusCode, detail)
	}
	return fmt.Errorf("Mattermost answered with HTTP %d", response.StatusCode)
}
