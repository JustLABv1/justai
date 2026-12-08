package server

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// workflowActivityLimit is how many recent runs each routine shows.
const workflowActivityLimit = 14

// workflowActivityRun is one recent run of a routine: enough to draw its
// history and say how the last run ended.
type workflowActivityRun struct {
	ID         uuid.UUID  `json:"id"`
	Status     string     `json:"status"`
	StartedAt  time.Time  `json:"startedAt"`
	FinishedAt *time.Time `json:"finishedAt,omitempty"`
}

// listAgentWorkflowActivity returns the latest runs of every routine the
// caller can see, oldest first per routine, in a single query.
func (a *App) listAgentWorkflowActivity(c *gin.Context) {
	principal, organizationID, err := workspaceScope(c)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	rows, err := a.DB.QueryContext(c, `
		SELECT workflow_id, id, status, started_at, finished_at FROM (
			SELECT r.workflow_id, r.id, r.status, r.started_at, r.finished_at, r.created_at,
			       row_number() OVER (PARTITION BY r.workflow_id ORDER BY r.created_at DESC, r.id DESC) AS position
			FROM agent_runs r
			JOIN agent_workflows w ON w.id = r.workflow_id AND w.deleted_at IS NULL
			WHERE r.organization_id = $1 AND (w.visibility = 'workspace' OR w.user_id = $2)
			  AND (r.user_id = $2 OR w.visibility = 'workspace')
		) recent
		WHERE position <= $3
		ORDER BY workflow_id, created_at ASC, id ASC`, organizationID, principal.UserID, workflowActivityLimit)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	activity := map[string][]workflowActivityRun{}
	for rows.Next() {
		var workflowID uuid.UUID
		var run workflowActivityRun
		if err := rows.Scan(&workflowID, &run.ID, &run.Status, &run.StartedAt, &run.FinishedAt); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		activity[workflowID.String()] = append(activity[workflowID.String()], run)
	}
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"activity": activity})
}
