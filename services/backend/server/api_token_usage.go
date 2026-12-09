package server

import (
	"context"
	"database/sql"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/middleware"
)

// Usage statistics and the usage log of personal API tokens. A token's owner
// sees them under Profile → API; platform administrators see every token
// under Platform admin → API tokens. Requests come from api_token_requests
// (every authenticated request, kept for 180 days), token counts from the
// chat runs those requests created.

const (
	apiTokenRequestRetentionDays = 180
	apiTokenUsageDays            = 30
	apiTokenRecentRequests       = 50
)

// Token counts of a chat run. Providers may report only input and output.
const chatRunTokensSQL = `COALESCE(cr.total_tokens, COALESCE(cr.input_tokens, 0) + COALESCE(cr.output_tokens, 0))`

type apiTokenUsageSummary struct {
	Requests30d   int64      `json:"requests30d"`
	Errors30d     int64      `json:"errors30d"`
	Tokens30d     int64      `json:"tokens30d"`
	Completions   int64      `json:"completions"`
	TokensTotal   int64      `json:"tokensTotal"`
	LastRequestAt *time.Time `json:"lastRequestAt,omitempty"`
}

// attachAPITokenUsage fills in the usage summary of each token.
func (a *App) attachAPITokenUsage(ctx context.Context, tokens []apiToken) error {
	if len(tokens) == 0 {
		return nil
	}
	ids := make([]string, len(tokens))
	for index, token := range tokens {
		ids[index] = token.ID.String()
	}
	summaries, err := a.apiTokenUsageSummaries(ctx, ids)
	if err != nil {
		return err
	}
	for index := range tokens {
		tokens[index].Usage = summaries[tokens[index].ID]
	}
	return nil
}

func (a *App) apiTokenUsageSummaries(ctx context.Context, ids []string) (map[uuid.UUID]apiTokenUsageSummary, error) {
	rows, err := a.DB.QueryContext(ctx, `
		SELECT t.id,
		       COALESCE(r.requests, 0), COALESCE(r.errors, 0), r.last_at,
		       COALESCE(u.tokens_recent, 0), COALESCE(u.completions, 0), COALESCE(u.tokens_total, 0)
		FROM unnest($1::uuid[]) AS t(id)
		LEFT JOIN LATERAL (
			SELECT COUNT(*) FILTER (WHERE created_at > now() - make_interval(days => $2)) AS requests,
			       COUNT(*) FILTER (WHERE created_at > now() - make_interval(days => $2) AND status_code >= 400) AS errors,
			       MAX(created_at) AS last_at
			FROM api_token_requests WHERE token_id = t.id
		) r ON TRUE
		LEFT JOIN LATERAL (
			SELECT SUM(`+chatRunTokensSQL+`) FILTER (WHERE cr.started_at > now() - make_interval(days => $2)) AS tokens_recent,
			       COUNT(*) AS completions,
			       SUM(`+chatRunTokensSQL+`) AS tokens_total
			FROM chat_runs cr WHERE cr.api_token_id = t.id
		) u ON TRUE`, pq.Array(ids), apiTokenUsageDays)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := map[uuid.UUID]apiTokenUsageSummary{}
	for rows.Next() {
		var id uuid.UUID
		var item apiTokenUsageSummary
		var lastAt sql.NullTime
		if err := rows.Scan(&id, &item.Requests30d, &item.Errors30d, &lastAt, &item.Tokens30d, &item.Completions, &item.TokensTotal); err != nil {
			return nil, err
		}
		item.LastRequestAt = optionalTime(lastAt)
		result[id] = item
	}
	return result, rows.Err()
}

type apiTokenUsageDay struct {
	Date         string `json:"date"`
	Requests     int64  `json:"requests"`
	Errors       int64  `json:"errors"`
	InputTokens  int64  `json:"inputTokens"`
	OutputTokens int64  `json:"outputTokens"`
	TotalTokens  int64  `json:"totalTokens"`
}

