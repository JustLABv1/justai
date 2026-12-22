package models

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type User struct {
	ID              uuid.UUID  `json:"id"`
	Email           string     `json:"email"`
	DisplayName     string     `json:"displayName"`
	PlatformAdmin   bool       `json:"platformAdmin"`
	Status          string     `json:"status,omitempty"`
	SuspendedAt     *time.Time `json:"suspendedAt,omitempty"`
	SuspendedReason string     `json:"suspendedReason,omitempty"`
	SessionVersion  int        `json:"-"`
	LastLoginAt     *time.Time `json:"lastLoginAt,omitempty"`
	AvatarURL       string     `json:"avatarUrl,omitempty"`
	AvatarVersion   string     `json:"avatarVersion,omitempty"`
}

type Organization struct {
	ID     uuid.UUID `json:"id"`
	Name   string    `json:"name"`
	Slug   string    `json:"slug"`
	Role   string    `json:"role,omitempty"`
	Status string    `json:"status,omitempty"`
}

type Conversation struct {
	ID                 uuid.UUID         `json:"id"`
	UserID             uuid.UUID         `json:"-"`
	OrganizationID     uuid.UUID         `json:"-"`
	OwnerID            uuid.UUID         `json:"ownerId,omitempty"`
	Title              string            `json:"title"`
	Visibility         string            `json:"visibility,omitempty"`
	CanManage          bool              `json:"canManage"`
	Temporary          bool              `json:"temporary,omitempty"`
	ProjectID          *uuid.UUID        `json:"projectId,omitempty"`
	EndpointID         *uuid.UUID        `json:"endpointId,omitempty"`
	ChatModel          string            `json:"chatModel,omitempty"`
	AssistantID        *uuid.UUID        `json:"assistantId,omitempty"`
	AssistantVersionID *uuid.UUID        `json:"assistantVersionId,omitempty"`
	CreatedAt          time.Time         `json:"createdAt"`
	UpdatedAt          time.Time         `json:"updatedAt"`
	ArchivedAt         *time.Time        `json:"archivedAt,omitempty"`
	FolderID           *uuid.UUID        `json:"folderId,omitempty"`
	PinnedAt           *time.Time        `json:"pinnedAt,omitempty"`
	Tags               []ConversationTag `json:"tags,omitempty"`
	MessageCount       int               `json:"messageCount"`
}

type SavedAssistant struct {
	ID           uuid.UUID  `json:"id"`
	VersionID    uuid.UUID  `json:"versionId"`
	Version      int        `json:"version"`
	Name         string     `json:"name"`
	Description  string     `json:"description"`
	Icon         string     `json:"icon"`
	Visibility   string     `json:"visibility"`
	Instructions string     `json:"instructions"`
	EndpointID   *uuid.UUID `json:"endpointId,omitempty"`
	Model        string     `json:"model,omitempty"`
	UseMemory    bool       `json:"useMemory"`
	DeepContext  bool       `json:"deepContext"`
	CreatedAt    time.Time  `json:"createdAt"`
	UpdatedAt    time.Time  `json:"updatedAt"`
}

// Agent is the public first-class representation of both native saved
// assistants and remote A2A agents. Native agents continue to use the saved
// assistant tables so existing conversation/version pins remain stable.
type Agent struct {
	ID                   uuid.UUID       `json:"id"`
	Kind                 string          `json:"kind"`
	Name                 string          `json:"name"`
	Description          string          `json:"description"`
	Icon                 string          `json:"icon"`
	Visibility           string          `json:"visibility"`
	VersionID            *uuid.UUID      `json:"versionId,omitempty"`
	Version              int             `json:"version,omitempty"`
	Instructions         string          `json:"instructions,omitempty"`
	EndpointID           *uuid.UUID      `json:"endpointId,omitempty"`
	Model                string          `json:"model,omitempty"`
	UseMemory            bool            `json:"useMemory"`
	DeepContext          bool            `json:"deepContext"`
	ConnectionID         *uuid.UUID      `json:"connectionId,omitempty"`
	DelegationAgentIDs   []uuid.UUID     `json:"delegationAgentIds,omitempty"`
	Tools                AgentToolScope  `json:"tools"`
	AgentCard            json.RawMessage `json:"agentCard,omitempty"`
	Capabilities         json.RawMessage `json:"capabilities,omitempty"`
	Skills               json.RawMessage `json:"skills,omitempty"`
	Status               string          `json:"status"`
	CredentialConfigured bool            `json:"credentialConfigured"`
	CreatedAt            time.Time       `json:"createdAt"`
	UpdatedAt            time.Time       `json:"updatedAt"`
}

type AgentConnection struct {
	ID                   uuid.UUID       `json:"id"`
	OrganizationID       uuid.UUID       `json:"-"`
	ScopeType            string          `json:"scopeType"`
	ScopeID              uuid.UUID       `json:"scopeId"`
	Name                 string          `json:"name"`
	Protocol             string          `json:"protocol"`
	EndpointURL          string          `json:"endpointUrl"`
	AuthType             string          `json:"authType"`
	CredentialConfigured bool            `json:"credentialConfigured"`
	AgentCard            json.RawMessage `json:"agentCard"`
	Enabled              bool            `json:"enabled"`
	TrustedReadOnly      bool            `json:"trustedReadOnly"`
	LastTestedAt         *time.Time      `json:"lastTestedAt,omitempty"`
	LastError            string          `json:"lastError,omitempty"`
	CreatedAt            time.Time       `json:"createdAt"`
	UpdatedAt            time.Time       `json:"updatedAt"`
}

type AgentInputBinding struct {
	Name   string `json:"name"`
	Source string `json:"source"`
	NodeID string `json:"nodeId,omitempty"`
	Path   string `json:"path,omitempty"`
}

