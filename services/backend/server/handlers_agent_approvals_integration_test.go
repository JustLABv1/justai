package server

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
)

func TestListAgentApprovalsIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	a := &App{DB: db}
	owner, colleague, orgID := uuid.New(), uuid.New(), uuid.New()
	private, shared := uuid.New(), uuid.New()
	privateRun, sharedRun := uuid.New(), uuid.New()
	privateNode, sharedNode := uuid.New(), uuid.New()
	for _, q := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.org', 'Ada'), ($2, 'bob@example.org', 'Bob')`, []any{owner, colleague}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO agent_workflows (id, user_id, organization_id, name, visibility) VALUES ($1, $3, $4, 'Privat', 'private'), ($2, $3, $4, 'Team', 'workspace')`, []any{private, shared, owner, orgID}},
		{`INSERT INTO agent_runs (id, user_id, organization_id, workflow_id, source_type, status, input) VALUES
			($1, $3, $4, $5, 'manual', 'waiting_approval', '{"text":"Privat prüfen"}'),
			($2, $3, $4, $6, 'schedule', 'waiting_approval', '{"text":"Team prüfen"}')`, []any{privateRun, sharedRun, owner, orgID, private, shared}},
		{`INSERT INTO agent_run_nodes (id, run_id, node_key, status) VALUES ($1, $3, 'draft', 'waiting_approval'), ($2, $4, 'publish', 'waiting_approval')`, []any{privateNode, sharedNode, privateRun, sharedRun}},
		{`INSERT INTO agent_run_approvals (run_id, node_id, action_type, action, argument_hash, status, expires_at, created_at) VALUES
			($1, $3, 'mcp.execute', '{"tool":"send_mail"}', 'a', 'pending', now() + interval '1 hour', now() - interval '10 minutes'),
			($2, $4, 'agent.execute', '{}', 'b', 'pending', now() + interval '1 hour', now() - interval '5 minutes'),
			($2, NULL, 'agent.execute', '{}', 'c', 'pending', now() - interval '1 hour', now() - interval '2 hours'),
			($2, $4, 'agent.execute', '{}', 'd', 'approved', now() + interval '1 hour', now() - interval '1 hour')`, []any{privateRun, sharedRun, privateNode, sharedNode}},
	} {
		if _, err := db.ExecContext(ctx, q.query, q.args...); err != nil {
			t.Fatal(err)
		}
	}

	list := func(user uuid.UUID, query string) []agentApprovalInboxItem {
		t.Helper()
		recorder := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(recorder)
		c.Request = httptest.NewRequest(http.MethodGet, "/agent-approvals"+query, nil)
		c.Set(middleware.PrincipalKey, middleware.Principal{UserID: user})
		c.Set(middleware.OrgIDKey, orgID)
		a.listAgentApprovals(c)
		if recorder.Code != http.StatusOK {
			t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
		}
		var body struct {
			Approvals []agentApprovalInboxItem `json:"approvals"`
		}
		if err := json.Unmarshal(recorder.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		return body.Approvals
	}

	// The owner sees both open approvals, oldest first, with their run and step.
	mine := list(owner, "")
	if len(mine) != 2 || mine[0].WorkflowName != "Privat" || mine[0].NodeKey != "draft" || mine[1].SourceType != "schedule" {
		t.Fatalf("owner approvals = %+v (expired and decided ones stay out)", mine)
	}
	// A colleague only sees the workflow shared with the workspace.
	theirs := list(colleague, "")
	if len(theirs) != 1 || theirs[0].WorkflowName != "Team" {
		t.Fatalf("colleague approvals = %+v", theirs)
	}
	// Decided approvals list separately; expired ones count as decided only once marked.
	if decided := list(owner, "?status=decided"); len(decided) != 1 || decided[0].Status != "approved" {
		t.Fatalf("decided approvals = %+v", decided)
	}
}
