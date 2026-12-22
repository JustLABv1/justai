package server

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
	"justai-backend/models"
	"justai-backend/provider"
	"justai-backend/rag"
)

// assistantUIRequest is intentionally provider-neutral. The browser sends
// standard AI SDK UIMessage objects, while assistantId/conversationId/
// endpointId/model are host-owned routing fields added by AssistantChatTransport.
type assistantUIRequest struct {
	Canvas              *canvasRef        `json:"canvas,omitempty"`
	Messages            []json.RawMessage `json:"messages"`
	AgentID             string            `json:"agentId"`
	AssistantID         string            `json:"assistantId"`
	ConversationID      string            `json:"conversationId"`
	EndpointID          string            `json:"endpointId"`
	Model               string            `json:"model"`
	RequestID           string            `json:"requestId"`
	UseMemory           bool              `json:"useMemory"`
	SearchStorage       bool              `json:"searchStorage"`
	DeepContext         bool              `json:"deepContext"`
	ReasoningEffort     string            `json:"reasoningEffort"`
	InheritRepositories bool              `json:"inheritRepositories"`
	ContextPolicy       string            `json:"contextPolicy"`
	IncludeSpaceIDs     []string          `json:"includeSpaceIds"`
	ExcludeSpaceIDs     []string          `json:"excludeSpaceIds"`
}

func assistantUIRetrievalMode(deepContext bool) string {
	if deepContext {
		return "deep-context"
	}
	return "quick"
}

type assistantUIMessage struct {
	ID       string            `json:"id"`
	Role     string            `json:"role"`
	Parts    []json.RawMessage `json:"parts"`
	Metadata json.RawMessage   `json:"metadata"`
}

type assistantUIQuote struct {
	MessageID string `json:"messageId"`
	Text      string `json:"text"`
}

type assistantUIPart struct {
	Type       string               `json:"type"`
	Name       string               `json:"name"`
	ApprovalID string               `json:"approvalId"`
	Approved   *bool                `json:"approved"`
	Text       string               `json:"text"`
	Image      string               `json:"image"`
	URL        string               `json:"url"`
	Filename   string               `json:"filename"`
	MimeType   string               `json:"mimeType"`
	MediaType  string               `json:"mediaType"`
	State      string               `json:"state"`
	ToolCallID string               `json:"toolCallId"`
	ToolName   string               `json:"toolName"`
	Input      map[string]any       `json:"input"`
	Output     any                  `json:"output"`
	ErrorText  string               `json:"errorText"`
	Reason     string               `json:"reason"`
	Approval   *assistantUIApproval `json:"approval"`
	Data       map[string]any       `json:"data"`
}

type assistantUIApproval struct {
	ID       string `json:"id"`
	Approved *bool  `json:"approved"`
	Reason   string `json:"reason"`
}

type assistantUIApprovalResponse struct {
	MessageID  string
	ApprovalID string
	CallID     string
	ToolName   string
	Arguments  map[string]any
	Approved   bool
	Reason     string
}

type assistantUIRepositoryItem struct {
	ParentID string         `json:"parentId"`
	Message  map[string]any `json:"message"`
	// LegacyTool is an internal marker used to hide the old role=tool event
	// rows when the canonical Assistant UI assistant message already contains
	// the same dynamic tool parts. It is never serialized in the repository.
	LegacyTool bool `json:"-"`
}

type assistantUIRepository struct {
	HeadID   string                      `json:"headId,omitempty"`
	Messages []assistantUIRepositoryItem `json:"messages"`
}

type assistantUIToolDisplayBinding struct {
	ServerID   uuid.UUID
	ServerName string
	IconURL    string
	ToolName   string
}

// assistantUIToolGroup is the read-side representation used while legacy
// role=tool rows are folded into one Assistant UI assistant message. The
// final row's id is retained so the next persisted row can still point at the
// same branch head through parentId.
type assistantUIToolGroup struct {
	item   assistantUIRepositoryItem
	headID string
}

func mergeAssistantUIToolMessage(target, source map[string]any) {
	targetParts, _ := target["parts"].([]any)
	sourceParts, _ := source["parts"].([]any)
	if len(sourceParts) > 0 {
		target["parts"] = append(targetParts, sourceParts...)
	}
	if sourceID, ok := source["id"].(string); ok && sourceID != "" {
		target["id"] = sourceID
	}
	// Keep the most actionable status when a group contains a pending call.
	// This ensures a resumed/loaded branch still exposes the approval gate.
	targetMetadata, _ := target["metadata"].(map[string]any)
	sourceMetadata, _ := source["metadata"].(map[string]any)
	if sourceMetadata == nil {
		return
	}
	if targetMetadata == nil {
		targetMetadata = map[string]any{}
		target["metadata"] = targetMetadata
	}
	targetStatus, _ := targetMetadata["runStatus"].(string)
	sourceStatus, _ := sourceMetadata["runStatus"].(string)
	if assistantUIRunStatusPriority(sourceStatus) > assistantUIRunStatusPriority(targetStatus) {
		targetMetadata["runStatus"] = sourceStatus
	}
}

func assistantUIRunStatusPriority(status string) int {
	switch status {
	case "error":
		return 5
	case "requires-action":
		return 4
	case "running":
		return 3
	case "incomplete":
		return 2
	case "complete":
		return 1
	default:
		return 0
	}
}

func isAssistantUIMCPToolRow(role, content string) bool {
	if role != "tool" {
		return false
	}
	var event chatToolEvent
	return json.Unmarshal([]byte(content), &event) == nil && isChatToolEventKind(event.Kind) && event.CallID != ""
}

