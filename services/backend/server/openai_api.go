package server

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
	"justai-backend/provider"
)

// The OpenAI-compatible API lets scripts, IDE plugins and tools such as n8n
// use JustAI with a personal API token. It is served at /api/v1/openai, so a
// client's base URL is https://<justai>/api/v1/openai. Requests run as the
// token's owner in the token's workspace: the same endpoints, workspace
// default and monthly usage limit as the chat apply, and every request is
// counted as a chat run.
//
// Supported: GET /models, GET /models/:id and POST /chat/completions with
// streaming. Tool calling is not offered; requests that need it are refused
// with a clear error instead of being answered without the tools.

const (
	apiTokenContextKey      = "justai.apiToken"
	apiRequestLogKey        = "justai.apiRequestLog"
	openAIDefaultModelID    = "default"
	openAIRequestsPerMinute = 120
	openAIDiscoveryTimeout  = 8 * time.Second
	openAIMaxMessages       = 500
	openAIMaxErrorMessage   = 500
)

// apiRequestLog collects what the usage log records about one request. The
// handlers fill in the model and chat run as they learn them.
type apiRequestLog struct {
	ErrorCode string
	Model     string
	Stream    bool
	ChatRunID uuid.UUID
}

func currentAPIRequestLog(c *gin.Context) *apiRequestLog {
	if value, ok := c.Get(apiRequestLogKey); ok {
		if entry, ok := value.(*apiRequestLog); ok {
			return entry
		}
	}
	return nil
}

// openAIError writes an error in the shape OpenAI SDKs parse.
func openAIError(c *gin.Context, status int, errorType, code, message string) {
	if entry := currentAPIRequestLog(c); entry != nil {
		entry.ErrorCode = code
	}
	c.AbortWithStatusJSON(status, gin.H{"error": gin.H{
		"message": message,
		"type":    errorType,
		"param":   nil,
		"code":    code,
	}})
}

func openAIInvalidRequest(c *gin.Context, code, message string) {
	openAIError(c, http.StatusBadRequest, "invalid_request_error", code, message)
}

func openAIInternalError(c *gin.Context, err error) {
	slog.Error("openai api request failed", "requestId", middleware.GetRequestID(c), "error", err)
	openAIError(c, http.StatusInternalServerError, "server_error", "internal_error", "internal server error")
}

// requireAPIToken authenticates /api/v1/openai requests. Session cookies are
// deliberately not accepted: these routes exist for integrations, and keeping
// them token-only means a browser session can never be used cross-site here.
func (a *App) requireAPIToken() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		settings, err := a.readPlatformSettings(c)
		if err != nil {
			openAIError(c, http.StatusServiceUnavailable, "server_error", "platform_controls_unavailable", "Platform controls are temporarily unavailable.")
			return
		}
		if !settings.APIAccessEnabled {
			openAIError(c, http.StatusForbidden, "permission_error", "api_access_disabled", "API access is not enabled on this platform.")
			return
		}
		header := strings.TrimSpace(c.GetHeader("Authorization"))
		secret := ""
		if len(header) > 7 && strings.EqualFold(header[:7], "Bearer ") {
			secret = strings.TrimSpace(header[7:])
		}
		if secret == "" {
			openAIError(c, http.StatusUnauthorized, "invalid_request_error", "missing_api_key", "Send a JustAI API token as 'Authorization: Bearer jai_…'.")
			return
		}
		token, err := a.lookupAPIToken(c, secret)
		if err != nil {
			var exposed PublicError
			switch {
			case errors.Is(err, errAPITokenInvalid):
				openAIError(c, http.StatusUnauthorized, "invalid_request_error", "invalid_api_key", "The API token is invalid, expired or revoked.")
			case errors.As(err, &exposed):
				openAIError(c, http.StatusForbidden, "permission_error", exposed.Code, exposed.Message)
			default:
				openAIInternalError(c, err)
			}
			return
		}
		// From here on the request belongs to a token: record it in the
		// token's usage log however it ends, including refusals below.
		entry := &apiRequestLog{}
		c.Set(apiRequestLogKey, entry)
		c.Set(apiTokenContextKey, token.TokenID)
		started := time.Now()
		defer a.recordAPITokenRequest(c, token.TokenID, entry, started)
		if settings.MaintenanceEnabled && !token.PlatformAdmin {
			c.Header("Retry-After", "300")
			openAIError(c, http.StatusServiceUnavailable, "server_error", "maintenance", "JustAI is in maintenance. Try again later.")
			return
		}
		if !settings.AIEnabled {
			openAIError(c, http.StatusServiceUnavailable, "server_error", "feature_disabled", "AI features are temporarily disabled by the platform administrator.")
			return
		}
		c.Set(middleware.PrincipalKey, middleware.Principal{UserID: token.UserID, Email: token.Email, PlatformAdmin: token.PlatformAdmin})
		c.Set(middleware.OrgIDKey, token.OrganizationID)
		c.Set(middleware.OrgRoleKey, token.Role)
		key := apiTokenRateLimitScope + ":" + token.TokenID.String()
		allowed, available := a.allowSharedRateBucket(c, key, openAIRequestsPerMinute)
		if !available {
			limiter, _ := a.passwordProtection()
			allowed = limiter.allow("account:" + key)
		}
		if !allowed {
			c.Header("Retry-After", "60")
			openAIError(c, http.StatusTooManyRequests, "rate_limit_error", "rate_limited", fmt.Sprintf("At most %d requests per minute are allowed per token.", openAIRequestsPerMinute))
			return
		}
		a.touchAPIToken(c, token.TokenID)
		c.Next()
	}
}