type AgentContextScope struct {
	KnowledgeSpaceIDs       []uuid.UUID `json:"knowledgeSpaceIds,omitempty"`
	KnowledgeSourceIDs      []uuid.UUID `json:"knowledgeSourceIds,omitempty"`
	RepositoryIDs           []uuid.UUID `json:"repositoryIds,omitempty"`
	NoteIDs                 []uuid.UUID `json:"noteIds,omitempty"`
	TranscriptionSessionIDs []uuid.UUID `json:"transcriptionSessionIds,omitempty"`
	MCPServerIDs            []uuid.UUID `json:"mcpServerIds,omitempty"`
	MCPTools                []string    `json:"mcpTools,omitempty"`
}

// AgentToolScope is the MCP access an agent brings to every run. Tool
// entries are qualified with their server ("<serverId>:<tool>"); a server
// without entries allows all of its tools.
type AgentToolScope struct {
	MCPServerIDs []uuid.UUID `json:"mcpServerIds"`
	MCPTools     []string    `json:"mcpTools"`
}

type AgentRetryPolicy struct {
	MaxAttempts int `json:"maxAttempts"`
}

type AgentWorkflowNode struct {
	OutputFormat       string              `json:"outputFormat,omitempty"`
	ID                 string              `json:"id"`
	Type               string              `json:"type"`
	AgentID            *uuid.UUID          `json:"agentId,omitempty"`
	Instruction        string              `json:"instruction"`
	InputBindings      []AgentInputBinding `json:"inputBindings,omitempty"`
	Context            AgentContextScope   `json:"context,omitempty"`
	DelegationAgentIDs []uuid.UUID         `json:"delegationAgentIds,omitempty"`
	ApprovalMode       string              `json:"approvalMode"`
	Retry              AgentRetryPolicy    `json:"retry,omitempty"`
	TimeoutSeconds     int                 `json:"timeoutSeconds,omitempty"`
}

type AgentWorkflowEdge struct {
	From string `json:"from"`
	To   string `json:"to"`
}

type AgentWorkflowDefinition struct {
	Nodes []AgentWorkflowNode `json:"nodes"`
	Edges []AgentWorkflowEdge `json:"edges"`
}

type AgentSchedule struct {
	Kind     string `json:"kind"`
	Unit     string `json:"unit,omitempty"`
	Interval int    `json:"interval,omitempty"`
	Weekday  int    `json:"weekday,omitempty"`
	Time     string `json:"time,omitempty"`
	Display  string `json:"display,omitempty"`
}

type AgentWorkflow struct {
	ID          uuid.UUID               `json:"id"`
	Name        string                  `json:"name"`
	Description string                  `json:"description"`
	Visibility  string                  `json:"visibility"`
	Definition  AgentWorkflowDefinition `json:"definition"`
	Schedule    AgentSchedule           `json:"schedule"`
	Timezone    string                  `json:"timezone"`
	Enabled     bool                    `json:"enabled"`
	LastRunAt   *time.Time              `json:"lastRunAt,omitempty"`
	NextRunAt   *time.Time              `json:"nextRunAt,omitempty"`
	CreatedAt   time.Time               `json:"createdAt"`
	UpdatedAt   time.Time               `json:"updatedAt"`
}

type AgentRun struct {
	UserID             uuid.UUID       `json:"-"`
	OrganizationID     uuid.UUID       `json:"-"`
	DefinitionSnapshot json.RawMessage `json:"-"`
	ID                 uuid.UUID       `json:"id"`
	WorkflowID         *uuid.UUID      `json:"workflowId,omitempty"`
	RootAgentID        *uuid.UUID      `json:"rootAgentId,omitempty"`
	ParentRunID        *uuid.UUID      `json:"parentRunId,omitempty"`
	ConversationID     *uuid.UUID      `json:"conversationId,omitempty"`
	SourceType         string          `json:"sourceType"`
	Status             string          `json:"status"`
	Input              json.RawMessage `json:"input"`
	Summary            string          `json:"summary"`
	Error              string          `json:"error,omitempty"`
	StartedAt          time.Time       `json:"startedAt"`
	FinishedAt         *time.Time      `json:"finishedAt,omitempty"`
	CreatedAt          time.Time       `json:"createdAt"`
	UpdatedAt          time.Time       `json:"updatedAt"`
	Nodes              []AgentRunNode  `json:"nodes,omitempty"`
	Approvals          []AgentApproval `json:"approvals,omitempty"`
	Artifacts          []AgentArtifact `json:"artifacts,omitempty"`
}

type AgentRunNode struct {
	ID             uuid.UUID       `json:"id"`
	RunID          uuid.UUID       `json:"runId"`
	NodeKey        string          `json:"nodeKey"`
	AgentID        *uuid.UUID      `json:"agentId,omitempty"`
	AgentVersionID *uuid.UUID      `json:"agentVersionId,omitempty"`
	Definition     json.RawMessage `json:"definition,omitempty"`
	Status         string          `json:"status"`
	Attempt        int             `json:"attempt"`
	Input          json.RawMessage `json:"input"`
	Output         json.RawMessage `json:"output"`
	Error          string          `json:"error,omitempty"`
	ProviderTaskID string          `json:"providerTaskId,omitempty"`
	StartedAt      *time.Time      `json:"startedAt,omitempty"`
	FinishedAt     *time.Time      `json:"finishedAt,omitempty"`
	UpdatedAt      time.Time       `json:"updatedAt"`
}

type AgentRunEvent struct {
	ID        int64           `json:"id"`
	RunID     uuid.UUID       `json:"runId"`
	NodeID    *uuid.UUID      `json:"nodeId,omitempty"`
	EventType string          `json:"eventType"`
	Payload   json.RawMessage `json:"payload"`
	CreatedAt time.Time       `json:"createdAt"`
}

