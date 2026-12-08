package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/models"
)

// maxAgentTrialPrompt matches the longest instruction a workflow step accepts.
const maxAgentTrialPrompt = 30000

type agentTrialRequest struct {
	Prompt string `json:"prompt"`
}

// agentTrialDefinition is the one-step graph that runs an agent on its own,
// with the same safe defaults as a direct chat run.
func agentTrialDefinition(agentID uuid.UUID, prompt string) models.AgentWorkflowDefinition {
	return models.AgentWorkflowDefinition{Nodes: []models.AgentWorkflowNode{{
		ID:             "agent",
		Type:           "agent",
		AgentID:        &agentID,
		Instruction:    prompt,
		Context:        models.AgentContextScope{},
		ApprovalMode:   "read_only_auto",
		Retry:          models.AgentRetryPolicy{MaxAttempts: maxAgentAttempts},
		TimeoutSeconds: int(maxAgentNodeTimeout / time.Second),
	}}}
}

// createAgentRun starts the saved version of an agent on a prompt, so the
// builder can try it out. The run appears with the other tasks.
func (a *App) createAgentRun(c *gin.Context) {
	if !a.featureEnabled(c, "agents") {
		return
	}
	principal, organizationID, err := workspaceScope(c)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid agent id"))
		return
	}
	var request agentTrialRequest
	if !decodeJSON(c, &request) {
		return
	}
	prompt := strings.TrimSpace(request.Prompt)
	if prompt == "" || len([]rune(prompt)) > maxAgentTrialPrompt {
		writeError(c, http.StatusBadRequest, publicError("invalid_prompt", fmt.Sprintf("prompt must be 1 to %d characters", maxAgentTrialPrompt)))
		return
	}
	if _, err := a.AgentWorker.loadAgent(c, id, principal.UserID, organizationID, nil); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("agent not found"))
		return
	}
	input, _ := json.Marshal(map[string]string{"prompt": prompt})
	run, err := a.AgentWorker.createRun(agentRunCreateOptions{
		UserID:         principal.UserID,
		OrganizationID: organizationID,
		RootAgentID:    &id,
		SourceType:     "manual",
		Input:          input,
		Definition:     agentTrialDefinition(id, prompt),
	})
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"run": run})
}