type apiTokenModelUsage struct {
	Model    string `json:"model"`
	Requests int64  `json:"requests"`
	Tokens   int64  `json:"tokens"`
}

type apiTokenClient struct {
	ClientIP   string    `json:"clientIp"`
	UserAgent  string    `json:"userAgent"`
	Requests   int64     `json:"requests"`
	LastSeenAt time.Time `json:"lastSeenAt"`
}

type apiTokenRequestEntry struct {
	ID           int64     `json:"id"`
	CreatedAt    time.Time `json:"createdAt"`
	Method       string    `json:"method"`
	Path         string    `json:"path"`
	StatusCode   int       `json:"statusCode"`
	ErrorCode    string    `json:"errorCode,omitempty"`
	Model        string    `json:"model,omitempty"`
	Stream       bool      `json:"stream"`
	DurationMs   int64     `json:"durationMs"`
	ClientIP     string    `json:"clientIp,omitempty"`
	UserAgent    string    `json:"userAgent,omitempty"`
	InputTokens  *int64    `json:"inputTokens,omitempty"`
	OutputTokens *int64    `json:"outputTokens,omitempty"`
	TotalTokens  *int64    `json:"totalTokens,omitempty"`
}

type apiTokenEvent struct {
	Action     string    `json:"action"`
	CreatedAt  time.Time `json:"createdAt"`
	ActorName  string    `json:"actorName,omitempty"`
	ActorEmail string    `json:"actorEmail,omitempty"`
	// ByOwner is true when the token's owner did it, false for a platform
	// administrator.
	ByOwner bool `json:"byOwner"`
}

type apiTokenUsageDetail struct {
	Days     []apiTokenUsageDay     `json:"days"`
	Models   []apiTokenModelUsage   `json:"models"`
	Clients  []apiTokenClient       `json:"clients"`
	Requests []apiTokenRequestEntry `json:"requests"`
	// NextBefore pages further back through the usage log; empty at the end.
	NextBefore    string          `json:"nextBefore,omitempty"`
	Events        []apiTokenEvent `json:"events"`
	RetentionDays int             `json:"retentionDays"`
}