// recordAPITokenRequest writes one usage-log entry after the response is
// complete. A failed write is logged; it never changes the response.
func (a *App) recordAPITokenRequest(c *gin.Context, tokenID uuid.UUID, entry *apiRequestLog, started time.Time) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	path := c.FullPath()
	if path == "" {
		path = c.Request.URL.Path
	}
	userAgent := c.GetHeader("User-Agent")
	if len(userAgent) > 256 {
		userAgent = userAgent[:256]
	}
	model := entry.Model
	if len(model) > 200 {
		model = model[:200]
	}
	var chatRunID any
	if entry.ChatRunID != uuid.Nil {
		chatRunID = entry.ChatRunID
	}
	if _, err := a.DB.ExecContext(ctx, `
		INSERT INTO api_token_requests (token_id, chat_run_id, method, path, status_code, error_code, model, stream, duration_ms, client_ip, user_agent)
		VALUES ($1, $2, $3, $4, $5, NULLIF($6, ''), NULLIF($7, ''), $8, $9, NULLIF($10, ''), NULLIF($11, ''))`,
		tokenID, chatRunID, c.Request.Method, path, c.Writer.Status(), entry.ErrorCode, model, entry.Stream,
		time.Since(started).Milliseconds(), strings.TrimSpace(c.ClientIP()), userAgent); err != nil {
		slog.Warn("could not record API token request", "tokenId", tokenID, "error", err)
	}
}

func apiTokenID(c *gin.Context) uuid.UUID {
	value, _ := c.Get(apiTokenContextKey)
	id, _ := value.(uuid.UUID)
	return id
}

// openAIRoute is a chat endpoint the token's owner can use, with the name
// that addresses it in model ids ("<slug>/<model>").
type openAIRoute struct {
	ID           uuid.UUID
	Slug         string
	Name         string
	ProviderType string
	ChatModel    string
	CreatedAt    time.Time
}

var slugSeparators = regexp.MustCompile(`-+`)

// endpointSlug turns an endpoint name such as "Azure OpenAI (EU)" into
// "azure-openai-eu".
func endpointSlug(name string) string {
	var builder strings.Builder
	for _, r := range strings.ToLower(strings.TrimSpace(name)) {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9', r == '.', r == '_':
			builder.WriteRune(r)
		case r == 'ä':
			builder.WriteString("ae")
		case r == 'ö':
			builder.WriteString("oe")
		case r == 'ü':
			builder.WriteString("ue")
		case r == 'ß':
			builder.WriteString("ss")
		case unicode.IsLetter(r) || unicode.IsDigit(r) || unicode.IsSpace(r) || unicode.IsPunct(r) || unicode.IsSymbol(r):
			builder.WriteRune('-')
		}
	}
	slug := strings.Trim(slugSeparators.ReplaceAllString(builder.String(), "-"), "-.")
	if slug == "" {
		slug = "endpoint"
	}
	return slug
}

