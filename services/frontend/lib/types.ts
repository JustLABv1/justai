export type ViewId =
  | "tools"
  | "templates"
  | "prompts"
  | "chat"
  | "transcription"
  | "video-transcription"
  | "speaker-library"
  | "bundestag"
  | "endpoints"
  | "knowledge"
  | "automations"
  | "agents"
  | "mcp"
  | "notes"
  | "memory"
  | "assistants"
  | "settings"
  | "admin"
  | "profile"
  | "help"

export type SettingsTab =
  | "lifecycle"
  | "workspace"
  | "endpoints"
  | "knowledge"
  | "mcp"
  | "git"
  | "mattermost"
  | "members"
  | "privacy"
  | "admin"

export type AdminTab =
  | "overview"
  | "users"
  | "workspaces"
  | "endpoints"
  | "mcp"
  | "controls"
  | "authentication"
  | "email"
  | "services"
  | "transcription"
  | "announcements"
  | "health"
  | "analytics"
  | "audit"
  | "storage"
  | "backup"
  | "api-tokens"

export type AgentTab = "tasks" | "approvals" | "routines" | "agents"

export type PlatformSettings = {
  loginEnabled: boolean
  localAuthEnabled: boolean
  signupEnabled: boolean
  aiEnabled: boolean
  voiceEnabled: boolean
  transcriptionEnabled: boolean
  mcpEnabled: boolean
  agentsEnabled: boolean
  /** Opt-in: past sittings, debate search, protocol matching, topic subscriptions. */
  bundestagEnabled: boolean
  /** Opt-in: personal endpoints that use a person's own ChatGPT plan. */
  chatgptEnabled: boolean
  /** Opt-in: personal API tokens and the OpenAI-compatible API. */
  apiAccessEnabled: boolean
  knowledgeEnabled: boolean
  attachmentsEnabled: boolean
  maintenanceMessage: string
  /** Replaces the interface with the maintenance page for everyone but platform administrators. */
  maintenanceEnabled: boolean
  maintenanceTitle: string
  maintenanceLinks: MaintenanceLink[]
  updatedAt?: string | null
}

export type MaintenanceLink = { label: string; url: string }

export type MaintenanceInfo = {
  enabled: boolean
  title: string
  message: string
  links: MaintenanceLink[]
}

export type AdminAnalyticsSummary = {
  requests: number
  succeeded: number
  failed: number
  cancelled: number
  averageLatencyMs: number
  p95LatencyMs: number
  averageTtftMs: number
  inputTokens: number | null
  outputTokens: number | null
  totalTokens: number | null
  toolCalls: number
}

export type AdminAnalyticsDay = {
  date: string
  requests: number
  succeeded: number
  failed: number
  cancelled: number
  averageLatencyMs: number
  toolCalls: number
  inputTokens: number | null
  outputTokens: number | null
  totalTokens: number | null
}

export type AdminAnalyticsEndpoint = {
  endpointId: string
  endpointName: string
  model: string
  requests: number
  errors: number
  averageLatencyMs: number
}

export type TranscriptionWorkerAnalyticsDay = {
  date: string
  total: number
  completed: number
  failed: number
  cancelled: number
}

export type TranscriptionWorkerAnalytics = {
  capacity: number
  active: number
  queued: number
  utilizationPercent: number
  sliceWorkersPerJob: number
  activeSliceWorkers: number
  totalJobs: number
  completedJobs: number
  failedJobs: number
  cancelledJobs: number
  audioHoursProcessed: number
  averageQueueWaitMs: number
  p95QueueWaitMs: number
  averageProcessingMs: number
  p95ProcessingMs: number
  periodDays: number
  timeSeries: TranscriptionWorkerAnalyticsDay[]
}

export type AdminAnalyticsResponse = {
  summary: AdminAnalyticsSummary
  byEndpoint: AdminAnalyticsEndpoint[]
  timeSeries: AdminAnalyticsDay[]
  transcriptionWorkers: TranscriptionWorkerAnalytics
}

export type PlatformHealth = {
  database: { ok: boolean }
  workers: {
    rag: boolean
    transcription: boolean
    agents: boolean
    details?: Array<{
      name: string
      healthy: boolean
      started: boolean
      lastHeartbeat?: string
      heartbeatAgeSeconds: number
      lastError?: string
    }>
  }
  providers: {
    ok: boolean
    total: number
    enabled: number
    recentFailures: number
  }
  mcp: { ok: boolean; total: number; enabled: number; failures: number }
  agents: {
    ok: boolean
    total: number
    enabled: number
    activeRuns: number
    pendingApprovals: number
  }
  checkedAt: string
}

