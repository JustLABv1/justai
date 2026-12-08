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

func TestListAgentWorkflowActivityIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	a := &App{DB: db}
	owner, colleague, orgID := uuid.New(), uuid.New(), uuid.New()
	private, shared := uuid.New(), uuid.New()
	for _, q := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.org', 'Ada'), ($2, 'bob@example.org', 'Bob')`, []any{owner, colleague}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO agent_workflows (id, user_id, organization_id, name, visibility) VALUES ($1, $3, $4, 'Privat', 'private'), ($2, $3, $4, 'Team', 'workspace')`, []any{private, shared, owner, orgID}},
		// 16 runs of the shared routine, the newest one failed; 1 private run.
		{`INSERT INTO agent_runs (user_id, organization_id, workflow_id, source_type, status, created_at)
			SELECT $1, $2, $3, 'schedule', CASE WHEN n = 16 THEN 'failed' ELSE 'completed' END, now() - (17 - n) * interval '1 hour'
			FROM generate_series(1, 16) AS n`, []any{owner, orgID, shared}},
		{`INSERT INTO agent_runs (user_id, organization_id, workflow_id, source_type, status) VALUES ($1, $2, $3, 'manual', 'completed')`, []any{owner, orgID, private}},
	} {
		if _, err := db.ExecContext(ctx, q.query, q.args...); err != nil {
			t.Fatal(err)
		}
	}

	list := func(user uuid.UUID) map[string][]workflowActivityRun {
		t.Helper()
		recorder := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(recorder)
		c.Request = httptest.NewRequest(http.MethodGet, "/agent-workflow-activity", nil)
		c.Set(middleware.PrincipalKey, middleware.Principal{UserID: user})
		c.Set(middleware.OrgIDKey, orgID)
		a.listAgentWorkflowActivity(c)
		if recorder.Code != http.StatusOK {
			t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
		}
		var body struct {
			Activity map[string][]workflowActivityRun `json:"activity"`
		}
		if err := json.Unmarshal(recorder.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		return body.Activity
	}

	mine := list(owner)
	team := mine[shared.String()]
	if len(team) != workflowActivityLimit || team[len(team)-1].Status != "failed" || len(mine[private.String()]) != 1 {
		t.Fatalf("owner activity = %+v (want the latest %d runs, oldest first)", mine, workflowActivityLimit)
	}
	theirs := list(colleague)
	if len(theirs) != 1 || len(theirs[shared.String()]) != workflowActivityLimit {
		t.Fatalf("colleague activity = %+v (private routines stay hidden)", theirs)
	}
}
