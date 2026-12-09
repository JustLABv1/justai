package server

import (
	"context"
	"database/sql"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/models"
	"justai-backend/provider"
)

// chatGPTPlanRecorder stores what one request used of a ChatGPT plan. It runs
// after the request has finished, on a fresh context, so a cancelled chat
// still counts the tokens OpenAI reported.
func (a *App) chatGPTPlanRecorder(id uuid.UUID) func(provider.ChatGPTPlanEvent) {
	return func(event provider.ChatGPTPlanEvent) {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := a.recordChatGPTPlanEvent(ctx, id, event, time.Now()); err != nil {
			slog.Warn("ChatGPT plan usage could not be recorded", "endpointId", id, "error", err)
		}
	}
}

func (a *App) recordChatGPTPlanEvent(ctx context.Context, id uuid.UUID, event provider.ChatGPTPlanEvent, now time.Time) error {
	if event.LimitReached {
		_, err := a.DB.ExecContext(ctx, `UPDATE endpoint_settings SET chatgpt_limit_reached_at = $2, updated_at = updated_at WHERE id = $1`, id, now)
		return err
	}
	if event.Usage == nil {
		return nil
	}
	tx, err := a.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO chatgpt_plan_usage (endpoint_id, day, requests, input_tokens, output_tokens, cached_input_tokens)
		VALUES ($1, $2, 1, $3, $4, $5)
		ON CONFLICT (endpoint_id, day) DO UPDATE SET
		  requests = chatgpt_plan_usage.requests + 1,
		  input_tokens = chatgpt_plan_usage.input_tokens + EXCLUDED.input_tokens,
		  output_tokens = chatgpt_plan_usage.output_tokens + EXCLUDED.output_tokens,
		  cached_input_tokens = chatgpt_plan_usage.cached_input_tokens + EXCLUDED.cached_input_tokens`,
		id, now.UTC().Format("2006-01-02"), max(event.Usage.InputTokens, 0), max(event.Usage.OutputTokens, 0), max(event.Usage.CachedInputTokens, 0)); err != nil {
		return err
	}
	// A request that went through means the limit no longer applies.
	if _, err := tx.ExecContext(ctx, `UPDATE endpoint_settings SET chatgpt_limit_reached_at = NULL, updated_at = updated_at WHERE id = $1 AND chatgpt_limit_reached_at IS NOT NULL AND chatgpt_limit_reached_at <= $2`, id, now); err != nil {
		return err
	}
	return tx.Commit()
}

// attachChatGPTPlanStatus adds the limit marker and JustAI's own token counts
// to ChatGPT plan endpoints.
func (a *App) attachChatGPTPlanStatus(ctx context.Context, items []models.Endpoint) error {
	ids := []string{}
	for _, item := range items {
		if item.ProviderType == provider.ChatGPTProviderType {
			ids = append(ids, item.ID.String())
		}
	}
	if len(ids) == 0 {
		return nil
	}
	today := time.Now().UTC().Truncate(24 * time.Hour)
	rows, err := a.DB.QueryContext(ctx, `
		SELECT e.id::text, e.chatgpt_limit_reached_at,
		       COALESCE(SUM(u.requests) FILTER (WHERE u.day = $2::date), 0),
		       COALESCE(SUM(u.input_tokens) FILTER (WHERE u.day = $2::date), 0),
		       COALESCE(SUM(u.output_tokens) FILTER (WHERE u.day = $2::date), 0),
		       COALESCE(SUM(u.cached_input_tokens) FILTER (WHERE u.day = $2::date), 0),
		       COALESCE(SUM(u.requests) FILTER (WHERE u.day > $2::date - 7), 0),
		       COALESCE(SUM(u.input_tokens) FILTER (WHERE u.day > $2::date - 7), 0),
		       COALESCE(SUM(u.output_tokens) FILTER (WHERE u.day > $2::date - 7), 0),
		       COALESCE(SUM(u.cached_input_tokens) FILTER (WHERE u.day > $2::date - 7), 0),
		       COALESCE(SUM(u.requests) FILTER (WHERE u.day > $2::date - 30), 0),
		       COALESCE(SUM(u.input_tokens) FILTER (WHERE u.day > $2::date - 30), 0),
		       COALESCE(SUM(u.output_tokens) FILTER (WHERE u.day > $2::date - 30), 0),
		       COALESCE(SUM(u.cached_input_tokens) FILTER (WHERE u.day > $2::date - 30), 0)
		FROM endpoint_settings e
		LEFT JOIN chatgpt_plan_usage u ON u.endpoint_id = e.id AND u.day > $2::date - 30
		WHERE e.id::text = ANY($1)
		GROUP BY e.id, e.chatgpt_limit_reached_at`, pq.Array(ids), today.Format("2006-01-02"))
	if err != nil {
		return err
	}
	defer rows.Close()
	statuses := map[string]*models.ChatGPTPlanStatus{}
	for rows.Next() {
		var id string
		var limitReachedAt sql.NullTime
		status := &models.ChatGPTPlanStatus{}
		if err := rows.Scan(&id, &limitReachedAt,
			&status.Today.Requests, &status.Today.InputTokens, &status.Today.OutputTokens, &status.Today.CachedInputTokens,
			&status.Last7Days.Requests, &status.Last7Days.InputTokens, &status.Last7Days.OutputTokens, &status.Last7Days.CachedInputTokens,
			&status.Last30Days.Requests, &status.Last30Days.InputTokens, &status.Last30Days.OutputTokens, &status.Last30Days.CachedInputTokens); err != nil {
			return err
		}
		if limitReachedAt.Valid {
			status.LimitReachedAt = &limitReachedAt.Time
		}
		statuses[id] = status
	}
	if err := rows.Err(); err != nil {
		return err
	}
	for i := range items {
		if status, ok := statuses[items[i].ID.String()]; ok {
			items[i].ChatGPTPlan = status
		}
	}
	return nil
}