type AgentApproval struct {
	ID           uuid.UUID       `json:"id"`
	RunID        uuid.UUID       `json:"runId"`
	NodeID       *uuid.UUID      `json:"nodeId,omitempty"`
	ActionType   string          `json:"actionType"`
	Action       json.RawMessage `json:"action"`
	ArgumentHash string          `json:"argumentHash"`
	Status       string          `json:"status"`
	Reason       string          `json:"reason,omitempty"`
	ExpiresAt    time.Time       `json:"expiresAt"`
	DecidedAt    *time.Time      `json:"decidedAt,omitempty"`
	CreatedAt    time.Time       `json:"createdAt"`
}

type AgentArtifact struct {
	ID        uuid.UUID       `json:"id"`
	RunID     uuid.UUID       `json:"runId"`
	NodeID    *uuid.UUID      `json:"nodeId,omitempty"`
	Name      string          `json:"name"`
	Kind      string          `json:"kind"`
	MimeType  string          `json:"mimeType"`
	Metadata  json.RawMessage `json:"metadata"`
	SizeBytes int64           `json:"sizeBytes"`
	SHA256    string          `json:"sha256,omitempty"`
	CreatedAt time.Time       `json:"createdAt"`
}

// Automation is a persisted, user-owned instruction that can be run on a
// schedule. MCP access is deliberately scoped per automation rather than
// inheriting every connection available in a workspace.
type Automation struct {
	ID           uuid.UUID  `json:"id"`
	WorkflowID   *uuid.UUID `json:"workflowId,omitempty"`
	Name         string     `json:"name"`
	Prompt       string     `json:"prompt"`
	AssistantID  *uuid.UUID `json:"assistantId,omitempty"`
	Schedule     string     `json:"schedule"`
	Timezone     string     `json:"timezone"`
	MCPServerIDs []string   `json:"mcpServerIds"`
	ApprovalMode string     `json:"approvalMode"`
	Enabled      bool       `json:"enabled"`
	LastRunAt    *time.Time `json:"lastRunAt,omitempty"`
	NextRunAt    *time.Time `json:"nextRunAt,omitempty"`
	CreatedAt    time.Time  `json:"createdAt"`
	UpdatedAt    time.Time  `json:"updatedAt"`
}

type AutomationRun struct {
	ID           uuid.UUID  `json:"id"`
	AutomationID uuid.UUID  `json:"automationId"`
	AgentRunID   *uuid.UUID `json:"agentRunId,omitempty"`
	Status       string     `json:"status"`
	Summary      string     `json:"summary"`
	StartedAt    time.Time  `json:"startedAt"`
	FinishedAt   *time.Time `json:"finishedAt,omitempty"`
}

type ConversationFolder struct {
	ID             uuid.UUID `json:"id"`
	Name           string    `json:"name"`
	Color          string    `json:"color"`
	OrganizationID uuid.UUID `json:"-"`
	CreatedAt      time.Time `json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
}

type ConversationTag struct {
	ID             uuid.UUID `json:"id"`
	Name           string    `json:"name"`
	Color          string    `json:"color"`
	OrganizationID uuid.UUID `json:"-"`
	CreatedAt      time.Time `json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
}

type Memory struct {
	ID             uuid.UUID `json:"id"`
	Content        string    `json:"content"`
	Source         string    `json:"source"`
	Enabled        bool      `json:"enabled"`
	OrganizationID uuid.UUID `json:"-"`
	CreatedAt      time.Time `json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
}

type Note struct {
	ID                   uuid.UUID  `json:"id"`
	OwnerID              uuid.UUID  `json:"ownerId,omitempty"`
	Visibility           string     `json:"visibility,omitempty"`
	CanManage            bool       `json:"canManage"`
	Title                string     `json:"title"`
	Content              string     `json:"content"`
	SourceConversationID *uuid.UUID `json:"sourceConversationId,omitempty"`
	PinnedAt             *time.Time `json:"pinnedAt,omitempty"`
	CreatedAt            time.Time  `json:"createdAt"`
	UpdatedAt            time.Time  `json:"updatedAt"`
}

type WorkspaceProject struct {
	ID             uuid.UUID `json:"id"`
	OwnerID        uuid.UUID `json:"ownerId,omitempty"`
	OrganizationID uuid.UUID `json:"-"`
	Name           string    `json:"name"`
	Description    string    `json:"description"`
	Visibility     string    `json:"visibility"`
	CanManage      bool      `json:"canManage"`
	CreatedAt      time.Time `json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
}

type PrivacySettings struct {
	ArchivedConversationRetentionDays int        `json:"archivedConversationRetentionDays"`
	KnowledgeRetentionDays            int        `json:"knowledgeRetentionDays"`
	TranscriptionRetentionDays        int        `json:"transcriptionRetentionDays"`
	UpdatedAt                         *time.Time `json:"updatedAt,omitempty"`
}

type GeneratedImage struct {
	ID         uuid.UUID  `json:"id"`
	EndpointID *uuid.UUID `json:"endpointId,omitempty"`
	Prompt     string     `json:"prompt"`
	Mode       string     `json:"mode"`
	MimeType   string     `json:"mimeType"`
	URL        string     `json:"url"`
	CreatedAt  time.Time  `json:"createdAt"`
}

type GeneratedPDF struct {
	ID        uuid.UUID `json:"id"`
	URL       string    `json:"url"`
	Filename  string    `json:"filename"`
	Title     string    `json:"title"`
	MimeType  string    `json:"mimeType"`
	Size      int64     `json:"size"`
	CreatedAt time.Time `json:"createdAt"`
}

type GeneratedFile struct {
	ID        uuid.UUID `json:"id"`
	URL       string    `json:"url"`
	Filename  string    `json:"filename"`
	Title     string    `json:"title"`
	MimeType  string    `json:"mimeType"`
	Size      int64     `json:"size"`
	CreatedAt time.Time `json:"createdAt"`
}

type Message struct {
	ID             uuid.UUID  `json:"id"`
	ConversationID uuid.UUID  `json:"conversationId"`
	Role           string     `json:"role"`
	Content        string     `json:"content"`
	Citations      []Citation `json:"citations,omitempty"`
	CreatedAt      time.Time  `json:"createdAt"`
}