// assignRouteSlugs gives every route a unique slug. Routes are ordered by
// precedence, so on a name clash the earlier route keeps the plain slug and
// later ones get a short id suffix.
func assignRouteSlugs(routes []openAIRoute) {
	used := map[string]bool{openAIDefaultModelID: true}
	for index := range routes {
		slug := endpointSlug(routes[index].Name)
		if used[slug] {
			slug = slug + "-" + strings.ReplaceAll(routes[index].ID.String(), "-", "")[:6]
		}
		used[slug] = true
		routes[index].Slug = slug
	}
}

// openAIRoutes lists the enabled chat endpoints of the token's owner and
// workspace, in the same precedence the chat uses: workspace default first,
// then personal, workspace and global endpoints. ChatGPT plan endpoints are
// left out; a personal ChatGPT subscription is not an API.
func (a *App) openAIRoutes(ctx context.Context, userID, organizationID uuid.UUID) ([]openAIRoute, error) {
	rows, err := a.DB.QueryContext(ctx, `
		SELECT e.id, e.name, e.provider_type, COALESCE(e.chat_model, ''), e.created_at
		FROM endpoint_settings e
		LEFT JOIN organization_default_endpoints defaults ON defaults.organization_id = $2 AND defaults.endpoint_id = e.id
		WHERE e.enabled = TRUE
		  AND (e.capabilities->>'chat') = 'true'
		  AND e.provider_type <> $3
		  AND ((e.scope_type = 'user' AND e.scope_id = $1)
		    OR (e.scope_type = 'organization' AND e.scope_id = $2)
		    OR e.scope_type = 'global')
		ORDER BY (defaults.endpoint_id IS NOT NULL) DESC,
		         CASE e.scope_type WHEN 'user' THEN 1 WHEN 'organization' THEN 2 ELSE 3 END,
		         e.is_default DESC, e.created_at, e.id`, userID, organizationID, provider.ChatGPTProviderType)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	routes := []openAIRoute{}
	for rows.Next() {
		var route openAIRoute
		if err := rows.Scan(&route.ID, &route.Name, &route.ProviderType, &route.ChatModel, &route.CreatedAt); err != nil {
			return nil, err
		}
		routes = append(routes, route)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	assignRouteSlugs(routes)
	return routes, nil
}

// resolveOpenAIModel maps a requested model id to an endpoint and the model
// sent to it:
//
//   - "default" (or nothing): the workspace default endpoint and its model
//   - "<slug>/<model>": that endpoint with that model
//   - "<slug>": that endpoint with its configured model
//   - anything else: the workspace default endpoint with that model, so
//     clients that only know plain names such as "gpt-4o" still work
func resolveOpenAIModel(routes []openAIRoute, defaultID uuid.UUID, requested string) (openAIRoute, string, error) {
	requested = strings.TrimSpace(requested)
	if requested != "" && requested != openAIDefaultModelID {
		for _, route := range routes {
			if requested == route.Slug {
				return route, route.ChatModel, nil
			}
			if rest, ok := strings.CutPrefix(requested, route.Slug+"/"); ok && strings.TrimSpace(rest) != "" {
				return route, strings.TrimSpace(rest), nil
			}
		}
	}
	if len(routes) == 0 {
		return openAIRoute{}, "", fmt.Errorf("no chat endpoint is available to you; ask a workspace admin to set one up")
	}
	// The chat's default can be an endpoint the API does not offer (a ChatGPT
	// plan); the first usable endpoint takes its place then.
	fallback := routes[0]
	for _, route := range routes {
		if route.ID == defaultID {
			fallback = route
			break
		}
	}
	if requested == "" || requested == openAIDefaultModelID {
		return fallback, fallback.ChatModel, nil
	}
	return fallback, requested, nil
}

type openAIModel struct {
	ID      string `json:"id"`
	Object  string `json:"object"`
	Created int64  `json:"created"`
	OwnedBy string `json:"owned_by"`
}

// openAIListModels returns "default" plus every model of every usable
// endpoint. Catalogs are fetched in parallel; an endpoint whose catalog
// cannot be read still offers its configured model.
func (a *App) openAIListModels(c *gin.Context) {
	models, err := a.openAIModelCatalog(c)
	if err != nil {
		openAIInternalError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"object": "list", "data": models})
}

