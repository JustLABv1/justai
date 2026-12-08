package server

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/models"
)

// agentApprovalInboxItem is one approval with the run and step it belongs
// to, so the inbox can say what is waiting without loading every run.
type agentApprovalInboxItem struct {
	models.AgentApproval
	RunStatus    string          `json:"runStatus"`
	RunInput     json.RawMessage `json:"runInput"`
	RunStartedAt time.Time       `json:"runStartedAt"`
	SourceType   string          `json:"sourceType"`
	WorkflowID   *uuid.UUID      `json:"workflowId,omitempty"`
	WorkflowName string          `json:"workflowName,omitempty"`
	RootAgentID  *uuid.UUID      `json:"rootAgentId,omitempty"`
	NodeKey      string          `json:"nodeKey,omitempty"`
	AgentID      *uuid.UUID      `json:"agentId,omitempty"`
}

// listAgentApprovals returns the approvals of every run the caller can see:
// pending ones by default, or the latest decided ones with status=decided.
func (a *App) listAgentApprovals(c *gin.Context) {
	principal, organizationID, err := workspaceScope(c)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	statusClause := `ap.status = 'pending' AND ap.expires_at > now()`
	order := `ap.created_at ASC`
	switch strings.TrimSpace(c.Query("status")) {
	case "", "pending":
	case "decided":
		statusClause = `ap.status <> 'pending'`
		order = `COALESCE(ap.decided_at, ap.created_at) DESC`
	default:
		writeError(c, http.StatusBadRequest, publicError("invalid_status", "status must be pending or decided"))
		return
	}
	rows, err := a.DB.QueryContext(c, `
		SELECT ap.id, ap.run_id, ap.node_id, ap.action_type, ap.action, ap.argument_hash, ap.status, ap.reason,
		       ap.expires_at, ap.decided_at, ap.created_at,
		       r.status, r.input, r.started_at, r.source_type, r.workflow_id, COALESCE(w.name, ''), r.root_agent_id,
		       COALESCE(n.node_key, ''), n.agent_id
		FROM agent_run_approvals ap
		JOIN agent_runs r ON r.id = ap.run_id
		LEFT JOIN agent_workflows w ON w.id = r.workflow_id
		LEFT JOIN agent_run_nodes n ON n.id = ap.node_id
		WHERE r.organization_id = $1 AND (r.user_id = $2 OR w.visibility = 'workspace') AND `+statusClause+`
		ORDER BY `+order+`
		LIMIT 100`, organizationID, principal.UserID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	items := []agentApprovalInboxItem{}
	for rows.Next() {
		var item agentApprovalInboxItem
		var nodeID, workflowID, rootAgentID, agentID sql.NullString
		if err := rows.Scan(
			&item.ID, &item.RunID, &nodeID, &item.ActionType, &item.Action, &item.ArgumentHash, &item.Status, &item.Reason,
			&item.ExpiresAt, &item.DecidedAt, &item.CreatedAt,
			&item.RunStatus, &item.RunInput, &item.RunStartedAt, &item.SourceType, &workflowID, &item.WorkflowName, &rootAgentID,
			&item.NodeKey, &agentID,
		); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		item.NodeID = parseOptionalUUIDString(nodeID.String)
		item.WorkflowID = parseOptionalUUIDString(workflowID.String)
		item.RootAgentID = parseOptionalUUIDString(rootAgentID.String)
		item.AgentID = parseOptionalUUIDString(agentID.String)
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"approvals": items})
}
