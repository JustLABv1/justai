package provider

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// "Sign in with ChatGPT" lets a person use their own ChatGPT plan instead of an
// API key. The access token is short-lived (one hour) and the refresh token
// rotates on every refresh, so the stored credential is a whole record rather
// than a single secret. Inference goes only to POST /v1/responses with
// store=false and stream=true; see
// https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations.
const (
	ChatGPTProviderType     = "chatgpt"
	ChatGPTIssuer           = "https://auth.openai.com"
	ChatGPTAuthorizeURL     = "https://auth.openai.com/api/accounts/authorize"
	ChatGPTTokenURL         = "https://auth.openai.com/api/accounts/oauth/token"
	ChatGPTResource         = "https://api.openai.com/v1"
	ChatGPTBaseURL          = "https://api.openai.com/v1"
	ChatGPTRegistrationID   = "dynamic_agent_client"
	ChatGPTPlanScope        = "chatgpt.tokens.use.direct"
	ChatGPTScopes           = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct"
	ChatGPTAgentName        = "JustAI"
	chatGPTRefreshLeeway    = 5 * time.Minute
	chatGPTDefaultLifetime  = time.Hour
	chatGPTFallbackPrompt   = "You are a helpful assistant."
	chatGPTMaxResponseBytes = 4 * 1024 * 1024
)

// ChatGPTCredential is the stored sign-in record. Its JSON shape follows the
// "Store credentials in a local file" record from OpenAI's documentation, so a
// record created by another tool for the same account can be imported.
type ChatGPTCredential struct {
	Email           string   `json:"email,omitempty"`
	Issuer          string   `json:"issuer,omitempty"`
	Subject         string   `json:"subject,omitempty"`
	ClientID        string   `json:"client_id"`
	ExtAgentHostID  string   `json:"ext_agent_host_id,omitempty"`
	IDToken         string   `json:"id_token,omitempty"`
	AccessToken     string   `json:"access_token"`
	RefreshToken    string   `json:"refresh_token"`
	TokenType       string   `json:"token_type,omitempty"`
	ExpiresIn       int64    `json:"expires_in,omitempty"`
	Scopes          []string `json:"scopes,omitempty"`
	SavedAt         string   `json:"saved_at,omitempty"`
	EarliestRefresh int64    `json:"earliest_refresh_at,omitempty"`
}

// ParseChatGPTCredential reads a stored or imported record and checks that it
// can be used for plan inference and later refreshes.
func ParseChatGPTCredential(raw string) (ChatGPTCredential, error) {
	var credential ChatGPTCredential
	if err := json.Unmarshal([]byte(strings.TrimSpace(raw)), &credential); err != nil {
		return credential, fmt.Errorf("the ChatGPT credential is not a valid sign-in record")
	}
	credential.ClientID = strings.TrimSpace(credential.ClientID)
	credential.AccessToken = strings.TrimSpace(credential.AccessToken)
	credential.RefreshToken = strings.TrimSpace(credential.RefreshToken)
	if credential.ClientID == "" || credential.ClientID == ChatGPTRegistrationID {
		return credential, fmt.Errorf("the ChatGPT sign-in record needs the issued client_id")
	}
	if credential.RefreshToken == "" {
		return credential, fmt.Errorf("the ChatGPT sign-in record has no refresh token; sign in again")
	}
	if len(credential.Scopes) > 0 && !containsString(credential.Scopes, ChatGPTPlanScope) {
		return credential, fmt.Errorf("the ChatGPT sign-in did not grant plan usage (%s)", ChatGPTPlanScope)
	}
	return credential, nil
}

// Encode serializes the record for encrypted storage.
func (c ChatGPTCredential) Encode() (string, error) {
	body, err := json.Marshal(c)
	if err != nil {
		return "", err
	}
	return string(body), nil
}

// ExpiresAt is when the access token stops working. Records without a
// timestamp are treated as expired so they are refreshed before use.
func (c ChatGPTCredential) ExpiresAt() time.Time {
	saved, err := time.Parse(time.RFC3339, c.SavedAt)
	if err != nil {
		return time.Time{}
	}
	lifetime := time.Duration(c.ExpiresIn) * time.Second
	if lifetime <= 0 {
		lifetime = chatGPTDefaultLifetime
	}
	return saved.Add(lifetime)
}

// NeedsRefresh reports whether the access token is missing or close to expiry.
func (c ChatGPTCredential) NeedsRefresh(now time.Time) bool {
	return c.AccessToken == "" || !now.Add(chatGPTRefreshLeeway).Before(c.ExpiresAt())
}