func (a *App) assistantUIChat(c *gin.Context) {
	principal, ok := middleware.GetPrincipal(c)
	if !ok {
		writeError(c, http.StatusUnauthorized, fmt.Errorf("authentication required"))
		return
	}
	organizationID, ok := middleware.GetOrganizationID(c)
	if !ok || organizationID == uuid.Nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("organization context is required"))
		return
	}

	var request assistantUIRequest
	if !decodeJSON(c, &request) {
		return
	}
	requestMessages := parseAssistantUIMessages(request.Messages)
	approval := findAssistantUIApproval(requestMessages)
	if approval != nil && !isGitWriteTool(approval.ToolName) && !isTopicCorrectionTool(approval.ToolName) && !isMattermostSendTool(approval.ToolName) && !a.featureEnabled(c, "mcp") {
		return
	}
	latestUser := latestAssistantUserMessage(requestMessages)
	if approval == nil && latestUser == nil {
		// Never create an empty conversation or forward an empty message list to
		// an OpenAI-compatible gateway. vLLM/LiteLLM commonly reports this as the
		// misleading "list index out of range" error instead of identifying the
		// malformed request.
		writeError(c, http.StatusBadRequest, fmt.Errorf("a non-empty user message is required"))
		return
	}
	selectedAgentID := strings.TrimSpace(request.AgentID)
	if selectedAgentID == "" {
		selectedAgentID = strings.TrimSpace(request.AssistantID)
	}
	conversationID, err := a.ensureConversation(c, principal.UserID, organizationID, request.ConversationID, selectedAgentID, request.InheritRepositories)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	var document canvasDocument
	if request.Canvas != nil {
		document, err = a.readCanvas(c, conversationID, principal.UserID, request.Canvas.ID)
		if err != nil || document.Revision != request.Canvas.Revision || len(document.History) == 0 {
			writeError(c, 409, errors.New("canvas version changed; reopen the document"))
			return
		}
	}
	savedAssistant, err := a.savedAssistantForConversation(c, conversationID, principal.UserID, organizationID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if savedAssistant != nil {
		// The saved profile owns memory and deep-context defaults. Endpoint and
		// model remain user-selectable when the client explicitly sends them.
		request.UseMemory = savedAssistant.UseMemory
		if savedAssistant.DeepContext {
			request.DeepContext = true
		}
		if strings.TrimSpace(request.EndpointID) == "" && savedAssistant.EndpointID != nil {
			request.EndpointID = savedAssistant.EndpointID.String()
		}
		if strings.TrimSpace(request.Model) == "" {
			request.Model = savedAssistant.Model
		}
	}
	if savedAssistant != nil && a.AgentWorker != nil {
		if agent, agentErr := a.AgentWorker.loadAgent(c, savedAssistant.ID, principal.UserID, organizationID, &savedAssistant.VersionID); agentErr == nil && agent.Kind == "remote" {
			if !a.platformCapabilityEnabled(c, "agents") {
				writeError(c, http.StatusServiceUnavailable, fmt.Errorf("agents are temporarily disabled by the platform administrator"))
				return
			}
			a.assistantUIRemoteChat(c, principal.UserID, organizationID, conversationID, request, requestMessages, latestUser, agent)
			return
		}
	}
	// A temporary chat neither reads nor leaves anything about the person.
	var temporary bool
	if err := a.DB.QueryRowContext(c, `SELECT temporary FROM conversations WHERE id = $1`, conversationID).Scan(&temporary); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if temporary {
		request.UseMemory = false
	}
	endpointID, err := a.resolveEndpoint(c, principal.UserID, organizationID, request.EndpointID)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	endpoint, err := a.providerEndpoint(c, endpointID)
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("endpoint could not be loaded: %w", err))
		return
	}
	// Validate only the active user image. Older assistant-ui clients could
	// persist browser-supported formats that a hosted vision gateway cannot
	// decode; those stale parts are omitted when provider history is rebuilt.
	if latestUser != nil {
		latestUserMessage := assistantUIMessage{Role: "user", Parts: latestUser.Parts}
		if assistantUIMessageHasImages([]assistantUIMessage{latestUserMessage}) {
			if err := validateAssistantUIImageParts([]assistantUIMessage{latestUserMessage}); err != nil {
				writeError(c, http.StatusBadRequest, err)
				return
			}
		}
	}
	// The endpoint's configured chat model is the safe default. A model chosen
	// from discovery (or entered manually for a compatible gateway) is scoped to
	// this request and never changes the endpoint's persisted default. When the
	// history contains an image, switch to the endpoint's dedicated vision model
	// if one is configured; otherwise retain the chat model for providers where a
	// single multimodal model handles both modes.
	hasImages := assistantUIMessageHasProviderImages(requestMessages)
	endpoint, err = assistantUIEndpointForRequest(endpoint, request.Model, hasImages)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	if !a.enforceUsageLimit(c, organizationID, principal.UserID) {
		return
	}
	// Keep the conversation's route as soon as the turn is accepted. This lets
	// a user leave and reopen while a stream is in progress (or after a failed
	// provider response) without falling back to the workspace default.
	if _, err := a.DB.ExecContext(c, `UPDATE conversations SET endpoint_id = $2, chat_model = NULLIF($3, ''), updated_at = now() WHERE id = $1`, conversationID, endpointID, endpoint.ChatModel); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}

	runStatus := "complete"
	runToolCalls := 0
	runID := uuid.Nil
	runFinished := false
	finishRun := func() {
		if runID == uuid.Nil || runFinished {
			return
		}
		runFinished = true
		if c.Request.Context().Err() != nil {
			runStatus = "cancelled"
		}
		if err := a.finishChatRun(context.Background(), runID, runStatus, runToolCalls); err != nil {
			slog.Error("could not persist assistant UI run status", "runId", runID, "status", runStatus, "error", err)
		}
	}
	// Every Assistant UI request gets a durable run record. The browser sends a
	// stable per-turn id for idempotency; fall back to the server request id for
	// older clients so analytics still includes those turns.
	requestID := strings.TrimSpace(request.RequestID)
	if requestID == "" {
		requestID = middleware.GetRequestID(c)
	}
	if requestID != "" {
		var duplicate bool
		runID, duplicate, err = a.startChatRun(c, requestID, conversationID, principal.UserID, organizationID, endpointID, endpoint.ChatModel)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		if duplicate {
			// A transport retry can arrive while the original request is still
			// preparing its stream. Rejoin that durable stream instead of turning
			// one user turn into a visible conflict error.
			streamID, found, streamErr := a.waitForChatRunStream(c, runID)
			if streamErr != nil {
				if c.Request.Context().Err() == nil {
					writeError(c, http.StatusInternalServerError, streamErr)
				}
				return
			}
			if !found {
				slog.Warn("duplicate assistant UI chat request has no resumable stream", "conversationId", conversationID, "requestId", requestID, "runId", runID)
				writeError(c, http.StatusConflict, fmt.Errorf("chat request is already being processed"))
				return
			}
			slog.Warn("replaying existing stream for duplicate assistant UI chat request", "conversationId", conversationID, "requestId", requestID, "runId", runID, "streamId", streamID)
			a.serveChatStream(c, streamID, principal.UserID, organizationID)
			return
		}
	}
	defer finishRun()

	streamID := uuid.New()
	if err := a.createChatStream(context.Background(), streamID, conversationID, principal.UserID, organizationID, runID); err != nil {
		runStatus = "error"
		writeError(c, http.StatusInternalServerError, fmt.Errorf("resumable chat stream could not be created: %w", err))
		return
	}
	assistantMessageID := uuid.NewString()
	if approval != nil {
		// The AI SDK resubmits the same assistant message when an approval is
		// answered. Reusing that id keeps the resumed turn attached to its original
		// durable message.
		if parsed, parseErr := uuid.Parse(approval.MessageID); parseErr == nil {
			assistantMessageID = parsed.String()
		}
	}
	streamFinished := false
	defer func() {
		if streamFinished {
			return
		}
		if c.Request.Context().Err() != nil {
			runStatus = "cancelled"
		} else if runStatus == "complete" {
			runStatus = "error"
		}
		finishRun()

		appendPersistedChunk := func(value any) {
			payload, marshalErr := json.Marshal(value)
			if marshalErr == nil {
				_ = a.appendChatStreamChunk(context.Background(), streamID, string(payload))
			}
		}
		appendPersistedChunk(map[string]any{"type": "start", "messageId": assistantMessageID})
		if runStatus == "cancelled" {
			appendPersistedChunk(map[string]any{"type": "abort", "reason": "request was cancelled before the stream started"})
		} else {
			appendPersistedChunk(map[string]any{"type": "error", "errorText": "The chat request failed before the response stream started."})
			appendPersistedChunk(map[string]any{"type": "finish", "finishReason": "error"})
		}
		_ = a.appendChatStreamChunk(context.Background(), streamID, "[DONE]")
		_ = a.finishChatStream(context.Background(), streamID, runStatus)
		streamFinished = true
	}()

	if approval == nil {
		if latestUser != nil {
			if err := a.persistAssistantUIUser(c, conversationID, *latestUser); err != nil {
				runStatus = "error"
				writeError(c, http.StatusInternalServerError, err)
				return
			}
		}
	}

	knowledgeEnabled := a.platformCapabilityEnabled(c, "unified_knowledge")
	knowledgeAttached := false
	knowledgeStatusRequested := false
	contextResolution := knowledgeContextResolution{}
	var persistentSourceIDs []uuid.UUID
	var persistentTranscriptionSessionIDs []uuid.UUID
	selectedOnlyContext := false
	selection := chatContextSelection{}
	if knowledgeEnabled {
		if latestUser != nil {
			var persistentErr error
			persistentSourceIDs, persistentErr = a.conversationPersistentSourceIDs(c, conversationID, organizationID, principal.UserID)
			if persistentErr != nil {
				writeError(c, http.StatusInternalServerError, persistentErr)
				runStatus = "error"
				return
			}
			persistentTranscriptionSessionIDs, persistentErr = a.conversationTranscriptionSessionIDs(c, conversationID, organizationID, principal.UserID)
			if persistentErr != nil {
				writeError(c, http.StatusInternalServerError, persistentErr)
				runStatus = "error"
				return
			}
			// A deliberately attached source is an allowlist, never a hint for
			// broader workspace retrieval. Enforce this on the server.
			selection = selectChatContext(latestUser, persistentSourceIDs, persistentTranscriptionSessionIDs)
			selectedOnlyContext = selection.SelectedOnly
			latestUser.SelectedOnlyContext = selectedOnlyContext
			if selectedOnlyContext {
				request.ContextPolicy = "selected-only"
			} else if request.SearchStorage {
				request.ContextPolicy = "automatic"
			} else {
				request.ContextPolicy = "none"
			}
			if selectedOnlyContext {
				knowledgeAttached = true
				knowledgeStatusRequested = true
			} else if !automaticStorageSearchAllowed(request.SearchStorage, selection) || approval != nil {
				// Storage is opt-in. Explicit MCP turns and approval continuations must not trigger
				// a new automatic Storage search.
				knowledgeStatusRequested = false
			} else if len(request.IncludeSpaceIDs) == 0 && len(request.ExcludeSpaceIDs) == 0 && assistantUIRequestsImageGeneration(latestUser) {
				// Image generation is a self-contained built-in action. Do not
				// turn a word in the image prompt (for example, "Katze") into
				// unrelated Knowledge grounding unless the user explicitly
				// attached, included, or excluded Knowledge for this turn.
				knowledgeStatusRequested = false
			} else {
				routingStarted := time.Now()
				// Start from an empty, restricted resolution. If catalog routing is
				// unavailable, automatic grounding must fail closed for this turn
				// instead of falling back to the entire library.
				contextResolution = knowledgeContextResolution{Restricted: true}
				// The user opted into Storage search. Choose relevant authorized
				// passages for this turn without requiring individual references.
				// Catalog synchronization is idempotent and keeps newly-created
				// native records visible to the resolver.
				if catalogErr := a.syncKnowledgeCatalog(c); catalogErr != nil {
					slog.Warn("knowledge catalog is not available; skipping automatic grounding for this turn", "error", catalogErr)
				} else {
					includeIDs, includeErr := parseContextSpaceIDs(request.IncludeSpaceIDs)
					excludeIDs, excludeErr := parseContextSpaceIDs(request.ExcludeSpaceIDs)
					if includeErr != nil || excludeErr != nil {
						runStatus = "error"
						writeError(c, http.StatusBadRequest, fmt.Errorf("invalid knowledge space override"))
						return
					}
					resolved, resolveErr := a.resolveKnowledgeContext(c, organizationID, principal.UserID, conversationID, latestUser.Text, includeIDs, excludeIDs)
					if resolveErr != nil {
						slog.Warn("knowledge space routing failed; skipping automatic grounding for this turn", "error", resolveErr)
					} else {
						contextResolution = resolved
						slog.Info("knowledge context routed", "organizationId", organizationID, "userId", principal.UserID, "durationMs", time.Since(routingStarted).Milliseconds(), "spaceCount", len(resolved.Spaces), "restricted", resolved.Restricted, "includeOverrideCount", len(includeIDs), "excludeOverrideCount", len(excludeIDs))
					}
				}
				// This flag means "run the resolver", not "a source was found".
				// Status parts are emitted later only when retrieval returns a result
				// or the user explicitly requested Knowledge.
				knowledgeAttached = true
				knowledgeStatusRequested = len(persistentSourceIDs) > 0 || len(request.IncludeSpaceIDs) > 0 || len(request.ExcludeSpaceIDs) > 0
			}
		}
	}
	attachedNotes := ""
	var notesErr error
	if !selectedOnlyContext {
		attachedNotes, notesErr = a.attachedNotesPrompt(c, conversationID)
	}
	if notesErr != nil {
		runStatus = "error"
		writeError(c, http.StatusInternalServerError, notesErr)
		return
	}
	projectContext := ""
	var projectErr error
	if !selectedOnlyContext {
		projectContext, projectErr = a.projectPrompt(c, conversationID)
	}
	if projectErr != nil {
		runStatus = "error"
		writeError(c, http.StatusInternalServerError, projectErr)
		return
	}
	// The UI Message Stream is deliberately emitted directly from Go. This
	// keeps provider credentials and MCP execution on the backend while making
	// the browser transport interchangeable with the AI SDK runtime.
	writer := c.Writer
	writer.Header().Set("Content-Type", "text/event-stream")
	writer.Header().Set("Cache-Control", "no-cache, no-transform")
	writer.Header().Set("Connection", "keep-alive")
	writer.Header().Set("X-Accel-Buffering", "no")
	writer.Header().Set("x-vercel-ai-ui-message-stream", "v1")
	writer.Header().Set("x-resumable-stream-id", streamID.String())
	writer.WriteHeader(http.StatusOK)
	flusher, _ := writer.(http.Flusher)
	// Keep the connection busy while the model reads a long prompt; finishStream stops it.
	keepAlive := startSSEKeepAlive(writer, flusher, sseKeepAliveInterval)
	start := time.Now()
	var firstTokenAt time.Time
	streamChunkCount := 0
	toolCallCount := 0
	writeChunk := func(value any) error {
		streamChunkCount++
		if chunk, ok := value.(map[string]any); ok {
			switch chunk["type"] {
			case "text-delta", "reasoning-delta":
				if firstTokenAt.IsZero() {
					firstTokenAt = time.Now()
					if runID != uuid.Nil {
						_ = a.markChatRunFirstToken(context.Background(), runID, firstTokenAt)
					}
				}
			case "tool-input-available":
				toolCallCount++
				runToolCalls++
			case "error":
				runStatus = "error"
			case "tool-approval-request":
				runStatus = "requires-action"
			}
		}
		payload, marshalErr := json.Marshal(value)
		if marshalErr != nil {
			return marshalErr
		}
		// Persist before writing to the live connection. If the browser drops
		// between these operations, a reconnect still receives the event.
		if persistErr := a.appendChatStreamChunk(context.Background(), streamID, string(payload)); persistErr != nil {
			runStatus = "error"
			return persistErr
		}
		keepAlive.mu.Lock()
		defer keepAlive.mu.Unlock()
		if _, writeErr := fmt.Fprintf(writer, "data: %s\n\n", payload); writeErr != nil {
			return writeErr
		}
		if flusher != nil {
			flusher.Flush()
		}
		return nil
	}
	finishStream := func() {
		keepAlive.Stop()
		streamStatus := runStatus
		if requestContext := c.Request.Context(); requestContext.Err() != nil {
			streamStatus = "cancelled"
			runStatus = streamStatus
			if payload, marshalErr := json.Marshal(map[string]any{"type": "abort", "reason": requestContext.Err().Error()}); marshalErr == nil {
				_ = a.appendChatStreamChunk(context.Background(), streamID, string(payload))
				_, _ = fmt.Fprintf(writer, "data: %s\n\n", payload)
			}
		}
		if streamStatus == "running" {
			streamStatus = "complete"
			runStatus = streamStatus
		}
		// Mark the run before publishing [DONE]. A fast follow-up (especially an
		// approval retry) must not observe the old row as still running during
		// the tiny window between the final stream event and the deferred cleanup.
		finishRun()
		_ = a.appendChatStreamChunk(context.Background(), streamID, "[DONE]")
		_, _ = fmt.Fprint(writer, "data: [DONE]\n\n")
		_ = a.finishChatStream(context.Background(), streamID, streamStatus)
		streamFinished = true
		if flusher != nil {
			flusher.Flush()
		}
	}

	thinking := &reasoningStream{id: assistantMessageID + ":reasoning", send: writeChunk}
	writeChunk = thinking.write
	textID := assistantMessageID + ":text"
	defer finishStream()
	if err := writeChunk(map[string]any{"type": "start", "messageId": assistantMessageID}); err != nil {
		runStatus = "error"
		return
	}
	writeTiming := func() map[string]any {
		timing := map[string]any{
			"streamStartTime": start.UnixMilli(),
			"totalStreamTime": time.Since(start).Milliseconds(),
			"totalChunks":     streamChunkCount,
			"toolCallCount":   toolCallCount,
		}
		if !firstTokenAt.IsZero() {
			timing["firstTokenTime"] = firstTokenAt.UnixMilli()
		}
		return map[string]any{"timing": timing}
	}

	var citations []models.Citation
	if latestUser != nil && knowledgeEnabled && knowledgeAttached {
		explicitSourceIDs := selection.SourceIDs
		selectedSpaceNames := resolvedKnowledgeSpaceNames(contextResolution)
		if selectedOnlyContext {
			selectedSpaceNames = []string{selection.Label}
		}
		if len(selectedSpaceNames) == 0 {
			if contextResolution.Restricted {
				selectedSpaceNames = []string{"Personal"}
			} else {
				selectedSpaceNames = []string{"Knowledge library"}
			}
		}
		selectedSpaceIDs := resolvedKnowledgeSpaceIDs(contextResolution)
		statusRequested := knowledgeStatusRequested || len(explicitSourceIDs) > 0
		if statusRequested {
			_ = writeChunk(map[string]any{
				"type": "data-context-selection",
				"id":   "context-selection",
				"data": map[string]any{
					"status":         "started",
					"spaceNames":     selectedSpaceNames,
					"spaceIds":       selectedSpaceIDs,
					"policy":         strings.TrimSpace(request.ContextPolicy),
					"routingVersion": "catalog-v1",
				},
			})
			_ = writeChunk(map[string]any{
				"type": "data-retrieval-status",
				"id":   "retrieval-status",
				"data": map[string]any{
					"status": "started",
					"mode":   assistantUIRetrievalMode(request.DeepContext),
					"query":  latestUser.Text,
				},
			})
		}
		var retrievalErr error
		retrievalStarted := time.Now()
		var automaticCitations []models.Citation
		var explicitCitations []models.Citation
		citationLimit := 6
		if selectedOnlyContext {
			citationLimit = rag.AttachedDocumentContextLimit
		}
		if !selectedOnlyContext && len(latestUser.AttachmentSourceIDs) == 0 && contextResolution.Restricted {
			automaticCitations, retrievalErr = a.searchKnowledgeInSpaces(c, organizationID, principal.UserID, latestUser.Text, 6, contextResolution)
		} else if !selectedOnlyContext && len(latestUser.AttachmentSourceIDs) == 0 {
			automaticCitations, retrievalErr = a.searchKnowledge(c, organizationID, principal.UserID, conversationID, latestUser.Text, 6, nil, request.DeepContext)
		}
		if retrievalErr == nil && len(explicitSourceIDs) > 0 {
			explicitCitations, retrievalErr = a.selectedFileContext(c, conversationID, organizationID, principal.UserID, explicitSourceIDs, len(latestUser.AttachmentSourceIDs) > 0)
		}
		if retrievalErr == nil && len(selection.TranscriptIDs) > 0 {
			transcriptCitations, transcriptErr := a.selectedTranscriptContext(c, conversationID, organizationID, principal.UserID, selection.TranscriptIDs)
			if transcriptErr != nil {
				retrievalErr = transcriptErr
			} else {
				explicitCitations = append(explicitCitations, transcriptCitations...)
			}
		}
		if retrievalErr == nil && selectedOnlyContext && latestUser.HasAttachments && len(explicitCitations) == 0 && len(assistantUIProviderImageParts(latestUser.Parts)) == 0 {
			retrievalErr = fmt.Errorf("the attached document is not ready to use yet; wait for its upload to finish and send the message again")
		}
		if retrievalErr == nil && selectedOnlyContext {
			explicitCitations, retrievalErr = a.prepareSelectedContext(c, endpoint, runID, latestUser.Text, explicitCitations)
		}
		if retrievalErr == nil {
			for index := range explicitCitations {
				explicitCitations[index].ContextOrigin = "selected"
			}
			for index := range automaticCitations {
				automaticCitations[index].ContextOrigin = "automatic"
			}
			if selectedOnlyContext {
				citations = explicitCitations
			} else {
				citations = interleaveKnowledgeCitations(citationLimit, automaticCitations)
			}
		}
		slog.Info("knowledge retrieval completed", "organizationId", organizationID, "userId", principal.UserID, "durationMs", time.Since(retrievalStarted).Milliseconds(), "resultCount", len(citations), "status", map[bool]string{true: "failed", false: "completed"}[retrievalErr != nil])
		if retrievalErr != nil {
			includeIDs, _ := parseContextSpaceIDs(request.IncludeSpaceIDs)
			excludeIDs, _ := parseContextSpaceIDs(request.ExcludeSpaceIDs)
			_ = a.persistKnowledgeContextSnapshot(context.Background(), runID, conversationID, latestUser.ID, contextResolution, citations, includeIDs, excludeIDs, "failed")
			if statusRequested {
				_ = writeChunk(map[string]any{
					"type": "data-retrieval-status",
					"id":   "retrieval-status",
					"data": map[string]any{"status": "failed", "mode": assistantUIRetrievalMode(request.DeepContext), "error": retrievalErr.Error()},
				})
			}
			if selectedOnlyContext {
				_ = writeChunk(map[string]any{"type": "error", "errorText": retrievalErr.Error()})
				_ = writeChunk(map[string]any{"type": "finish", "finishReason": "error"})
				return
			}
		} else {
			includeIDs, _ := parseContextSpaceIDs(request.IncludeSpaceIDs)
			excludeIDs, _ := parseContextSpaceIDs(request.ExcludeSpaceIDs)
			_ = a.persistKnowledgeContextSnapshot(context.Background(), runID, conversationID, latestUser.ID, contextResolution, citations, includeIDs, excludeIDs, "completed")
			if statusRequested || len(citations) > 0 {
				_ = writeChunk(map[string]any{
					"type": "data-context-selection",
					"id":   "context-selection",
					"data": map[string]any{
						"status":         "completed",
						"spaceNames":     selectedSpaceNames,
						"spaceIds":       selectedSpaceIDs,
						"itemCount":      len(deduplicateAssistantUICitations(citations)),
						"passageCount":   len(citations),
						"routingVersion": "catalog-v1",
					},
				})
				_ = writeChunk(map[string]any{
					"type": "data-retrieval-status",
					"id":   "retrieval-status",
					"data": map[string]any{
						"status":        "completed",
						"mode":          assistantUIRetrievalMode(request.DeepContext),
						"citationCount": len(deduplicateAssistantUICitations(citations)),
						"sourceCount":   len(deduplicateAssistantUICitations(citations)),
						"passageCount":  len(citations),
					},
				})
			}
		}
	}
	// Keep an auditable snapshot even when the authorized library is empty (or
	// the turn has no matching passage). The empty selection is meaningful: it
	// records that automatic routing ran and found no durable context rather
	// than making the run indistinguishable from an older client.
	if latestUser != nil && knowledgeEnabled && !knowledgeAttached {
		includeIDs, _ := parseContextSpaceIDs(request.IncludeSpaceIDs)
		excludeIDs, _ := parseContextSpaceIDs(request.ExcludeSpaceIDs)
		_ = a.persistKnowledgeContextSnapshot(context.Background(), runID, conversationID, latestUser.ID, contextResolution, nil, includeIDs, excludeIDs, "completed")
	}
	for _, citation := range deduplicateAssistantUICitations(citations) {
		_ = writeChunk(a.assistantUICitationPart(c, citation))
	}

	var outputParent any
	toolRoundOffset := 0
	toolParts := assistantUIApprovalToolParts(requestMessages)
	var resumedAutomaticEvent *chatToolEvent
	if approval != nil {
		if selectedOnlyContext {
			_ = writeChunk(map[string]any{"type": "error", "errorText": "External tool approvals are unavailable while using only selected sources."})
			return
		}
		resumedEvent, resumedMessageID, resumeErr := a.resumeAssistantUIApproval(c, principal.UserID, organizationID, conversationID, *approval)
		if resumeErr != nil {
			_ = writeChunk(map[string]any{"type": "error", "errorText": resumeErr.Error()})
			_ = writeChunk(map[string]any{"type": "finish", "finishReason": "error"})
			return
		}
		if resumedMessageID != uuid.Nil {
			outputParent = resumedMessageID
		}
		if resumedEvent != nil {
			if resumedEvent.Automatic {
				copy := *resumedEvent
				resumedAutomaticEvent = &copy
			}
			if resumedEvent.Round > 0 {
				// A resumed approval is the result of the previous model step.
				// Continue numbering from that persisted step so provider history
				// keeps each approval continuation as a separate assistant/tool
				// exchange and the global round ceiling remains effective.
				toolRoundOffset = resumedEvent.Round
			}
			toolParts = replaceAssistantUIToolPart(toolParts, *resumedEvent)
			for _, chunk := range assistantUIResumedToolChunks(*resumedEvent) {
				if err := writeChunk(chunk); err != nil {
					runStatus = "error"
					return
				}
			}
		}
	}
	if outputParent == nil && latestUser != nil {
		if userRecordID, lookupErr := a.assistantUIMessageRecordID(c, conversationID, latestUser.ID); lookupErr == nil {
			outputParent = userRecordID
		}
	}
	if outputParent == nil {
		outputParent, _ = a.conversationHead(c, conversationID)
	}

	definitions := []provider.ToolDefinition{}
	bindings := map[string]voiceToolBinding{}
	builtInTools := a.builtInToolDiscovery(c)
	_, bundestagTools := builtInTools.Bindings["bundestag_search_debates"]
	gitConnections, gitTools := a.gitToolsForUser(c, principal.UserID, organizationID)
	gitWrites := false
	if gitTools {
		addGitChatTools(&builtInTools)
		// Changes need an approval, which "only selected sources" turns off.
		if !selectedOnlyContext && len(gitWritableConnections(gitConnections)) > 0 {
			addGitWriteTools(&builtInTools)
			gitWrites = true
		}
	}
	// Posting needs an approval, which "only selected sources" turns off.
	mattermostConnections, mattermostTools := a.mattermostToolsForUser(c, principal.UserID, organizationID)
	mattermostTools = mattermostTools && !selectedOnlyContext
	if mattermostTools {
		addMattermostChatTools(&builtInTools)
	}
	if a.platformCapabilityEnabled(c, "transcription") {
		addTopicCorrectionTool(&builtInTools)
	}
	definitions = append(definitions, builtInTools.Definitions...)
	for name, binding := range builtInTools.Bindings {
		bindings[name] = binding
	}
	if !selectedOnlyContext && a.platformCapabilityEnabled(c, "mcp") {
		router := automaticMCPRouterDiscovery()
		definitions = mergeVoiceToolDiscovery(definitions, bindings, router)
		toolDiscovery := a.discoverConversationTools(c, principal.UserID, organizationID, conversationID)
		definitions = mergeVoiceToolDiscovery(definitions, bindings, toolDiscovery)
		if latestUser != nil {
			automatic := a.discoverAutomaticMCPTools(c, principal.UserID, organizationID, latestUser.Text, bindings)
			definitions = mergeVoiceToolDiscovery(definitions, bindings, automatic)
		}
		if resumedAutomaticEvent != nil && !automaticMCPBindingExists(bindings, resumedAutomaticEvent.ServerID, resumedAutomaticEvent.ToolName) {
			if name, binding, ok := a.discoverAutomaticMCPTool(c, principal.UserID, organizationID, resumedAutomaticEvent.ServerID, resumedAutomaticEvent.ToolName); ok {
				bindings[name] = binding
				definitions = append(definitions, binding.Definition)
			}
		}
	}
	if selectedOnlyContext {
		filtered := definitions[:0]
		for _, definition := range definitions {
			if selectedContextToolAllowed(definition.Name) {
				filtered = append(filtered, definition)
			} else {
				delete(bindings, definition.Name)
			}
		}
		definitions = filtered
	}
	if len(definitions) > 0 && !provider.SupportsToolCalling(endpoint) {
		definitions = nil
	}
	if err := writeChunk(map[string]any{"type": "start-step"}); err != nil {
		return
	}

	response := strings.Builder{}
	var canvas *canvasStream
	kind := ""
	// The open document stays visible to the model even when the request
	// starts a new artifact, e.g. slides based on the current text.
	contextDocument := document
	if latestUser != nil && approval == nil {
		kind = artifactKind(latestUser.Text)
		if kind != "" && kind == document.kind() {
			kind = "" // a follow-up on the open artifact edits it
		}
		if kind != "" {
			document = canvasDocument{}
			request.Canvas = &canvasRef{ID: assistantMessageID}
		}
	}
	if request.Canvas != nil {
		canvas = &canvasStream{ref: *request.Canvas, send: writeChunk, creating: kind}
		writeChunk = canvas.write
		endpoint = canvasEndpoint(endpoint)
		var locale string
		_ = a.DB.QueryRowContext(c, "SELECT COALESCE(locale, '') FROM notification_settings WHERE user_id = $1", principal.UserID).Scan(&locale)
		canvas.german = strings.HasPrefix(strings.ToLower(locale), "de")
		if kind != "" {
			// A model may think for a long time before it writes; let the chat
			// show that a preview is coming.
			_ = canvas.event("start", kind)
		}
	}
	historyHead, hasHistoryHead := assistantUIParentUUID(outputParent)
	loadHistory := func() (string, []storedChatMessage, error) {
		return a.chatHistory(c, endpoint, runID, conversationID, historyHead, approval == nil, func(status string, count int) {
			part := map[string]any{"type": "data-history-summary", "id": "history-summary", "data": map[string]any{"status": status, "count": count}}
			_ = writeChunk(part)
			if status != "started" {
				toolParts = append(toolParts, part)
			}
		})
	}
	// Set after the history is loaded, so a summary neither shows its thinking
	// nor takes longer because the person asked for a thorough answer.
	showReasoning := func() {
		endpoint.ReasoningEffort = reasoningEffort(request.ReasoningEffort)
		endpoint.OnReasoning = thinking.delta
	}
	persistError := func(streamErr error) {
		if streamErr == nil {
			return
		}
		if canvas != nil && canvas.editing {
			response.Reset()
		}
		errorParts := append(thinking.parts(), toolParts...)
		errorParts = append(errorParts, assistantUIErrorPart(streamErr.Error()))
		metadata := writeTiming()
		metadata["errorText"] = streamErr.Error()
		_ = a.persistAssistantUIAssistantAtPartsStatus(c, conversationID, outputParent, assistantMessageID, response.String(), citations, errorParts, metadata, "error")
	}
	if assistantUIRequestsImageEdit(latestUser) && a.assistantUIHasEditableImage(c, principal.UserID, organizationID, conversationID, latestUser) {
		// Image edits have an unambiguous first-class path. Do not leave this to
		// the chat model's general tool selection: text-oriented models can
		// incorrectly choose web search even when the user attached an image and
		// explicitly asked to modify it.
		streamErr := a.executeAssistantBuiltinFallback(
			c,
			principal.UserID,
			organizationID,
			conversationID,
			&outputParent,
			runID,
			"edit_image",
			map[string]any{"prompt": latestUser.Text},
			latestUser,
			writeChunk,
			&response,
			textID,
			&toolParts,
		)
		if streamErr != nil {
			streamErr = chatProviderError(streamErr)
			persistError(streamErr)
			_ = writeChunk(map[string]any{"type": "error", "errorText": streamErr.Error()})
			return
		}
	} else if len(definitions) > 0 && provider.SupportsToolCalling(endpoint) {
		var toolHistory []provider.ToolMessage
		var historyErr error
		if hasHistoryHead {
			var summary string
			var stored []storedChatMessage
			if summary, stored, historyErr = loadHistory(); historyErr == nil {
				toolHistory = buildConversationToolHistory(stored)
				if summary != "" {
					toolHistory = append([]provider.ToolMessage{{Role: "system", Content: historySummaryPrompt(summary)}}, toolHistory...)
				}
			}
		} else {
			toolHistory, historyErr = a.conversationToolHistory(c, conversationID)
		}
		if historyErr != nil {
			persistError(historyErr)
			_ = writeChunk(map[string]any{"type": "error", "errorText": historyErr.Error()})
			return
		}
		latestUserText := ""
		if latestUser != nil {
			latestUserText = latestUser.Text
		}
		var deferredTools []deferredMCPServer
		definitions, deferredTools = deferLargeMCPServerTools(definitions, bindings, latestUserText, toolNamesInHistory(toolHistory))
		if prompt := deferredMCPToolsPrompt(deferredTools); prompt != "" {
			toolHistory = append([]provider.ToolMessage{{Role: "system", Content: prompt}}, toolHistory...)
		}
		if assistantPrompt := savedAssistantInstructions(savedAssistant); assistantPrompt != "" {
			toolHistory = append([]provider.ToolMessage{{Role: "system", Content: assistantPrompt}}, toolHistory...)
		}
		if request.UseMemory && !selectedOnlyContext {
			memory, memoryErr := a.memoryPrompt(c, principal.UserID, organizationID)
			if memoryErr != nil {
				persistError(memoryErr)
				_ = writeChunk(map[string]any{"type": "error", "errorText": memoryErr.Error()})
				return
			}
			if strings.TrimSpace(memory) != "" {
				toolHistory = append([]provider.ToolMessage{{Role: "system", Content: memory}}, toolHistory...)
			}
		}
		if strings.TrimSpace(attachedNotes) != "" {
			toolHistory = append([]provider.ToolMessage{{Role: "system", Content: attachedNotes}}, toolHistory...)
		}
		if strings.TrimSpace(projectContext) != "" {
			toolHistory = append([]provider.ToolMessage{{Role: "system", Content: projectContext}}, toolHistory...)
		}
		instructions := chatToolInstructions() + " " + currentDatePrompt(time.Now(), a.userTimeZone(c, principal.UserID))
		if bundestagTools {
			instructions += bundestagChatInstructions
		}
		if gitTools {
			instructions += gitChatInstructions(gitConnections) + gitMentionInstructions(latestUser)
		}
		if gitWrites {
			instructions += gitWriteInstructions(gitConnections)
		} else if gitTools {
			instructions += gitReadOnlyInstructions
		}
		if mattermostTools {
			instructions += mattermostChatInstructions(mattermostConnections)
		}
		toolHistory = append([]provider.ToolMessage{{Role: "system", Content: instructions}}, toolHistory...)
		if len(citations) > 0 {
			toolHistory = append([]provider.ToolMessage{{Role: "system", Content: citationPromptForMode(citations, request.DeepContext)}}, toolHistory...)
		}
		if canvas != nil {
			for i := len(toolHistory) - 1; i >= 0; i-- {
				if toolHistory[i].Role == "user" {
					contextDocument.attach(&toolHistory[i].Content, &toolHistory[i].ContentParts)
					break
				}
			}
			toolHistory = append([]provider.ToolMessage{{Role: "system", Content: document.instructions(kind, canvas.ref.Variant)}}, toolHistory...)
		}
		showReasoning()
		requiresAction, streamErr := a.streamAssistantUIWithTools(c, principal.UserID, organizationID, conversationID, runID, &outputParent, endpoint, toolHistory, definitions, bindings, latestUser, writeChunk, &response, assistantMessageID, textID, &toolParts, toolRoundOffset)
		if streamErr != nil {
			streamErr = chatProviderError(streamErr)
			persistError(streamErr)
			_ = writeChunk(map[string]any{"type": "error", "errorText": streamErr.Error()})
			return
		}
		if requiresAction {
			// Persist the paused Assistant UI message as well as the audit/event
			// row. The browser can safely PUT this exact id after the stream and a
			// reload still has a first-class approval part to render.
			_ = a.persistAssistantUIAssistantAtPartsStatus(c, conversationID, outputParent, assistantMessageID, response.String(), citations, append(thinking.parts(), toolParts...), writeTiming(), "requires-action")
			_ = writeChunk(map[string]any{"type": "message-metadata", "messageMetadata": writeTiming()})
			_ = writeChunk(map[string]any{"type": "finish-step"})
			_ = writeChunk(map[string]any{"type": "finish", "finishReason": "tool-calls"})
			return
		}
	} else {
		var history []provider.Message
		var historyErr error
		if hasHistoryHead {
			var summary string
			var stored []storedChatMessage
			if summary, stored, historyErr = loadHistory(); historyErr == nil {
				history = buildConversationHistory(stored)
				if summary != "" {
					history = append([]provider.Message{{Role: "system", Content: historySummaryPrompt(summary)}}, history...)
				}
			}
		} else {
			history, historyErr = a.conversationHistory(c, conversationID)
		}
		if historyErr != nil {
			persistError(historyErr)
			_ = writeChunk(map[string]any{"type": "error", "errorText": historyErr.Error()})
			return
		}
		if assistantPrompt := savedAssistantInstructions(savedAssistant); assistantPrompt != "" {
			history = append([]provider.Message{{Role: "system", Content: assistantPrompt}}, history...)
		}
		if request.UseMemory && !selectedOnlyContext {
			memory, memoryErr := a.memoryPrompt(c, principal.UserID, organizationID)
			if memoryErr != nil {
				persistError(memoryErr)
				_ = writeChunk(map[string]any{"type": "error", "errorText": memoryErr.Error()})
				return
			}
			if strings.TrimSpace(memory) != "" {
				history = append([]provider.Message{{Role: "system", Content: memory}}, history...)
			}
		}
		if strings.TrimSpace(attachedNotes) != "" {
			history = append([]provider.Message{{Role: "system", Content: attachedNotes}}, history...)
		}
		if strings.TrimSpace(projectContext) != "" {
			history = append([]provider.Message{{Role: "system", Content: projectContext}}, history...)
		}
		if !provider.SupportsToolCalling(endpoint) {
			fallback := chatBuiltInFallbackInstructions()
			if bundestagTools {
				fallback += bundestagChatInstructions + ` Without native function calls use the same JSON action protocol with the bundestag_* action names and their parameters as action_input, e.g. {"action":"bundestag_upcoming_sittings","action_input":{"limit":3}}.`
			}
			if gitTools {
				fallback += gitChatInstructions(gitConnections) + gitMentionInstructions(latestUser) + gitReadOnlyInstructions + ` Without native function calls use the JSON action protocol with the git_* action names and their parameters as action_input, e.g. {"action":"git_search_issues","action_input":{"repository":"owner/name","query":"login"}}. Actions: git_list_repositories (query), git_search_issues (repository, query, kind issue|pull_request, state open|closed|merged|all), git_get_issue (repository, number, kind), git_list_commits (repository, ref, path, since, until), git_get_commit (repository, sha), git_read_path (repository, path, ref), git_search_code (repository, query).`
			}
			history = append([]provider.Message{{Role: "system", Content: fallback}}, history...)
		}
		// Every chat knows the user's date, with or without tools.
		history = append([]provider.Message{{Role: "system", Content: currentDatePrompt(time.Now(), a.userTimeZone(c, principal.UserID))}}, history...)
		if len(citations) > 0 {
			history = append([]provider.Message{{Role: "system", Content: citationPromptForMode(citations, request.DeepContext)}}, history...)
		}
		if canvas != nil {
			for i := len(history) - 1; i >= 0; i-- {
				if history[i].Role == "user" {
					contextDocument.attach(&history[i].Content, &history[i].ContentParts)
					break
				}
			}
			history = append([]provider.Message{{Role: "system", Content: document.instructions(kind, canvas.ref.Variant)}}, history...)
		}
		showReasoning()
		streamErr := a.streamAssistantUIWithoutTools(c, principal.UserID, organizationID, conversationID, runID, &outputParent, endpoint, history, latestUser, writeChunk, &response, textID, &toolParts)
		if streamErr != nil {
			streamErr = chatProviderError(streamErr)
			persistError(streamErr)
			_ = writeChunk(map[string]any{"type": "error", "errorText": streamErr.Error()})
			return
		}
	}

	if canvas != nil {
		err := canvas.finish(document, func(d canvasDocument) error {
			return a.storeCanvas(c, conversationID, principal.UserID, canvas.ref.ID, d)
		}, &response)
		if err != nil {
			persistError(err)
			_ = writeChunk(map[string]any{"type": "error", "errorText": err.Error()})
			return
		}
	}
	timingMetadata := writeTiming()
	if canvas != nil && canvas.editing {
		timingMetadata["canvasId"] = canvas.ref.ID
		timingMetadata["canvasVersion"] = canvas.version
	}
	_ = writeChunk(map[string]any{"type": "message-metadata", "messageMetadata": timingMetadata})
	_ = writeChunk(map[string]any{"type": "finish-step"})
	_ = writeChunk(map[string]any{"type": "finish", "finishReason": "stop"})
	toolParts = append(thinking.parts(), toolParts...)
	if response.Len() > 0 || len(toolParts) > 0 {
		_ = a.persistAssistantUIAssistantAtParts(c, conversationID, outputParent, assistantMessageID, response.String(), citations, toolParts, timingMetadata)
	}
	_ = start
}

