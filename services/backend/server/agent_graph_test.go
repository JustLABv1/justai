package server

import (
	"context"
	"encoding/json"
	"regexp"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/google/uuid"

	"justai-backend/models"
)

func testAgentNode(id string) models.AgentWorkflowNode {
	return models.AgentWorkflowNode{ID: id, Type: "agent", Instruction: "Complete the assigned task."}
}

func TestValidateAgentWorkflowDefinitionAcceptsParallelFanIn(t *testing.T) {
	definition := models.AgentWorkflowDefinition{
		Nodes: []models.AgentWorkflowNode{testAgentNode("research-a"), testAgentNode("research-b"), testAgentNode("summarize")},
		Edges: []models.AgentWorkflowEdge{{From: "research-a", To: "summarize"}, {From: "research-b", To: "summarize"}},
	}
	if err := ValidateAgentWorkflowDefinition(definition); err != nil {
		t.Fatalf("expected parallel/fan-in graph to validate: %v", err)
	}
}

func TestValidateAgentWorkflowDefinitionRejectsCyclesAndUnboundedShape(t *testing.T) {
	cycle := models.AgentWorkflowDefinition{
		Nodes: []models.AgentWorkflowNode{testAgentNode("a"), testAgentNode("b")},
		Edges: []models.AgentWorkflowEdge{{From: "a", To: "b"}, {From: "b", To: "a"}},
	}
	if err := ValidateAgentWorkflowDefinition(cycle); err == nil {
		t.Fatal("expected cycle to be rejected")
	}

	tooManyChildren := models.AgentWorkflowDefinition{Nodes: []models.AgentWorkflowNode{testAgentNode("root")}}
	for index := 0; index < maxAgentWorkflowFanout+1; index++ {
		child := testAgentNode("child-" + uuid.NewString())
		tooManyChildren.Nodes = append(tooManyChildren.Nodes, child)
		tooManyChildren.Edges = append(tooManyChildren.Edges, models.AgentWorkflowEdge{From: "root", To: child.ID})
	}
	if err := ValidateAgentWorkflowDefinition(tooManyChildren); err == nil {
		t.Fatal("expected fan-out limit to be enforced")
	}

	missingDependencyEdge := models.AgentWorkflowDefinition{
		Nodes: []models.AgentWorkflowNode{
			{ID: "source", Type: "agent", Instruction: "Collect facts."},
			{ID: "summary", Type: "agent", Instruction: "Summarize.", InputBindings: []models.AgentInputBinding{{Name: "facts", Source: "node", NodeID: "source"}}},
		},
	}
	if err := ValidateAgentWorkflowDefinition(missingDependencyEdge); err == nil {
		t.Fatal("expected node binding without an edge to be rejected")
	}
}

func TestAgentScheduleParsingAndTimezone(t *testing.T) {
	schedule, err := ParseAgentSchedule("Every 2 weeks on Monday at 09:30")
	if err != nil {
		t.Fatalf("parse weekly schedule: %v", err)
	}
	if schedule.Kind != "weekly" || schedule.Interval != 2 || schedule.Weekday != 1 || schedule.Time != "09:30" {
		t.Fatalf("unexpected normalized schedule: %+v", schedule)
	}

	after := time.Date(2026, time.March, 1, 12, 0, 0, 0, time.UTC)
	next, err := NextAgentScheduleTime(schedule, "Europe/Berlin", after)
	if err != nil {
		t.Fatalf("calculate next occurrence: %v", err)
	}
	local := next.In(time.FixedZone("CET", 1*60*60))
	if local.Weekday() != time.Monday || local.Hour() != 9 || local.Minute() != 30 {
		t.Fatalf("unexpected next occurrence: %s", next)
	}
}

func TestAgentScheduleRejectsInvalidTimezoneAndClock(t *testing.T) {
	if _, err := NormalizeAgentSchedule(models.AgentSchedule{Kind: "daily", Time: "25:00"}); err == nil {
		t.Fatal("expected invalid clock to be rejected")
	}
	if _, err := NextAgentScheduleTime(models.AgentSchedule{Kind: "daily", Time: "09:00"}, "Not/AnIanaZone", time.Now()); err == nil {
		t.Fatal("expected invalid timezone to be rejected")
	}
}

func TestAgentScheduleCompatibilityAndIntervals(t *testing.T) {
	schedule, err := ParseAgentSchedule("Every 2 months at 09:00")
	if err != nil {
		t.Fatalf("parse legacy first-day monthly schedule: %v", err)
	}
	if schedule.Kind != "monthly" || schedule.Interval != 2 || schedule.Weekday != 1 {
		t.Fatalf("unexpected monthly compatibility schedule: %+v", schedule)
	}

	first := time.Date(2026, time.January, 2, 12, 0, 0, 0, time.UTC)
	daily := models.AgentSchedule{Kind: "daily", Interval: 2, Time: "09:00"}
	due, err := NextAgentScheduleTime(daily, "UTC", first)
	if err != nil {
		t.Fatalf("calculate first daily occurrence: %v", err)
	}
	next, err := NextAgentScheduleTime(daily, "UTC", due)
	if err != nil {
		t.Fatalf("calculate interval daily occurrence: %v", err)
	}
	if next.Sub(due) != 48*time.Hour {
		t.Fatalf("expected a two-day interval, got %s", next.Sub(due))
	}
}