export type AdminAttentionItem = {
  id: string
  severity: "critical" | "warning" | "info"
  title: string
  description: string
  tab: AdminTab
  metric?: number
}

export type AdminActivityItem = {
  id: number
  action: string
  resourceType: string
  createdAt: string
}

export type AdminDashboardResponse = {
  generatedAt: string
  counts: Record<string, number>
  settings: PlatformSettings
  health: PlatformHealth
  usage: AdminAnalyticsResponse
  attention: AdminAttentionItem[]
  recentActivity: AdminActivityItem[]
}

export type OIDCProviderSummary = {
  id: string
  slug: string
  displayName: string
}

export type AdminOIDCProvider = OIDCProviderSummary & {
  issuer: string
  clientId: string
  scopes: string
  redirectUrl: string
  enabled: boolean
  secretConfigured: boolean
  lastTestedAt?: string | null
  lastError?: string
  callbackUrl: string
}

export type PlatformBanner = {
  id: string
  message: string
  severity: "info" | "success" | "warning" | "danger"
  linkUrl?: string
  priority: number
  enabled: boolean
  dismissible: boolean
  startsAt: string
  endsAt?: string | null
  createdAt: string
  updatedAt: string
}

export type AuthConfig = {
  setupRequired?: boolean
  setupCodeRequired?: boolean
  oidcEnabled: boolean
  oidcLabel?: string
  oidcProviders: OIDCProviderSummary[]
  loginEnabled: boolean
  localAuthEnabled: boolean
  signupEnabled: boolean
  maintenanceMessage?: string
  /** Maintenance mode and the page shown while it is on. */
  maintenance?: MaintenanceInfo
  controlsUnavailable?: boolean
  banners: PlatformBanner[]
  /** Opt-in features the interface offers only when they are on. */
  features?: {
    bundestag?: boolean
    chatgpt?: boolean
    apiAccess?: boolean
    speakerLibrary?: boolean
  }
}

export type PlatformSession = {
  id: string
  issuedAt: string
  expiresAt: string
  lastSeenAt: string
  revokedAt?: string | null
  userAgent?: string | null
  ipAddress?: string | null
  active: boolean
}

export type User = {
  id: string
  email: string
  displayName: string
  platformAdmin: boolean
  status?: "active" | "suspended"
  suspendedAt?: string | null
  suspendedReason?: string
  lastLoginAt?: string | null
  avatarUrl?: string
  avatarVersion?: string
}

export type ProfileData = {
  createdAt: string
  avatarUrl: string
  avatarVersion?: string
  timezone?: string
  activity: Array<{ date: string; count: number }>
  stats: {
    conversations: number
    prompts: number
    notes: number
    agentRuns: number
    transcriptionMinutes: number
    currentStreak?: number
    longestStreak?: number
    productiveWeekday?: string
    last30DaysActions?: number
    previous30DaysActions?: number
    favoriteAgent?: string
    favoriteModel?: string
    milestones?: string[]
  }
}

export type Organization = {
  id: string
  name: string
  slug: string
  role?: string
  status?: "active" | "archived" | "suspended"
}

export type OrganizationMember = {
  id: string
  email: string
  displayName: string
  role: "owner" | "admin" | "member"
  createdAt: string
  avatarUrl?: string
  avatarVersion?: string
}

export type AccountSession = {
  id: string
  issuedAt: string
  expiresAt: string
  lastSeenAt: string
  userAgent: string
  current: boolean
}

export type AccountIdentity = {
  provider: string
  providerSlug?: string
  issuer?: string
  createdAt: string
}

export type ChatGPTPlanUsageTotal = {
  requests: number
  inputTokens: number
  outputTokens: number
  /** Part of inputTokens OpenAI served from its prompt cache. */
  cachedInputTokens?: number
}

/** JustAI's own use of a ChatGPT plan; OpenAI does not report what is left. */
export type ChatGPTPlanStatus = {
  limitReachedAt?: string
  today: ChatGPTPlanUsageTotal
  last7Days: ChatGPTPlanUsageTotal
  last30Days: ChatGPTPlanUsageTotal
}