// loadAPITokenUsageDetail reads the statistics and usage log of one token.
// before (a request id) pages through the log; 0 starts at the newest entry.
func (a *App) loadAPITokenUsageDetail(ctx context.Context, tokenID uuid.UUID, ownerID uuid.UUID, before int64) (apiTokenUsageDetail, error) {
	detail := apiTokenUsageDetail{Days: []apiTokenUsageDay{}, Models: []apiTokenModelUsage{}, Clients: []apiTokenClient{}, Requests: []apiTokenRequestEntry{}, Events: []apiTokenEvent{}, RetentionDays: apiTokenRequestRetentionDays}

	rows, err := a.DB.QueryContext(ctx, `
		WITH days AS (
			SELECT generate_series((now() AT TIME ZONE 'UTC')::date - ($2::int - 1), (now() AT TIME ZONE 'UTC')::date, interval '1 day')::date AS day
		),
		requests AS (
			SELECT (created_at AT TIME ZONE 'UTC')::date AS day, COUNT(*) AS requests, COUNT(*) FILTER (WHERE status_code >= 400) AS errors
			FROM api_token_requests
			WHERE token_id = $1 AND created_at >= (now() AT TIME ZONE 'UTC')::date - ($2::int - 1)
			GROUP BY 1
		),
		tokens AS (
			SELECT (cr.started_at AT TIME ZONE 'UTC')::date AS day,
			       SUM(COALESCE(cr.input_tokens, 0)) AS input, SUM(COALESCE(cr.output_tokens, 0)) AS output, SUM(`+chatRunTokensSQL+`) AS total
			FROM chat_runs cr
			WHERE cr.api_token_id = $1 AND cr.started_at >= (now() AT TIME ZONE 'UTC')::date - ($2::int - 1)
			GROUP BY 1
		)
		SELECT to_char(days.day, 'YYYY-MM-DD'), COALESCE(requests.requests, 0), COALESCE(requests.errors, 0),
		       COALESCE(tokens.input, 0), COALESCE(tokens.output, 0), COALESCE(tokens.total, 0)
		FROM days LEFT JOIN requests ON requests.day = days.day LEFT JOIN tokens ON tokens.day = days.day
		ORDER BY days.day`, tokenID, apiTokenUsageDays)
	if err != nil {
		return detail, err
	}
	for rows.Next() {
		var day apiTokenUsageDay
		if err := rows.Scan(&day.Date, &day.Requests, &day.Errors, &day.InputTokens, &day.OutputTokens, &day.TotalTokens); err != nil {
			rows.Close()
			return detail, err
		}
		detail.Days = append(detail.Days, day)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return detail, err
	}

	rows, err = a.DB.QueryContext(ctx, `
		SELECT r.model, COUNT(*), COALESCE(SUM(`+chatRunTokensSQL+`), 0)
		FROM api_token_requests r
		LEFT JOIN chat_runs cr ON cr.id = r.chat_run_id
		WHERE r.token_id = $1 AND r.model IS NOT NULL AND r.created_at > now() - make_interval(days => $2)
		GROUP BY r.model
		ORDER BY COUNT(*) DESC, r.model
		LIMIT 20`, tokenID, apiTokenUsageDays)
	if err != nil {
		return detail, err
	}
	for rows.Next() {
		var item apiTokenModelUsage
		if err := rows.Scan(&item.Model, &item.Requests, &item.Tokens); err != nil {
			rows.Close()
			return detail, err
		}
		detail.Models = append(detail.Models, item)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return detail, err
	}

	rows, err = a.DB.QueryContext(ctx, `
		SELECT COALESCE(client_ip, ''), COALESCE(user_agent, ''), COUNT(*), MAX(created_at)
		FROM api_token_requests
		WHERE token_id = $1 AND created_at > now() - make_interval(days => $2)
		GROUP BY 1, 2
		ORDER BY MAX(created_at) DESC
		LIMIT 20`, tokenID, apiTokenUsageDays)
	if err != nil {
		return detail, err
	}
	for rows.Next() {
		var item apiTokenClient
		if err := rows.Scan(&item.ClientIP, &item.UserAgent, &item.Requests, &item.LastSeenAt); err != nil {
			rows.Close()
			return detail, err
		}
		detail.Clients = append(detail.Clients, item)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return detail, err
	}

	rows, err = a.DB.QueryContext(ctx, `
		SELECT r.id, r.created_at, r.method, r.path, r.status_code, COALESCE(r.error_code, ''), COALESCE(r.model, ''), r.stream,
		       r.duration_ms, COALESCE(r.client_ip, ''), COALESCE(r.user_agent, ''), cr.input_tokens, cr.output_tokens,
		       CASE WHEN cr.id IS NULL THEN NULL ELSE `+chatRunTokensSQL+` END
		FROM api_token_requests r
		LEFT JOIN chat_runs cr ON cr.id = r.chat_run_id
		WHERE r.token_id = $1 AND ($2::bigint = 0 OR r.id < $2)
		ORDER BY r.id DESC
		LIMIT $3`, tokenID, before, apiTokenRecentRequests+1)
	if err != nil {
		return detail, err
	}
	for rows.Next() {
		var item apiTokenRequestEntry
		var input, output, total sql.NullInt64
		if err := rows.Scan(&item.ID, &item.CreatedAt, &item.Method, &item.Path, &item.StatusCode, &item.ErrorCode, &item.Model, &item.Stream, &item.DurationMs, &item.ClientIP, &item.UserAgent, &input, &output, &total); err != nil {
			rows.Close()
			return detail, err
		}
		item.InputTokens, item.OutputTokens, item.TotalTokens = nullableInt64(input), nullableInt64(output), nullableInt64(total)
		detail.Requests = append(detail.Requests, item)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return detail, err
	}
	if len(detail.Requests) > apiTokenRecentRequests {
		detail.Requests = detail.Requests[:apiTokenRecentRequests]
		detail.NextBefore = strconv.FormatInt(detail.Requests[len(detail.Requests)-1].ID, 10)
	}

	rows, err = a.DB.QueryContext(ctx, `
		SELECT e.action, e.created_at, COALESCE(u.display_name, ''), COALESCE(u.email, ''), COALESCE(e.user_id = $2, FALSE)
		FROM audit_events e
		LEFT JOIN users u ON u.id = e.user_id
		WHERE e.resource_type = 'api_token' AND e.resource_id = $1
		ORDER BY e.created_at DESC
		LIMIT 50`, tokenID, ownerID)
	if err != nil {
		return detail, err
	}
	defer rows.Close()
	for rows.Next() {
		var item apiTokenEvent
		if err := rows.Scan(&item.Action, &item.CreatedAt, &item.ActorName, &item.ActorEmail, &item.ByOwner); err != nil {
			return detail, err
		}
		detail.Events = append(detail.Events, item)
	}
	return detail, rows.Err()
}