type Endpoint struct {
	ID                   uuid.UUID       `json:"id"`
	ScopeType            string          `json:"scopeType"`
	ScopeID              *uuid.UUID      `json:"scopeId,omitempty"`
	EndpointKind         string          `json:"endpointKind"`
	ProviderType         string          `json:"providerType"`
	Name                 string          `json:"name"`
	BaseURL              string          `json:"baseUrl"`
	APIPath              string          `json:"apiPath,omitempty"`
	APIVersion           string          `json:"apiVersion,omitempty"`
	ChatModel            string          `json:"chatModel,omitempty"`
	VisionModel          string          `json:"visionModel,omitempty"`
	ImageModel           string          `json:"imageModel,omitempty"`
	EmbeddingModel       string          `json:"embeddingModel,omitempty"`
	TranscriptionModel   string          `json:"transcriptionModel,omitempty"`
	DiarizationModel     string          `json:"diarizationModel,omitempty"`
	SpeechModel          string          `json:"speechModel,omitempty"`
	LogoURL              string          `json:"logoUrl,omitempty"`
	Capabilities         json.RawMessage `json:"capabilities"`
	CredentialConfigured bool            `json:"credentialConfigured"`
	Enabled              bool            `json:"enabled"`
	IsDefault            bool            `json:"isDefault"`
	TimeoutSeconds       int             `json:"timeoutSeconds"`
	MaxOutputTokens      int             `json:"maxOutputTokens"`
	Temperature          float64         `json:"temperature"`
	LastTestedAt         *time.Time      `json:"lastTestedAt,omitempty"`
	LastTestOK           *bool           `json:"lastTestOk,omitempty"`
	LastTestError        string          `json:"lastTestError,omitempty"`
	LastTestResults      json.RawMessage `json:"lastTestResults,omitempty"`
	// ChatGPTPlan is set only on ChatGPT plan endpoints.
	ChatGPTPlan *ChatGPTPlanStatus `json:"chatgptPlan,omitempty"`
	CreatedAt   time.Time          `json:"createdAt"`
	UpdatedAt   time.Time          `json:"updatedAt"`
}

// ChatGPTPlanStatus is what JustAI knows about a ChatGPT plan's use: OpenAI
// does not report the remaining quota, so these are JustAI's own requests and
// the last time OpenAI refused one because the usage limit was reached.
type ChatGPTPlanStatus struct {
	LimitReachedAt *time.Time            `json:"limitReachedAt,omitempty"`
	Today          ChatGPTPlanUsageTotal `json:"today"`
	Last7Days      ChatGPTPlanUsageTotal `json:"last7Days"`
	Last30Days     ChatGPTPlanUsageTotal `json:"last30Days"`
}

type ChatGPTPlanUsageTotal struct {
	Requests     int64 `json:"requests"`
	InputTokens  int64 `json:"inputTokens"`
	OutputTokens int64 `json:"outputTokens"`
	// CachedInputTokens is the part of InputTokens OpenAI served from its
	// prompt cache.
	CachedInputTokens int64 `json:"cachedInputTokens"`
}

type TranscriptionSession struct {
	ID                    uuid.UUID  `json:"id"`
	UserID                uuid.UUID  `json:"-"`
	OrganizationID        uuid.UUID  `json:"-"`
	Title                 string     `json:"title"`
	Kind                  string     `json:"kind"`
	Status                string     `json:"status"`
	TranscriptionEndpoint *uuid.UUID `json:"transcriptionEndpointId,omitempty"`
	DiarizationEndpoint   *uuid.UUID `json:"diarizationEndpointId,omitempty"`
	GrammarEndpoint       *uuid.UUID `json:"grammarEndpointId,omitempty"`
	TranscriptionModel    string     `json:"transcriptionModel,omitempty"`
	DiarizationModel      string     `json:"diarizationModel,omitempty"`
	GrammarModel          string     `json:"grammarModel,omitempty"`
	Language              string     `json:"language"`
	RecordAudio           bool       `json:"recordAudio"`
	PolishStatus          string     `json:"polishStatus"`
	JoinCode              string     `json:"joinCode,omitempty"`
	StartedAt             *time.Time `json:"startedAt,omitempty"`
	EndedAt               *time.Time `json:"endedAt,omitempty"`
	CreatedAt             time.Time  `json:"createdAt"`
	UpdatedAt             time.Time  `json:"updatedAt"`
	ArchivedAt            *time.Time `json:"archivedAt,omitempty"`
	DoneAt                *time.Time `json:"doneAt,omitempty"`
	SourceCount           int        `json:"sourceCount"`
	SegmentCount          int        `json:"segmentCount"`
	// Bundestag: a sitting of the Bundestag (imported from its protocol, captured
	// with its agenda or following its plan) or the transcript of one of its items.
	Bundestag bool `json:"bundestag,omitempty"`
}