func TestNodeInputResolvesScopedBindings(t *testing.T) {
	firstID := uuid.New()
	run := models.AgentRun{
		Input: json.RawMessage(`{"request":{"topic":"agents"},"items":["a","b"]}`),
		Nodes: []models.AgentRunNode{{NodeKey: "research", Status: "completed", Output: json.RawMessage(`{"answer":{"text":"hello"},"sources":["one"]}`), ID: firstID}},
	}
	node := models.AgentWorkflowNode{
		ID: "summarize",
		InputBindings: []models.AgentInputBinding{
			{Name: "topic", Source: "INPUT", Path: "request.topic"},
			{Name: "answer", Source: "node", NodeID: "research", Path: "answer.text"},
		},
	}
	definition := models.AgentWorkflowDefinition{Nodes: []models.AgentWorkflowNode{{ID: "research"}, node}, Edges: []models.AgentWorkflowEdge{{From: "research", To: "summarize"}}}
	encoded := nodeInput(run, definition, node)
	var value struct {
		Bindings map[string]any `json:"bindings"`
	}
	if err := json.Unmarshal(encoded, &value); err != nil {
		t.Fatalf("decode scoped node input: %v", err)
	}
	if value.Bindings["topic"] != "agents" || value.Bindings["answer"] != "hello" {
		t.Fatalf("unexpected scoped bindings: %#v", value.Bindings)
	}
}

func TestValidateAgentContextIDsUsesSharedScopeParameters(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	serverID := uuid.New()
	organizationID := uuid.New()
	mock.ExpectQuery(regexp.QuoteMeta(`SELECT EXISTS (SELECT 1 FROM mcp_servers WHERE id=$1 AND scope_type='organization' AND scope_id=$2)`)).
		WithArgs(serverID, organizationID).
		WillReturnRows(sqlmock.NewRows([]string{"exists"}).AddRow(true))

	engine := &AgentEngine{app: &App{DB: db}}
	if err := engine.validateAgentContextIDs(context.Background(), "agent-1", "MCP server", []uuid.UUID{serverID}, uuid.New(), organizationID, nil, true); err != nil {
		t.Fatalf("validate shared MCP grant: %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestAgentTrialDefinitionIsValid(t *testing.T) {
	definition := agentTrialDefinition(uuid.New(), "Sag hallo")
	if err := ValidateAgentWorkflowDefinition(definition); err != nil {
		t.Fatalf("trial definition is invalid: %v", err)
	}
	if node := definition.Nodes[0]; node.Instruction != "Sag hallo" || node.ApprovalMode != "read_only_auto" {
		t.Fatalf("trial node = %+v", node)
	}
}

func TestFinalAgentRunSummaryUsesEndSteps(t *testing.T) {
	output := func(summary string) json.RawMessage {
		raw, _ := json.Marshal(map[string]string{"summary": summary})
		return raw
	}
	definition := models.AgentWorkflowDefinition{
		Nodes: []models.AgentWorkflowNode{{ID: "pro"}, {ID: "contra"}, {ID: "fazit"}},
		Edges: []models.AgentWorkflowEdge{{From: "pro", To: "fazit"}, {From: "contra", To: "fazit"}},
	}
	// Rows arrive in no graph order: a parallel step may come last.
	nodes := []models.AgentRunNode{
		{NodeKey: "fazit", Status: "completed", Output: output("Fazit")},
		{NodeKey: "pro", Status: "completed", Output: output("Pro")},
		{NodeKey: "contra", Status: "completed", Output: output("Contra")},
	}
	if got := finalAgentRunSummary(definition, nodes); got != "Fazit" {
		t.Fatalf("summary = %q, want the end step's result", got)
	}
}

func TestWithAgentToolsMergesNativeAgentGrants(t *testing.T) {
	stepServer, agentServer := uuid.New(), uuid.New()
	scope := models.AgentContextScope{MCPServerIDs: []uuid.UUID{stepServer}, MCPTools: []string{stepServer.String() + ":read"}}
	agent := models.Agent{Kind: "native", Tools: models.AgentToolScope{
		MCPServerIDs: []uuid.UUID{agentServer, stepServer},
		MCPTools:     []string{agentServer.String() + ":list_issues", stepServer.String() + ":read"},
	}}
	merged := withAgentTools(scope, agent)
	if len(merged.MCPServerIDs) != 2 || len(merged.MCPTools) != 2 {
		t.Fatalf("merged = %+v", merged)
	}
	if len(scope.MCPServerIDs) != 1 || len(scope.MCPTools) != 1 {
		t.Fatalf("the step's own scope must not change: %+v", scope)
	}
	agent.Kind = "remote"
	if got := withAgentTools(scope, agent); len(got.MCPServerIDs) != 1 {
		t.Fatalf("remote agents bring no MCP tools: %+v", got)
	}
}