export type Endpoint = {
  id: string
  scopeType: "global" | "organization" | "user"
  scopeId?: string
  endpointKind: EndpointKind
  providerType: string
  name: string
  logoUrl?: string
  baseUrl: string
  apiPath?: string
  apiVersion?: string
  chatModel?: string
  visionModel?: string
  embeddingModel?: string
  imageModel?: string
  transcriptionModel?: string
  diarizationModel?: string
  speechModel?: string
  capabilities: Record<string, boolean>
  credentialConfigured: boolean
  enabled: boolean
  isDefault: boolean
  timeoutSeconds: number
  maxOutputTokens: number
  temperature: number
  chatgptPlan?: ChatGPTPlanStatus
  lastTestedAt?: string | null
  lastTestOk?: boolean | null
  lastTestError?: string
  lastTestResults?: Record<
    string,
    {
      ok: boolean
      supported: boolean
      tested: boolean
      error?: string
      note?: string
    }
  >
  createdAt: string
  updatedAt: string
}

export type EndpointKind = "llm" | "diarization"

export type KnowledgeSource = {
  id: string
  scopeType: string
  scopeId?: string | null
  contextScope?: "persistent" | "message"
  title: string
  sourceType: string
  sourceUrl?: string
  mimeType?: string
  status: "queued" | "processing" | "ready" | "failed"
  progress?: number
  stage?: string
  error?: string
  createdAt: string
  updatedAt: string
}

export type KnowledgeItemType =
  "source" | "note" | "memory" | "repository" | "transcript"

export type KnowledgeItem = {
  id: string
  ownerId?: string | null
  resourceType: KnowledgeItemType | string
  resourceId: string
  title: string
  visibility: "private" | "workspace" | string
  status: string
  metadata?: Record<string, unknown>
  spaceIds?: string[]
  createdAt: string
  updatedAt: string
}

export type KnowledgeSpace = {
  id: string
  parentId?: string | null
  name: string
  description: string
  visibility: "private" | "workspace" | string
  canManage: boolean
  itemCount: number
  createdAt: string
  updatedAt: string
}

export type KnowledgeItemDetail = KnowledgeItem & {
  content?: string
  sourceUrl?: string
  mimeType?: string
  provider?: string
  repositoryUrl?: string
  ref?: string
  includePatterns?: string[]
  excludePatterns?: string[]
  maxFileBytes?: number
  maxFileSizeBytes?: number
  honorGitignore?: boolean
  syncIntervalMinutes?: number
  nextSyncAt?: string | null
  locator?: string
  files?: KnowledgeRepositoryFile[]
}

export type KnowledgeRepositoryFile = {
  path: string
  sourceId: string
  url?: string
  status: string
  sizeBytes: number
}

export type ResolvedContextSummary = {
  spaceIds?: string[]
  spaceNames?: string[]
  itemCount: number
  passageCount: number
  status: "started" | "completed" | "failed" | string
  routingVersion?: string
}

export type RepositoryContext = {
  id: string
  conversationId?: string | null
  scopeType: string
  scopeId?: string | null
  provider: "github" | "gitlab" | string
  repositoryUrl: string
  owner: string
  repository: string
  ref: string
  resolvedRef?: string
  title: string
  contextScope?: "persistent" | "message"
  status: "processing" | "queued" | "ready" | "failed" | string
  error?: string
  fileCount: number
  readyFileCount: number
  skippedFileCount: number
  totalBytes: number
  progress: number
  includePatterns?: string[]
  excludePatterns?: string[]
  maxFileBytes?: number
  maxFileSizeBytes?: number
  honorGitignore?: boolean
  syncIntervalMinutes?: number
  nextSyncAt?: string | null
  createdAt: string
  updatedAt: string
}

export type MCPServer = {
  id: string
  scopeType: string
  scopeId?: string | null
  name: string
  iconUrl?: string
  endpointUrl: string
  authType: string
  credentialConfigured: boolean
  enabled: boolean
  allowedTools: string[]
  deniedTools?: string[]
  trustedReadOnly?: boolean
  autoDiscover?: boolean
  oauthExpiresAt?: string | null
  lastTestedAt?: string | null
  lastError?: string
  protocolVersion?: string
  toolCount?: number
  createdAt: string
  updatedAt: string
}

export type Citation = {
  kind?: "knowledge" | "note" | "transcription"
  resourceId?: string
  sourceId?: string
  title: string
  chunkIndex?: number
  locator?: string
  snippet: string
}