func (a *App) openAIGetModel(c *gin.Context) {
	wanted := strings.TrimPrefix(c.Param("id"), "/")
	models, err := a.openAIModelCatalog(c)
	if err != nil {
		openAIInternalError(c, err)
		return
	}
	for _, model := range models {
		if model.ID == wanted {
			c.JSON(http.StatusOK, model)
			return
		}
	}
	openAIError(c, http.StatusNotFound, "invalid_request_error", "model_not_found", fmt.Sprintf("The model %q does not exist or is not available to you.", wanted))
}

func (a *App) openAIModelCatalog(c *gin.Context) ([]openAIModel, error) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	routes, err := a.openAIRoutes(c, principal.UserID, organizationID)
	if err != nil {
		return nil, err
	}
	catalogs := make([][]string, len(routes))
	var wait sync.WaitGroup
	for index, route := range routes {
		wait.Add(1)
		go func(index int, route openAIRoute) {
			defer wait.Done()
			names := []string{}
			if endpoint, err := a.providerEndpoint(c, route.ID); err == nil {
				ctx, cancel := context.WithTimeout(c, openAIDiscoveryTimeout)
				discovered, discoverErr := provider.DiscoverChatModels(ctx, endpoint)
				cancel()
				if discoverErr == nil {
					for _, model := range discovered {
						if id := strings.TrimSpace(model.ID); id != "" {
							names = append(names, id)
						}
					}
				}
			}
			if len(names) == 0 && strings.TrimSpace(route.ChatModel) != "" {
				names = append(names, strings.TrimSpace(route.ChatModel))
			}
			catalogs[index] = names
		}(index, route)
	}
	wait.Wait()
	models := []openAIModel{}
	if len(routes) > 0 {
		models = append(models, openAIModel{ID: openAIDefaultModelID, Object: "model", Created: routes[0].CreatedAt.Unix(), OwnedBy: "justai"})
	}
	for index, route := range routes {
		seen := map[string]bool{}
		names := catalogs[index]
		sort.Strings(names)
		for _, name := range names {
			if seen[name] {
				continue
			}
			seen[name] = true
			models = append(models, openAIModel{ID: route.Slug + "/" + name, Object: "model", Created: route.CreatedAt.Unix(), OwnedBy: route.Name})
		}
	}
	return models, nil
}

type openAIChatRequest struct {
	Model               string              `json:"model"`
	Messages            []openAIChatMessage `json:"messages"`
	Stream              bool                `json:"stream"`
	StreamOptions       *openAIStreamOpts   `json:"stream_options"`
	Temperature         *float64            `json:"temperature"`
	MaxTokens           *int                `json:"max_tokens"`
	MaxCompletionTokens *int                `json:"max_completion_tokens"`
	N                   *int                `json:"n"`
	Tools               json.RawMessage     `json:"tools"`
	Functions           json.RawMessage     `json:"functions"`
}

type openAIStreamOpts struct {
	IncludeUsage bool `json:"include_usage"`
}

type openAIChatMessage struct {
	Role       string          `json:"role"`
	Content    json.RawMessage `json:"content"`
	ToolCalls  json.RawMessage `json:"tool_calls"`
	ToolCallID string          `json:"tool_call_id"`
}

type openAIContentPart struct {
	Type     string          `json:"type"`
	Text     string          `json:"text"`
	ImageURL json.RawMessage `json:"image_url"`
}