// ChatGPTTokenResponse is the OAuth token endpoint response.
type ChatGPTTokenResponse struct {
	AccessToken       string `json:"access_token"`
	RefreshToken      string `json:"refresh_token"`
	IDToken           string `json:"id_token"`
	TokenType         string `json:"token_type"`
	ExpiresIn         int64  `json:"expires_in"`
	Scope             string `json:"scope"`
	EarliestRefreshAt int64  `json:"earliest_refresh_at"`
}

// Apply merges a token response into the record. Refresh tokens rotate, so a
// returned refresh token always replaces the stored one.
func (c *ChatGPTCredential) Apply(token ChatGPTTokenResponse, now time.Time) {
	c.AccessToken = token.AccessToken
	if token.RefreshToken != "" {
		c.RefreshToken = token.RefreshToken
	}
	if token.IDToken != "" {
		c.IDToken = token.IDToken
	}
	c.TokenType = firstNonEmpty(token.TokenType, "Bearer")
	c.ExpiresIn = token.ExpiresIn
	if scopes := strings.Fields(token.Scope); len(scopes) > 0 {
		c.Scopes = scopes
	}
	c.EarliestRefresh = token.EarliestRefreshAt
	c.SavedAt = now.UTC().Format(time.RFC3339)
	if c.Issuer == "" {
		c.Issuer = ChatGPTIssuer
	}
}

// ChatGPTAuthError is an OAuth failure. Reauthenticate reports that the grant
// is gone and the person must sign in again.
type ChatGPTAuthError struct {
	Code           string
	Description    string
	Status         int
	Reauthenticate bool
}

func (e *ChatGPTAuthError) Error() string {
	if e.Reauthenticate {
		return "the ChatGPT sign-in has expired or was revoked; sign in with ChatGPT again"
	}
	message := firstNonEmpty(e.Description, e.Code, http.StatusText(e.Status))
	return fmt.Sprintf("ChatGPT sign-in failed (%d): %s", e.Status, message)
}

// ExchangeChatGPTCode trades an authorization code for tokens.
func ExchangeChatGPTCode(ctx context.Context, clientID, code, verifier, redirectURI string) (ChatGPTTokenResponse, error) {
	return chatGPTTokenRequest(ctx, url.Values{
		"grant_type":    {"authorization_code"},
		"client_id":     {clientID},
		"code":          {code},
		"code_verifier": {verifier},
		"redirect_uri":  {redirectURI},
		"resource":      {ChatGPTResource},
	})
}

// RefreshChatGPTCredential returns the record with a fresh access token. The
// scope parameter is omitted so the existing grant is kept. Callers must store
// the result, because the previous refresh token stops working.
func RefreshChatGPTCredential(ctx context.Context, credential ChatGPTCredential, now time.Time) (ChatGPTCredential, error) {
	token, err := chatGPTTokenRequest(ctx, url.Values{
		"grant_type":    {"refresh_token"},
		"client_id":     {credential.ClientID},
		"refresh_token": {credential.RefreshToken},
		"resource":      {ChatGPTResource},
	})
	if err != nil {
		return credential, err
	}
	credential.Apply(token, now)
	return credential, nil
}

var chatGPTTokenURL = ChatGPTTokenURL

func chatGPTTokenRequest(ctx context.Context, form url.Values) (ChatGPTTokenResponse, error) {
	var token ChatGPTTokenResponse
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, chatGPTTokenURL, strings.NewReader(form.Encode()))
	if err != nil {
		return token, err
	}
	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	request.Header.Set("Accept", "application/json")
	response, err := chatGPTHTTPClient(30 * time.Second).Do(request)
	if err != nil {
		return token, fmt.Errorf("ChatGPT sign-in service is unreachable: %w", err)
	}
	defer response.Body.Close()
	body, err := readLimited(response.Body, 1024*1024)
	if err != nil {
		return token, err
	}
	if response.StatusCode >= 300 {
		var failure struct {
			Error            any    `json:"error"`
			ErrorDescription string `json:"error_description"`
			Code             string `json:"code"`
			Detail           string `json:"detail"`
		}
		_ = json.Unmarshal(body, &failure)
		code := failure.Code
		switch typed := failure.Error.(type) {
		case string:
			code = firstNonEmpty(typed, code)
		case map[string]any:
			if value, ok := typed["code"].(string); ok {
				code = firstNonEmpty(value, code)
			}
			if value, ok := typed["message"].(string); ok && failure.ErrorDescription == "" {
				failure.ErrorDescription = value
			}
		}
		return token, &ChatGPTAuthError{
			Code:           code,
			Description:    firstNonEmpty(failure.ErrorDescription, failure.Detail),
			Status:         response.StatusCode,
			Reauthenticate: chatGPTGrantGone(code),
		}
	}
	if err := json.Unmarshal(body, &token); err != nil {
		return token, fmt.Errorf("ChatGPT sign-in returned an unreadable token response")
	}
	if token.AccessToken == "" {
		return token, fmt.Errorf("ChatGPT sign-in returned no access token")
	}
	return token, nil
}