func assistantUIEndpointForRequest(endpoint provider.Endpoint, requestedModel string, hasImages bool) (provider.Endpoint, error) {
	if model := strings.TrimSpace(requestedModel); model != "" {
		endpoint.ChatModel = model
	}
	if !hasImages {
		return endpoint, nil
	}
	if !provider.SupportsVision(endpoint) {
		return endpoint, fmt.Errorf("the selected endpoint does not support image messages")
	}
	if model := strings.TrimSpace(endpoint.VisionModel); model != "" {
		endpoint.ChatModel = model
	}
	return endpoint, nil
}

type assistantUserMessage struct {
	ID                  string
	Text                string
	ParentID            string
	Parts               []json.RawMessage
	Metadata            json.RawMessage
	AttachmentSourceIDs []uuid.UUID
	HasAttachments      bool
	SelectedOnlyContext bool
}

func parseAssistantUIMessages(raw []json.RawMessage) []assistantUIMessage {
	result := make([]assistantUIMessage, 0, len(raw))
	for _, item := range raw {
		var message assistantUIMessage
		if json.Unmarshal(item, &message) == nil {
			result = append(result, message)
		}
	}
	return result
}

func latestAssistantUserMessage(messages []assistantUIMessage) *assistantUserMessage {
	for index := len(messages) - 1; index >= 0; index-- {
		if messages[index].Role != "user" {
			continue
		}
		text := ""
		hasContent := false
		hasImage := false
		hasFile := false
		for _, rawPart := range messages[index].Parts {
			var part assistantUIPart
			if json.Unmarshal(rawPart, &part) != nil {
				continue
			}
			switch part.Type {
			case "text":
				if strings.TrimSpace(part.Text) != "" {
					text = strings.TrimSpace(part.Text)
					hasContent = true
				}
			case "image":
				if _, ok := assistantUIImageURL(part); ok {
					hasContent = true
					hasImage = true
				}
			case "file":
				hasFile = strings.TrimSpace(part.URL) != ""
				if hasFile {
					hasContent = true
				}
				if _, ok := assistantUIImageURL(part); ok {
					hasContent = true
					hasImage = true
				}
			}
		}
		attachmentSourceIDs := assistantUIAttachmentSourceIDs(messages[index])
		if len(attachmentSourceIDs) > 0 {
			hasContent = true
			hasFile = true
		}
		quote := assistantUIMessageQuote(messages[index])
		if !hasContent && quote == nil {
			continue
		}
		if text == "" {
			if hasImage && !hasFile {
				text = "Please inspect the attached image."
			} else if hasFile {
				text = "Please inspect the attached file."
			} else if hasContent {
				text = "Please inspect the attached image."
			} else {
				text = "Please respond to the quoted context."
			}
		}
		if quote != nil {
			text += "\n\nQuoted context:\n" + assistantUIQuoteBlock(quote.Text)
		}
		parentID := ""
		if index > 0 {
			parentID = messages[index-1].ID
		}
		return &assistantUserMessage{ID: messages[index].ID, Text: text, ParentID: parentID, Parts: messages[index].Parts, Metadata: messages[index].Metadata, AttachmentSourceIDs: attachmentSourceIDs, HasAttachments: hasFile || hasImage}
	}
	return nil
}