func rawJSONPresent(value json.RawMessage) bool {
	trimmed := strings.TrimSpace(string(value))
	return trimmed != "" && trimmed != "null" && trimmed != "[]"
}

// convertOpenAIMessages turns an OpenAI message list into provider messages.
// It reports whether any message carries an image.
func convertOpenAIMessages(messages []openAIChatMessage) ([]provider.Message, bool, error) {
	if len(messages) == 0 {
		return nil, false, fmt.Errorf("messages must contain at least one message")
	}
	if len(messages) > openAIMaxMessages {
		return nil, false, fmt.Errorf("messages can contain at most %d messages", openAIMaxMessages)
	}
	result := make([]provider.Message, 0, len(messages))
	hasImages := false
	hasUserMessage := false
	for index, message := range messages {
		role := strings.ToLower(strings.TrimSpace(message.Role))
		switch role {
		case "developer":
			role = "system"
		case "system", "user", "assistant":
		case "tool", "function":
			return nil, false, fmt.Errorf("messages[%d]: tool messages are not supported; this API does not offer tool calling", index)
		default:
			return nil, false, fmt.Errorf("messages[%d]: unsupported role %q", index, message.Role)
		}
		if rawJSONPresent(message.ToolCalls) {
			return nil, false, fmt.Errorf("messages[%d]: tool calls are not supported; this API does not offer tool calling", index)
		}
		converted := provider.Message{Role: role}
		content := strings.TrimSpace(string(message.Content))
		switch {
		case content == "" || content == "null":
			return nil, false, fmt.Errorf("messages[%d]: content is required", index)
		case strings.HasPrefix(content, "\""):
			if err := json.Unmarshal(message.Content, &converted.Content); err != nil {
				return nil, false, fmt.Errorf("messages[%d]: content is not a valid string", index)
			}
		case strings.HasPrefix(content, "["):
			var parts []openAIContentPart
			if err := json.Unmarshal(message.Content, &parts); err != nil {
				return nil, false, fmt.Errorf("messages[%d]: content parts are invalid", index)
			}
			texts := []string{}
			for partIndex, part := range parts {
				switch part.Type {
				case "text", "input_text":
					converted.ContentParts = append(converted.ContentParts, provider.MessageContentPart{Type: "text", Text: part.Text})
					texts = append(texts, part.Text)
				case "image_url":
					if role != "user" {
						return nil, false, fmt.Errorf("messages[%d]: only user messages can contain images", index)
					}
					imageURL, detail, err := parseOpenAIImageURL(part.ImageURL)
					if err != nil {
						return nil, false, fmt.Errorf("messages[%d].content[%d]: %w", index, partIndex, err)
					}
					converted.ContentParts = append(converted.ContentParts, provider.MessageContentPart{Type: "image_url", ImageURL: &provider.MessageImageURL{URL: imageURL, Detail: detail}})
					hasImages = true
				default:
					return nil, false, fmt.Errorf("messages[%d].content[%d]: unsupported content type %q", index, partIndex, part.Type)
				}
			}
			converted.Content = strings.Join(texts, "\n")
			if len(converted.ContentParts) == 0 {
				return nil, false, fmt.Errorf("messages[%d]: content is required", index)
			}
		default:
			return nil, false, fmt.Errorf("messages[%d]: content must be a string or an array of content parts", index)
		}
		if role == "user" {
			hasUserMessage = true
		}
		result = append(result, converted)
	}
	if !hasUserMessage {
		return nil, false, fmt.Errorf("messages must contain at least one user message")
	}
	return result, hasImages, nil
}

// parseOpenAIImageURL accepts {"url": "...", "detail": "..."} or a bare
// string. Only inline data URLs are accepted: JustAI must not fetch, or make
// a provider fetch, an arbitrary address on a client's behalf.
func parseOpenAIImageURL(raw json.RawMessage) (string, string, error) {
	var value struct {
		URL    string `json:"url"`
		Detail string `json:"detail"`
	}
	if err := json.Unmarshal(raw, &value); err != nil {
		if stringErr := json.Unmarshal(raw, &value.URL); stringErr != nil {
			return "", "", fmt.Errorf("image_url is invalid")
		}
	}
	url := strings.TrimSpace(value.URL)
	if !strings.HasPrefix(strings.ToLower(url), "data:image/") || !strings.Contains(url, ";base64,") {
		return "", "", fmt.Errorf("images must be sent inline as base64 data URLs (data:image/png;base64,…)")
	}
	switch value.Detail {
	case "", "auto", "low", "high":
	default:
		return "", "", fmt.Errorf("image detail must be auto, low or high")
	}
	return url, value.Detail, nil
}