export type ConversationContext = {
  knowledgeSources: KnowledgeSource[]
  repositories: RepositoryContext[]
  mcpServers: MCPServer[]
  transcriptionSessions: TranscriptionSession[]
  notes?: Note[]
  project?: WorkspaceProject | null
}

export type ConversationFolder = {
  id: string
  name: string
  color?: string
  createdAt: string
  updatedAt: string
}

export type ConversationTag = {
  id: string
  name: string
  color?: string
  createdAt: string
}

export type Conversation = {
  id: string
  title: string
  ownerId?: string
  visibility?: "private" | "workspace" | string
  canManage?: boolean
  projectId?: string | null
  endpointId?: string | null
  chatModel?: string
  assistantId?: string | null
  assistantVersionId?: string | null
  createdAt: string
  updatedAt: string
  archivedAt?: string | null
  messageCount: number
  /** Not kept: left out of the history and deleted when it is left. */
  temporary?: boolean
  folderId?: string | null
  pinnedAt?: string | null
  tags?: ConversationTag[]
}

export type SavedAssistant = {
  id: string
  versionId: string
  version: number
  name: string
  description: string
  icon: string
  visibility: "private" | "workspace" | string
  instructions: string
  endpointId?: string | null
  model?: string
  useMemory: boolean
  deepContext: boolean
  createdAt: string
  updatedAt: string
  /** First-class agent fields are optional for compatibility with old callers. */
  kind?: "native" | "remote" | string
  connectionId?: string | null
  status?: string
  credentialConfigured?: boolean
  capabilities?: Record<string, unknown>
  skills?: unknown[]
  delegationAgentIds?: string[]
  agentCard?: Record<string, unknown>
}

/** Tool entries are qualified with their server: `<serverId>:<tool>`. */
export type AgentTools = {
  mcpServerIds: string[]
  mcpTools: string[]
}

export type Agent = {
  id: string
  kind: "native" | "remote" | string
  name: string
  description: string
  icon: string
  visibility: "private" | "workspace" | string
  versionId?: string | null
  version?: number
  instructions?: string
  endpointId?: string | null
  model?: string
  useMemory: boolean
  deepContext: boolean
  connectionId?: string | null
  delegationAgentIds: string[]
  /** MCP servers and tools a native agent may use in every run. */
  tools?: AgentTools
  agentCard?: Record<string, unknown>
  capabilities?: Record<string, unknown>
  skills?: unknown[]
  status: string
  credentialConfigured: boolean
  createdAt: string
  updatedAt: string
}

export type AgentConnection = {
  id: string
  scopeType: "organization" | "user" | string
  scopeId: string
  name: string
  protocol: "a2a" | string
  endpointUrl: string
  authType: "none" | "api_key" | "http" | "oauth2" | "oidc" | "mtls" | string
  credentialConfigured: boolean
  agentCard: Record<string, unknown>
  enabled: boolean
  trustedReadOnly: boolean
  lastTestedAt?: string | null
  lastError?: string
  createdAt: string
  updatedAt: string
}

export type AgentInputBinding = {
  name: string
  source: "input" | "node" | string
  nodeId?: string
  path?: string
}

export type AgentContextScope = {
  knowledgeSpaceIds?: string[]
  knowledgeSourceIds?: string[]
  repositoryIds?: string[]
  noteIds?: string[]
  transcriptionSessionIds?: string[]
  mcpServerIds?: string[]
  mcpTools?: string[]
}

export type AgentWorkflowNode = {
  outputFormat?: "" | "pdf" | "md" | "txt" | "json" | "csv" | "html"
  id: string
  type: "agent" | string
  agentId?: string | null
  instruction: string
  inputBindings?: AgentInputBinding[]
  context?: AgentContextScope
  delegationAgentIds?: string[]
  approvalMode: "review" | "read_only_auto" | string
  retry?: { maxAttempts?: number }
  timeoutSeconds?: number
}

export type AgentWorkflowEdge = { from: string; to: string }

export type AgentWorkflowDefinition = {
  nodes: AgentWorkflowNode[]
  edges: AgentWorkflowEdge[]
}

export type AgentSchedule = {
  kind: "manual" | "daily" | "weekly" | "monthly" | string
  unit?: string
  interval?: number
  weekday?: number
  time?: string
  display?: string
}