func assistantUIAttachmentSourceIDs(message assistantUIMessage) []uuid.UUID {
	seen := make(map[uuid.UUID]struct{})
	result := make([]uuid.UUID, 0)
	appendSource := func(raw string) {
		raw = strings.TrimSpace(raw)
		raw = strings.TrimPrefix(raw, "justai-source:")
		id, err := uuid.Parse(raw)
		if err != nil || id == uuid.Nil {
			return
		}
		if _, exists := seen[id]; exists {
			return
		}
		seen[id] = struct{}{}
		result = append(result, id)
	}
	for _, rawPart := range message.Parts {
		var part assistantUIPart
		if json.Unmarshal(rawPart, &part) != nil {
			continue
		}
		if part.Type == "file" && strings.HasPrefix(strings.TrimSpace(part.URL), "justai-source:") {
			appendSource(part.URL)
		}
		if part.Type != "data-justai-attachment" && part.Name != "justai-attachment" {
			continue
		}
		if part.Data == nil {
			continue
		}
		if rawID, ok := part.Data["sourceId"].(string); ok {
			appendSource(rawID)
		}
	}
	return result
}

func latestUserAttachmentSourceIDs(message *assistantUserMessage) []uuid.UUID {
	if message == nil {
		return nil
	}
	return message.AttachmentSourceIDs
}

func assistantUIMessageQuote(message assistantUIMessage) *assistantUIQuote {
	if len(message.Metadata) == 0 || !json.Valid(message.Metadata) {
		return nil
	}
	var envelope struct {
		Custom struct {
			Quote *assistantUIQuote `json:"quote"`
		} `json:"custom"`
	}
	if json.Unmarshal(message.Metadata, &envelope) != nil || envelope.Custom.Quote == nil || strings.TrimSpace(envelope.Custom.Quote.Text) == "" {
		return nil
	}
	envelope.Custom.Quote.Text = strings.TrimSpace(envelope.Custom.Quote.Text)
	return envelope.Custom.Quote
}

func assistantUIQuoteBlock(text string) string {
	lines := strings.Split(strings.TrimSpace(text), "\n")
	for index, line := range lines {
		lines[index] = "> " + line
	}
	return strings.Join(lines, "\n")
}

func assistantUIMessageHasImages(messages []assistantUIMessage) bool {
	for _, message := range messages {
		if message.Role != "user" {
			continue
		}
		for _, rawPart := range message.Parts {
			var part assistantUIPart
			if json.Unmarshal(rawPart, &part) == nil {
				if _, ok := assistantUIImageURL(part); ok {
					return true
				}
			}
		}
	}
	return false
}

func assistantUIMessageHasProviderImages(messages []assistantUIMessage) bool {
	for _, message := range messages {
		if message.Role != "user" {
			continue
		}
		if len(assistantUIProviderImageParts(message.Parts)) > 0 {
			return true
		}
	}
	return false
}

func assistantUIProviderImageParts(rawParts []json.RawMessage) []provider.MessageContentPart {
	result := make([]provider.MessageContentPart, 0)
	for _, rawPart := range rawParts {
		var part assistantUIPart
		if json.Unmarshal(rawPart, &part) != nil {
			continue
		}
		imageURL, ok := assistantUIImageURL(part)
		if !ok {
			continue
		}
		normalized, normalizedOK := assistantUIProviderSafeImageURL(imageURL)
		if !normalizedOK {
			// Older conversations may contain a browser-supported format that the
			// configured provider cannot decode. Do not let one stale attachment
			// prevent a later text turn; the active user image is validated before
			// the request starts.
			continue
		}
		result = append(result, provider.MessageContentPart{
			Type:     "image_url",
			ImageURL: &provider.MessageImageURL{URL: normalized, Detail: "auto"},
		})
	}
	return result
}

func validateAssistantUIImageParts(messages []assistantUIMessage) error {
	for _, message := range messages {
		if message.Role != "user" {
			continue
		}
		for _, rawPart := range message.Parts {
			var part assistantUIPart
			if json.Unmarshal(rawPart, &part) != nil {
				continue
			}
			imageURL, ok := assistantUIImageURL(part)
			if !ok {
				continue
			}
			if _, ok := assistantUIProviderSafeImageURL(imageURL); !ok {
				return fmt.Errorf("image message data could not be decoded; please reattach the image")
			}
		}
	}
	return nil
}

func assistantUIImageDataURL(value string) (string, string, bool) {
	header, encoded, ok := strings.Cut(strings.TrimSpace(value), ",")
	if !ok {
		return "", "", false
	}
	parameters := strings.Split(header, ";")
	if len(parameters) < 2 {
		return "", "", false
	}
	scheme := strings.TrimSpace(parameters[0])
	if len(scheme) < len("data:") || !strings.EqualFold(scheme[:len("data:")], "data:") {
		return "", "", false
	}
	mimeType := strings.TrimSpace(scheme[len("data:"):])
	if !strings.HasPrefix(strings.ToLower(mimeType), "image/") {
		return "", "", false
	}
	hasBase64 := false
	for _, parameter := range parameters[1:] {
		if strings.EqualFold(strings.TrimSpace(parameter), "base64") {
			hasBase64 = true
			break
		}
	}
	if !hasBase64 {
		return "", "", false
	}
	return strings.ToLower(mimeType), strings.TrimSpace(encoded), true
}

func assistantUICanonicalImageURL(value string) (string, bool) {
	mimeType, encoded, ok := assistantUIImageDataURL(value)
	if !ok {
		return "", false
	}
	decoded, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return "", false
	}
	return "data:" + mimeType + ";base64," + base64.StdEncoding.EncodeToString(decoded), true
}

func assistantUIProviderSafeImageURL(value string) (string, bool) {
	const maxImageBytes = 12 * 1024 * 1024

	normalized, ok := assistantUICanonicalImageURL(value)
	if !ok {
		return "", false
	}
	_, encoded, ok := assistantUIImageDataURL(normalized)
	if !ok {
		return "", false
	}
	decoded, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil || len(decoded) > maxImageBytes {
		return "", false
	}
	if _, _, err := image.DecodeConfig(bytes.NewReader(decoded)); err != nil {
		return "", false
	}
	return normalized, true
}

func assistantUIImageURL(part assistantUIPart) (string, bool) {
	imageURL := strings.TrimSpace(part.Image)
	if part.Type == "file" {
		imageURL = strings.TrimSpace(part.URL)
	}
	if imageURL == "" || !strings.HasPrefix(strings.ToLower(imageURL), "data:image/") {
		return "", false
	}
	mimeType := strings.ToLower(strings.TrimSpace(firstAssistantUIString(part.MimeType, part.MediaType)))
	if part.Type == "file" && mimeType != "" && !strings.HasPrefix(mimeType, "image/") {
		return "", false
	}
	return imageURL, true
}

func findAssistantUIApproval(messages []assistantUIMessage) *assistantUIApprovalResponse {
	if len(messages) == 0 {
		return nil
	}
	// Approval responses are appended to the assistant tool-call message. Only
	// inspect the current tail; scanning the entire history would replay an old
	// approval every time a later user turn is sent.
	for _, rawPart := range messages[len(messages)-1].Parts {
		var part assistantUIPart
		if json.Unmarshal(rawPart, &part) != nil {
			continue
		}
		if part.Type == "tool-approval-response" {
			approved := false
			if part.Approved != nil {
				approved = *part.Approved
			}
			if part.Approval != nil && part.Approval.Approved != nil {
				approved = *part.Approval.Approved
			}
			approvalID := part.ApprovalID
			if part.Approval != nil {
				approvalID = firstAssistantUIString(approvalID, part.Approval.ID)
			}
			return &assistantUIApprovalResponse{MessageID: messages[len(messages)-1].ID, ApprovalID: approvalID, CallID: part.ToolCallID, ToolName: part.ToolName, Arguments: part.Input, Approved: approved, Reason: firstAssistantUIString(part.Reason, part.ErrorText)}
		}
		if part.Approval == nil || part.Approval.ID == "" || part.Approval.Approved == nil || part.State != "approval-responded" {
			continue
		}
		return &assistantUIApprovalResponse{MessageID: messages[len(messages)-1].ID, ApprovalID: part.Approval.ID, CallID: part.ToolCallID, ToolName: part.ToolName, Arguments: part.Input, Approved: *part.Approval.Approved, Reason: part.Approval.Reason}
	}
	return nil
}