// applyOpenAIGenerationOptions lets a request lower the endpoint's output
// limit and choose a temperature. It never raises an output limit an
// administrator configured on the endpoint.
func applyOpenAIGenerationOptions(endpoint *provider.Endpoint, request openAIChatRequest) error {
	if request.Temperature != nil {
		if *request.Temperature < 0 || *request.Temperature > 2 {
			return fmt.Errorf("temperature must be between 0 and 2")
		}
		endpoint.Temperature = *request.Temperature
	}
	limit := request.MaxCompletionTokens
	if limit == nil {
		limit = request.MaxTokens
	}
	if limit != nil {
		if *limit < 1 {
			return fmt.Errorf("max_tokens must be at least 1")
		}
		if endpoint.MaxOutputTokens <= 0 || *limit < endpoint.MaxOutputTokens {
			endpoint.MaxOutputTokens = *limit
		}
	}
	return nil
}

var providerFailurePattern = regexp.MustCompile(`provider request failed \((\d{3})\): (?s)(.*)`)

// openAIUpstreamError explains a provider failure. A provider's 4xx answer
// (for example a context-length error) is passed on because the client can
// act on it; anything else becomes a generic upstream error.
func openAIUpstreamError(err error) (int, string, string, string) {
	if match := providerFailurePattern.FindStringSubmatch(err.Error()); match != nil {
		status := match[1]
		if strings.HasPrefix(status, "4") && status != "401" && status != "403" {
			message := strings.TrimSpace(match[2])
			var body struct {
				Error json.RawMessage `json:"error"`
			}
			if json.Unmarshal([]byte(message), &body) == nil && len(body.Error) > 0 {
				var nested struct {
					Message string `json:"message"`
				}
				if json.Unmarshal(body.Error, &nested) == nil && nested.Message != "" {
					message = nested.Message
				} else {
					var text string
					if json.Unmarshal(body.Error, &text) == nil && text != "" {
						message = text
					}
				}
			}
			if len(message) > openAIMaxErrorMessage {
				message = message[:openAIMaxErrorMessage] + "…"
			}
			if status == "429" {
				return http.StatusTooManyRequests, "rate_limit_error", "upstream_rate_limited", "The model provider is rate limiting requests: " + message
			}
			return http.StatusBadRequest, "invalid_request_error", "upstream_rejected", "The model provider rejected the request: " + message
		}
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return http.StatusGatewayTimeout, "server_error", "upstream_timeout", "The model provider did not answer in time."
	}
	if errors.Is(err, provider.ErrNoChatContent) {
		return http.StatusBadGateway, "server_error", "empty_response", "The model returned no answer. If it is a reasoning model, allow more output tokens."
	}
	return http.StatusBadGateway, "server_error", "upstream_error", "The model provider returned an error."
}