export type AgentWorkflow = {
  id: string
  name: string
  description: string
  visibility: "private" | "workspace" | string
  definition: AgentWorkflowDefinition
  schedule: AgentSchedule
  timezone: string
  enabled: boolean
  lastRunAt?: string | null
  nextRunAt?: string | null
  createdAt: string
  updatedAt: string
}

export type AgentRunNode = {
  id: string
  runId: string
  nodeKey: string
  agentId?: string | null
  agentVersionId?: string | null
  definition?: AgentWorkflowNode
  status: string
  attempt: number
  input: Record<string, unknown>
  output: Record<string, unknown>
  error?: string
  providerTaskId?: string
  startedAt?: string | null
  finishedAt?: string | null
  updatedAt: string
}

export type AgentRunEvent = {
  id: number
  runId: string
  nodeId?: string | null
  eventType: string
  payload: unknown
  createdAt: string
}

export type AgentApproval = {
  id: string
  runId: string
  nodeId?: string | null
  actionType: string
  action: Record<string, unknown>
  status: "pending" | "approved" | "rejected" | "expired" | string
  reason?: string
  argumentHash: string
  expiresAt: string
  decidedAt?: string | null
  createdAt: string
}

/** An approval with the run and step it belongs to, for the approvals inbox. */
export type AgentApprovalInboxItem = AgentApproval & {
  runStatus: string
  runInput: Record<string, unknown>
  runStartedAt: string
  sourceType: string
  workflowId?: string | null
  workflowName?: string
  rootAgentId?: string | null
  nodeKey?: string
  agentId?: string | null
}

export type AgentArtifact = {
  id: string
  runId: string
  nodeId?: string | null
  name: string
  kind: string
  mimeType: string
  metadata: Record<string, unknown>
  sizeBytes: number
  sha256?: string
  createdAt: string
}

export type AgentRun = {
  id: string
  workflowId?: string | null
  rootAgentId?: string | null
  parentRunId?: string | null
  conversationId?: string | null
  sourceType: "manual" | "schedule" | "chat" | "delegation" | string
  status: string
  input: Record<string, unknown>
  summary: string
  error?: string
  startedAt: string
  finishedAt?: string | null
  createdAt: string
  updatedAt: string
  nodes?: AgentRunNode[]
  approvals?: AgentApproval[]
  artifacts?: AgentArtifact[]
}

export type Automation = {
  id: string
  name: string
  prompt: string
  assistantId?: string | null
  workflowId?: string | null
  schedule: string
  timezone: string
  mcpServerIds: string[]
  approvalMode: "review" | "read_only_auto"
  enabled: boolean
  lastRunAt?: string | null
  nextRunAt?: string | null
  createdAt: string
  updatedAt: string
}

export type AutomationRun = {
  id: string
  automationId: string
  agentRunId?: string | null
  status: "queued" | "needs_review" | "completed" | "failed" | string
  summary: string
  startedAt: string
  finishedAt?: string | null
}

export type Memory = {
  id: string
  content: string
  source: "manual" | "chat" | "import" | string
  enabled: boolean
  createdAt: string
  updatedAt: string
}

export type Note = {
  id: string
  ownerId?: string
  visibility?: "private" | "workspace" | string
  canManage?: boolean
  title: string
  content: string
  sourceConversationId?: string | null
  pinnedAt?: string | null
  createdAt: string
  updatedAt: string
}

export type WorkspaceProject = {
  id: string
  parentId?: string | null
  ownerId?: string
  name: string
  description: string
  visibility: "private" | "workspace" | string
  canManage?: boolean
  createdAt: string
  updatedAt: string
}

export type PrivacySettings = {
  archivedConversationRetentionDays: number
  knowledgeRetentionDays: number
  transcriptionRetentionDays: number
  updatedAt?: string | null
}

export type UniversalSearchResult = {
  kind:
    "conversation" | "note" | "knowledge" | "transcript" | "project" | string
  id: string
  title: string
  snippet: string
  updatedAt: string
  conversationId?: string
  sessionId?: string
}

export type WebSearchResult = {
  title: string
  url: string
  snippet: string
  domain?: string
}

export type GeneratedImage = {
  id: string
  endpointId?: string
  prompt: string
  mode: "generate" | "edit" | string
  mimeType: string
  createdAt: string
  url: string
}