func (a *App) persistAssistantUIUser(ctx context.Context, conversationID uuid.UUID, message assistantUserMessage) error {
	if message.ID != "" {
		var exists bool
		if err := a.DB.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM messages WHERE conversation_id = $1 AND ui_message->>'id' = $2)`, conversationID, message.ID).Scan(&exists); err != nil {
			return err
		}
		if exists {
			// The client may have saved this message through the history
			// upsert first; the conversation still needs its title.
			a.titleConversationFromUserText(ctx, conversationID, message.Text)
			return nil
		}
	}
	parentID, err := a.assistantUIParentID(ctx, conversationID, message.ParentID)
	if err != nil {
		return err
	}
	if parentID == nil {
		head, headErr := a.conversationHead(ctx, conversationID)
		if headErr != nil {
			return headErr
		}
		parentID = head
	}
	uiMessage := map[string]any{
		"id":    message.ID,
		"role":  "user",
		"parts": message.Parts,
	}
	if len(message.Metadata) > 0 && json.Valid(message.Metadata) {
		uiMessage["metadata"] = json.RawMessage(message.Metadata)
	}
	encodedUIMessage, err := json.Marshal(uiMessage)
	if err != nil {
		return err
	}
	_, err = a.DB.ExecContext(ctx, `
		INSERT INTO messages (conversation_id, role, content, format, ui_message, parent_id, run_status, updated_at)
		VALUES ($1, 'user', $2::text, 'ai-sdk-ui', $4::jsonb, $3::uuid, 'complete', now())
	`, conversationID, message.Text, parentID, encodedUIMessage)
	if err != nil {
		return err
	}
	a.titleConversationFromUserText(ctx, conversationID, message.Text)
	return nil
}

// titleConversationFromUserText replaces the placeholder title with the first
// user message. It never overwrites a title that was set or renamed already.
func (a *App) titleConversationFromUserText(ctx context.Context, conversationID uuid.UUID, text string) {
	title := conversationTitle(text)
	if title == defaultConversationTitle {
		return
	}
	_, _ = a.DB.ExecContext(ctx, `UPDATE conversations SET title = $3, updated_at = now() WHERE id = $1 AND title = $2`, conversationID, defaultConversationTitle, title)
}

// persistAssistantUITextMessage keeps the voice runtime and any remaining
// internal provider callers on the same UI-message representation as the HTTP
// Assistant UI stream. The legacy role/content columns remain populated for
// provider history and backwards-compatible reads.
func (a *App) persistAssistantUITextMessage(ctx context.Context, conversationID uuid.UUID, role, content string, citations []models.Citation) (uuid.UUID, error) {
	messageID := uuid.New()
	parentID, err := a.conversationHead(ctx, conversationID)
	if err != nil {
		return uuid.Nil, err
	}
	parts := []map[string]any{{"type": "text", "text": content}}
	for _, citation := range deduplicateAssistantUICitations(citations) {
		parts = append(parts, a.assistantUICitationPart(ctx, citation))
	}
	payload, err := json.Marshal(map[string]any{"id": messageID.String(), "role": role, "parts": parts})
	if err != nil {
		return uuid.Nil, err
	}
	_, err = a.DB.ExecContext(ctx, `
		INSERT INTO messages (id, conversation_id, role, content, citations, format, ui_message, parent_id, run_status, updated_at)
		VALUES ($1, $2, $3, $4, $5, 'ai-sdk-ui', $6, $7::uuid, 'complete', now())
	`, messageID, conversationID, role, content, jsonRaw(citations), payload, parentID)
	return messageID, err
}

func assistantUIToolMessage(messageID uuid.UUID, event chatToolEvent) map[string]any {
	return map[string]any{
		"id":       messageID.String(),
		"role":     "assistant",
		"parts":    []any{assistantUIDynamicToolPart(event)},
		"metadata": map[string]any{"runStatus": assistantUIRunStatusForTool(event)},
	}
}

func assistantUIDynamicToolPart(event chatToolEvent) map[string]any {
	state := "output-available"
	part := map[string]any{
		"type":       "dynamic-tool",
		"toolName":   assistantUIToolName(event),
		"toolCallId": event.CallID,
		"input":      event.Arguments,
		"state":      state,
		"dynamic":    true,
	}
	if providerMetadata := assistantUIToolProviderMetadata(event); providerMetadata != nil {
		part["callProviderMetadata"] = providerMetadata
	}
	if app := assistantUIMCPAppMetadata(event); app != nil {
		part["mcp"] = map[string]any{"app": app}
	}
	switch event.Status {
	case "awaiting_approval":
		part["state"] = "approval-requested"
		part["approval"] = map[string]any{"id": event.ApprovalID}
	case "declined":
		part["state"] = "output-denied"
		part["errorText"] = event.Error
		part["approval"] = map[string]any{"id": event.ApprovalID, "approved": false, "reason": event.Error}
	case "failed":
		part["state"] = "output-error"
		part["errorText"] = event.Error
	case "running":
		part["state"] = "input-available"
		if event.ApprovalID != "" {
			part["approval"] = map[string]any{"id": event.ApprovalID, "approved": true}
		}
	default:
		result := redactInlineImageData(firstNonEmptyChatToolString(event.Result, event.ResultPreview))
		part["output"] = assistantUIJSONValue(result)
		if event.ApprovalID != "" {
			part["approval"] = map[string]any{"id": event.ApprovalID, "approved": true}
		}
	}
	return part
}

func assistantUIToolName(event chatToolEvent) string {
	return firstNonEmptyChatToolString(event.ProviderToolName, event.ToolName)
}

// assistantUIToolProviderMetadata carries display-only MCP identity alongside
// the provider-safe tool name. The safe name remains the canonical toolName
// used for model calls and approval matching; the frontend uses this metadata
// to render the saved server and raw MCP tool names in chat history.
func assistantUIToolProviderMetadata(event chatToolEvent) map[string]any {
	if event.ServerID == uuid.Nil {
		return nil
	}
	details := map[string]any{"serverId": event.ServerID.String()}
	if strings.TrimSpace(event.ServerName) != "" {
		details["serverName"] = event.ServerName
	}
	if strings.TrimSpace(event.ToolName) != "" {
		details["toolName"] = event.ToolName
	}
	if strings.TrimSpace(event.IconURL) != "" {
		details["iconUrl"] = event.IconURL
	}
	return map[string]any{"justai": details}
}

func assistantUIApprovalToolNameMatchesEvent(approvalToolName string, event chatToolEvent) bool {
	return approvalToolName != "" && (approvalToolName == event.ToolName || (event.ProviderToolName != "" && approvalToolName == event.ProviderToolName))
}

func assistantUIMCPAppMetadata(event chatToolEvent) map[string]any {
	resourceURI := strings.TrimSpace(event.MCPAppResourceURI)
	if resourceURI == "" || !strings.HasPrefix(resourceURI, "ui://") {
		return nil
	}
	mimeType := strings.TrimSpace(event.MCPAppMIMEType)
	if mimeType == "" {
		mimeType = "text/html;profile=mcp-app"
	}
	metadata := map[string]any{
		"resourceUri": resourceURI,
		"mimeType":    mimeType,
	}
	if event.ServerID != uuid.Nil {
		metadata["serverId"] = event.ServerID.String()
	}
	return metadata
}

func assistantUIJSONValue(value string) any {
	if json.Valid([]byte(value)) {
		return json.RawMessage(value)
	}
	return value
}

// assistantUIResumedToolChunks makes an approval continuation self-contained.
// The AI SDK processes every HTTP response as a UI-message stream and rejects a
// tool output when that stream's current state does not contain the matching
// invocation. Re-emitting the input is idempotent when the browser retained the
// pending part and repairs the state after a reload, reconnect, or race.
func assistantUIResumedToolChunks(event chatToolEvent) []map[string]any {
	input := map[string]any{
		"type":             "tool-input-available",
		"toolCallId":       event.CallID,
		"toolName":         assistantUIToolName(event),
		"input":            event.Arguments,
		"dynamic":          true,
		"providerExecuted": true,
	}
	if providerMetadata := assistantUIToolProviderMetadata(event); providerMetadata != nil {
		input["providerMetadata"] = providerMetadata
	}
	chunks := []map[string]any{input}
	switch event.Status {
	case "completed":
		chunks = append(chunks, map[string]any{"type": "tool-output-available", "toolCallId": event.CallID, "output": assistantUIJSONValue(event.Result), "dynamic": true, "providerExecuted": true})
	case "declined":
		chunks = append(chunks, map[string]any{"type": "tool-output-denied", "toolCallId": event.CallID})
	case "failed":
		chunks = append(chunks, map[string]any{"type": "tool-output-error", "toolCallId": event.CallID, "errorText": event.Error, "dynamic": true, "providerExecuted": true})
	}
	return chunks
}

func assistantUIApprovalToolParts(messages []assistantUIMessage) []map[string]any {
	if len(messages) == 0 {
		return nil
	}
	parts := make([]map[string]any, 0)
	for _, rawPart := range messages[len(messages)-1].Parts {
		var part map[string]any
		if json.Unmarshal(rawPart, &part) != nil {
			continue
		}
		partType, _ := part["type"].(string)
		// The answer continues in the same message, so its thinking stays too.
		if partType == "dynamic-tool" || strings.HasPrefix(partType, "tool-") || leadsAssistantText(part) {
			parts = append(parts, part)
		}
	}
	return parts
}

func assistantUIAttachToolProviderMetadata(message map[string]any, event chatToolEvent) {
	providerMetadata := assistantUIToolProviderMetadata(event)
	if providerMetadata == nil {
		return
	}
	parts, _ := message["parts"].([]any)
	for _, rawPart := range parts {
		part, _ := rawPart.(map[string]any)
		partType, _ := part["type"].(string)
		callID, _ := part["toolCallId"].(string)
		if (partType != "dynamic-tool" && !strings.HasPrefix(partType, "tool-")) || callID != event.CallID {
			continue
		}
		if _, exists := part["callProviderMetadata"]; !exists {
			part["callProviderMetadata"] = providerMetadata
		}
	}
}

func assistantUIMessageContainsApproval(raw []byte, approvalID, callID string) bool {
	var message struct {
		Parts []struct {
			Type     string `json:"type"`
			ToolCall string `json:"toolCallId"`
			State    string `json:"state"`
			Approval *struct {
				ID string `json:"id"`
			} `json:"approval"`
		} `json:"parts"`
	}
	if json.Unmarshal(raw, &message) != nil {
		return false
	}
	for _, part := range message.Parts {
		if part.Type != "dynamic-tool" && !strings.HasPrefix(part.Type, "tool-") {
			continue
		}
		if (callID == "" || part.ToolCall == callID) && part.State == "approval-requested" && part.Approval != nil && part.Approval.ID == approvalID {
			return true
		}
	}
	return false
}

func replaceAssistantUIToolPart(parts []map[string]any, event chatToolEvent) []map[string]any {
	for index, part := range parts {
		callID, isTool := part["toolCallId"].(string)
		if isTool && callID == event.CallID {
			parts[index] = assistantUIDynamicToolPart(event)
			return parts
		}
	}
	return append(parts, assistantUIDynamicToolPart(event))
}

func (a *App) persistAssistantUIAssistantAt(ctx context.Context, conversationID uuid.UUID, parentID any, messageID, content string, citations []models.Citation, metadata map[string]any) error {
	return a.persistAssistantUIAssistantAtParts(ctx, conversationID, parentID, messageID, content, citations, nil, metadata)
}

func (a *App) persistAssistantUIAssistantAtStatus(ctx context.Context, conversationID uuid.UUID, parentID any, messageID, content string, citations []models.Citation, metadata map[string]any, runStatus string) error {
	return a.persistAssistantUIAssistantAtPartsStatus(ctx, conversationID, parentID, messageID, content, citations, nil, metadata, runStatus)
}

func (a *App) persistAssistantUIAssistantAtParts(ctx context.Context, conversationID uuid.UUID, parentID any, messageID, content string, citations []models.Citation, toolParts []map[string]any, metadata map[string]any) error {
	return a.persistAssistantUIAssistantAtPartsStatus(ctx, conversationID, parentID, messageID, content, citations, toolParts, metadata, "complete")
}

func assistantUIErrorPart(message string) map[string]any {
	return map[string]any{
		"type": "data-justai-error",
		"data": map[string]any{"message": message},
	}
}

func (a *App) persistAssistantUIAssistantAtPartsStatus(ctx context.Context, conversationID uuid.UUID, parentID any, messageID, content string, citations []models.Citation, toolParts []map[string]any, metadata map[string]any, runStatus string) error {
	displayCitations := deduplicateAssistantUICitations(citations)
	parts := make([]any, 0, 1+len(toolParts)+len(displayCitations))
	for _, part := range toolParts {
		if leadsAssistantText(part) {
			parts = append(parts, part)
		}
	}
	if strings.TrimSpace(content) != "" {
		parts = append(parts, map[string]any{"type": "text", "text": content})
	}
	for _, part := range toolParts {
		if !leadsAssistantText(part) {
			parts = append(parts, part)
		}
	}
	for _, citation := range displayCitations {
		parts = append(parts, a.assistantUICitationPart(ctx, citation))
	}
	payload := map[string]any{"id": messageID, "role": "assistant", "parts": parts}
	messageMetadata := map[string]any{"runStatus": runStatus}
	for key, value := range metadata {
		messageMetadata[key] = value
	}
	if len(messageMetadata) > 0 {
		payload["metadata"] = messageMetadata
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	_, err = a.DB.ExecContext(ctx, `
		INSERT INTO messages (id, conversation_id, role, content, citations, format, ui_message, parent_id, run_status, updated_at)
		VALUES ($1, $2, 'assistant', $3, $4, 'ai-sdk-ui', $5, $6::uuid, $7, now())
		ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, citations = EXCLUDED.citations, format = EXCLUDED.format, ui_message = EXCLUDED.ui_message, parent_id = EXCLUDED.parent_id, run_status = EXCLUDED.run_status, updated_at = now()
		WHERE messages.conversation_id = EXCLUDED.conversation_id
	`, messageID, conversationID, content, jsonRaw(citations), raw, parentID, firstAssistantUIString(runStatus, "complete"))
	return err
}

func (a *App) conversationHead(ctx context.Context, conversationID uuid.UUID) (any, error) {
	var id uuid.UUID
	err := a.DB.QueryRowContext(ctx, `SELECT id FROM messages WHERE conversation_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`, conversationID).Scan(&id)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	return id, err
}

func (a *App) assistantUICitationPart(ctx context.Context, citation models.Citation) map[string]any {
	metadata := map[string]any{
		"justai": map[string]any{
			"kind":          citation.Kind,
			"contextOrigin": citation.ContextOrigin,
			"locator":       citation.Locator,
			"snippet":       citation.Snippet,
			"chunkIndex":    citation.ChunkIndex,
		},
	}
	if citation.Kind == "knowledge" {
		var sourceURL sql.NullString
		if err := a.DB.QueryRowContext(ctx, `SELECT source_url FROM knowledge_sources WHERE id = $1`, citation.ResourceID).Scan(&sourceURL); err == nil && sourceURL.Valid && strings.TrimSpace(sourceURL.String) != "" {
			return map[string]any{
				"type":             "source-url",
				"sourceId":         citation.ResourceID.String(),
				"url":              sourceURL.String,
				"title":            citation.Title,
				"providerMetadata": metadata,
			}
		}
	}
	mediaType := "text/plain"
	if citation.Kind == "knowledge" {
		mediaType = "text/markdown"
	}
	return map[string]any{
		"type":             "source-document",
		"sourceId":         citation.ResourceID.String(),
		"mediaType":        mediaType,
		"title":            citation.Title,
		"providerMetadata": metadata,
	}
}

func (a *App) resumeAssistantUIApproval(ctx context.Context, userID, organizationID, conversationID uuid.UUID, approval assistantUIApprovalResponse) (*chatToolEvent, uuid.UUID, error) {
	if approval.ApprovalID == "" {
		return nil, uuid.Nil, fmt.Errorf("approval id is required")
	}
	if approval.MessageID == "" {
		return nil, uuid.Nil, fmt.Errorf("approval message id is required")
	}
	var approvalMessage []byte
	if err := a.DB.QueryRowContext(ctx, `
		SELECT ui_message
		FROM messages
		WHERE conversation_id = $1 AND role = 'assistant' AND ui_message->>'id' = $2
		LIMIT 1
	`, conversationID, approval.MessageID).Scan(&approvalMessage); err != nil {
		if err == sql.ErrNoRows {
			return nil, uuid.Nil, fmt.Errorf("approval message is not part of this conversation")
		}
		return nil, uuid.Nil, err
	}
	if !assistantUIMessageContainsApproval(approvalMessage, approval.ApprovalID, approval.CallID) {
		return nil, uuid.Nil, fmt.Errorf("approval message does not match the pending tool")
	}
	rows, err := a.DB.QueryContext(ctx, `SELECT id, content FROM messages WHERE conversation_id = $1 AND role = 'tool' ORDER BY created_at DESC LIMIT 100`, conversationID)
	if err != nil {
		return nil, uuid.Nil, err
	}
	defer rows.Close()
	var messageID uuid.UUID
	var event chatToolEvent
	found := false
	for rows.Next() {
		var id uuid.UUID
		var content string
		if err := rows.Scan(&id, &content); err != nil {
			return nil, uuid.Nil, err
		}
		var candidate chatToolEvent
		if json.Unmarshal([]byte(content), &candidate) == nil && candidate.ApprovalID == approval.ApprovalID {
			messageID, event, found = id, candidate, true
			break
		}
	}
	if err := rows.Err(); err != nil {
		return nil, uuid.Nil, err
	}
	if !found {
		return nil, uuid.Nil, fmt.Errorf("approval is no longer pending")
	}
	// The standard UI-message approval response only carries approvalId,
	// approved, and an optional reason. Resolve omitted call/tool/argument
	// fields from the server-side pending event instead of requiring the
	// browser to echo metadata that it does not own.
	if approval.CallID == "" {
		approval.CallID = event.CallID
	}
	if approval.ToolName == "" {
		approval.ToolName = assistantUIToolName(event)
	}
	if approval.Arguments == nil {
		approval.Arguments = event.Arguments
	}
	if approval.CallID == "" || approval.CallID != event.CallID {
		return nil, uuid.Nil, fmt.Errorf("approval call does not match the pending tool")
	}
	var bindings map[string]voiceToolBinding
	var providerToolName string
	var pendingBinding voiceToolBinding
	var pendingBindingFound bool
	if !assistantUIApprovalToolNameMatchesEvent(approval.ToolName, event) && event.ServerID != uuid.Nil {
		bindings = a.discoverConversationTools(ctx, userID, organizationID, conversationID).Bindings
		providerToolName, pendingBinding, pendingBindingFound = findMCPBindingWithProviderName(bindings, event.ServerID, event.ToolName)
	}
	if !assistantUIApprovalToolNameMatchesEvent(approval.ToolName, event) && (!pendingBindingFound || approval.ToolName != providerToolName) {
		return nil, uuid.Nil, fmt.Errorf("approval tool does not match the pending tool")
	}
	if !assistantUIApprovalArgumentsMatch(event.Arguments, approval.Arguments) {
		return nil, uuid.Nil, fmt.Errorf("approval arguments do not match the pending tool")
	}
	// A retry may arrive after the MCP side effect was persisted but before the
	// resumed model stream completed. Reuse that durable result instead of
	// executing the tool again or trapping the UI in a non-retryable state.
	if assistantUIApprovalEventIsTerminal(event.Status) {
		return &event, messageID, nil
	}
	if event.Status != "awaiting_approval" {
		return nil, uuid.Nil, fmt.Errorf("approval is already being processed")
	}
	if event.Kind == "builtin_tool" && isGitWriteTool(event.ToolName) {
		return a.resumeGitWriteApproval(ctx, userID, organizationID, conversationID, messageID, event, approval.Approved, approval.Reason)
	}
	if event.Kind == "builtin_tool" && isMattermostSendTool(event.ToolName) {
		return a.resumeMattermostApproval(ctx, userID, organizationID, conversationID, messageID, event, approval.Approved, approval.Reason)
	}
	if event.Kind == "builtin_tool" && isTopicCorrectionTool(event.ToolName) {
		return a.resumeTopicCorrectionApproval(ctx, userID, organizationID, conversationID, messageID, event, approval.Approved, approval.Reason)
	}
	if event.ServerID == uuid.Nil {
		return nil, uuid.Nil, fmt.Errorf("pending tool server is invalid")
	}
	attached, err := a.conversationHasMCPServer(ctx, userID, organizationID, conversationID, event.ServerID)
	if event.Automatic {
		attached, err = a.automaticMCPServerAvailable(ctx, userID, organizationID, event.ServerID)
	}
	if err != nil {
		return nil, uuid.Nil, err
	}
	if !attached {
		return nil, uuid.Nil, fmt.Errorf("MCP server is no longer available to this conversation")
	}
	if !approval.Approved {
		event.Status = "declined"
		event.Error = firstAssistantUIString(approval.Reason, "declined by user")
		a.updateChatToolEvent(ctx, conversationID, messageID, event)
		a.auditVoiceTool(ctx, userID, organizationID, "chat.mcp.approval", event.ServerID, map[string]any{"conversationId": conversationID, "serverId": event.ServerID, "tool": event.ToolName, "approved": false, "reason": event.Error})
		return &event, messageID, nil
	}
	if bindings == nil {
		bindings = a.discoverConversationTools(ctx, userID, organizationID, conversationID).Bindings
	}
	// Discovery uses provider-safe names as map keys (for example,
	// mcp_<server>_<tool>), while chat events intentionally persist the raw
	// MCP tool name so the history remains readable and stable. Resolve the
	// pending tool by both its attached server and raw MCP name rather than
	// treating the raw name as a provider name.
	if !pendingBindingFound {
		if event.Automatic {
			providerToolName, pendingBinding, pendingBindingFound = a.discoverAutomaticMCPTool(ctx, userID, organizationID, event.ServerID, event.ToolName)
		} else {
			providerToolName, pendingBinding, pendingBindingFound = findMCPBindingWithProviderName(bindings, event.ServerID, event.ToolName)
		}
	}
	binding, ok := pendingBinding, pendingBindingFound
	if !ok {
		return nil, uuid.Nil, fmt.Errorf("the requested MCP tool is no longer available")
	}
	if binding.ServerID != event.ServerID || binding.ToolName != event.ToolName || !binding.RequiresApproval {
		return nil, uuid.Nil, fmt.Errorf("the MCP tool approval policy has changed")
	}
	result, callErr := a.executeChatMCPTool(ctx, userID, organizationID, conversationID, binding, event.Arguments)
	if callErr != nil {
		event.Status = "failed"
		event.Error = callErr.Error()
		a.updateChatToolEvent(ctx, conversationID, messageID, event)
		return &event, messageID, nil
	}
	event.Status = "completed"
	event.Result = string(result)
	event.ResultPreview = toolResultPreview(result)
	event.Error = ""
	a.updateChatToolEvent(ctx, conversationID, messageID, event)
	a.auditVoiceTool(ctx, userID, organizationID, "chat.mcp.approval", event.ServerID, map[string]any{"conversationId": conversationID, "serverId": event.ServerID, "tool": event.ToolName, "approved": true})
	return &event, messageID, nil
}

func assistantUIApprovalEventIsTerminal(status string) bool {
	switch status {
	case "completed", "failed", "declined":
		return true
	default:
		return false
	}
}

func assistantUIApprovalArgumentsMatch(expected, actual map[string]any) bool {
	// A tool with no arguments may be represented as either a nil map (for
	// legacy events persisted with omitempty) or an empty JSON object (the
	// shape sent back by the UI runtime). Those representations are equivalent
	// for an MCP tool call.
	if len(expected) == 0 && len(actual) == 0 {
		return true
	}
	expectedJSON, err := json.Marshal(expected)
	if err != nil {
		return false
	}
	actualJSON, err := json.Marshal(actual)
	if err != nil {
		return false
	}
	return bytes.Equal(expectedJSON, actualJSON)
}

func (a *App) streamAssistantUIWithTools(ctx context.Context, userID, organizationID, conversationID, runID uuid.UUID, parentID *any, endpoint provider.Endpoint, history []provider.ToolMessage, definitions []provider.ToolDefinition, bindings map[string]voiceToolBinding, latestUser *assistantUserMessage, writeChunk func(any) error, response *strings.Builder, messageID, textID string, toolParts *[]map[string]any, roundOffset int) (bool, error) {
	toolMessages := append([]provider.ToolMessage(nil), history...)
	textStarted := false
	freshDiscoveryAttempted := false
	toolLoopGuard := newChatToolLoopGuard(toolMessages)
	writeStopMessage := func(message string) error {
		if err := writeChunk(map[string]any{"type": "text-start", "id": textID}); err != nil {
			return err
		}
		response.WriteString(message)
		if err := writeChunk(map[string]any{"type": "text-delta", "id": textID, "delta": message}); err != nil {
			return err
		}
		return writeChunk(map[string]any{"type": "text-end", "id": textID})
	}
	if roundOffset >= maxChatToolRounds {
		message := fmt.Sprintf("\n\nI stopped after %d MCP tool rounds to keep this turn bounded.", maxChatToolRounds)
		return false, writeStopMessage(message)
	}
	if reason := toolLoopGuard.stopReason(); reason != chatToolLoopContinue {
		return false, writeStopMessage(chatToolLoopStopMessage(reason))
	}
	for round := roundOffset + 1; round <= maxChatToolRounds; round++ {
		if round > 1 {
			if err := writeChunk(map[string]any{"type": "start-step"}); err != nil {
				return false, err
			}
		}
		var roundResponse strings.Builder
		calls := []provider.ToolCall{}
		err := provider.StreamChatWithTools(ctx, endpoint, provider.ToolChatOptions{
			Messages: toolMessages,
			Tools:    definitions,
			Model:    endpoint.ChatModel,
			CacheKey: "conversation:" + conversationID.String(),
			OnUsage: func(usage provider.Usage) {
				_ = a.recordChatRunUsage(context.Background(), runID, usage)
			},
		}, func(event provider.ToolChatEvent) error {
			if event.Delta == "" {
				calls = append(calls, event.ToolCalls...)
				return nil
			}
			if !textStarted {
				textStarted = true
				if err := writeChunk(map[string]any{"type": "text-start", "id": textID}); err != nil {
					return err
				}
			}
			roundResponse.WriteString(event.Delta)
			response.WriteString(event.Delta)
			return writeChunk(map[string]any{"type": "text-delta", "id": textID, "delta": event.Delta})
		})
		if err != nil {
			// Some OpenAI-compatible gateways execute the tool correctly but emit
			// an empty completion for the mandatory follow-up request. The result
			// card is already visible in the conversation, so do not add a generic
			// assistant sentence that refers to an obsolete tool-output location.
			// An empty first response remains a real provider error.
			if assistantUIEmptyToolFollowup(round, roundOffset, err) {
				return false, nil
			}
			return false, err
		}
		if len(calls) == 0 {
			if textStarted {
				if err := writeChunk(map[string]any{"type": "text-end", "id": textID}); err != nil {
					return false, err
				}
				textStarted = false
			}
			return false, nil
		}
		if textStarted {
			if err := writeChunk(map[string]any{"type": "text-end", "id": textID}); err != nil {
				return false, err
			}
			textStarted = false
		}
		toolMessages = append(toolMessages, provider.ToolMessage{Role: "assistant", Content: roundResponse.String(), ToolCalls: calls})
		outcomes := make([]chatToolLoopOutcome, 0, len(calls))
		for _, call := range calls {
			arguments := map[string]any{}
			if strings.TrimSpace(call.Arguments) != "" {
				if err := json.Unmarshal([]byte(call.Arguments), &arguments); err != nil {
					errorText := "The tool arguments were invalid JSON."
					outcomes = append(outcomes, chatToolLoopOutcome{call: call, arguments: arguments, result: errorText, failed: true})
					event := chatToolEvent{Kind: chatToolEventKindForName(call.Name), Status: "failed", Round: round, ToolName: call.Name, ProviderToolName: call.Name, CallID: call.ID, Error: errorText}
					messageRowID := a.persistChatToolEventAt(ctx, conversationID, dereferenceAssistantUIParent(parentID), event)
					if messageRowID != uuid.Nil {
						*parentID = messageRowID
					}
					*toolParts = replaceAssistantUIToolPart(*toolParts, event)
					_ = writeChunk(map[string]any{"type": "tool-input-error", "toolCallId": call.ID, "toolName": call.Name, "input": map[string]any{}, "errorText": errorText, "dynamic": true, "toolMetadata": map[string]any{"messageId": messageRowID.String()}})
					toolMessages = append(toolMessages, provider.ToolMessage{Role: "tool", ToolCallID: call.ID, Content: errorText})
					continue
				}
			}
			binding, exists := findVoiceToolBinding(bindings, call.Name)
			restricted := latestUser != nil && latestUser.SelectedOnlyContext
			if restricted && (!exists || !binding.Builtin || !selectedContextToolAllowed(binding.ToolName)) {
				exists = false
			}
			if !exists && !restricted && !freshDiscoveryAttempted {
				freshDiscoveryAttempted = true
				fresh := a.discoverConversationToolsFresh(ctx, userID, organizationID, conversationID)
				definitions = mergeVoiceToolDiscovery(definitions, bindings, fresh)
				binding, exists = findVoiceToolBinding(bindings, call.Name)
			}
			if !exists && !restricted {
				if historyHead, ok := assistantUIParentUUID(*parentID); ok {
					historical := a.discoverHistoricalAutomaticMCPTool(ctx, userID, organizationID, conversationID, historyHead, call.Name)
					definitions = mergeVoiceToolDiscovery(definitions, bindings, historical)
					binding, exists = findVoiceToolBinding(bindings, call.Name)
				}
			}
			if !exists {
				errorText := "The requested tool is not available."
				outcomes = append(outcomes, chatToolLoopOutcome{call: call, arguments: arguments, result: errorText, failed: true})
				event := chatToolEvent{Kind: chatToolEventKindForName(call.Name), Status: "failed", Round: round, ToolName: call.Name, ProviderToolName: call.Name, CallID: call.ID, Arguments: arguments, Error: errorText}
				messageRowID := a.persistChatToolEventAt(ctx, conversationID, dereferenceAssistantUIParent(parentID), event)
				if messageRowID != uuid.Nil {
					*parentID = messageRowID
				}
				*toolParts = replaceAssistantUIToolPart(*toolParts, event)
				_ = writeChunk(map[string]any{"type": "tool-input-error", "toolCallId": call.ID, "toolName": call.Name, "input": arguments, "errorText": errorText, "dynamic": true, "toolMetadata": map[string]any{"messageId": messageRowID.String()}})
				toolMessages = append(toolMessages, provider.ToolMessage{Role: "tool", ToolCallID: call.ID, Content: errorText})
				continue
			}
			eventKind := "mcp_tool"
			if binding.Builtin {
				eventKind = "builtin_tool"
			}
			event := chatToolEvent{Kind: eventKind, Status: "running", Round: round, ServerID: binding.ServerID, ServerName: binding.ServerName, IconURL: binding.IconURL, ToolName: binding.ToolName, ProviderToolName: call.Name, MCPAppResourceURI: binding.MCPAppResourceURI, MCPAppMIMEType: binding.MCPAppMIMEType, CallID: call.ID, Arguments: arguments, Automatic: binding.Automatic}
			messageRowID := a.persistChatToolEventAt(ctx, conversationID, dereferenceAssistantUIParent(parentID), event)
			if messageRowID != uuid.Nil {
				*parentID = messageRowID
			}
			toolMetadata := map[string]any{"messageId": messageRowID.String()}
			if !binding.Builtin {
				toolMetadata["serverId"] = binding.ServerID.String()
				toolMetadata["serverName"] = binding.ServerName
				if strings.TrimSpace(binding.IconURL) != "" {
					toolMetadata["iconUrl"] = binding.IconURL
				}
			}
			toolInput := map[string]any{"type": "tool-input-available", "toolCallId": call.ID, "toolName": call.Name, "input": arguments, "dynamic": true, "toolMetadata": toolMetadata}
			if providerMetadata := assistantUIToolProviderMetadata(event); providerMetadata != nil {
				toolInput["providerMetadata"] = providerMetadata
			}
			if app := assistantUIMCPAppMetadata(event); app != nil {
				toolInput["mcp"] = map[string]any{"app": app}
			}
			if err := writeChunk(toolInput); err != nil {
				return false, err
			}
			// A topic correction is checked before the user is asked: a quote that is
			// not in the transcript or names another item goes back to the model.
			needsApproval := binding.RequiresApproval
			var precheckErr error
			if needsApproval && isTopicCorrectionTool(binding.ToolName) {
				if _, precheckErr = a.prepareTopicCorrection(ctx, userID, organizationID, conversationID, arguments); precheckErr != nil {
					needsApproval = false
				}
			}
			// A message whose channel or user cannot be found goes back to the model.
			if needsApproval && isMattermostSendTool(binding.ToolName) {
				if _, precheckErr = a.prepareMattermostSend(ctx, userID, organizationID, arguments); precheckErr != nil {
					needsApproval = false
				}
			}
			if needsApproval {
				event.Status = "awaiting_approval"
				event.ApprovalID = uuid.NewString()
				a.updateChatToolEvent(ctx, conversationID, messageRowID, event)
				*toolParts = replaceAssistantUIToolPart(*toolParts, event)
				if err := writeChunk(map[string]any{"type": "tool-approval-request", "approvalId": event.ApprovalID, "toolCallId": call.ID}); err != nil {
					return false, err
				}
				return true, nil
			}
			var result json.RawMessage
			var callErr error
			if precheckErr != nil {
				callErr = precheckErr
			} else if binding.Builtin {
				if binding.ToolName == "list_justai_tools" {
					result, callErr = justAIToolCatalog(definitions, bindings)
				} else if binding.ToolName == "discover_mcp_tools" {
					query := strings.TrimSpace(stringToolArgument(arguments, "query"))
					if query == "" {
						callErr = fmt.Errorf("an MCP capability query is required")
					} else {
						var discovered voiceToolDiscovery
						definitions, discovered = a.discoverMCPToolsForQuery(ctx, userID, organizationID, query, definitions, bindings)
						result = automaticMCPDiscoveryResult(discovered)
					}
				} else {
					result, callErr = a.executeBuiltInChatTool(ctx, userID, organizationID, conversationID, binding.ToolName, arguments, latestUser)
				}
			} else {
				a.auditVoiceTool(ctx, userID, organizationID, "chat.mcp.auto_approved", binding.ServerID, map[string]any{
					"conversationId": conversationID,
					"serverId":       binding.ServerID,
					"serverName":     binding.ServerName,
					"tool":           binding.ToolName,
					"arguments":      arguments,
					"reason":         "trusted_read_only",
				})
				result, callErr = a.executeChatMCPTool(ctx, userID, organizationID, conversationID, binding, arguments)
			}
			if callErr != nil {
				outcomes = append(outcomes, chatToolLoopOutcome{call: call, arguments: arguments, result: "The tool failed: " + callErr.Error(), failed: true})
				event.Status = "failed"
				event.Error = callErr.Error()
				a.updateChatToolEvent(ctx, conversationID, messageRowID, event)
				*toolParts = replaceAssistantUIToolPart(*toolParts, event)
				_ = writeChunk(map[string]any{"type": "tool-output-error", "toolCallId": call.ID, "errorText": callErr.Error(), "dynamic": true})
				toolMessages = append(toolMessages, provider.ToolMessage{Role: "tool", ToolCallID: call.ID, Content: "The tool failed: " + callErr.Error()})
				continue
			}
			outcomes = append(outcomes, chatToolLoopOutcome{call: call, arguments: arguments, result: string(result)})
			event.Status = "completed"
			event.Result = string(result)
			event.ResultPreview = toolResultPreview(result)
			a.updateChatToolEvent(ctx, conversationID, messageRowID, event)
			*toolParts = replaceAssistantUIToolPart(*toolParts, event)
			if err := writeChunk(map[string]any{"type": "tool-output-available", "toolCallId": call.ID, "output": json.RawMessage(result), "dynamic": true}); err != nil {
				return false, err
			}
			toolMessages = append(toolMessages, provider.ToolMessage{Role: "tool", ToolCallID: call.ID, Content: boundedToolResult(string(result), maxCurrentToolResultBytes)})
		}
		if stopReason := toolLoopGuard.observeRound(outcomes); stopReason != chatToolLoopContinue {
			message := chatToolLoopStopMessage(stopReason)
			return false, writeStopMessage(message)
		}
		if round == maxChatToolRounds {
			message := fmt.Sprintf("\n\nI stopped after %d tool rounds to keep this turn bounded.", maxChatToolRounds)
			return false, writeStopMessage(message)
		}
		if err := writeChunk(map[string]any{"type": "finish-step"}); err != nil {
			return false, err
		}
	}
	return false, nil
}

func assistantUIEmptyToolFollowup(round, roundOffset int, streamErr error) bool {
	return errors.Is(streamErr, provider.ErrNoChatContentOrToolCalls) && (round > roundOffset+1 || roundOffset > 0)
}

var (
	imageEditVerbPattern = regexp.MustCompile(`(?i)\b(add|change|edit|remove|replace|retouch|transform|crop|place|füge|bearbeite|ändere|entferne|ersetze|verändere|mache|platziere)\b|hinzu`)
	imageEditNounPattern = regexp.MustCompile(`(?i)\b(image|bild|photo|foto|picture)`)
)

// assistantUIRequestsImageEdit reports whether the message is an image edit
// instruction. With an attached image the verb alone is enough. Without one it
// must be a short instruction that names an image ("make the image bluer");
// long pastes (Dockerfiles, CVE reports, code) mention "image" and "add" in
// unrelated senses and must never be routed to the image editor.
func assistantUIRequestsImageEdit(message *assistantUserMessage) bool {
	if message == nil {
		return false
	}
	hasAttachedImage := assistantUIMessageHasImages([]assistantUIMessage{{Role: "user", Parts: message.Parts}})
	if !hasAttachedImage {
		if len(message.Text) > 300 || strings.ContainsAny(message.Text, "`{}$") || !imageEditNounPattern.MatchString(message.Text) {
			return false
		}
	}
	return imageEditVerbPattern.MatchString(message.Text)
}