type TranscriptionSource struct {
	ID              uuid.UUID `json:"id"`
	SessionID       uuid.UUID `json:"sessionId"`
	Name            string    `json:"name"`
	Kind            string    `json:"kind"`
	DeviceLabel     string    `json:"deviceLabel,omitempty"`
	Protocol        string    `json:"protocol,omitempty"`
	Platform        string    `json:"platform,omitempty"`
	TransportStatus string    `json:"transportStatus,omitempty"`
	// BotJoinStatus and BotJoinError: what the meeting-bot service reports for a bot
	// that joined the meeting automatically (starting, connecting, joining, in_call,
	// ended, failed).
	BotJoinStatus    string     `json:"botJoinStatus,omitempty"`
	BotJoinError     string     `json:"botJoinError,omitempty"`
	ReconnectCount   int        `json:"reconnectCount,omitempty"`
	LastError        string     `json:"lastError,omitempty"`
	Status           string     `json:"status"`
	ClockOffsetMs    int64      `json:"clockOffsetMs"`
	ConnectedAt      *time.Time `json:"connectedAt,omitempty"`
	LastSeenAt       *time.Time `json:"lastSeenAt,omitempty"`
	ScheduledStartAt *time.Time `json:"scheduledStartAt,omitempty"`
	ScheduledEndAt   *time.Time `json:"scheduledEndAt,omitempty"`
	// StartMode is "at_time" or "when_live" (watch from ScheduledStartAt until speech is heard).
	// These are always sent (even when empty) so that clearing one reaches open sessions.
	StartMode          string `json:"startMode"`
	SilenceStopSeconds int    `json:"silenceStopSeconds"`
	PlanFollow         bool   `json:"planFollow"`
	PlanKey            string `json:"planKey"`
	// CaptureScope is "topics" when only selected agenda items are captured.
	CaptureScope string `json:"captureScope"`
	// Alert is a human-readable heads-up about schedule changes or a missed capture.
	Alert       string  `json:"alert"`
	SignalLevel float64 `json:"signalLevel"`
	// Stream outages: InterruptedAt is set while a connected capture reconnects;
	// EndReason is "aborted" when the capture ended because the stream did not come back.
	InterruptedAt *time.Time      `json:"interruptedAt,omitempty"`
	OutageCount   int             `json:"outageCount,omitempty"`
	OutageSeconds int             `json:"outageSeconds,omitempty"`
	EndReason     string          `json:"endReason,omitempty"`
	OutageHistory json.RawMessage `json:"outageHistory,omitempty"`
}

type TranscriptionStreamSource struct {
	SourceID              uuid.UUID  `json:"sourceId"`
	Protocol              string     `json:"protocol"`
	Status                string     `json:"status"`
	ReconnectCount        int        `json:"reconnectCount"`
	LastError             string     `json:"lastError,omitempty"`
	LastSeenAt            *time.Time `json:"lastSeenAt,omitempty"`
	ScheduledStartAt      *time.Time `json:"scheduledStartAt,omitempty"`
	ScheduledEndAt        *time.Time `json:"scheduledEndAt,omitempty"`
	ReconnectGraceSeconds int        `json:"reconnectGraceSeconds"`
}

type TranscriptionBotSource struct {
	SourceID   uuid.UUID  `json:"sourceId"`
	Platform   string     `json:"platform"`
	Status     string     `json:"status"`
	LastSeenAt *time.Time `json:"lastSeenAt,omitempty"`
}

type TranscriptionSpeaker struct {
	VoiceHint   string    `json:"voiceHint,omitempty"`
	ID          uuid.UUID `json:"id"`
	SessionID   uuid.UUID `json:"sessionId"`
	Label       string    `json:"label"`
	DisplayName string    `json:"displayName,omitempty"`
	Color       string    `json:"color"`
	// NameSource is "manual" or "ai" once DisplayName was set; empty for
	// speakers that were never named.
	NameSource           string  `json:"nameSource,omitempty"`
	SuggestedName        string  `json:"suggestedName,omitempty"`
	SuggestionConfidence float64 `json:"suggestionConfidence,omitempty"`
	SuggestionEvidence   string  `json:"suggestionEvidence,omitempty"`
	// Profile is the speaker library entry this speaker resolves to for the
	// viewer: confirmed by someone, or matched by name.
	Profile *SpeakerProfileRef `json:"profile,omitempty"`
	// Voice is the library profile the speaker's voice was recognized as, to
	// compare with the name from other sources.
	Voice *SpeakerVoiceRef `json:"voice,omitempty"`
	// Sources lists the name each source gave the speaker.
	Sources []SpeakerNameSource `json:"sources,omitempty"`
}

type SpeakerNameSource struct {
	Source     string  `json:"source"`
	Name       string  `json:"name"`
	Confidence float64 `json:"confidence,omitempty"`
	Evidence   string  `json:"evidence,omitempty"`
}

type SpeakerVoiceRef struct {
	ProfileID uuid.UUID `json:"profileId"`
	Name      string    `json:"name"`
	Scope     string    `json:"scope"`
	Score     float64   `json:"score"`
}

type SpeakerProfileRef struct {
	ID        uuid.UUID `json:"id"`
	Scope     string    `json:"scope"`
	Confirmed bool      `json:"confirmed"`
}

type TranscriptionSegment struct {
	ID               uuid.UUID   `json:"id"`
	SessionID        uuid.UUID   `json:"sessionId"`
	SourceID         *uuid.UUID  `json:"sourceId,omitempty"`
	SpeakerID        *uuid.UUID  `json:"speakerId,omitempty"`
	Text             string      `json:"text"`
	RawText          string      `json:"rawText,omitempty"`
	PolishedText     *string     `json:"polishedText,omitempty"`
	EditedText       *string     `json:"editedText,omitempty"`
	StartOffsetMs    int64       `json:"startOffsetMs"`
	EndOffsetMs      int64       `json:"endOffsetMs"`
	Confidence       *float64    `json:"confidence,omitempty"`
	SignalQuality    *float64    `json:"signalQuality,omitempty"`
	Canonical        bool        `json:"canonical"`
	HeardBySourceIDs []uuid.UUID `json:"heardBySourceIds,omitempty"`
	CreatedAt        time.Time   `json:"createdAt"`
	UpdatedAt        time.Time   `json:"updatedAt"`
}

type TranscriptionAnnotation struct {
	ID            uuid.UUID  `json:"id"`
	SessionID     uuid.UUID  `json:"sessionId"`
	UserID        uuid.UUID  `json:"-"`
	SegmentID     *uuid.UUID `json:"segmentId,omitempty"`
	Kind          string     `json:"kind"`
	Note          string     `json:"note,omitempty"`
	StartOffsetMs int64      `json:"startOffsetMs"`
	EndOffsetMs   int64      `json:"endOffsetMs"`
	Resolved      bool       `json:"resolved"`
	CreatedAt     time.Time  `json:"createdAt"`
	UpdatedAt     time.Time  `json:"updatedAt"`
}