export type TranscriptionSession = {
  id: string
  title: string
  kind: "live" | "video"
  status: "waiting" | "live" | "paused" | "processing" | "completed" | "failed"
  transcriptionEndpointId?: string | null
  diarizationEndpointId?: string | null
  grammarEndpointId?: string | null
  transcriptionModel?: string
  diarizationModel?: string
  grammarModel?: string
  language: string
  recordAudio: boolean
  polishStatus?:
    "not_requested" | "queued" | "processing" | "completed" | "failed"
  joinCode?: string
  joinCodeExpiresAt?: string
  startedAt?: string | null
  endedAt?: string | null
  createdAt: string
  updatedAt: string
  archivedAt?: string | null
  doneAt?: string | null
  sourceCount: number
  segmentCount: number
  /** A Bundestag sitting, or the transcript of one of its agenda items. */
  bundestag?: boolean
}

export type TranscriptionSource = {
  id: string
  sessionId: string
  name: string
  kind: string
  deviceLabel?: string
  protocol?: string
  platform?: string
  transportStatus?: string
  /** A bot that joined the meeting automatically: starting, connecting, joining, in_call, ended or failed. */
  botJoinStatus?: string
  botJoinError?: string
  reconnectCount?: number
  lastError?: string
  status: "pending" | "connected" | "paused" | "disconnected" | "stopped"
  clockOffsetMs: number
  connectedAt?: string | null
  lastSeenAt?: string | null
  scheduledStartAt?: string | null
  scheduledEndAt?: string | null
  startMode?: "at_time" | "when_live"
  silenceStopSeconds?: number
  planFollow?: boolean
  planKey?: string
  /** "topics" when only selected agenda items are captured. */
  captureScope?: string
  /** Heads-up about a schedule change, a missed capture or an automatic stop. */
  alert?: string
  signalLevel: number
  /** Set while a connected stream is reconnecting. */
  outageHistory?: { startedAt: string; endedAt: string }[]
  interruptedAt?: string | null
  outageCount?: number
  outageSeconds?: number
  /** "aborted" when the capture ended because the stream did not come back. */
  endReason?: string
}

/** One agenda item of a live session (for example an item of a Bundestag sitting). */
export type TranscriptionTopic = {
  id: string
  sessionId: string
  sourceId?: string
  key: string
  order: number
  kind: string
  label: string
  title: string
  plannedStartAt?: string
  plannedEndAt?: string
  /** The first planned start, set when the published plan moved the item. */
  originalStartAt?: string
  planChangedAt?: string
  /** When the chair called the item up (wall clock); unset when found afterwards. */
  calledAt?: string
  status: "planned" | "active" | "done"
  startedOffsetMs?: number
  endedOffsetMs?: number
  detectedBy?: string
  starred: boolean
  summary?: string
  summaryStatus: "none" | "processing" | "completed" | "failed"
  summaryError?: string
  /** The topic's own transcript, made once the topic finished. */
  transcriptSessionId?: string
  /** The topic has transcript lines; items called up while only other topics were recorded have none. */
  recorded?: boolean
  /** An AI suggestion, waiting for the user, that a later item began inside this one. */
  boundaryProposal?: TopicBoundaryProposal
  updatedAt: string
}

/**
 * The item `topicId` began at `offsetMs`; applied at `deadline` unless decided first.
 * Without a deadline (the sitting asks for confirmation) it waits for the owner.
 */
export type TopicBoundaryProposal = {
  topicId: string
  offsetMs: number
  quote: string
  reason: string
  deadline?: string
}

/** How a live sitting follows its agenda: switch on calls, only propose, or not at all. */
export type TopicDetectionMode = "auto" | "confirm" | "off"

/** A session announced by the broadcaster, with the watch window derived from it. */
export type StreamPlanSession = {
  key: string
  title: string
  startAt: string
  endAt: string
  windowStartAt: string
  windowEndAt: string
  fallbackAt: string
  /** Parlamentsfernsehen channel that broadcasts the session (1 = plenary). */
  channel?: number
  /** Whether the chosen source can reach that channel; absent when unknown. */
  channelAvailable?: boolean
}

export type TranscriptionSpeaker = {
  voiceHint?: string
  id: string
  sessionId: string
  label: string
  displayName?: string
  color: string
  nameSource?: "manual" | "ai"
  suggestedName?: string
  suggestionConfidence?: number
  suggestionEvidence?: string
  /** The library profile this speaker resolves to for the viewer. */
  profile?: { id: string; scope: string; confirmed: boolean }
  /** The library profile the speaker's voice was recognized as. */
  voice?: { profileId: string; name: string; scope: string; score: number }
  /** The name each source gave the speaker, whether or not it was applied. */
  sources?: {
    source: "protocol" | "caption" | "announcement"
    name: string
    confidence?: number
    evidence?: string
  }[]
}