func assistantUIRequestsImageGeneration(message *assistantUserMessage) bool {
	if message == nil || assistantUIMessageHasImages([]assistantUIMessage{{Role: "user", Parts: message.Parts}}) {
		return false
	}
	text := strings.ToLower(strings.TrimSpace(message.Text))
	if text == "" {
		return false
	}
	// A prompt that explicitly names Knowledge should still be able to use
	// retrieved material as part of an image description. Ordinary image
	// requests, however, should not be grounded just because a library item
	// shares a noun with the prompt.
	for _, reference := range []string{"knowledge", "note", "notiz", "memory", "erinner", "context", "kontext", "repository", "repo", "file", "datei"} {
		if strings.Contains(text, reference) {
			return false
		}
	}
	hasImageNoun := false
	for _, noun := range []string{"image", "bild", "picture", "photo", "foto", "illustration", "portrait"} {
		if strings.Contains(text, noun) {
			hasImageNoun = true
			break
		}
	}
	if !hasImageNoun {
		return false
	}
	for _, verb := range []string{"generate", "create", "draw", "make", "render", "generier", "erstell", "zeichn", "mal", "erzeug", "mach"} {
		if strings.Contains(text, verb) {
			return true
		}
	}
	return false
}

// assistantUIHasEditableImage confirms the edit has a source: an attached image
// or an image generated earlier in the conversation. Otherwise the request is
// left to the model instead of failing with "attach an image first".
func (a *App) assistantUIHasEditableImage(ctx context.Context, userID, organizationID, conversationID uuid.UUID, latestUser *assistantUserMessage) bool {
	if latestUser != nil && assistantUIMessageHasImages([]assistantUIMessage{{Role: "user", Parts: latestUser.Parts}}) {
		return true
	}
	_, _, _, err := a.latestConversationGeneratedImage(ctx, userID, organizationID, conversationID)
	return err == nil
}