func chatGPTGrantGone(code string) bool {
	switch code {
	case "invalid_grant", "invalid_refresh_token", "token_expired", "refresh_token_expired", "refresh_token_invalidated", "refresh_token_reused":
		return true
	}
	return false
}

// chatGPTHTTPClient talks only to OpenAI's public hosts, so private targets are
// never allowed regardless of the operator's private-target setting.
func chatGPTHTTPClient(timeout time.Duration) *http.Client {
	if chatGPTTestClient != nil {
		return chatGPTTestClient
	}
	return SafeHTTPClient(timeout, false)
}

// chatGPTTestClient lets tests reach a local fake of OpenAI's hosts.
var chatGPTTestClient *http.Client

// ChatGPTHTTPClient is the public-only client used for the sign-in service,
// including ID-token verification.
func ChatGPTHTTPClient() *http.Client {
	return chatGPTHTTPClient(30 * time.Second)
}

// --- Inference -------------------------------------------------------------

// chatGPTInput converts the provider-neutral history into Responses input
// items. System messages are rejected on this route, so they become the
// instructions field.
func chatGPTInput(messages []ToolMessage) (string, []map[string]any) {
	instructions := []string{}
	input := make([]map[string]any, 0, len(messages))
	for _, message := range messages {
		switch message.Role {
		case "system", "developer":
			if text := strings.TrimSpace(message.Content); text != "" {
				instructions = append(instructions, text)
			}
			for _, part := range message.ContentParts {
				if part.Type == "text" && strings.TrimSpace(part.Text) != "" {
					instructions = append(instructions, part.Text)
				}
			}
		case "tool":
			input = append(input, map[string]any{
				"type":    "function_call_output",
				"call_id": message.ToolCallID,
				"output":  message.Content,
			})
		case "assistant":
			if text := strings.TrimSpace(message.Content); text != "" && len(message.ToolCalls) == 0 {
				input = append(input, map[string]any{"role": "assistant", "content": message.Content})
			}
			for _, call := range message.ToolCalls {
				arguments := call.Arguments
				if strings.TrimSpace(arguments) == "" {
					arguments = "{}"
				}
				input = append(input, map[string]any{
					"type":      "function_call",
					"call_id":   call.ID,
					"name":      call.Name,
					"arguments": arguments,
				})
			}
		default:
			content := chatGPTUserContent(message.Content, message.ContentParts)
			if len(content) > 0 {
				input = append(input, map[string]any{"role": "user", "content": content})
			}
		}
	}
	prompt := strings.TrimSpace(strings.Join(instructions, "\n\n"))
	if prompt == "" {
		prompt = chatGPTFallbackPrompt
	}
	return prompt, input
}

func chatGPTUserContent(text string, parts []MessageContentPart) []map[string]any {
	content := make([]map[string]any, 0, len(parts)+1)
	if strings.TrimSpace(text) != "" {
		content = append(content, map[string]any{"type": "input_text", "text": text})
	}
	for _, part := range parts {
		switch part.Type {
		case "text":
			if strings.TrimSpace(part.Text) != "" {
				content = append(content, map[string]any{"type": "input_text", "text": part.Text})
			}
		case "image_url":
			if part.ImageURL != nil && part.ImageURL.URL != "" {
				item := map[string]any{"type": "input_image", "image_url": part.ImageURL.URL}
				if part.ImageURL.Detail != "" {
					item["detail"] = part.ImageURL.Detail
				}
				content = append(content, item)
			}
		}
	}
	return content
}

func chatGPTTools(tools []ToolDefinition) []map[string]any {
	result := make([]map[string]any, 0, len(tools))
	for _, tool := range tools {
		parameters := tool.Parameters
		if len(parameters) == 0 {
			parameters = json.RawMessage(`{"type":"object","properties":{}}`)
		}
		result = append(result, map[string]any{
			"type":        "function",
			"name":        tool.Name,
			"description": tool.Description,
			"parameters":  json.RawMessage(parameters),
		})
	}
	return result
}