type TranscriptionInsightChapter struct {
	Title         string `json:"title"`
	Summary       string `json:"summary,omitempty"`
	StartOffsetMs int64  `json:"startOffsetMs"`
}

type TranscriptionSummaryOmission struct {
	SegmentIDs    []string `json:"segmentIds"`
	Reason        string   `json:"reason"`
	Text          string   `json:"text"`
	Speaker       string   `json:"speaker"`
	StartOffsetMs int64    `json:"startOffsetMs"`
	EndOffsetMs   int64    `json:"endOffsetMs"`
}

type TranscriptionSummaryCustomization struct {
	TemplateRevision       string                         `json:"templateRevision,omitempty"`
	RulesOverridden        bool                           `json:"rulesOverridden,omitempty"`
	InstructionsOverridden bool                           `json:"instructionsOverridden,omitempty"`
	TemplateID             string                         `json:"templateId"`
	TemplateName           string                         `json:"templateName,omitempty"`
	ExclusionRules         string                         `json:"exclusionRules,omitempty"`
	RestoredSegmentIDs     []string                       `json:"restoredSegmentIds,omitempty"`
	AutomaticOmissions     []TranscriptionSummaryOmission `json:"automaticOmissions,omitempty"`
	Instructions           string                         `json:"instructions"`
	ExcludedSegmentIDs     []string                       `json:"excludedSegmentIds"`
}

type TranscriptionInsights struct {
	Customization TranscriptionSummaryCustomization `json:"customization"`
	SessionID     uuid.UUID                         `json:"sessionId"`
	Status        string                            `json:"status"`
	Language      string                            `json:"language"`
	Summary       string                            `json:"summary,omitempty"`
	Chapters      []TranscriptionInsightChapter     `json:"chapters,omitempty"`
	Topics        []string                          `json:"topics,omitempty"`
	ActionItems   []string                          `json:"actionItems,omitempty"`
	Error         string                            `json:"error,omitempty"`
	GeneratedAt   *time.Time                        `json:"generatedAt,omitempty"`
	UpdatedAt     time.Time                         `json:"updatedAt"`
	// Progress says how far a summary being written has come.
	Progress *TranscriptionInsightProgress `json:"progress,omitempty"`
}

// TranscriptionInsightProgress: stage is preparing, selecting (applying the rules on
// what to leave out), reading (window Done+1 of Total, FromMs to ToMs) or writing
// (bringing the windows together). Found holds chapter titles found so far.
type TranscriptionInsightProgress struct {
	Stage   string   `json:"stage"`
	Done    int      `json:"done"`
	Total   int      `json:"total"`
	FromMs  int64    `json:"fromMs,omitempty"`
	ToMs    int64    `json:"toMs,omitempty"`
	Found   []string `json:"found,omitempty"`
	Omitted int      `json:"omitted,omitempty"`
}

type TranscriptionRecording struct {
	PlaybackURL string     `json:"playbackUrl,omitempty"`
	ID          uuid.UUID  `json:"id"`
	SessionID   uuid.UUID  `json:"sessionId"`
	SourceID    uuid.UUID  `json:"sourceId"`
	MimeType    string     `json:"mimeType"`
	Bytes       int64      `json:"bytes"`
	ExpiresAt   *time.Time `json:"expiresAt,omitempty"`
	CompletedAt *time.Time `json:"completedAt,omitempty"`
}

type TranscriptionVideoParallelProgress struct {
	Strategy        string                             `json:"strategy,omitempty"`
	Phase           string                             `json:"phase,omitempty"`
	ChunkDurationMs int64                              `json:"chunkDurationMs,omitempty"`
	OverlapMs       int64                              `json:"overlapMs,omitempty"`
	WorkerCount     int                                `json:"workerCount,omitempty"`
	SliceCount      int                                `json:"sliceCount,omitempty"`
	CompletedSlices int                                `json:"completedSlices,omitempty"`
	PreviewSegments []TranscriptionVideoPreviewSegment `json:"previewSegments,omitempty"`
}

type TranscriptionVideoPreviewSegment struct {
	StartOffsetMs int64  `json:"startOffsetMs"`
	EndOffsetMs   int64  `json:"endOffsetMs"`
	Text          string `json:"text"`
}

type TranscriptionVideoWorkerStatus struct {
	Capacity           int     `json:"capacity"`
	Active             int     `json:"active"`
	Queued             int     `json:"queued"`
	QueuePosition      int     `json:"queuePosition,omitempty"`
	UtilizationPercent float64 `json:"utilizationPercent"`
	SliceWorkersPerJob int     `json:"sliceWorkersPerJob"`
}

type TranscriptionVideoPipelineStep struct {
	Key         string                              `json:"key"`
	Status      string                              `json:"status"`
	StartedAt   *time.Time                          `json:"startedAt,omitempty"`
	CompletedAt *time.Time                          `json:"completedAt,omitempty"`
	DurationMs  int64                               `json:"durationMs,omitempty"`
	Error       string                              `json:"error,omitempty"`
	Parallel    *TranscriptionVideoParallelProgress `json:"parallel,omitempty"`
}

type TranscriptionVideoUpload struct {
	ID            uuid.UUID                        `json:"id"`
	SessionID     uuid.UUID                        `json:"sessionId"`
	FileName      string                           `json:"fileName"`
	MimeType      string                           `json:"mimeType"`
	ExpectedBytes int64                            `json:"expectedBytes"`
	Bytes         int64                            `json:"bytes"`
	PartSize      int64                            `json:"partSize"`
	PartCount     int                              `json:"partCount"`
	Status        string                           `json:"status"`
	Progress      int                              `json:"progress"`
	Stage         string                           `json:"stage,omitempty"`
	DurationMs    int64                            `json:"durationMs,omitempty"`
	Error         string                           `json:"error,omitempty"`
	Pipeline      []TranscriptionVideoPipelineStep `json:"pipeline,omitempty"`
	CreatedAt     time.Time                        `json:"createdAt"`
	UpdatedAt     time.Time                        `json:"updatedAt"`
	CompletedAt   *time.Time                       `json:"completedAt,omitempty"`
	ExpiresAt     *time.Time                       `json:"expiresAt,omitempty"`
	PlaybackURL   string                           `json:"playbackUrl,omitempty"`
	WorkerStatus  *TranscriptionVideoWorkerStatus  `json:"workerStatus,omitempty"`
}