func (a *App) listAssistantUIMessages(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	conversationID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid conversation id"))
		return
	}
	var exists bool
	if err := a.DB.QueryRowContext(c, `SELECT EXISTS (SELECT 1 FROM conversations WHERE id = $1 AND organization_id = $3 AND (user_id = $2 OR visibility = 'workspace'))`, conversationID, principal.UserID, organizationID).Scan(&exists); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if !exists {
		writeError(c, http.StatusNotFound, fmt.Errorf("conversation not found"))
		return
	}
	rows, err := a.DB.QueryContext(c, `
		SELECT m.id, m.role, m.content, m.citations, m.format, m.ui_message, m.parent_id,
		       COALESCE(parent.ui_message->>'id', ''), m.run_status, m.feedback
		FROM (SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2) m
		LEFT JOIN messages parent ON parent.id = m.parent_id
		ORDER BY m.created_at ASC, m.id ASC
	`, conversationID, maxListedMessages)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	repository := assistantUIRepository{Messages: []assistantUIRepositoryItem{}}
	allowedCitationKeys := a.authorizedAssistantUICitationKeys(c, organizationID, principal.UserID)
	var pendingTools *assistantUIToolGroup
	flushPendingTools := func() {
		if pendingTools == nil {
			return
		}
		pendingTools.item.LegacyTool = true
		repository.Messages = append(repository.Messages, pendingTools.item)
		repository.HeadID = pendingTools.headID
		pendingTools = nil
	}
	for rows.Next() {
		var id uuid.UUID
		var role, content, format, runStatus string
		var citations, rawMessage []byte
		var parentID sql.NullString
		var parentUIID sql.NullString
		var feedback sql.NullString
		if err := rows.Scan(&id, &role, &content, &citations, &format, &rawMessage, &parentID, &parentUIID, &runStatus, &feedback); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		var storedCitations []models.Citation
		if len(citations) > 0 {
			_ = json.Unmarshal(citations, &storedCitations)
		}
		storedCitations = filterAuthorizedAssistantUICitations(storedCitations, allowedCitationKeys)
		filteredCitations := jsonRaw(storedCitations)
		var message map[string]any
		if len(rawMessage) > 0 {
			_ = json.Unmarshal(rawMessage, &message)
		}
		if message == nil {
			message = a.legacyAssistantUIMessage(c, id, role, content, filteredCitations, runStatus, feedback)
		} else {
			filterAssistantUISourceParts(message, allowedCitationKeys)
			normalizeAssistantUIRetrievalCounts(message, storedCitations)
			// A conversation-level Knowledge mapping is not evidence that this
			// particular historical turn used grounding. Keep retrieval badges
			// only for messages that retain authorized source parts.
			if assistantUIMessageHasSourceParts(message) {
				collapseAssistantUIRetrievalStatuses(message)
			} else {
				removeAssistantUIRetrievalStatuses(message)
			}
			metadata, _ := message["metadata"].(map[string]any)
			if metadata == nil {
				metadata = map[string]any{}
			}
			if runStatus != "" {
				metadata["runStatus"] = runStatus
			}
			if feedback.Valid {
				metadata["feedback"] = feedback.String
			}
			if len(metadata) > 0 {
				message["metadata"] = metadata
			}
		}
		assistantUIAppendMissingCitations(c, message, filteredCitations, a)
		parent := ""
		if parentUIID.Valid && parentUIID.String != "" {
			parent = parentUIID.String
		} else if parentID.Valid {
			parent = parentID.String
		}
		if isAssistantUIMCPToolRow(role, content) {
			var event chatToolEvent
			if json.Unmarshal([]byte(content), &event) == nil {
				assistantUIAttachToolProviderMetadata(message, event)
			}
			messageID, _ := message["id"].(string)
			if messageID == "" {
				messageID = id.String()
				message["id"] = messageID
			}
			if pendingTools == nil {
				pendingTools = &assistantUIToolGroup{
					item:   assistantUIRepositoryItem{ParentID: parent, Message: message, LegacyTool: true},
					headID: messageID,
				}
			} else {
				mergeAssistantUIToolMessage(pendingTools.item.Message, message)
				pendingTools.headID = messageID
			}
			continue
		}
		flushPendingTools()
		repository.Messages = append(repository.Messages, assistantUIRepositoryItem{ParentID: parent, Message: message})
		if messageID, ok := message["id"].(string); ok && messageID != "" {
			repository.HeadID = messageID
		} else {
			repository.HeadID = id.String()
		}
	}
	flushPendingTools()
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.enrichAssistantUIToolDisplayMetadata(c, conversationID, &repository)
	filterAssistantUIRepositoryTools(&repository)
	detachMissingAssistantUIParents(&repository)
	c.JSON(http.StatusOK, gin.H{"repository": repository})
}

// maxListedMessages bounds how much of a very long chat is shown. The newest
// messages are kept; the export contains all of them.
const maxListedMessages = 1000

// detachMissingAssistantUIParents makes the oldest listed message the start of
// the chat when the one before it was left out.
func detachMissingAssistantUIParents(repository *assistantUIRepository) {
	listed := make(map[string]struct{}, len(repository.Messages))
	for index, item := range repository.Messages {
		if _, ok := listed[item.ParentID]; !ok {
			repository.Messages[index].ParentID = ""
		}
		if id, ok := item.Message["id"].(string); ok {
			listed[id] = struct{}{}
		}
	}
}

func collapseAssistantUIRetrievalStatuses(message map[string]any) {
	parts, ok := message["parts"].([]any)
	if !ok {
		return
	}

	lastStatusIndex := -1
	lastSelectionIndex := -1
	for index, rawPart := range parts {
		part, ok := rawPart.(map[string]any)
		if !ok {
			continue
		}
		switch partType, _ := part["type"].(string); partType {
		case "data-retrieval-status":
			lastStatusIndex = index
		case "data-context-selection":
			lastSelectionIndex = index
		}
	}
	if lastStatusIndex < 0 && lastSelectionIndex < 0 {
		return
	}

	collapsed := make([]any, 0, len(parts))
	for index, rawPart := range parts {
		part, ok := rawPart.(map[string]any)
		if ok {
			switch partType, _ := part["type"].(string); partType {
			case "data-retrieval-status":
				if index != lastStatusIndex {
					continue
				}
			case "data-context-selection":
				if index != lastSelectionIndex {
					continue
				}
			}
		}
		collapsed = append(collapsed, rawPart)
	}
	message["parts"] = collapsed
}

func removeAssistantUIRetrievalStatuses(message map[string]any) {
	parts, ok := message["parts"].([]any)
	if !ok {
		return
	}

	filtered := make([]any, 0, len(parts))
	for _, rawPart := range parts {
		part, ok := rawPart.(map[string]any)
		if ok {
			partType, _ := part["type"].(string)
			if partType == "data-retrieval-status" || partType == "data-context-selection" {
				continue
			}
		}
		filtered = append(filtered, rawPart)
	}
	message["parts"] = filtered
}

func assistantUIMessageHasSourceParts(message map[string]any) bool {
	parts, ok := message["parts"].([]any)
	if !ok {
		return false
	}
	for _, rawPart := range parts {
		part, ok := rawPart.(map[string]any)
		if !ok {
			continue
		}
		partType, _ := part["type"].(string)
		if partType == "source-document" || partType == "source-url" {
			return true
		}
	}
	return false
}

// authorizedAssistantUICitationKeys loads the organization and ownership
// envelope once per history request. Historical messages can contain many
// citations, so authorization must not issue one database query per message.
func (a *App) authorizedAssistantUICitationKeys(ctx context.Context, organizationID, userID uuid.UUID) map[string]struct{} {
	allowed := make(map[string]struct{})
	rows, err := a.DB.QueryContext(ctx, `
		SELECT resource_type, resource_id
		FROM knowledge_items
		WHERE organization_id = $1
		  AND (visibility = 'workspace' OR owner_id = $2)
		  AND resource_type IN ('source', 'note', 'transcript')`, organizationID, userID)
	if err != nil {
		slog.Warn("historical Knowledge citations could not be authorized", "error", err)
		return allowed
	}
	defer rows.Close()
	for rows.Next() {
		var resourceType string
		var resourceID uuid.UUID
		if err := rows.Scan(&resourceType, &resourceID); err != nil {
			slog.Warn("historical Knowledge citation authorization could not be read", "error", err)
			return map[string]struct{}{}
		}
		keyType := resourceType
		if resourceType == "source" {
			keyType = "knowledge"
		} else if resourceType == "transcript" {
			keyType = "transcription"
		}
		allowed[keyType+":"+resourceID.String()] = struct{}{}
	}
	if err := rows.Err(); err != nil {
		slog.Warn("historical Knowledge citation authorization failed", "error", err)
		return map[string]struct{}{}
	}
	return allowed
}

func filterAuthorizedAssistantUICitations(citations []models.Citation, allowed map[string]struct{}) []models.Citation {
	filtered := make([]models.Citation, 0, len(citations))
	for _, citation := range citations {
		if citation.Kind != "knowledge" && citation.Kind != "note" && citation.Kind != "transcription" {
			filtered = append(filtered, citation)
			continue
		}
		id := citation.ResourceID
		if id == uuid.Nil {
			id = citation.SourceID
		}
		if _, exists := allowed[citation.Kind+":"+id.String()]; exists {
			filtered = append(filtered, citation)
		}
	}
	return filtered
}

func filterAssistantUISourceParts(message map[string]any, allowed map[string]struct{}) {
	parts, ok := message["parts"].([]any)
	if !ok {
		return
	}
	filtered := make([]any, 0, len(parts))
	for _, rawPart := range parts {
		part, ok := rawPart.(map[string]any)
		if !ok {
			filtered = append(filtered, rawPart)
			continue
		}
		partType, _ := part["type"].(string)
		if partType != "source-document" && partType != "source-url" {
			filtered = append(filtered, rawPart)
			continue
		}
		sourceID, _ := part["sourceId"].(string)
		kind := "knowledge"
		if providerMetadata, ok := part["providerMetadata"].(map[string]any); ok {
			if justai, ok := providerMetadata["justai"].(map[string]any); ok {
				if value, ok := justai["kind"].(string); ok && value != "" {
					kind = value
				}
			}
		}
		if _, exists := allowed[kind+":"+sourceID]; exists {
			filtered = append(filtered, rawPart)
		}
	}
	message["parts"] = filtered
}

// normalizeAssistantUIRetrievalCounts keeps historical status pills honest
// after unauthorized citation parts have been removed. The original run may
// have counted sources from another organization; those counts must never be
// shown in the current workspace's history.
func normalizeAssistantUIRetrievalCounts(message map[string]any, citations []models.Citation) {
	parts, ok := message["parts"].([]any)
	if !ok {
		return
	}
	sourceCount := len(deduplicateAssistantUICitations(citations))
	if sourceCount == 0 {
		sourceIDs := make(map[string]struct{})
		for _, rawPart := range parts {
			part, ok := rawPart.(map[string]any)
			if !ok {
				continue
			}
			partType, _ := part["type"].(string)
			if partType != "source-document" && partType != "source-url" {
				continue
			}
			if sourceID, _ := part["sourceId"].(string); sourceID != "" {
				sourceIDs[sourceID] = struct{}{}
			}
		}
		sourceCount = len(sourceIDs)
	}
	passageCount := len(citations)
	for _, rawPart := range parts {
		part, ok := rawPart.(map[string]any)
		if !ok {
			continue
		}
		partType, _ := part["type"].(string)
		data, ok := part["data"].(map[string]any)
		if !ok {
			continue
		}
		switch partType {
		case "data-retrieval-status":
			data["sourceCount"] = sourceCount
			data["citationCount"] = sourceCount
			data["passageCount"] = passageCount
		case "data-context-selection":
			data["itemCount"] = sourceCount
			data["passageCount"] = passageCount
		}
	}
}

func assistantUIAppendMissingCitations(ctx context.Context, message map[string]any, raw []byte, app *App) {
	deduplicateAssistantUISourceParts(message)
	if len(raw) == 0 {
		return
	}
	var citations []models.Citation
	if json.Unmarshal(raw, &citations) != nil || len(citations) == 0 {
		return
	}
	parts, _ := message["parts"].([]any)
	present := make(map[string]struct{})
	for _, rawPart := range parts {
		part, _ := rawPart.(map[string]any)
		if sourceID, ok := part["sourceId"].(string); ok && sourceID != "" {
			present[sourceID] = struct{}{}
		}
	}
	for _, citation := range citations {
		id := citation.ResourceID.String()
		if _, ok := present[id]; ok {
			continue
		}
		parts = append(parts, app.assistantUICitationPart(ctx, citation))
		present[id] = struct{}{}
	}
	message["parts"] = parts
	deduplicateAssistantUISourceParts(message)
}

// deduplicateAssistantUICitations keeps all retrieved passages available to
// the model while exposing one source entry per resource in the UI. A single
// file can contribute several chunks to one answer, but repeating its filename
// for every chunk makes the grounding state look broken.
func deduplicateAssistantUICitations(citations []models.Citation) []models.Citation {
	if len(citations) < 2 {
		return citations
	}

	seen := make(map[string]struct{}, len(citations))
	result := make([]models.Citation, 0, len(citations))
	for _, citation := range citations {
		resourceID := citation.ResourceID
		if resourceID == uuid.Nil {
			resourceID = citation.SourceID
		}
		key := citation.Kind + ":" + resourceID.String()
		if resourceID == uuid.Nil {
			key = citation.Kind + ":" + citation.Title + ":" + citation.Locator
		}
		if _, exists := seen[key]; exists {
			continue
		}
		seen[key] = struct{}{}
		result = append(result, citation)
	}
	return result
}

func deduplicateAssistantUISourceParts(message map[string]any) {
	parts, ok := message["parts"].([]any)
	if !ok || len(parts) < 2 {
		return
	}

	seen := make(map[string]struct{}, len(parts))
	filtered := make([]any, 0, len(parts))
	for _, rawPart := range parts {
		part, ok := rawPart.(map[string]any)
		if !ok {
			filtered = append(filtered, rawPart)
			continue
		}
		partType, _ := part["type"].(string)
		if partType == "source-document" || partType == "source-url" {
			sourceID, _ := part["sourceId"].(string)
			if sourceID != "" {
				if _, exists := seen[sourceID]; exists {
					continue
				}
				seen[sourceID] = struct{}{}
			}
		}
		filtered = append(filtered, rawPart)
	}
	message["parts"] = filtered
}

func filterAssistantUIRepositoryTools(repository *assistantUIRepository) {
	mergeAssistantUIToolDisplayMetadata(repository)
	canonicalCallIDs := make(map[string]struct{})
	for _, item := range repository.Messages {
		if item.LegacyTool {
			continue
		}
		for _, callID := range assistantUIToolCallIDs(item.Message) {
			canonicalCallIDs[callID] = struct{}{}
		}
	}
	if len(canonicalCallIDs) == 0 {
		return
	}
	legacyParents := make(map[string]string)
	for _, item := range repository.Messages {
		if !item.LegacyTool {
			continue
		}
		if id, ok := item.Message["id"].(string); ok && id != "" {
			legacyParents[id] = item.ParentID
		}
	}
	filtered := make([]assistantUIRepositoryItem, 0, len(repository.Messages))
	for _, item := range repository.Messages {
		if !item.LegacyTool {
			item.ParentID = assistantUIVisibleParent(item.ParentID, legacyParents)
			filtered = append(filtered, item)
			continue
		}
		parts, _ := item.Message["parts"].([]any)
		kept := make([]any, 0, len(parts))
		for _, rawPart := range parts {
			part, _ := rawPart.(map[string]any)
			callID, _ := part["toolCallId"].(string)
			if _, duplicate := canonicalCallIDs[callID]; duplicate {
				continue
			}
			kept = append(kept, rawPart)
		}
		if len(kept) == 0 {
			continue
		}
		item.ParentID = assistantUIVisibleParent(item.ParentID, legacyParents)
		item.Message["parts"] = kept
		filtered = append(filtered, item)
	}
	repository.Messages = filtered
	if len(filtered) == 0 {
		repository.HeadID = ""
		return
	}
	last := filtered[len(filtered)-1].Message
	if id, ok := last["id"].(string); ok {
		repository.HeadID = id
	}
}

func mergeAssistantUIToolDisplayMetadata(repository *assistantUIRepository) {
	metadataByCallID := make(map[string]map[string]any)
	for _, item := range repository.Messages {
		if !item.LegacyTool {
			continue
		}
		parts, _ := item.Message["parts"].([]any)
		for _, rawPart := range parts {
			part, _ := rawPart.(map[string]any)
			callID, _ := part["toolCallId"].(string)
			providerMetadata, _ := part["callProviderMetadata"].(map[string]any)
			if callID != "" && providerMetadata != nil {
				metadataByCallID[callID] = providerMetadata
			}
		}
	}
	if len(metadataByCallID) == 0 {
		return
	}
	for _, item := range repository.Messages {
		if item.LegacyTool {
			continue
		}
		parts, _ := item.Message["parts"].([]any)
		for _, rawPart := range parts {
			part, _ := rawPart.(map[string]any)
			callID, _ := part["toolCallId"].(string)
			if _, exists := part["callProviderMetadata"]; exists {
				continue
			}
			if providerMetadata := metadataByCallID[callID]; providerMetadata != nil {
				part["callProviderMetadata"] = providerMetadata
			}
		}
	}
}