func streamChatGPT(ctx context.Context, endpoint Endpoint, options ChatOptions, onDelta DeltaFunc) error {
	messages := make([]ToolMessage, 0, len(options.Messages))
	for _, message := range options.Messages {
		messages = append(messages, ToolMessage{Role: message.Role, Content: message.Content, ContentParts: message.ContentParts})
	}
	return streamChatGPTResponses(ctx, endpoint, ToolChatOptions{Messages: messages, Model: options.Model, OnUsage: options.OnUsage}, func(event ToolChatEvent) error {
		if event.Delta != "" {
			return onDelta(event.Delta)
		}
		return nil
	}, false)
}

// streamChatGPTResponses calls the Responses API. Optional settings that the
// plan route rejects (temperature, max_output_tokens, metadata, ...) are never
// sent; history is always sent in full because store=false keeps nothing on
// OpenAI's side.
func streamChatGPTResponses(ctx context.Context, endpoint Endpoint, options ToolChatOptions, onEvent func(ToolChatEvent) error, withTools bool) (err error) {
	if report := endpoint.ChatGPTPlan; report != nil {
		var usage *Usage
		onUsage := options.OnUsage
		options.OnUsage = func(value Usage) {
			usage = &value
			if onUsage != nil {
				onUsage(value)
			}
		}
		defer func() {
			if limited := errors.Is(err, ErrChatGPTUsageLimit); limited || usage != nil {
				report(ChatGPTPlanEvent{Usage: usage, LimitReached: limited})
			}
		}()
	}
	if strings.TrimSpace(endpoint.Credential) == "" {
		return fmt.Errorf("the ChatGPT endpoint is not signed in")
	}
	model := firstNonEmpty(options.Model, endpoint.ChatModel)
	if model == "" {
		return fmt.Errorf("choose a ChatGPT model for this endpoint")
	}
	instructions, input := chatGPTInput(options.Messages)
	payload := map[string]any{
		"model":        model,
		"instructions": instructions,
		"input":        input,
		"store":        false,
		"stream":       true,
	}
	// Tools and instructions repeat on every round of a tool loop. A stable
	// cache key routes those requests to the same prompt cache, and cached
	// input counts far less against the plan's usage limit.
	if key := strings.TrimSpace(options.CacheKey); key != "" {
		payload["prompt_cache_key"] = key
	}
	reasoning := map[string]any{}
	if endpoint.ReasoningEffort != "" {
		reasoning["effort"] = endpoint.ReasoningEffort
	}
	if endpoint.OnReasoning != nil {
		reasoning["summary"] = "auto"
	}
	if len(reasoning) > 0 {
		payload["reasoning"] = reasoning
	}
	if withTools && len(options.Tools) > 0 {
		payload["tools"] = chatGPTTools(options.Tools)
		payload["tool_choice"] = "auto"
		payload["parallel_tool_calls"] = true
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, joinURL(endpoint, "/responses"), bytes.NewReader(body))
	if err != nil {
		return err
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Accept", "text/event-stream")
	request.Header.Set("Authorization", "Bearer "+endpoint.Credential)
	timeout := time.Duration(endpoint.TimeoutSeconds) * time.Second
	if timeout <= 0 {
		timeout = 120 * time.Second
	}
	// The ChatGPT route is a fixed public OpenAI URL; private targets are
	// never needed here.
	if err := validateRequestURL(request.URL.String(), chatGPTTestClient != nil); err != nil {
		return err
	}
	response, err := chatGPTHTTPClient(timeout).Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode >= 300 {
		return chatGPTResponseError(response)
	}
	return parseChatGPTStream(response.Body, options.OnUsage, endpoint.reason, onEvent)
}

type chatGPTStreamEvent struct {
	Type     string          `json:"type"`
	Delta    string          `json:"delta"`
	Item     json.RawMessage `json:"item"`
	Code     string          `json:"code"`
	Message  string          `json:"message"`
	Error    *chatGPTError   `json:"error"`
	Response *struct {
		Error             *chatGPTError `json:"error"`
		IncompleteDetails *struct {
			Reason string `json:"reason"`
		} `json:"incomplete_details"`
		Usage *struct {
			InputTokens        int64 `json:"input_tokens"`
			OutputTokens       int64 `json:"output_tokens"`
			TotalTokens        int64 `json:"total_tokens"`
			InputTokensDetails *struct {
				CachedTokens int64 `json:"cached_tokens"`
			} `json:"input_tokens_details"`
		} `json:"usage"`
	} `json:"response"`
}

type chatGPTError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
	Param   string `json:"param"`
}

