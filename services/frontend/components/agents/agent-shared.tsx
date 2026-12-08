"use client"

import { RefreshCw } from "lucide-react"
import type {
  AgentTools,
  Agent,
  AgentConnection,
  AgentContextScope,
  AgentSchedule,
  AgentTab,
  AgentWorkflow,
  AgentWorkflowDefinition,
  AgentWorkflowNode,
  Endpoint,
  KnowledgeSpace,
  KnowledgeSource,
  MCPServer,
} from "@/lib/types"
import { Card as PuCard } from "@/components/panelui/card"

export type AgentsViewProps = {
  activeTab: AgentTab
  agents: Agent[]
  endpoints: Endpoint[]
  mcpServers: MCPServer[]
  knowledgeSources: KnowledgeSource[]
  disabled?: boolean
  onAgentsChange: (agents: Agent[]) => void
  onTabChange: (tab: AgentTab) => void
}

export type NativeAgentForm = {
  name: string
  description: string
  instructions: string
  endpointId: string
  model: string
  visibility: "private" | "workspace"
  useMemory: boolean
  deepContext: boolean
  delegationAgentIds: string[]
  tools: AgentTools
}

export type RemoteAgentForm = {
  name: string
  description: string
  endpointUrl: string
  authType: AgentConnection["authType"]
  credential: string
  username: string
  password: string
  accessToken: string
  clientSecret: string
  certificate: string
  privateKey: string
  oauthAuthorizationUrl: string
  oauthTokenUrl: string
  oauthClientId: string
  oauthScopes: string
  visibility: "private" | "workspace"
  connectionScope: "user" | "organization"
  trustedReadOnly: boolean
}

export type WorkflowDraft = {
  id: string
  name: string
  description: string
  visibility: "private" | "workspace"
  definition: AgentWorkflowDefinition
  schedule: AgentSchedule
  timezone: string
  enabled: boolean
}

type FlowNodeData = {
  label: string
  agentName: string
  instruction: string
  status?: string
  selected?: boolean
}

export type GraphNode = {
  id: string
  position: { x: number; y: number }
  data: FlowNodeData
}

export type DeleteTarget =
  | { kind: "agent"; item: Agent }
  | { kind: "connection"; item: AgentConnection }
  | { kind: "workflow"; item: AgentWorkflow }

export type WorkflowRunInput = Record<string, string>
export type WorkflowValidationTarget = "build" | "name" | null
export type WorkflowValidationTone = "success" | "error" | "info"

export const emptyNativeForm: NativeAgentForm = {
  name: "",
  description: "",
  instructions: "",
  endpointId: "",
  model: "",
  visibility: "private",
  useMemory: true,
  deepContext: false,
  delegationAgentIds: [],
  tools: { mcpServerIds: [], mcpTools: [] },
}

export const emptyRemoteForm: RemoteAgentForm = {
  name: "",
  description: "",
  endpointUrl: "",
  authType: "none",
  credential: "",
  username: "",
  password: "",
  accessToken: "",
  clientSecret: "",
  certificate: "",
  privateKey: "",
  oauthAuthorizationUrl: "",
  oauthTokenUrl: "",
  oauthClientId: "",
  oauthScopes: "",
  visibility: "private",
  connectionScope: "user",
  trustedReadOnly: false,
}

export function remoteConnectionPayload(form: RemoteAgentForm) {
  return {
    scopeType: form.connectionScope,
    name: form.name.trim(),
    endpointUrl: form.endpointUrl.trim(),
    authType: form.authType,
    credential: form.credential.trim() || undefined,
    username: form.username.trim() || undefined,
    password: form.password || undefined,
    accessToken: form.accessToken.trim() || undefined,
    clientSecret: form.clientSecret || undefined,
    certificate: form.certificate.trim() || undefined,
    privateKey: form.privateKey.trim() || undefined,
    oauthAuthorizationUrl: form.oauthAuthorizationUrl.trim() || undefined,
    oauthTokenUrl: form.oauthTokenUrl.trim() || undefined,
    oauthClientId: form.oauthClientId.trim() || undefined,
    oauthScopes: form.oauthScopes.trim() || undefined,
    trustedReadOnly: form.trustedReadOnly,
  }
}