type KnowledgeSource struct {
	ID           uuid.UUID `json:"id"`
	ScopeType    string    `json:"scopeType"`
	ScopeID      uuid.UUID `json:"scopeId"`
	ContextScope string    `json:"contextScope,omitempty"`
	Title        string    `json:"title"`
	SourceType   string    `json:"sourceType"`
	SourceURL    string    `json:"sourceUrl,omitempty"`
	MimeType     string    `json:"mimeType,omitempty"`
	Status       string    `json:"status"`
	Error        string    `json:"error,omitempty"`
	Progress     int       `json:"progress,omitempty"`
	Stage        string    `json:"stage,omitempty"`
	CreatedAt    time.Time `json:"createdAt"`
	UpdatedAt    time.Time `json:"updatedAt"`
}

// KnowledgeItem is the normalized catalog representation shared by the
// Knowledge workspace and automatic context resolver. The native resource
// tables remain authoritative for content and type-specific fields.
type KnowledgeItem struct {
	ID             uuid.UUID       `json:"id"`
	OrganizationID uuid.UUID       `json:"-"`
	OwnerID        *uuid.UUID      `json:"ownerId,omitempty"`
	ResourceType   string          `json:"resourceType"`
	ResourceID     uuid.UUID       `json:"resourceId"`
	Title          string          `json:"title"`
	Visibility     string          `json:"visibility"`
	Status         string          `json:"status"`
	Metadata       json.RawMessage `json:"metadata,omitempty"`
	SpaceIDs       []uuid.UUID     `json:"spaceIds,omitempty"`
	CreatedAt      time.Time       `json:"createdAt"`
	UpdatedAt      time.Time       `json:"updatedAt"`
}

type KnowledgeItemDetail struct {
	KnowledgeItem
	Content             string                    `json:"content,omitempty"`
	SourceURL           string                    `json:"sourceUrl,omitempty"`
	MIMEType            string                    `json:"mimeType,omitempty"`
	Provider            string                    `json:"provider,omitempty"`
	RepositoryURL       string                    `json:"repositoryUrl,omitempty"`
	Ref                 string                    `json:"ref,omitempty"`
	IncludePatterns     []string                  `json:"includePatterns,omitempty"`
	ExcludePatterns     []string                  `json:"excludePatterns,omitempty"`
	MaxFileBytes        int64                     `json:"maxFileBytes,omitempty"`
	MaxFileSizeBytes    int64                     `json:"maxFileSizeBytes,omitempty"`
	HonorGitignore      bool                      `json:"honorGitignore,omitempty"`
	SyncIntervalMinutes int                       `json:"syncIntervalMinutes,omitempty"`
	NextSyncAt          *time.Time                `json:"nextSyncAt,omitempty"`
	Locator             string                    `json:"locator,omitempty"`
	Files               []KnowledgeRepositoryFile `json:"files,omitempty"`
}

type KnowledgeRepositoryFile struct {
	Path      string    `json:"path"`
	SourceID  uuid.UUID `json:"sourceId"`
	URL       string    `json:"url,omitempty"`
	Status    string    `json:"status"`
	SizeBytes int64     `json:"sizeBytes"`
}

type KnowledgeSpace struct {
	ID          uuid.UUID  `json:"id"`
	ParentID    *uuid.UUID `json:"parentId,omitempty"`
	Name        string     `json:"name"`
	Description string     `json:"description"`
	Visibility  string     `json:"visibility"`
	CanManage   bool       `json:"canManage"`
	ItemCount   int        `json:"itemCount"`
	CreatedAt   time.Time  `json:"createdAt"`
	UpdatedAt   time.Time  `json:"updatedAt"`
}

type ResolvedContextSummary struct {
	SpaceIDs       []uuid.UUID `json:"spaceIds,omitempty"`
	SpaceNames     []string    `json:"spaceNames,omitempty"`
	ItemCount      int         `json:"itemCount"`
	PassageCount   int         `json:"passageCount"`
	Status         string      `json:"status"`
	RoutingVersion string      `json:"routingVersion,omitempty"`
}

type RepositoryContext struct {
	ID                  uuid.UUID  `json:"id"`
	ConversationID      *uuid.UUID `json:"conversationId,omitempty"`
	ScopeType           string     `json:"scopeType"`
	ScopeID             uuid.UUID  `json:"scopeId"`
	Provider            string     `json:"provider"`
	RepositoryURL       string     `json:"repositoryUrl"`
	Owner               string     `json:"owner"`
	Repository          string     `json:"repository"`
	Ref                 string     `json:"ref"`
	ResolvedRef         string     `json:"resolvedRef,omitempty"`
	Title               string     `json:"title"`
	ContextScope        string     `json:"contextScope,omitempty"`
	Status              string     `json:"status"`
	Error               string     `json:"error,omitempty"`
	FileCount           int        `json:"fileCount"`
	ReadyFileCount      int        `json:"readyFileCount"`
	SkippedFileCount    int        `json:"skippedFileCount"`
	TotalBytes          int64      `json:"totalBytes"`
	Progress            int        `json:"progress"`
	IncludePatterns     []string   `json:"includePatterns,omitempty"`
	ExcludePatterns     []string   `json:"excludePatterns,omitempty"`
	MaxFileBytes        int64      `json:"maxFileBytes"`
	MaxFileSizeBytes    int64      `json:"maxFileSizeBytes,omitempty"`
	HonorGitignore      bool       `json:"honorGitignore"`
	SyncIntervalMinutes int        `json:"syncIntervalMinutes"`
	NextSyncAt          *time.Time `json:"nextSyncAt,omitempty"`
	CreatedAt           time.Time  `json:"createdAt"`
	UpdatedAt           time.Time  `json:"updatedAt"`
}