func parseChatGPTStream(body io.Reader, onUsage UsageFunc, onReasoning DeltaFunc, onEvent func(ToolChatEvent) error) error {
	scanner := bufio.NewScanner(body)
	scanner.Buffer(make([]byte, 1024), chatGPTMaxResponseBytes)
	seenContent, seenReasoning := false, false
	completed := false
	calls := []ToolCall{}
	var data strings.Builder
	handle := func(raw string) error {
		raw = strings.TrimSpace(raw)
		if raw == "" || raw == "[DONE]" {
			return nil
		}
		var event chatGPTStreamEvent
		if err := json.Unmarshal([]byte(raw), &event); err != nil {
			return nil
		}
		switch event.Type {
		case "response.output_text.delta":
			if event.Delta != "" {
				seenContent = true
				return onEvent(ToolChatEvent{Delta: event.Delta})
			}
		case "response.reasoning_summary_text.delta":
			seenReasoning = true
			return onReasoning(event.Delta)
		case "response.reasoning_summary_part.added":
			if seenReasoning {
				return onReasoning("\n\n")
			}
		case "response.output_item.done":
			var item struct {
				Type      string `json:"type"`
				CallID    string `json:"call_id"`
				Name      string `json:"name"`
				Arguments string `json:"arguments"`
			}
			if json.Unmarshal(event.Item, &item) == nil && item.Type == "function_call" {
				calls = append(calls, ToolCall{ID: item.CallID, Name: item.Name, Arguments: item.Arguments})
			}
		case "response.completed":
			completed = true
			if event.Response != nil && event.Response.Usage != nil && onUsage != nil {
				usage := event.Response.Usage
				value := Usage{InputTokens: usage.InputTokens, OutputTokens: usage.OutputTokens, TotalTokens: usage.TotalTokens}
				if usage.InputTokensDetails != nil {
					value.CachedInputTokens = usage.InputTokensDetails.CachedTokens
				}
				onUsage(value)
			}
		case "response.failed":
			var failure *chatGPTError
			if event.Response != nil {
				failure = event.Response.Error
			}
			return chatGPTFailure(0, failure, "the ChatGPT response failed")
		case "response.incomplete":
			reason := ""
			if event.Response != nil && event.Response.IncompleteDetails != nil {
				reason = event.Response.IncompleteDetails.Reason
			}
			if reason == "max_output_tokens" && seenContent {
				// The answer was cut short but is still usable.
				completed = true
				return nil
			}
			return fmt.Errorf("%w: the ChatGPT response is incomplete (%s)", ErrNoChatContent, firstNonEmpty(reason, "unknown reason"))
		case "error":
			failure := event.Error
			if failure == nil {
				failure = &chatGPTError{Code: event.Code, Message: event.Message}
			}
			return chatGPTFailure(0, failure, "the ChatGPT stream reported an error")
		}
		return nil
	}
	for scanner.Scan() {
		line := scanner.Text()
		if strings.TrimSpace(line) == "" {
			if data.Len() > 0 {
				if err := handle(data.String()); err != nil {
					return err
				}
				data.Reset()
			}
			continue
		}
		if strings.HasPrefix(line, "data:") {
			if data.Len() > 0 {
				data.WriteString("\n")
			}
			data.WriteString(strings.TrimPrefix(strings.TrimPrefix(line, "data:"), " "))
		}
	}
	if data.Len() > 0 {
		if err := handle(data.String()); err != nil {
			return err
		}
	}
	if err := scanner.Err(); err != nil {
		return err
	}
	if !completed {
		return fmt.Errorf("the ChatGPT stream ended before the response was completed")
	}
	if len(calls) > 0 {
		return onEvent(ToolChatEvent{ToolCalls: calls})
	}
	if !seenContent {
		return ErrNoChatContentOrToolCalls
	}
	return nil
}

func chatGPTResponseError(response *http.Response) error {
	body, _ := readLimited(response.Body, 8192)
	var payload struct {
		Error  *chatGPTError `json:"error"`
		Detail string        `json:"detail"`
	}
	_ = json.Unmarshal(body, &payload)
	if payload.Error == nil && payload.Detail != "" {
		payload.Error = &chatGPTError{Message: payload.Detail}
	}
	if payload.Error == nil {
		payload.Error = &chatGPTError{Message: strings.TrimSpace(string(body))}
	}
	return chatGPTFailure(response.StatusCode, payload.Error, http.StatusText(response.StatusCode))
}