func parseUsageCursor(c *gin.Context) (int64, bool) {
	raw := strings.TrimSpace(c.Query("before"))
	if raw == "" {
		return 0, true
	}
	value, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || value <= 0 {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid cursor"))
		return 0, false
	}
	return value, true
}

// getAPITokenUsage returns the statistics and usage log of one of the
// signed-in person's tokens.
func (a *App) getAPITokenUsage(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	tokenID, err := uuid.Parse(strings.TrimSpace(c.Param("id")))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid token id"))
		return
	}
	before, ok := parseUsageCursor(c)
	if !ok {
		return
	}
	var owned bool
	if err := a.DB.QueryRowContext(c, `SELECT EXISTS (SELECT 1 FROM personal_api_tokens WHERE id = $1 AND user_id = $2)`, tokenID, principal.UserID).Scan(&owned); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if !owned {
		writeError(c, http.StatusNotFound, fmt.Errorf("token not found"))
		return
	}
	detail, err := a.loadAPITokenUsageDetail(c, tokenID, principal.UserID, before)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, detail)
}

// apiTokenAdminItem is a token as platform administrators see it.
type apiTokenAdminItem struct {
	apiToken
	OwnerID       uuid.UUID `json:"ownerId"`
	OwnerName     string    `json:"ownerName"`
	OwnerEmail    string    `json:"ownerEmail"`
	LastUsedIP    string    `json:"lastUsedIp,omitempty"`
	RevokedByName string    `json:"revokedByName,omitempty"`
	Status        string    `json:"status"`
}

type apiTokenPlatformSummary struct {
	ActiveTokens int64              `json:"activeTokens"`
	Owners       int64              `json:"owners"`
	Requests30d  int64              `json:"requests30d"`
	Errors30d    int64              `json:"errors30d"`
	Tokens30d    int64              `json:"tokens30d"`
	Days         []apiTokenUsageDay `json:"days"`
}