export function emptyWorkflow(): WorkflowDraft {
  return {
    id: "",
    name: "",
    description: "",
    visibility: "private",
    definition: {
      nodes: [
        {
          id: "agent-1",
          type: "agent",
          instruction:
            "Complete the assigned task and return a concise result.",
          approvalMode: "read_only_auto",
          retry: { maxAttempts: 3 },
          timeoutSeconds: 600,
          context: {},
        },
      ],
      edges: [],
    },
    schedule: { kind: "manual" },
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    enabled: true,
  }
}

export type WorkflowTemplateId =
  "research-brief" | "meeting-actions" | "content-review" | "daily-news"

export const workflowTemplatesMessages: Array<{
  id: WorkflowTemplateId
  name: string
  description: string
}> = [
  {
    id: "daily-news",
    name: "Daily news briefing",
    description:
      "Let specialist agents analyze one storage folder, then synthesize a daily brief.",
  },
  {
    id: "research-brief",
    name: "Research brief",
    description: "Research a question, then synthesize the findings.",
  },
  {
    id: "meeting-actions",
    name: "Meeting actions",
    description: "Turn a transcript into decisions and next steps.",
  },
  {
    id: "content-review",
    name: "Content review",
    description: "Review source material, then produce an editorial pass.",
  },
]

export function workflowTemplateDraft(
  templateID: WorkflowTemplateId
): WorkflowDraft {
  const draft = emptyWorkflow()
  switch (templateID) {
    case "daily-news":
      return {
        ...draft,
        name: "Daily news briefing",
        description:
          "Parallel political and economic analysis of the latest files in a storage folder.",
        definition: {
          nodes: [
            {
              ...draft.definition.nodes[0],
              id: "politics",
              instruction:
                "Analyze the current news material for German federal politics. Return factual, deduplicated bullets with portal, publication date, headline, URL, political relevance, and uncertainty where applicable.",
            },
            {
              ...draft.definition.nodes[0],
              id: "economy",
              instruction:
                "Analyze the current news material for economic, fiscal, labor-market, and business implications in Germany. Return factual, deduplicated bullets with portal, publication date, headline, URL, impact, and uncertainty where applicable.",
            },
            {
              ...draft.definition.nodes[0],
              id: "editor",
              instruction:
                "Combine the specialist analyses into a concise German daily briefing. Lead with the most consequential developments, remove duplicates, preserve source URLs, distinguish facts from interpretation, and end with items to monitor.",
              inputBindings: [
                {
                  name: "politics",
                  source: "node",
                  nodeId: "politics",
                  path: "summary",
                },
                {
                  name: "economy",
                  source: "node",
                  nodeId: "economy",
                  path: "summary",
                },
              ],
            },
          ],
          edges: [
            { from: "politics", to: "editor" },
            { from: "economy", to: "editor" },
          ],
        },
        schedule: { kind: "daily", interval: 1, time: "08:00" },
      }
    case "meeting-actions":
      return {
        ...draft,
        name: "Meeting action plan",
        description:
          "Extract decisions, owners, and next steps from a transcript.",
        definition: {
          nodes: [
            {
              ...draft.definition.nodes[0],
              id: "extract-actions",
              instruction:
                "Read the supplied transcript and extract decisions, owners, deadlines, and unresolved questions. Return concise, factual action items.",
              inputBindings: [{ name: "transcript", source: "input" }],
            },
          ],
          edges: [],
        },
      }
    case "content-review":
      return {
        ...draft,
        name: "Content review",
        description:
          "Review source material and turn the findings into an editorial pass.",
        definition: {
          nodes: [
            {
              ...draft.definition.nodes[0],
              id: "review-source",
              instruction:
                "Review the supplied source material for factual gaps, unclear claims, and risks. Return a prioritized editorial checklist.",
              inputBindings: [{ name: "source", source: "input" }],
            },
            {
              ...draft.definition.nodes[0],
              id: "write-pass",
              instruction:
                "Use the review findings to produce a concise, improved editorial pass. Preserve supported facts and call out anything that still needs verification.",
              inputBindings: [
                {
                  name: "review",
                  source: "node",
                  nodeId: "review-source",
                  path: "result",
                },
              ],
            },
          ],
          edges: [{ from: "review-source", to: "write-pass" }],
        },
      }
    case "research-brief":
    default:
      return {
        ...draft,
        name: "Research brief",
        description:
          "Research a question, then synthesize a source-aware brief.",
        definition: {
          nodes: [
            {
              ...draft.definition.nodes[0],
              id: "research",
              instruction:
                "Investigate the supplied question using the approved context and return the strongest findings with their supporting sources.",
              inputBindings: [{ name: "question", source: "input" }],
            },
            {
              ...draft.definition.nodes[0],
              id: "synthesize",
              instruction:
                "Synthesize the research into a concise brief with an answer first, evidence, caveats, and clearly labeled open questions.",
              inputBindings: [
                {
                  name: "findings",
                  source: "node",
                  nodeId: "research",
                  path: "result",
                },
              ],
            },
          ],
          edges: [{ from: "research", to: "synthesize" }],
        },
      }
  }
}