// ErrChatGPTUsageLimit means OpenAI refused the request because the plan's
// usage limit for this app or account is reached. OpenAI does not say when it
// resets.
var ErrChatGPTUsageLimit = errors.New("the ChatGPT plan's usage limit is reached; check usage at https://chatgpt.com/settings/usage and try again later")

// ChatGPTPlanEvent reports what one request did to the person's plan: the
// tokens it used, when OpenAI sent usage, and whether the usage limit stopped
// it.
type ChatGPTPlanEvent struct {
	Usage        *Usage
	LimitReached bool
}

// ErrChatGPTUnauthorized means the access token was rejected; the server can
// refresh the sign-in and retry once.
var ErrChatGPTUnauthorized = errors.New("the ChatGPT access token was rejected")

func chatGPTFailure(status int, failure *chatGPTError, fallback string) error {
	if failure == nil {
		failure = &chatGPTError{}
	}
	message := firstNonEmpty(failure.Message, fallback)
	var cause error
	switch failure.Code {
	case "subscription_sharing_user_not_eligible":
		message = "this ChatGPT account's plan cannot be used in other apps"
	case "subscription_sharing_usage_limit_exceeded":
		cause = ErrChatGPTUsageLimit
	case "subscription_sharing_usage_unavailable", "subscription_sharing_user_unavailable":
		message = "ChatGPT plan usage is temporarily unavailable; try again shortly"
	case "subscription_sharing_unsupported_capability":
		message = "ChatGPT plan usage does not support this request"
		if failure.Param != "" {
			message += " (" + failure.Param + ")"
		}
	case "subscription_sharing_invalid_user", "chatpass_v2_scope_not_authorized", "chatpass_v2_invalid_authorization_context":
		message = "the ChatGPT sign-in is not authorized for plan usage; sign in with ChatGPT again"
	}
	if status == http.StatusUnauthorized {
		return fmt.Errorf("%w: %s", ErrChatGPTUnauthorized, message)
	}
	if cause != nil {
		if status > 0 {
			return fmt.Errorf("provider request failed (%d): %w", status, cause)
		}
		return fmt.Errorf("provider request failed: %w", cause)
	}
	if status > 0 {
		return fmt.Errorf("provider request failed (%d): %s", status, message)
	}
	return fmt.Errorf("provider request failed: %s", message)
}

// discoverChatGPTModels lists the signed-in account's model catalog.
func discoverChatGPTModels(ctx context.Context, endpoint Endpoint) ([]ChatModel, error) {
	if strings.TrimSpace(endpoint.Credential) == "" {
		return nil, fmt.Errorf("the ChatGPT endpoint is not signed in")
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, joinURL(endpoint, "/models"), nil)
	if err != nil {
		return nil, err
	}
	request.Header.Set("Accept", "application/json")
	request.Header.Set("Authorization", "Bearer "+endpoint.Credential)
	response, err := chatGPTHTTPClient(30 * time.Second).Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode >= 300 {
		return nil, chatGPTResponseError(response)
	}
	var payload struct {
		Models []struct {
			Slug        string `json:"slug"`
			DisplayName string `json:"display_name"`
			Visibility  string `json:"visibility"`
		} `json:"models"`
		Data []struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	body, err := readLimited(response.Body, chatGPTMaxResponseBytes)
	if err != nil {
		return nil, err
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, fmt.Errorf("decode ChatGPT model catalog: %w", err)
	}
	models := []ChatModel{}
	for _, item := range payload.Models {
		if item.Slug == "" || (item.Visibility != "" && item.Visibility != "list") {
			continue
		}
		models = append(models, ChatModel{ID: item.Slug, Name: item.DisplayName, OwnedBy: "ChatGPT"})
	}
	for _, item := range payload.Data {
		if item.ID != "" {
			models = append(models, ChatModel{ID: item.ID, OwnedBy: "ChatGPT"})
		}
	}
	return normalizeModels(models, endpoint.ChatModel), nil
}

func readLimited(reader io.Reader, limit int64) ([]byte, error) {
	body, err := io.ReadAll(io.LimitReader(reader, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(body)) > limit {
		return nil, fmt.Errorf("provider response is too large")
	}
	return body, nil
}

func containsString(values []string, wanted string) bool {
	for _, value := range values {
		if value == wanted {
			return true
		}
	}
	return false
}