export type TranscriptionSegment = {
  id: string
  sessionId: string
  sourceId?: string | null
  speakerId?: string | null
  text: string
  rawText?: string
  polishedText?: string | null
  editedText?: string | null
  startOffsetMs: number
  endOffsetMs: number
  confidence?: number | null
  signalQuality?: number | null
  canonical: boolean
  heardBySourceIds?: string[]
  createdAt: string
  updatedAt: string
}

export type TranscriptionAnnotation = {
  id: string
  sessionId: string
  segmentId?: string | null
  kind: "bookmark" | "comment"
  note?: string
  startOffsetMs: number
  endOffsetMs: number
  resolved: boolean
  createdAt: string
  updatedAt: string
}

export type TranscriptionInsightChapter = {
  title: string
  summary?: string
  startOffsetMs: number
}

export type TranscriptionInsights = {
  customization?: {
    instructions: string
    excludedSegmentIds: string[] | null
    templateId?: string
    templateName?: string
    templateRevision?: string
    rulesOverridden?: boolean
    instructionsOverridden?: boolean
    exclusionRules?: string
    restoredSegmentIds?: string[]
    automaticOmissions?: import("./transcription-summary-standard").SummaryOmission[]
  }
  sessionId: string
  status: "idle" | "processing" | "completed" | "failed"
  language: string
  summary?: string
  chapters?: TranscriptionInsightChapter[]
  topics?: string[]
  actionItems?: string[]
  error?: string
  generatedAt?: string | null
  updatedAt: string
  /** How far a summary being written has come. */
  progress?: TranscriptionInsightProgress
}

export type TranscriptionInsightProgress = {
  stage: "preparing" | "selecting" | "reading" | "writing"
  done: number
  total: number
  fromMs?: number
  toMs?: number
  /** Chapter titles found so far. */
  found?: string[]
  omitted?: number
}

export type TranscriptionRecording = {
  playbackUrl?: string
  id: string
  sessionId: string
  sourceId: string
  mimeType: string
  bytes: number
  expiresAt?: string | null
  completedAt?: string | null
}

export type TranscriptionVideoPipelineStep = {
  key: string
  status:
    | "pending"
    | "active"
    | "completed"
    | "skipped"
    | "failed"
    | "retrying"
    | "cancelled"
  startedAt?: string | null
  completedAt?: string | null
  durationMs?: number
  durationEstimated?: boolean
  error?: string
  parallel?: TranscriptionVideoParallelProgress
}

export type TranscriptionVideoParallelProgress = {
  strategy?: string
  phase?: "preparing" | "transcribing" | "fusing" | "complete" | string
  chunkDurationMs?: number
  overlapMs?: number
  workerCount?: number
  sliceCount?: number
  completedSlices?: number
  previewSegments?: TranscriptionVideoPreviewSegment[]
}

export type TranscriptionVideoPreviewSegment = {
  startOffsetMs: number
  endOffsetMs: number
  text: string
}

export type TranscriptionVideoWorkerStatus = {
  capacity: number
  active: number
  queued: number
  queuePosition?: number
  utilizationPercent: number
  sliceWorkersPerJob: number
}

export type TranscriptionVideoUpload = {
  id: string
  sessionId: string
  fileName: string
  mimeType: string
  expectedBytes: number
  bytes: number
  partSize: number
  partCount: number
  status:
    | "uploading"
    | "uploaded"
    | "queued"
    | "processing"
    | "completed"
    | "failed"
    | "cancelled"
  progress: number
  stage?: string
  durationMs?: number
  error?: string
  pipeline?: TranscriptionVideoPipelineStep[]
  createdAt: string
  updatedAt: string
  completedAt?: string | null
  expiresAt?: string | null
  playbackUrl?: string
  workerStatus?: TranscriptionVideoWorkerStatus
}

export type TranscriptionJoinRequest = {
  id: string
  sourceName: string
  deviceLabel?: string
  status: "pending" | "approved" | "denied" | "expired"
  sourceId?: string | null
  expiresAt: string
  createdAt: string
}