// enrichAssistantUIToolDisplayMetadata repairs older tool rows that were
// persisted before display metadata was added. The provider-facing name is
// intentionally kept as the part's toolName; this only adds presentation
// metadata by matching the call against tools attached to the conversation.
func (a *App) enrichAssistantUIToolDisplayMetadata(ctx context.Context, conversationID uuid.UUID, repository *assistantUIRepository) {
	rows, err := a.DB.QueryContext(ctx, `
		SELECT ms.id, ms.name, CASE WHEN EXISTS (SELECT 1 FROM mcp_server_icons msi WHERE msi.server_id = ms.id) THEN '/api/v1/mcp/servers/' || ms.id::text || '/icon' ELSE COALESCE(ms.icon_url, '') END, COALESCE(mst.name, '')
		FROM conversation_mcp_servers cms
		JOIN mcp_servers ms ON ms.id = cms.server_id AND ms.enabled = TRUE
		LEFT JOIN mcp_server_tools mst ON mst.server_id = ms.id
		WHERE cms.conversation_id = $1
		ORDER BY cms.created_at, mst.name
	`, conversationID)
	if err != nil {
		// Display enrichment is best effort. A history request should still
		// succeed when an older deployment does not have the tool cache table
		// or the cache is temporarily unavailable.
		return
	}
	defer rows.Close()

	bindings := make([]assistantUIToolDisplayBinding, 0)
	for rows.Next() {
		var binding assistantUIToolDisplayBinding
		if err := rows.Scan(&binding.ServerID, &binding.ServerName, &binding.IconURL, &binding.ToolName); err != nil {
			return
		}
		bindings = append(bindings, binding)
	}
	if err := rows.Err(); err != nil || len(bindings) == 0 {
		return
	}

	for _, item := range repository.Messages {
		parts, _ := item.Message["parts"].([]any)
		for _, rawPart := range parts {
			part, _ := rawPart.(map[string]any)
			assistantUIEnrichToolPartDisplayMetadata(part, bindings)
		}
	}
}

func assistantUIEnrichToolPartDisplayMetadata(part map[string]any, bindings []assistantUIToolDisplayBinding) {
	if part == nil {
		return
	}
	partType, _ := part["type"].(string)
	if partType != "dynamic-tool" && !strings.HasPrefix(partType, "tool-") {
		return
	}
	toolName, _ := part["toolName"].(string)
	match, ok := assistantUIFindToolDisplayBinding(toolName, bindings)
	if !ok {
		return
	}

	providerMetadata, _ := part["callProviderMetadata"].(map[string]any)
	if providerMetadata == nil {
		providerMetadata = map[string]any{}
	}
	details, _ := providerMetadata["justai"].(map[string]any)
	if details == nil {
		details = map[string]any{}
	}
	if _, exists := details["serverId"]; !exists && match.ServerID != uuid.Nil {
		details["serverId"] = match.ServerID.String()
	}
	if current, _ := details["serverName"].(string); strings.TrimSpace(current) == "" && strings.TrimSpace(match.ServerName) != "" {
		details["serverName"] = match.ServerName
	}
	if current, _ := details["toolName"].(string); strings.TrimSpace(current) == "" && strings.TrimSpace(match.ToolName) != "" {
		details["toolName"] = match.ToolName
	}
	if current, _ := details["iconUrl"].(string); strings.TrimSpace(current) == "" && strings.TrimSpace(match.IconURL) != "" {
		details["iconUrl"] = match.IconURL
	}
	providerMetadata["justai"] = details
	part["callProviderMetadata"] = providerMetadata
}

func assistantUIFindToolDisplayBinding(toolName string, bindings []assistantUIToolDisplayBinding) (assistantUIToolDisplayBinding, bool) {
	toolName = strings.TrimSpace(toolName)
	if toolName == "" {
		return assistantUIToolDisplayBinding{}, false
	}

	var providerMatch *assistantUIToolDisplayBinding
	for index := range bindings {
		binding := bindings[index]
		if binding.ToolName == "" || !assistantUIProviderToolNameMatches(toolName, binding) {
			continue
		}
		if providerMatch != nil {
			return assistantUIToolDisplayBinding{}, false
		}
		providerMatch = &bindings[index]
	}
	if providerMatch != nil {
		return *providerMatch, true
	}

	normalized := normalizeVoiceToolPart(toolName)
	var rawMatch *assistantUIToolDisplayBinding
	for index := range bindings {
		binding := bindings[index]
		if binding.ToolName == "" || normalizeVoiceToolPart(binding.ToolName) != normalized {
			continue
		}
		if rawMatch != nil {
			return assistantUIToolDisplayBinding{}, false
		}
		rawMatch = &bindings[index]
	}
	if rawMatch == nil {
		return assistantUIToolDisplayBinding{}, false
	}
	return *rawMatch, true
}

func assistantUIProviderToolNameMatches(toolName string, binding assistantUIToolDisplayBinding) bool {
	base := voiceToolName(binding.ServerID, binding.ToolName, map[string]voiceToolBinding{})
	if toolName == base {
		return true
	}
	if !strings.HasPrefix(toolName, base+"_") {
		return false
	}
	suffix := strings.TrimPrefix(toolName, base+"_")
	if suffix == "" {
		return false
	}
	for _, character := range suffix {
		if character < '0' || character > '9' {
			return false
		}
	}
	return true
}

func assistantUIVisibleParent(parent string, removedParents map[string]string) string {
	visited := make(map[string]struct{})
	for parent != "" {
		if _, seen := visited[parent]; seen {
			return ""
		}
		visited[parent] = struct{}{}
		replacement, removed := removedParents[parent]
		if !removed {
			return parent
		}
		parent = replacement
	}
	return ""
}

func assistantUIToolCallIDs(message map[string]any) []string {
	parts, _ := message["parts"].([]any)
	ids := make([]string, 0)
	for _, rawPart := range parts {
		part, _ := rawPart.(map[string]any)
		partType, _ := part["type"].(string)
		if partType != "dynamic-tool" && !strings.HasPrefix(partType, "tool-") {
			continue
		}
		if callID, ok := part["toolCallId"].(string); ok && callID != "" {
			ids = append(ids, callID)
		}
	}
	return ids
}

func (a *App) legacyAssistantUIMessage(ctx context.Context, id uuid.UUID, role, content string, citations []byte, runStatus string, feedback sql.NullString) map[string]any {
	if role == "tool" {
		var event chatToolEvent
		if json.Unmarshal([]byte(content), &event) == nil && isChatToolEventKind(event.Kind) {
			state := "output-available"
			part := map[string]any{"type": "dynamic-tool", "toolName": assistantUIToolName(event), "toolCallId": event.CallID, "input": event.Arguments, "state": state, "dynamic": true}
			if providerMetadata := assistantUIToolProviderMetadata(event); providerMetadata != nil {
				part["callProviderMetadata"] = providerMetadata
			}
			switch event.Status {
			case "awaiting_approval":
				part["state"] = "approval-requested"
				part["approval"] = map[string]any{"id": event.ApprovalID}
			case "declined":
				part["state"] = "output-denied"
				part["errorText"] = event.Error
				part["approval"] = map[string]any{"id": event.ApprovalID, "approved": false, "reason": event.Error}
			case "failed":
				part["state"] = "output-error"
				part["errorText"] = event.Error
			case "running":
				part["state"] = "input-available"
			default:
				part["output"] = assistantUIJSONValue(redactInlineImageData(firstNonEmptyChatToolString(event.Result, event.ResultPreview)))
				if event.ApprovalID != "" {
					part["approval"] = map[string]any{"id": event.ApprovalID, "approved": true}
				}
			}
			return map[string]any{"id": id.String(), "role": "assistant", "parts": []any{part}}
		}
	}
	parts := []any{}
	if content != "" {
		parts = append(parts, map[string]any{"type": "text", "text": content})
	}
	if len(citations) > 0 {
		var items []models.Citation
		if json.Unmarshal(citations, &items) == nil {
			for _, citation := range deduplicateAssistantUICitations(items) {
				parts = append(parts, a.assistantUICitationPart(ctx, citation))
			}
		}
	}
	message := map[string]any{"id": id.String(), "role": role, "parts": parts}
	metadata := map[string]any{}
	if runStatus != "" {
		metadata["runStatus"] = runStatus
	}
	if feedback.Valid {
		metadata["feedback"] = feedback.String
	}
	if len(metadata) > 0 {
		message["metadata"] = metadata
	}
	return message
}

func (a *App) upsertAssistantMessage(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	conversationID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid conversation id"))
		return
	}
	messageKey := strings.TrimSpace(c.Param("messageId"))
	if messageKey == "" {
		writeError(c, http.StatusBadRequest, fmt.Errorf("message id is required"))
		return
	}
	if !a.conversationAccessibleBy(c, conversationID, principal.UserID, organizationID) {
		writeError(c, http.StatusNotFound, fmt.Errorf("conversation not found"))
		return
	}
	var body struct {
		ParentID string         `json:"parentId"`
		Message  map[string]any `json:"message"`
	}
	if !decodeJSON(c, &body) {
		return
	}
	if body.Message == nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("message is required"))
		return
	}
	bodyMessageID, _ := body.Message["id"].(string)
	if bodyMessageID == "" || bodyMessageID != messageKey {
		writeError(c, http.StatusBadRequest, fmt.Errorf("message id does not match the request path"))
		return
	}
	raw, err := json.Marshal(body.Message)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	role, _ := body.Message["role"].(string)
	if role != "user" && role != "assistant" {
		writeError(c, http.StatusBadRequest, fmt.Errorf("message role must be user or assistant"))
		return
	}
	content := assistantUIText(body.Message)
	runStatus := assistantUIMessageRunStatus(body.Message)
	parent, err := a.assistantUIParentID(c, conversationID, body.ParentID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	messageID, lookupErr := a.assistantUIMessageRecordID(c, conversationID, messageKey)
	if lookupErr == sql.ErrNoRows {
		if parsedID, parseErr := uuid.Parse(messageKey); parseErr == nil {
			messageID = parsedID
		} else {
			messageID = uuid.New()
		}
	} else if lookupErr != nil {
		writeError(c, http.StatusInternalServerError, lookupErr)
		return
	}
	if lookupErr == nil {
		var existingRunStatus string
		if err := a.DB.QueryRowContext(c, `SELECT run_status FROM messages WHERE id = $1 AND conversation_id = $2`, messageID, conversationID).Scan(&existingRunStatus); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		// The stream handler writes the durable error part before the AI SDK's
		// terminal history callback runs. That callback only knows about the
		// runtime status and would otherwise overwrite the richer persisted
		// error with a plain, empty UI message.
		if existingRunStatus == "error" {
			c.Status(http.StatusNoContent)
			return
		}
	}
	result, err := a.DB.ExecContext(c, `
		INSERT INTO messages AS existing (id, conversation_id, role, content, format, ui_message, parent_id, run_status, updated_at)
		VALUES ($1, $2, $3, $4, 'ai-sdk-ui', $5, $6::uuid, $7, now())
		ON CONFLICT (id) DO UPDATE SET
			role = EXCLUDED.role,
			content = EXCLUDED.content,
			format = EXCLUDED.format,
			ui_message = EXCLUDED.ui_message,
			parent_id = CASE
				WHEN existing.parent_id IS NOT NULL AND EXISTS (
					SELECT 1 FROM messages parent_tool
					WHERE parent_tool.id = existing.parent_id AND parent_tool.role = 'tool'
				) THEN existing.parent_id
				ELSE EXCLUDED.parent_id
			END,
			run_status = EXCLUDED.run_status,
			updated_at = now()
		WHERE existing.conversation_id = EXCLUDED.conversation_id
	`, messageID, conversationID, firstAssistantUIString(role, "assistant"), content, raw, parent, runStatus)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if changed, err := result.RowsAffected(); err == nil && changed == 0 {
		writeError(c, http.StatusConflict, fmt.Errorf("the message belongs to another conversation"))
		return
	}
	if role == "user" {
		a.titleConversationFromUserText(c, conversationID, content)
	}
	c.Status(http.StatusNoContent)
}

func (a *App) assistantUIMessageRecordID(ctx context.Context, conversationID uuid.UUID, messageKey string) (uuid.UUID, error) {
	var id uuid.UUID
	if parsed, err := uuid.Parse(messageKey); err == nil {
		err = a.DB.QueryRowContext(ctx, `
			SELECT id FROM messages
			WHERE conversation_id = $1 AND (id = $2 OR ui_message->>'id' = $3)
			LIMIT 1
		`, conversationID, parsed, messageKey).Scan(&id)
		return id, err
	}
	err := a.DB.QueryRowContext(ctx, `
		SELECT id FROM messages
		WHERE conversation_id = $1 AND ui_message->>'id' = $2
		LIMIT 1
	`, conversationID, messageKey).Scan(&id)
	return id, err
}

func (a *App) assistantUIParentID(ctx context.Context, conversationID uuid.UUID, parentKey string) (any, error) {
	if strings.TrimSpace(parentKey) == "" {
		return nil, nil
	}
	var id uuid.UUID
	if parsed, err := uuid.Parse(parentKey); err == nil {
		err = a.DB.QueryRowContext(ctx, `
			SELECT id FROM messages
			WHERE conversation_id = $1 AND (id = $2 OR ui_message->>'id' = $3)
			LIMIT 1
		`, conversationID, parsed, parentKey).Scan(&id)
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return id, err
	}
	err := a.DB.QueryRowContext(ctx, `
		SELECT id FROM messages
		WHERE conversation_id = $1 AND ui_message->>'id' = $2
		LIMIT 1
	`, conversationID, parentKey).Scan(&id)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	return id, err
}

func (a *App) updateAssistantMessage(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	conversationID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid conversation id"))
		return
	}
	messageKey := strings.TrimSpace(c.Param("messageId"))
	if messageKey == "" {
		writeError(c, http.StatusBadRequest, fmt.Errorf("message id is required"))
		return
	}
	if !a.conversationAccessibleBy(c, conversationID, principal.UserID, organizationID) {
		writeError(c, http.StatusNotFound, fmt.Errorf("conversation not found"))
		return
	}
	var body struct {
		Feedback *string `json:"feedback"`
	}
	if !decodeJSON(c, &body) {
		return
	}
	if body.Feedback == nil || (*body.Feedback != "positive" && *body.Feedback != "negative") {
		writeError(c, http.StatusBadRequest, fmt.Errorf("feedback must be positive or negative"))
		return
	}
	messageID, err := a.assistantUIMessageRecordID(c, conversationID, messageKey)
	if err == sql.ErrNoRows {
		writeError(c, http.StatusNotFound, fmt.Errorf("message not found"))
		return
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	result, err := a.DB.ExecContext(c, `UPDATE messages SET feedback = $3, updated_at = now() WHERE id = $1 AND conversation_id = $2 AND role = 'assistant'`, messageID, conversationID, *body.Feedback)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if affected, _ := result.RowsAffected(); affected == 0 {
		writeError(c, http.StatusNotFound, fmt.Errorf("message not found"))
		return
	}
	c.Status(http.StatusNoContent)
}

func assistantUIText(message map[string]any) string {
	parts, _ := message["parts"].([]any)
	var builder strings.Builder
	for _, raw := range parts {
		part, _ := raw.(map[string]any)
		// The model's thinking is shown, but it is not part of the answer.
		if part["type"] == "reasoning" {
			continue
		}
		if text, ok := part["text"].(string); ok {
			builder.WriteString(text)
		}
	}
	return builder.String()
}

func assistantUIMessageRunStatus(message map[string]any) string {
	metadata, _ := message["metadata"].(map[string]any)
	status, _ := metadata["runStatus"].(string)
	switch status {
	case "running", "requires-action", "complete", "incomplete", "error":
		return status
	default:
		return "complete"
	}
}

func firstAssistantUIString(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return value
		}
	}
	return ""
}

func dereferenceAssistantUIParent(parent *any) any {
	if parent == nil {
		return nil
	}
	return *parent
}

func assistantUIParentUUID(parent any) (uuid.UUID, bool) {
	switch value := parent.(type) {
	case uuid.UUID:
		return value, value != uuid.Nil
	case *uuid.UUID:
		if value != nil && *value != uuid.Nil {
			return *value, true
		}
	}
	return uuid.Nil, false
}

func (a *App) conversationOwnedBy(ctx context.Context, conversationID, userID, organizationID uuid.UUID) bool {
	var exists bool
	if err := a.DB.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM conversations WHERE id = $1 AND user_id = $2 AND organization_id = $3)`, conversationID, userID, organizationID).Scan(&exists); err != nil {
		return false
	}
	return exists
}
