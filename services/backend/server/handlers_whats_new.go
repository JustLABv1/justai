package server

import (
	"net/http"
	"regexp"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/middleware"
)

// whatsNewIDPattern is the shape of an entry id in the frontend's manifest, for
// example "2026-12-api-tokens".
var whatsNewIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,79}$`)

// maxWhatsNewSeen bounds how many read entries are kept per user; the oldest are
// dropped first, and entries that old count as read through the account's age.
const maxWhatsNewSeen = 200

type whatsNewState struct {
	SeenIDs []string `json:"seenIds"`
	// Entries published before the account existed count as read, so new
	// accounts do not start with a backlog of old news.
	AccountCreatedAt time.Time `json:"accountCreatedAt"`
}

func (a *App) readWhatsNew(c *gin.Context, userID uuid.UUID) (whatsNewState, error) {
	var state whatsNewState
	var seen pq.StringArray
	err := a.DB.QueryRowContext(c, `SELECT whats_new_seen, created_at FROM users WHERE id = $1`, userID).Scan(&seen, &state.AccountCreatedAt)
	state.SeenIDs = []string(seen)
	if state.SeenIDs == nil {
		state.SeenIDs = []string{}
	}
	state.AccountCreatedAt = state.AccountCreatedAt.UTC()
	return state, err
}

// getWhatsNew returns which "What's new" entries the user has already read.
func (a *App) getWhatsNew(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	state, err := a.readWhatsNew(c, principal.UserID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, state)
}

// markWhatsNewSeen adds entries to the ones the user has read.
func (a *App) markWhatsNewSeen(c *gin.Context) {
	var request struct {
		IDs []string `json:"ids"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	if len(request.IDs) == 0 || len(request.IDs) > 100 {
		writeError(c, http.StatusBadRequest, publicError("invalid_request", "ids must list between 1 and 100 entries"))
		return
	}
	for _, id := range request.IDs {
		if !whatsNewIDPattern.MatchString(id) {
			writeError(c, http.StatusBadRequest, publicError("invalid_request", "invalid entry id"))
			return
		}
	}
	principal, _ := middleware.GetPrincipal(c)
	// Append the new ids in order, without duplicates, keeping the newest ones.
	if _, err := a.DB.ExecContext(c, `
		UPDATE users SET whats_new_seen = (
			SELECT COALESCE(array_agg(id ORDER BY position), '{}') FROM (
				SELECT id, position FROM (
					SELECT id, min(position) AS position FROM (
						SELECT id, ordinality AS position FROM unnest(whats_new_seen) WITH ORDINALITY AS existing(id, ordinality)
						UNION ALL
						SELECT id, 1000000 + ordinality FROM unnest($2::text[]) WITH ORDINALITY AS added(id, ordinality)
					) combined GROUP BY id
				) deduplicated ORDER BY position DESC LIMIT $3
			) kept
		)
		WHERE id = $1`, principal.UserID, pq.Array(request.IDs), maxWhatsNewSeen); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	state, err := a.readWhatsNew(c, principal.UserID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, state)
}
