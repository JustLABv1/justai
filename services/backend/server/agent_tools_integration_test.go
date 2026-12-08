package server

import (
	"context"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/models"
)

func TestValidateAgentToolsIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	a := &App{DB: db}
	owner, orgID := uuid.New(), uuid.New()
	personal, team, disabled := uuid.New(), uuid.New(), uuid.New()
	for _, q := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.org', 'Ada')`, []any{owner}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO mcp_servers (id, scope_type, scope_id, name, endpoint_url, enabled) VALUES
			($1, 'user', $4, 'GitHub (mine)', 'https://example.org/mcp', TRUE),
			($2, 'organization', $5, 'GitHub', 'https://example.org/mcp', TRUE),
			($3, 'organization', $5, 'Off', 'https://example.org/mcp', FALSE)`, []any{personal, team, disabled, owner, orgID}},
	} {
		if _, err := db.ExecContext(ctx, q.query, q.args...); err != nil {
			t.Fatal(err)
		}
	}
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Request = httptest.NewRequest("POST", "/", nil)
	validate := func(visibility string, servers, tools []string) (models.AgentToolScope, error) {
		return a.validateAgentTools(c, "native", visibility, servers, tools, owner, orgID)
	}

	got, err := validate("private", []string{personal.String(), team.String(), team.String()}, []string{team.String() + ":list_issues"})
	if err != nil || len(got.MCPServerIDs) != 2 || len(got.MCPTools) != 1 {
		t.Fatalf("private agent tools = %+v, %v", got, err)
	}
	if _, err := validate("workspace", []string{personal.String()}, nil); err == nil || !strings.Contains(err.Error(), "workspace MCP servers") {
		t.Fatalf("a workspace agent must not use a personal server: %v", err)
	}
	if _, err := validate("private", []string{disabled.String()}, nil); err == nil {
		t.Fatal("a disabled server must be refused")
	}
	if _, err := validate("private", []string{team.String()}, []string{personal.String() + ":merge"}); err == nil {
		t.Fatal("a tool must belong to a granted server")
	}
	if _, err := validate("private", []string{team.String()}, []string{"merge"}); err == nil {
		t.Fatal("plain tool names would narrow other servers and must be refused")
	}
	if got, err := a.validateAgentTools(c, "remote", "private", []string{team.String()}, nil, owner, orgID); err != nil || len(got.MCPServerIDs) != 0 {
		t.Fatalf("remote agents bring no MCP tools: %+v, %v", got, err)
	}
}