// openAIChatCompletions answers POST /chat/completions.
func (a *App) openAIChatCompletions(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	var request openAIChatRequest
	if err := json.NewDecoder(c.Request.Body).Decode(&request); err != nil {
		openAIInvalidRequest(c, "invalid_json", "The request body is not valid JSON.")
		return
	}
	logEntry := currentAPIRequestLog(c)
	if logEntry == nil {
		logEntry = &apiRequestLog{}
	}
	logEntry.Model = strings.TrimSpace(request.Model)
	logEntry.Stream = request.Stream
	if rawJSONPresent(request.Tools) || rawJSONPresent(request.Functions) {
		openAIInvalidRequest(c, "tools_not_supported", "Tool calling is not supported by the JustAI API. Send the request without tools.")
		return
	}
	if request.N != nil && *request.N != 1 {
		openAIInvalidRequest(c, "n_not_supported", "Only one choice per request (n = 1) is supported.")
		return
	}
	messages, hasImages, err := convertOpenAIMessages(request.Messages)
	if err != nil {
		openAIInvalidRequest(c, "invalid_messages", err.Error())
		return
	}

	routes, err := a.openAIRoutes(c, principal.UserID, organizationID)
	if err != nil {
		openAIInternalError(c, err)
		return
	}
	// The workspace default is resolved exactly as the chat does, so "default"
	// means the same model in both places.
	defaultID, _ := a.resolveEndpoint(c, principal.UserID, organizationID, "")
	route, model, err := resolveOpenAIModel(routes, defaultID, request.Model)
	if err != nil {
		openAIError(c, http.StatusNotFound, "invalid_request_error", "model_not_found", err.Error())
		return
	}
	endpoint, err := a.providerEndpoint(c, route.ID)
	if err != nil {
		slog.Warn("openai api endpoint unavailable", "endpointId", route.ID, "error", err)
		openAIError(c, http.StatusServiceUnavailable, "server_error", "endpoint_unavailable", "The endpoint for this model is currently unavailable.")
		return
	}
	endpoint, err = assistantUIEndpointForRequest(endpoint, model, hasImages)
	if err != nil {
		openAIInvalidRequest(c, "vision_not_supported", "This model's endpoint does not accept images.")
		return
	}
	if err := applyOpenAIGenerationOptions(&endpoint, request); err != nil {
		openAIInvalidRequest(c, "invalid_parameter", err.Error())
		return
	}
	responseModel := route.Slug + "/" + endpoint.ChatModel
	logEntry.Model = responseModel

	usage, err := a.memberUsage(c, organizationID, principal.UserID)
	if err == nil && usage.usageLimitReached() {
		openAIError(c, http.StatusTooManyRequests, "insufficient_quota", "usage_limit_reached",
			fmt.Sprintf("Your monthly usage limit is used up. It resets on %s, or ask a workspace admin to raise it.", usage.PeriodEnd.Format("2 January")))
		return
	}

	runID := uuid.New()
	if _, err := a.DB.ExecContext(c, `
		INSERT INTO chat_runs (id, client_request_id, user_id, organization_id, endpoint_id, model, api_token_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		runID, "api:"+runID.String(), principal.UserID, organizationID, route.ID, endpoint.ChatModel, apiTokenID(c)); err != nil {
		openAIInternalError(c, err)
		return
	}
	logEntry.ChatRunID = runID
	var reported provider.Usage
	var usageMutex sync.Mutex
	runStatus := "complete"
	var runError error
	defer func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if c.Request.Context().Err() != nil && runStatus == "complete" {
			runStatus = "cancelled"
		}
		if err := a.finishChatRun(ctx, runID, runStatus, 0); err != nil {
			slog.Error("could not persist API chat run status", "runId", runID, "error", err)
		}
		if runError != nil {
			message := runError.Error()
			if len(message) > 2000 {
				message = message[:2000]
			}
			_, _ = a.DB.ExecContext(ctx, `UPDATE chat_runs SET error_message = $2 WHERE id = $1`, runID, message)
		}
	}()
	options := provider.ChatOptions{
		Messages: messages,
		Model:    endpoint.ChatModel,
		OnUsage: func(value provider.Usage) {
			usageMutex.Lock()
			reported.InputTokens += value.InputTokens
			reported.OutputTokens += value.OutputTokens
			reported.TotalTokens += value.TotalTokens
			usageMutex.Unlock()
			if err := a.recordChatRunUsage(context.Background(), runID, value); err != nil {
				slog.Error("could not record API chat usage", "runId", runID, "error", err)
			}
		},
	}
	completionID := "chatcmpl-" + strings.ReplaceAll(runID.String(), "-", "")
	created := time.Now().Unix()
	usageSnapshot := func() gin.H {
		usageMutex.Lock()
		defer usageMutex.Unlock()
		total := reported.TotalTokens
		if total <= 0 {
			total = reported.InputTokens + reported.OutputTokens
		}
		return gin.H{"prompt_tokens": reported.InputTokens, "completion_tokens": reported.OutputTokens, "total_tokens": total}
	}

	if !request.Stream {
		var answer strings.Builder
		err := provider.StreamChat(c.Request.Context(), endpoint, options, func(delta string) error {
			if answer.Len() == 0 {
				_ = a.markChatRunFirstToken(context.Background(), runID, time.Now())
			}
			answer.WriteString(delta)
			return nil
		})
		if err != nil {
			runStatus, runError = "error", err
			if c.Request.Context().Err() != nil {
				runStatus = "cancelled"
				logEntry.ErrorCode = "client_cancelled"
				return
			}
			slog.Warn("openai api completion failed", "runId", runID, "endpointId", route.ID, "error", err)
			status, errorType, code, message := openAIUpstreamError(err)
			openAIError(c, status, errorType, code, message)
			return
		}
		c.JSON(http.StatusOK, gin.H{
			"id":      completionID,
			"object":  "chat.completion",
			"created": created,
			"model":   responseModel,
			"choices": []gin.H{{
				"index":         0,
				"message":       gin.H{"role": "assistant", "content": answer.String()},
				"finish_reason": "stop",
			}},
			"usage": usageSnapshot(),
		})
		return
	}

	// Streaming: headers are sent with the first piece of the answer, so a
	// provider error before that still becomes a normal JSON error response.
	started := false
	writeChunk := func(payload gin.H) error {
		encoded, err := json.Marshal(payload)
		if err != nil {
			return err
		}
		if _, err := fmt.Fprintf(c.Writer, "data: %s\n\n", encoded); err != nil {
			return err
		}
		c.Writer.Flush()
		return nil
	}
	chunk := func(delta gin.H, finishReason any) gin.H {
		return gin.H{
			"id":      completionID,
			"object":  "chat.completion.chunk",
			"created": created,
			"model":   responseModel,
			"choices": []gin.H{{"index": 0, "delta": delta, "finish_reason": finishReason}},
		}
	}
	start := func() error {
		if started {
			return nil
		}
		started = true
		_ = a.markChatRunFirstToken(context.Background(), runID, time.Now())
		c.Header("Content-Type", "text/event-stream")
		c.Header("Cache-Control", "no-cache")
		c.Header("Connection", "keep-alive")
		c.Header("X-Accel-Buffering", "no")
		c.Status(http.StatusOK)
		return writeChunk(chunk(gin.H{"role": "assistant", "content": ""}, nil))
	}
	err = provider.StreamChat(c.Request.Context(), endpoint, options, func(delta string) error {
		if err := start(); err != nil {
			return err
		}
		return writeChunk(chunk(gin.H{"content": delta}, nil))
	})
	if err != nil {
		runStatus, runError = "error", err
		if c.Request.Context().Err() != nil {
			runStatus = "cancelled"
			logEntry.ErrorCode = "client_cancelled"
			return
		}
		slog.Warn("openai api stream failed", "runId", runID, "endpointId", route.ID, "error", err)
		status, errorType, code, message := openAIUpstreamError(err)
		if !started {
			openAIError(c, status, errorType, code, message)
			return
		}
		logEntry.ErrorCode = code
		_ = writeChunk(gin.H{"error": gin.H{"message": message, "type": errorType, "param": nil, "code": code}})
		_, _ = fmt.Fprint(c.Writer, "data: [DONE]\n\n")
		c.Writer.Flush()
		return
	}
	if err := start(); err != nil {
		return
	}
	_ = writeChunk(chunk(gin.H{}, "stop"))
	if request.StreamOptions != nil && request.StreamOptions.IncludeUsage {
		_ = writeChunk(gin.H{
			"id":      completionID,
			"object":  "chat.completion.chunk",
			"created": created,
			"model":   responseModel,
			"choices": []gin.H{},
			"usage":   usageSnapshot(),
		})
	}
	_, _ = fmt.Fprint(c.Writer, "data: [DONE]\n\n")
	c.Writer.Flush()
}