export function cloneWorkflow(workflow: AgentWorkflow): WorkflowDraft {
  return JSON.parse(JSON.stringify(workflow)) as WorkflowDraft
}

export function badgeVariant(
  status: string
):
  | "default"
  | "secondary"
  | "destructive"
  | "outline"
  | "success"
  | "info"
  | "warning" {
  if (
    ["failed", "disabled", "degraded", "expired", "rejected"].includes(status)
  )
    return "destructive"
  if (["completed", "approved", "ready", "active", "enabled"].includes(status))
    return "success"
  if (status === "running") return "info"
  if (["waiting_approval", "pending", "queued"].includes(status))
    return "warning"
  if (status === "cancelled") return "secondary"
  return "outline"
}

export function statusLabel(status: string) {
  return status
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function outputFormatLabel(format: AgentWorkflowNode["outputFormat"]) {
  switch (format) {
    case "pdf":
      return "PDF file"
    case "md":
      return "Markdown file"
    case "txt":
      return "Plain text file"
    case "json":
      return "JSON file"
    case "csv":
      return "CSV file"
    case "html":
      return "HTML file"
    default:
      return "Response only"
  }
}

export function knowledgeSpacePath(
  space: KnowledgeSpace,
  spaces: KnowledgeSpace[]
) {
  const names = [space.name]
  const seen = new Set([space.id])
  let parentId = space.parentId
  while (parentId) {
    if (seen.has(parentId)) break
    seen.add(parentId)
    const parent = spaces.find((candidate) => candidate.id === parentId)
    if (!parent) break
    names.unshift(parent.name)
    parentId = parent.parentId
  }
  return names.join(" / ")
}

export function approvalModeLabel(mode: string | undefined) {
  return mode === "read_only_auto"
    ? "Automatic for trusted read-only"
    : "Always review"
}

export function visibilityLabel(visibility: string | undefined) {
  return visibility === "workspace" ? "Workspace shared" : "Private"
}

export function scheduleKindLabel(kind: string | undefined) {
  switch (kind) {
    case "daily":
      return "Daily"
    case "weekly":
      return "Weekly"
    case "monthly":
      return "Monthly"
    default:
      return "Manual only"
  }
}

export function weekdayLabel(weekday: number | undefined) {
  return (
    [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ][weekday ?? 1] ?? "Monday"
  )
}

export function connectionScopeLabel(scope: string | undefined) {
  return scope === "organization"
    ? "Workspace connection"
    : "Private connection"
}

export function authTypeLabel(authType: string | undefined) {
  switch (authType) {
    case "api_key":
      return "API key"
    case "http":
      return "HTTP Basic / auth header"
    case "oauth2":
      return "OAuth2"
    case "oidc":
      return "OIDC"
    case "mtls":
      return "mTLS certificate"
    default:
      return "No authentication"
  }
}

export function updateContext(
  scope: AgentContextScope | undefined,
  patch: Partial<AgentContextScope>
): AgentContextScope {
  return { ...(scope ?? {}), ...patch }
}

export function agentToSavedLabel(agent: Agent | undefined) {
  return agent?.name ?? "No agent selected"
}

export function updateAgentRunURL(runID?: string) {
  if (typeof window === "undefined") return
  const url = new URL(window.location.href)
  url.searchParams.set("tab", "tasks")
  if (runID) url.searchParams.set("run", runID)
  else url.searchParams.delete("run")
  window.history.replaceState(window.history.state, "", url)
}

export function LoadingState({ label }: { label: string }) {
  return (
    <PuCard aria-busy="true" className="border-dashed">
      <PuCard.Content
        aria-live="polite"
        className="flex min-h-48 items-center justify-center text-sm text-muted-foreground"
        role="status"
      >
        <RefreshCw className="mr-2 animate-spin" data-icon="inline-start" />
        {label}
      </PuCard.Content>
    </PuCard>
  )
}