type MCPServer struct {
	ID                   uuid.UUID       `json:"id"`
	ScopeType            string          `json:"scopeType"`
	ScopeID              *uuid.UUID      `json:"scopeId,omitempty"`
	Name                 string          `json:"name"`
	IconURL              string          `json:"iconUrl,omitempty"`
	EndpointURL          string          `json:"endpointUrl"`
	AuthType             string          `json:"authType"`
	CredentialConfigured bool            `json:"credentialConfigured"`
	Enabled              bool            `json:"enabled"`
	AllowedTools         json.RawMessage `json:"allowedTools"`
	DeniedTools          json.RawMessage `json:"deniedTools"`
	TrustedReadOnly      bool            `json:"trustedReadOnly"`
	AutoDiscover         bool            `json:"autoDiscover"`
	OAuthExpiresAt       *time.Time      `json:"oauthExpiresAt,omitempty"`
	LastTestedAt         *time.Time      `json:"lastTestedAt,omitempty"`
	LastError            string          `json:"lastError,omitempty"`
	ProtocolVersion      string          `json:"protocolVersion,omitempty"`
	ToolCount            int             `json:"toolCount"`
	CreatedAt            time.Time       `json:"createdAt"`
	UpdatedAt            time.Time       `json:"updatedAt"`
}

type Citation struct {
	Kind       string    `json:"kind,omitempty"`
	ResourceID uuid.UUID `json:"resourceId,omitempty"`
	SourceID   uuid.UUID `json:"sourceId,omitempty"`
	Title      string    `json:"title"`
	ChunkIndex int       `json:"chunkIndex,omitempty"`
	Locator    string    `json:"locator,omitempty"`
	Snippet    string    `json:"snippet"`
	// ContextOrigin records whether a source was deliberately selected for this
	// conversation or was found by automatic retrieval.
	ContextOrigin string `json:"contextOrigin,omitempty"`
	// PromptText keeps the complete retrieved chunk in memory for the provider
	// prompt. It is intentionally excluded from API responses and persistence;
	// Snippet remains the compact UI citation representation.
	PromptText string `json:"-"`
}

type ConversationContext struct {
	KnowledgeSources      []KnowledgeSource      `json:"knowledgeSources"`
	Repositories          []RepositoryContext    `json:"repositories"`
	MCPServers            []MCPServer            `json:"mcpServers"`
	TranscriptionSessions []TranscriptionSession `json:"transcriptionSessions"`
	Notes                 []Note                 `json:"notes,omitempty"`
	Project               *WorkspaceProject      `json:"project,omitempty"`
}

type SocketEnvelope struct {
	Type      string `json:"type"`
	RequestID string `json:"requestId,omitempty"`
	Sequence  int64  `json:"sequence,omitempty"`
	Data      any    `json:"data,omitempty"`
}

// TranscriptionTopic is one agenda item of a live session. Offsets are milliseconds on
// the source's timeline, like transcript segments.
type TranscriptionTopic struct {
	ID             uuid.UUID  `json:"id"`
	SessionID      uuid.UUID  `json:"sessionId"`
	SourceID       *uuid.UUID `json:"sourceId,omitempty"`
	Key            string     `json:"key"`
	Order          int        `json:"order"`
	Kind           string     `json:"kind"`
	Label          string     `json:"label"`
	Title          string     `json:"title"`
	PlannedStartAt *time.Time `json:"plannedStartAt,omitempty"`
	PlannedEndAt   *time.Time `json:"plannedEndAt,omitempty"`
	// OriginalStartAt is the first planned start when the published plan moved the item.
	OriginalStartAt *time.Time `json:"originalStartAt,omitempty"`
	PlanChangedAt   *time.Time `json:"planChangedAt,omitempty"`
	// CalledAt is when the chair called the item up (wall clock), unset when it was
	// found only afterwards.
	CalledAt        *time.Time `json:"calledAt,omitempty"`
	Status          string     `json:"status"` // planned, active or done
	StartedOffsetMs *int64     `json:"startedOffsetMs,omitempty"`
	EndedOffsetMs   *int64     `json:"endedOffsetMs,omitempty"`
	DetectedBy      string     `json:"detectedBy,omitempty"`
	Starred         bool       `json:"starred"`
	Summary         string     `json:"summary,omitempty"`
	SummaryStatus   string     `json:"summaryStatus"`
	SummaryError    string     `json:"summaryError,omitempty"`
	// TranscriptSessionID is the topic's own transcript, made once the topic finished.
	TranscriptSessionID *uuid.UUID `json:"transcriptSessionId,omitempty"`
	// Recorded: the topic has transcript lines. Items called up while only other topics
	// were being recorded have none.
	Recorded bool `json:"recorded"`
	// BoundaryProposal is an AI suggestion, waiting for the user, that a later agenda
	// item began inside this topic.
	BoundaryProposal *TopicBoundaryProposal `json:"boundaryProposal,omitempty"`
	UpdatedAt        time.Time              `json:"updatedAt"`
}

// TopicBoundaryProposal: TopicID began at OffsetMs. Applied at Deadline unless the user
// decides first; without a deadline (the sitting asks for confirmation) it waits.
type TopicBoundaryProposal struct {
	TopicID  uuid.UUID  `json:"topicId"`
	OffsetMs int64      `json:"offsetMs"`
	Quote    string     `json:"quote"`
	Reason   string     `json:"reason"`
	Deadline *time.Time `json:"deadline,omitempty"`
}
