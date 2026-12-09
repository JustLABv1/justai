package server

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"

	"justai-backend/config"
)

// fakeChatProvider is an OpenAI-compatible upstream that streams a fixed
// answer with usage and remembers the last request it received.
func fakeChatProvider(t *testing.T, lastRequest *map[string]any) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/v1/models":
			_, _ = io.WriteString(w, `{"data":[{"id":"small"},{"id":"large"}]}`)
		case r.URL.Path == "/v1/chat/completions":
			var body map[string]any
			_ = json.NewDecoder(r.Body).Decode(&body)
			*lastRequest = body
			if body["model"] == "too-long" {
				w.WriteHeader(http.StatusBadRequest)
				_, _ = io.WriteString(w, `{"error":{"message":"maximum context length exceeded"}}`)
				return
			}
			w.Header().Set("Content-Type", "text/event-stream")
			for _, piece := range []string{"Hal", "lo"} {
				_, _ = fmt.Fprintf(w, "data: {\"choices\":[{\"delta\":{\"content\":%q}}]}\n\n", piece)
			}
			_, _ = io.WriteString(w, "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"stop\"}]}\n\n")
			_, _ = io.WriteString(w, "data: {\"choices\":[],\"usage\":{\"prompt_tokens\":7,\"completion_tokens\":2,\"total_tokens\":9}}\n\n")
			_, _ = io.WriteString(w, "data: [DONE]\n\n")
		default:
			http.NotFound(w, r)
		}
	}))
}

func TestOpenAICompatibleAPIIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	var upstreamRequest map[string]any
	upstream := fakeChatProvider(t, &upstreamRequest)
	defer upstream.Close()

	app := New(config.Config{JWTSecret: []byte("integration-secret-integration-secret"), EncryptionKey: []byte("0123456789abcdef0123456789abcdef"), AllowPrivate: true}, db)
	router := app.Router()

	userID, orgID, otherOrgID := uuid.New(), uuid.New(), uuid.New()
	for _, q := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.org', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab'), ($2, 'Other', 'other')`, []any{orgID, otherOrgID}},
		{`INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1, $2, 'member')`, []any{orgID, userID}},
		{`INSERT INTO endpoint_settings (scope_type, provider_type, name, base_url, chat_model, capabilities, is_default) VALUES ('global', 'openai-compatible', 'Lab Gateway', $1, 'small', '{"chat":true}', TRUE)`, []any{upstream.URL + "/v1"}},
		// Another workspace's endpoint must stay invisible.
		{`INSERT INTO endpoint_settings (scope_type, scope_id, provider_type, name, base_url, chat_model, capabilities) VALUES ('organization', $1, 'openai-compatible', 'Secret Gateway', $2, 'x', '{"chat":true}')`, []any{otherOrgID, upstream.URL + "/v1"}},
	} {
		if _, err := db.ExecContext(ctx, q.query, q.args...); err != nil {
			t.Fatal(err)
		}
	}
	session, err := app.Tokens.Issue(userID, "ada@example.org", false)
	if err != nil {
		t.Fatal(err)
	}

	do := func(method, path, bearer, body string, headers ...string) *httptest.ResponseRecorder {
		t.Helper()
		var reader io.Reader
		if body != "" {
			reader = strings.NewReader(body)
		}
		request := httptest.NewRequest(method, path, reader)
		request.Header.Set("Content-Type", "application/json")
		request.Header.Set("User-Agent", "test-client/1.0")
		if bearer != "" {
			request.Header.Set("Authorization", "Bearer "+bearer)
		}
		for index := 0; index+1 < len(headers); index += 2 {
			request.Header.Set(headers[index], headers[index+1])
		}
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, request)
		return recorder
	}

	// The API is opt-in: tokens cannot be created and requests are refused
	// until a platform administrator turns it on.
	if rec := do(http.MethodPost, "/api/v1/api-tokens", session, `{"name":"n8n"}`); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("create while disabled = %d %s", rec.Code, rec.Body.String())
	}
	if rec := do(http.MethodGet, "/api/v1/openai/models", "jai_whatever", ""); rec.Code != http.StatusForbidden || !strings.Contains(rec.Body.String(), "api_access_disabled") {
		t.Fatalf("models while disabled = %d %s", rec.Code, rec.Body.String())
	}
	if _, err := db.ExecContext(ctx, `UPDATE platform_settings SET api_access_enabled = TRUE`); err != nil {
		t.Fatal(err)
	}

	rec := do(http.MethodPost, "/api/v1/api-tokens", session, `{"name":"n8n","expiresInDays":30}`, "X-Organization-ID", orgID.String())
	if rec.Code != http.StatusCreated {
		t.Fatalf("create = %d %s", rec.Code, rec.Body.String())
	}
	var created struct {
		Secret string   `json:"secret"`
		Token  apiToken `json:"token"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(created.Secret, "jai_") || created.Token.OrganizationName != "Lab" || created.Token.ExpiresAt == nil {
		t.Fatalf("created = %+v", created)
	}
	var stored string
	if err := db.QueryRowContext(ctx, `SELECT token_hash FROM personal_api_tokens WHERE id = $1`, created.Token.ID).Scan(&stored); err != nil || stored == created.Secret || stored != hashAPIToken(created.Secret) {
		t.Fatalf("only the hash may be stored: %q %v", stored, err)
	}
	// A session cannot use the OpenAI API, and a token cannot use the app API.
	if rec := do(http.MethodGet, "/api/v1/openai/models", session, ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("session on API = %d", rec.Code)
	}
	if rec := do(http.MethodGet, "/api/v1/api-tokens", created.Secret, ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("token on app API = %d", rec.Code)
	}
	if rec := do(http.MethodGet, "/api/v1/openai/models", "jai_wrong", ""); rec.Code != http.StatusUnauthorized || !strings.Contains(rec.Body.String(), "invalid_api_key") {
		t.Fatalf("wrong token = %d %s", rec.Code, rec.Body.String())
	}

	rec = do(http.MethodGet, "/api/v1/openai/models", created.Secret, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("models = %d %s", rec.Code, rec.Body.String())
	}
	var models struct {
		Data []openAIModel `json:"data"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &models)
	ids := []string{}
	for _, model := range models.Data {
		ids = append(ids, model.ID)
	}
	if strings.Join(ids, ",") != "default,lab-gateway/large,lab-gateway/small" {
		t.Fatalf("model ids = %v", ids)
	}
	if rec := do(http.MethodGet, "/api/v1/openai/models/lab-gateway/large", created.Secret, ""); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"id":"lab-gateway/large"`) {
		t.Fatalf("get model = %d %s", rec.Code, rec.Body.String())
	}

	// Non-streaming completion with an explicit model.
	rec = do(http.MethodPost, "/api/v1/openai/chat/completions", created.Secret, `{"model":"lab-gateway/large","messages":[{"role":"system","content":"Kurz."},{"role":"user","content":"Hallo?"}],"max_tokens":50,"temperature":0.2}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("completion = %d %s", rec.Code, rec.Body.String())
	}
	var completion struct {
		Object  string `json:"object"`
		Model   string `json:"model"`
		Choices []struct {
			Message struct {
				Role    string `json:"role"`
				Content string `json:"content"`
			} `json:"message"`
			FinishReason string `json:"finish_reason"`
		} `json:"choices"`
		Usage struct {
			TotalTokens int64 `json:"total_tokens"`
		} `json:"usage"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &completion); err != nil {
		t.Fatal(err)
	}
	if completion.Object != "chat.completion" || completion.Model != "lab-gateway/large" || len(completion.Choices) != 1 || completion.Choices[0].Message.Content != "Hallo" || completion.Usage.TotalTokens != 9 {
		t.Fatalf("completion = %+v", completion)
	}
	if upstreamRequest["model"] != "large" || upstreamRequest["max_tokens"] != float64(50) || upstreamRequest["temperature"] != 0.2 {
		t.Fatalf("upstream request = %v", upstreamRequest)
	}

	// Streaming with usage, through the workspace default.
	rec = do(http.MethodPost, "/api/v1/openai/chat/completions", created.Secret, `{"model":"default","stream":true,"stream_options":{"include_usage":true},"messages":[{"role":"user","content":"Hallo?"}]}`)
	if rec.Code != http.StatusOK || !strings.HasPrefix(rec.Header().Get("Content-Type"), "text/event-stream") {
		t.Fatalf("stream = %d %s", rec.Code, rec.Body.String())
	}
	var text strings.Builder
	sawUsage, sawDone, sawStop := false, false, false
	scanner := bufio.NewScanner(strings.NewReader(rec.Body.String()))
	for scanner.Scan() {
		line := strings.TrimPrefix(scanner.Text(), "data: ")
		if line == "" {
			continue
		}
		if line == "[DONE]" {
			sawDone = true
			continue
		}
		var chunk struct {
			Object  string `json:"object"`
			Choices []struct {
				Delta struct {
					Content string `json:"content"`
				} `json:"delta"`
				FinishReason *string `json:"finish_reason"`
			} `json:"choices"`
			Usage *struct {
				TotalTokens int64 `json:"total_tokens"`
			} `json:"usage"`
		}
		if err := json.Unmarshal([]byte(line), &chunk); err != nil || chunk.Object != "chat.completion.chunk" {
			t.Fatalf("bad chunk %q: %v", line, err)
		}
		for _, choice := range chunk.Choices {
			text.WriteString(choice.Delta.Content)
			if choice.FinishReason != nil && *choice.FinishReason == "stop" {
				sawStop = true
			}
		}
		if chunk.Usage != nil && chunk.Usage.TotalTokens == 9 {
			sawUsage = true
		}
	}
	if text.String() != "Hallo" || !sawUsage || !sawDone || !sawStop {
		t.Fatalf("stream text=%q usage=%v stop=%v done=%v\n%s", text.String(), sawUsage, sawStop, sawDone, rec.Body.String())
	}
	if upstreamRequest["model"] != "small" {
		t.Fatalf("default model = %v", upstreamRequest["model"])
	}

	// Provider rejections are passed on as client errors.
	rec = do(http.MethodPost, "/api/v1/openai/chat/completions", created.Secret, `{"model":"lab-gateway/too-long","messages":[{"role":"user","content":"x"}]}`)
	if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), "maximum context length") {
		t.Fatalf("upstream 400 = %d %s", rec.Code, rec.Body.String())
	}
	// Tools are refused instead of silently ignored.
	rec = do(http.MethodPost, "/api/v1/openai/chat/completions", created.Secret, `{"model":"default","messages":[{"role":"user","content":"x"}],"tools":[{"type":"function","function":{"name":"f"}}]}`)
	if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), "tools_not_supported") {
		t.Fatalf("tools = %d %s", rec.Code, rec.Body.String())
	}
	// Endpoints of other workspaces cannot be addressed.
	rec = do(http.MethodPost, "/api/v1/openai/chat/completions", created.Secret, `{"model":"secret-gateway/x","messages":[{"role":"user","content":"x"}]}`)
	// The name is unknown here, so it goes unchanged to this workspace's
	// default endpoint instead of to the other workspace's gateway.
	if rec.Code != http.StatusOK || upstreamRequest["model"] != "secret-gateway/x" {
		t.Fatalf("other workspace = %d %v", rec.Code, upstreamRequest["model"])
	}

	// Every request is a chat run of the token, counted in usage.
	var runs, tokens int64
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*), COALESCE(SUM(total_tokens), 0) FROM chat_runs WHERE api_token_id = $1 AND conversation_id IS NULL AND status = 'complete'`, created.Token.ID).Scan(&runs, &tokens); err != nil || runs != 3 || tokens != 27 {
		t.Fatalf("runs=%d tokens=%d err=%v", runs, tokens, err)
	}
	summary, err := app.memberUsage(ctx, orgID, userID)
	if err != nil || summary.TotalTokens < 27 {
		t.Fatalf("usage = %+v %v", summary, err)
	}

	// The monthly usage limit applies to the API as well.
	if _, err := db.ExecContext(ctx, `INSERT INTO organization_member_usage_limits (organization_id, user_id, monthly_token_limit) VALUES ($1, $2, 10)`, orgID, userID); err != nil {
		t.Fatal(err)
	}
	rec = do(http.MethodPost, "/api/v1/openai/chat/completions", created.Secret, `{"model":"default","messages":[{"role":"user","content":"x"}]}`)
	if rec.Code != http.StatusTooManyRequests || !strings.Contains(rec.Body.String(), "usage_limit_reached") {
		t.Fatalf("limit = %d %s", rec.Code, rec.Body.String())
	}
	if _, err := db.ExecContext(ctx, `DELETE FROM organization_member_usage_limits`); err != nil {
		t.Fatal(err)
	}

	// Leaving the workspace ends the token's access.
	if _, err := db.ExecContext(ctx, `DELETE FROM organization_members WHERE user_id = $1`, userID); err != nil {
		t.Fatal(err)
	}
	if rec := do(http.MethodGet, "/api/v1/openai/models", created.Secret, ""); rec.Code != http.StatusForbidden {
		t.Fatalf("after leaving = %d %s", rec.Code, rec.Body.String())
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1, $2, 'member')`, orgID, userID); err != nil {
		t.Fatal(err)
	}

	// The owner sees statistics and the usage log, including refused requests.
	// Failed sign-ins (no or a foreign token) are not attributed to a token.
	rec = do(http.MethodGet, "/api/v1/api-tokens/"+created.Token.ID.String()+"/usage", session, "", "X-Organization-ID", orgID.String())
	if rec.Code != http.StatusOK {
		t.Fatalf("usage = %d %s", rec.Code, rec.Body.String())
	}
	var detail apiTokenUsageDetail
	if err := json.Unmarshal(rec.Body.Bytes(), &detail); err != nil {
		t.Fatal(err)
	}
	var dayRequests, dayErrors, dayTokens int64
	for _, day := range detail.Days {
		dayRequests += day.Requests
		dayErrors += day.Errors
		dayTokens += day.TotalTokens
	}
	if len(detail.Days) != apiTokenUsageDays || dayRequests != 8 || dayErrors != 3 || dayTokens != 27 {
		t.Fatalf("days: %d days, %d requests, %d errors, %d tokens", len(detail.Days), dayRequests, dayErrors, dayTokens)
	}
	if len(detail.Requests) != 8 || detail.NextBefore != "" {
		t.Fatalf("log has %d entries: %+v", len(detail.Requests), detail.Requests)
	}
	codes := map[string]int{}
	sawStreamUsage := false
	for _, entry := range detail.Requests {
		codes[entry.ErrorCode]++
		if entry.ClientIP == "" || entry.UserAgent != "test-client/1.0" {
			t.Fatalf("entry without client: %+v", entry)
		}
		if entry.Stream && entry.TotalTokens != nil && *entry.TotalTokens == 9 && entry.Model == "lab-gateway/small" {
			sawStreamUsage = true
		}
	}
	if codes["tools_not_supported"] != 1 || codes["usage_limit_reached"] != 1 || codes["upstream_rejected"] != 1 || codes[""] != 5 || !sawStreamUsage {
		t.Fatalf("log codes = %v stream=%v", codes, sawStreamUsage)
	}
	if len(detail.Clients) != 1 || detail.Clients[0].Requests != 8 {
		t.Fatalf("clients = %+v", detail.Clients)
	}
	foundModel := false
	for _, model := range detail.Models {
		if model.Model == "lab-gateway/large" && model.Requests == 1 && model.Tokens == 9 {
			foundModel = true
		}
	}
	if !foundModel {
		t.Fatalf("models = %+v", detail.Models)
	}
	if len(detail.Events) != 1 || detail.Events[0].Action != "api_token.created" || !detail.Events[0].ByOwner {
		t.Fatalf("events = %+v", detail.Events)
	}
	// Someone else cannot read the token's usage.
	otherUser := uuid.New()
	if _, err := db.ExecContext(ctx, `INSERT INTO users (id, email, display_name) VALUES ($1, 'bob@example.org', 'Bob')`, otherUser); err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1, $2, 'owner')`, orgID, otherUser); err != nil {
		t.Fatal(err)
	}
	otherSession, _ := app.Tokens.Issue(otherUser, "bob@example.org", false)
	if rec := do(http.MethodGet, "/api/v1/api-tokens/"+created.Token.ID.String()+"/usage", otherSession, "", "X-Organization-ID", orgID.String()); rec.Code != http.StatusNotFound {
		t.Fatalf("foreign usage = %d", rec.Code)
	}
	if rec := do(http.MethodGet, "/api/v1/admin/api-tokens", otherSession, ""); rec.Code != http.StatusForbidden {
		t.Fatalf("admin list as member = %d", rec.Code)
	}

	// Listing shows the token without its secret; revoking ends it.
	rec = do(http.MethodGet, "/api/v1/api-tokens", session, "", "X-Organization-ID", orgID.String())
	if rec.Code != http.StatusOK || strings.Contains(rec.Body.String(), created.Secret) || !strings.Contains(rec.Body.String(), created.Token.Prefix) || !strings.Contains(rec.Body.String(), `"enabled":true`) || !strings.Contains(rec.Body.String(), `"lastUsedAt"`) {
		t.Fatalf("list = %d %s", rec.Code, rec.Body.String())
	}
	var listed struct {
		Tokens []apiToken `json:"tokens"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &listed)
	if len(listed.Tokens) != 1 || listed.Tokens[0].Usage.Requests30d != 8 || listed.Tokens[0].Usage.Errors30d != 3 || listed.Tokens[0].Usage.Tokens30d != 27 || listed.Tokens[0].Usage.Completions != 4 || listed.Tokens[0].Usage.LastRequestAt == nil {
		t.Fatalf("listed usage = %+v", listed.Tokens)
	}
	if rec := do(http.MethodDelete, "/api/v1/api-tokens/"+created.Token.ID.String(), session, "", "X-Organization-ID", orgID.String()); rec.Code != http.StatusOK {
		t.Fatalf("revoke = %d %s", rec.Code, rec.Body.String())
	}
	if rec := do(http.MethodGet, "/api/v1/openai/models", created.Secret, ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("after revoke = %d", rec.Code)
	}
	var audited int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM audit_events WHERE action IN ('api_token.created', 'api_token.revoked') AND resource_id = $1`, created.Token.ID).Scan(&audited); err != nil || audited != 2 {
		t.Fatalf("audit events = %d %v", audited, err)
	}

	// A revoked token stays in its owner's list with its usage.
	rec = do(http.MethodGet, "/api/v1/api-tokens", session, "", "X-Organization-ID", orgID.String())
	listed.Tokens = nil
	_ = json.Unmarshal(rec.Body.Bytes(), &listed)
	if len(listed.Tokens) != 1 || listed.Tokens[0].RevokedAt == nil || listed.Tokens[0].RevokedByAdmin || listed.Tokens[0].Usage.Requests30d != 8 {
		t.Fatalf("revoked token in list = %+v", listed.Tokens)
	}

	// Platform administrators see every token with its owner and usage, and
	// can revoke any token.
	adminID := uuid.New()
	if _, err := db.ExecContext(ctx, `INSERT INTO users (id, email, display_name, is_platform_admin) VALUES ($1, 'root@example.org', 'Root', TRUE)`, adminID); err != nil {
		t.Fatal(err)
	}
	adminSession, _ := app.Tokens.Issue(adminID, "root@example.org", true)
	rec = do(http.MethodPost, "/api/v1/api-tokens", session, `{"name":"VS Code"}`, "X-Organization-ID", orgID.String())
	var second struct {
		Secret string   `json:"secret"`
		Token  apiToken `json:"token"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &second); err != nil || rec.Code != http.StatusCreated {
		t.Fatalf("second token = %d %s", rec.Code, rec.Body.String())
	}
	rec = do(http.MethodGet, "/api/v1/admin/api-tokens?status=active", adminSession, "")
	var adminList struct {
		Tokens  []apiTokenAdminItem     `json:"tokens"`
		Total   int64                   `json:"total"`
		Summary apiTokenPlatformSummary `json:"summary"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &adminList); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("admin list = %d %s", rec.Code, rec.Body.String())
	}
	if adminList.Total != 1 || adminList.Tokens[0].ID != second.Token.ID || adminList.Tokens[0].OwnerEmail != "ada@example.org" || adminList.Tokens[0].Status != "active" {
		t.Fatalf("active tokens = %+v", adminList)
	}
	if adminList.Summary.ActiveTokens != 1 || adminList.Summary.Owners != 1 || adminList.Summary.Requests30d != 8 || adminList.Summary.Errors30d != 3 || adminList.Summary.Tokens30d != 27 {
		t.Fatalf("summary = %+v", adminList.Summary)
	}
	rec = do(http.MethodGet, "/api/v1/admin/api-tokens?query=ada&status=revoked", adminSession, "")
	_ = json.Unmarshal(rec.Body.Bytes(), &adminList)
	if adminList.Total != 1 || adminList.Tokens[0].ID != created.Token.ID || adminList.Tokens[0].Usage.Requests30d != 8 || adminList.Tokens[0].LastUsedIP == "" {
		t.Fatalf("revoked tokens = %+v", adminList.Tokens)
	}
	if rec := do(http.MethodGet, "/api/v1/admin/api-tokens/"+created.Token.ID.String()+"/usage", adminSession, ""); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "usage_limit_reached") {
		t.Fatalf("admin usage = %d", rec.Code)
	}
	if rec := do(http.MethodPost, "/api/v1/admin/api-tokens/"+second.Token.ID.String()+"/revoke", adminSession, ""); rec.Code != http.StatusOK {
		t.Fatalf("admin revoke = %d %s", rec.Code, rec.Body.String())
	}
	if rec := do(http.MethodGet, "/api/v1/openai/models", second.Secret, ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("after admin revoke = %d", rec.Code)
	}
	// The owner sees that an administrator revoked it.
	rec = do(http.MethodGet, "/api/v1/api-tokens/"+second.Token.ID.String()+"/usage", session, "", "X-Organization-ID", orgID.String())
	detail = apiTokenUsageDetail{}
	_ = json.Unmarshal(rec.Body.Bytes(), &detail)
	if len(detail.Events) != 2 || detail.Events[0].Action != "api_token.revoked" || detail.Events[0].ByOwner || detail.Events[0].ActorName != "Root" {
		t.Fatalf("events after admin revoke = %+v", detail.Events)
	}
	rec = do(http.MethodGet, "/api/v1/api-tokens", session, "", "X-Organization-ID", orgID.String())
	if !strings.Contains(rec.Body.String(), `"revokedByAdmin":true`) {
		t.Fatalf("owner list = %s", rec.Body.String())
	}

	// Signing a user out everywhere also ends their tokens, one audit event each.
	rec = do(http.MethodPost, "/api/v1/api-tokens", session, `{"name":"Script"}`, "X-Organization-ID", orgID.String())
	var third struct {
		Secret string   `json:"secret"`
		Token  apiToken `json:"token"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &third)
	if rec := do(http.MethodPost, "/api/v1/admin/users/"+userID.String()+"/revoke-sessions", adminSession, ""); rec.Code != http.StatusOK {
		t.Fatalf("revoke sessions = %d %s", rec.Code, rec.Body.String())
	}
	if rec := do(http.MethodGet, "/api/v1/openai/models", third.Secret, ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("after revoke sessions = %d", rec.Code)
	}
	var reason string
	if err := db.QueryRowContext(ctx, `SELECT details->>'reason' FROM audit_events WHERE action = 'api_token.revoked' AND resource_id = $1`, third.Token.ID).Scan(&reason); err != nil || reason != "sessions_revoked" {
		t.Fatalf("revoke reason = %q %v", reason, err)
	}

	// The usage log is pruned after its retention period.
	if _, err := db.ExecContext(ctx, `UPDATE api_token_requests SET created_at = now() - interval '181 days' WHERE token_id = $1`, created.Token.ID); err != nil {
		t.Fatal(err)
	}
	app.pruneAPITokenRequests(ctx)
	var remaining int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM api_token_requests WHERE token_id = $1`, created.Token.ID).Scan(&remaining); err != nil || remaining != 0 {
		t.Fatalf("remaining log entries = %d %v", remaining, err)
	}
}