// listPlatformAPITokens lists every token on the platform with its owner,
// workspace and usage. Filters: query (token, owner or workspace), status
// (active, expired, revoked) and paging.
func (a *App) listPlatformAPITokens(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	_, pageSize, offset := pageValues(c)
	filters := []string{"TRUE"}
	args := []any{}
	add := func(format string, value any) {
		args = append(args, value)
		filters = append(filters, fmt.Sprintf(format, len(args)))
	}
	if value := strings.TrimSpace(c.Query("query")); value != "" {
		args = append(args, value)
		position := len(args)
		filters = append(filters, fmt.Sprintf("(t.name ILIKE '%%' || $%[1]d || '%%' OR t.token_prefix ILIKE $%[1]d || '%%' OR u.email ILIKE '%%' || $%[1]d || '%%' OR u.display_name ILIKE '%%' || $%[1]d || '%%' OR o.name ILIKE '%%' || $%[1]d || '%%')", position))
	}
	switch strings.TrimSpace(c.Query("status")) {
	case "active":
		filters = append(filters, "t.revoked_at IS NULL AND (t.expires_at IS NULL OR t.expires_at > now())")
	case "expired":
		filters = append(filters, "t.revoked_at IS NULL AND t.expires_at <= now()")
	case "revoked":
		filters = append(filters, "t.revoked_at IS NOT NULL")
	case "":
	default:
		writeError(c, http.StatusBadRequest, fmt.Errorf("unknown status"))
		return
	}
	if value := strings.TrimSpace(c.Query("ownerId")); value != "" {
		ownerID, err := uuid.Parse(value)
		if err != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("invalid ownerId"))
			return
		}
		add("t.user_id = $%d", ownerID)
	}
	args = append(args, pageSize, offset)
	rows, err := a.DB.QueryContext(c, `
		SELECT t.id, t.name, t.token_prefix, t.organization_id, COALESCE(o.name, ''),
		       t.expires_at, t.last_used_at, t.created_at, (t.expires_at IS NOT NULL AND t.expires_at <= now()),
		       t.revoked_at, (t.revoked_by IS NOT NULL AND t.revoked_by <> t.user_id),
		       t.user_id, COALESCE(u.display_name, ''), u.email, COALESCE(t.last_used_ip, ''), COALESCE(rb.display_name, ''),
		       COUNT(*) OVER()
		FROM personal_api_tokens t
		JOIN users u ON u.id = t.user_id
		JOIN organizations o ON o.id = t.organization_id
		LEFT JOIN users rb ON rb.id = t.revoked_by
		WHERE `+strings.Join(filters, " AND ")+fmt.Sprintf(`
		ORDER BY (t.revoked_at IS NULL) DESC, COALESCE(t.last_used_at, t.created_at) DESC, t.id
		LIMIT $%d OFFSET $%d`, len(args)-1, len(args)), args...)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	items := []apiTokenAdminItem{}
	var total int64
	for rows.Next() {
		var item apiTokenAdminItem
		var expiresAt, lastUsedAt, revokedAt sql.NullTime
		if err := rows.Scan(&item.ID, &item.Name, &item.Prefix, &item.OrganizationID, &item.OrganizationName, &expiresAt, &lastUsedAt, &item.CreatedAt, &item.Expired, &revokedAt, &item.RevokedByAdmin, &item.OwnerID, &item.OwnerName, &item.OwnerEmail, &item.LastUsedIP, &item.RevokedByName, &total); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		item.ExpiresAt, item.LastUsedAt, item.RevokedAt = optionalTime(expiresAt), optionalTime(lastUsedAt), optionalTime(revokedAt)
		switch {
		case item.RevokedAt != nil:
			item.Status = "revoked"
		case item.Expired:
			item.Status = "expired"
		default:
			item.Status = "active"
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	rows.Close()
	if len(items) > 0 {
		ids := make([]string, len(items))
		for index, item := range items {
			ids[index] = item.ID.String()
		}
		summaries, err := a.apiTokenUsageSummaries(c, ids)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		for index := range items {
			items[index].Usage = summaries[items[index].ID]
		}
	}
	summary, err := a.apiTokenPlatformSummary(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	enabled := false
	if settings, err := a.readPlatformSettings(c); err == nil {
		enabled = settings.APIAccessEnabled
	}
	c.JSON(http.StatusOK, gin.H{"tokens": items, "total": total, "summary": summary, "enabled": enabled})
}

func (a *App) apiTokenPlatformSummary(ctx context.Context) (apiTokenPlatformSummary, error) {
	summary := apiTokenPlatformSummary{Days: []apiTokenUsageDay{}}
	if err := a.DB.QueryRowContext(ctx, `
		SELECT COUNT(*), COUNT(DISTINCT user_id)
		FROM personal_api_tokens
		WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())`).Scan(&summary.ActiveTokens, &summary.Owners); err != nil {
		return summary, err
	}
	rows, err := a.DB.QueryContext(ctx, `
		WITH days AS (
			SELECT generate_series((now() AT TIME ZONE 'UTC')::date - ($1::int - 1), (now() AT TIME ZONE 'UTC')::date, interval '1 day')::date AS day
		),
		requests AS (
			SELECT (created_at AT TIME ZONE 'UTC')::date AS day, COUNT(*) AS requests, COUNT(*) FILTER (WHERE status_code >= 400) AS errors
			FROM api_token_requests
			WHERE created_at >= (now() AT TIME ZONE 'UTC')::date - ($1::int - 1)
			GROUP BY 1
		),
		tokens AS (
			SELECT (cr.started_at AT TIME ZONE 'UTC')::date AS day,
			       SUM(COALESCE(cr.input_tokens, 0)) AS input, SUM(COALESCE(cr.output_tokens, 0)) AS output, SUM(`+chatRunTokensSQL+`) AS total
			FROM chat_runs cr
			WHERE cr.api_token_id IS NOT NULL AND cr.started_at >= (now() AT TIME ZONE 'UTC')::date - ($1::int - 1)
			GROUP BY 1
		)
		SELECT to_char(days.day, 'YYYY-MM-DD'), COALESCE(requests.requests, 0), COALESCE(requests.errors, 0),
		       COALESCE(tokens.input, 0), COALESCE(tokens.output, 0), COALESCE(tokens.total, 0)
		FROM days LEFT JOIN requests ON requests.day = days.day LEFT JOIN tokens ON tokens.day = days.day
		ORDER BY days.day`, apiTokenUsageDays)
	if err != nil {
		return summary, err
	}
	defer rows.Close()
	for rows.Next() {
		var day apiTokenUsageDay
		if err := rows.Scan(&day.Date, &day.Requests, &day.Errors, &day.InputTokens, &day.OutputTokens, &day.TotalTokens); err != nil {
			return summary, err
		}
		summary.Days = append(summary.Days, day)
		summary.Requests30d += day.Requests
		summary.Errors30d += day.Errors
		summary.Tokens30d += day.TotalTokens
	}
	return summary, rows.Err()
}

// getPlatformAPITokenUsage returns the statistics and usage log of any token.
func (a *App) getPlatformAPITokenUsage(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	tokenID, err := uuid.Parse(strings.TrimSpace(c.Param("id")))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid token id"))
		return
	}
	before, ok := parseUsageCursor(c)
	if !ok {
		return
	}
	var ownerID uuid.UUID
	if err := a.DB.QueryRowContext(c, `SELECT user_id FROM personal_api_tokens WHERE id = $1`, tokenID).Scan(&ownerID); err != nil {
		if err == sql.ErrNoRows {
			writeError(c, http.StatusNotFound, fmt.Errorf("token not found"))
			return
		}
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	detail, err := a.loadAPITokenUsageDetail(c, tokenID, ownerID, before)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, detail)
}

// revokePlatformAPIToken lets a platform administrator end any token, for
// example one that leaked or is misused.
func (a *App) revokePlatformAPIToken(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	principal, _ := middleware.GetPrincipal(c)
	tokenID, err := uuid.Parse(strings.TrimSpace(c.Param("id")))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid token id"))
		return
	}
	var ownerID uuid.UUID
	var name string
	err = a.DB.QueryRowContext(c, `UPDATE personal_api_tokens SET revoked_at = now(), revoked_by = $2 WHERE id = $1 AND revoked_at IS NULL RETURNING user_id, name`, tokenID, principal.UserID).Scan(&ownerID, &name)
	if err == sql.ErrNoRows {
		writeError(c, http.StatusNotFound, fmt.Errorf("token not found or already revoked"))
		return
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "api_token.revoked", "api_token", &tokenID, gin.H{"name": name, "ownerId": ownerID, "byAdmin": true})
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// pruneAPITokenRequests removes usage-log entries past their retention.
func (a *App) pruneAPITokenRequests(ctx context.Context) {
	if _, err := a.DB.ExecContext(ctx, `DELETE FROM api_token_requests WHERE created_at < now() - make_interval(days => $1)`, apiTokenRequestRetentionDays); err != nil {
		slog.Warn("could not prune the API token usage log", "error", err)
	}
}
