"use client"
import { useJustyMilestones, useJustySignal } from "./justy-state"

import { ToastFeedback } from "@/components/toast-feedback"
import { HelpLink } from "@/components/help-link"
import { useTranslations } from "@/components/locale-provider"
import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Activity,
  Bot,
  Cloud,
  GitBranch,
  Link2,
  ListChecks,
  LockKeyhole,
  Plus,
  ShieldCheck,
} from "lucide-react"
import { layoutAgentGraph } from "@/lib/agent-graph-layout"
import { AgentsPanel } from "@/components/agents-directory"
import { api } from "@/lib/api"
import { notifyError, notifySuccess } from "@/lib/feedback"
import {
  validateWorkflowDefinition,
  validateWorkflowResources,
  workflowInputNames,
} from "@/lib/agent-workflow-logic"
import type {
  Agent,
  AgentConnection,
  AgentRun,
  AgentTab,
  AgentWorkflow,
  AgentWorkflowNode,
  KnowledgeSpace,
} from "@/lib/types"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Alert as PuAlert } from "@/components/panelui/alert"
import { Tabs as PuTabs } from "@/components/panelui/tabs"
import { Button } from "@/components/panelui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/panelui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/panelui/input"
import {
  Page,
  PageActions,
  PageDescription,
  PageHeader,
  PageHeading,
  PageTitle,
} from "@/components/ui/page"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/panelui/select"
import { Switch } from "@/components/panelui/switch"
import { Textarea } from "@/components/panelui/textarea"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import {
  AgentsViewProps,
  DeleteTarget,
  GraphNode,
  LoadingState,
  NativeAgentForm,
  RemoteAgentForm,
  WorkflowDraft,
  WorkflowRunInput,
  WorkflowTemplateId,
  WorkflowValidationTarget,
  WorkflowValidationTone,
  agentToSavedLabel,
  authTypeLabel,
  cloneWorkflow,
  connectionScopeLabel,
  emptyNativeForm,
  emptyRemoteForm,
  emptyWorkflow,
  remoteConnectionPayload,
  updateAgentRunURL,
  visibilityLabel,
  workflowTemplateDraft,
} from "@/components/agents/agent-shared"
import { WorkflowsPanel } from "@/components/agents/routines-panel"
import { ApprovalsPanel } from "@/components/agents/approvals-panel"
import { RunsPanel } from "@/components/agents/runs-panel"
import { TemplateGallery } from "@/components/agents/template-gallery"
import type { AgentTemplate } from "@/lib/agent-templates"
import {
  AgentBuilder,
  nativeFormFromAgent,
} from "@/components/agents/agent-builder"

export function AgentsView({
  activeTab,
  agents,
  endpoints,
  mcpServers,
  knowledgeSources,
  disabled = false,
  onAgentsChange,
  onTabChange,
}: AgentsViewProps) {
  const { t } = useTranslations()
  const { agentCreated } = useJustyMilestones()

  const [connections, setConnections] = useState<AgentConnection[]>([])
  const [workflows, setWorkflows] = useState<AgentWorkflow[]>([])
  const [runs, setRuns] = useState<AgentRun[]>([])
  const [knowledgeSpaces, setKnowledgeSpaces] = useState<KnowledgeSpace[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [nativeOpen, setNativeOpen] = useState(false)
  const [remoteOpen, setRemoteOpen] = useState(false)
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null)
  const [editingConnection, setEditingConnection] =
    useState<AgentConnection | null>(null)
  const [nativeForm, setNativeForm] = useState<NativeAgentForm>(emptyNativeForm)
  const [remoteForm, setRemoteForm] = useState<RemoteAgentForm>(emptyRemoteForm)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [workflowDraft, setWorkflowDraft] = useState<WorkflowDraft | null>(null)
  const [runDialogOpen, setRunDialogOpen] = useState(false)
  const [runInput, setRunInput] = useState<WorkflowRunInput>({})
  const [running, setRunning] = useState(false)
  const [selectedNodeId, setSelectedNodeId] = useState("agent-1")
  const [runsCursor, setRunsCursor] = useState("")
  const [positions, setPositions] = useState<
    Record<string, { x: number; y: number }>
  >({})
  const [validating, setValidating] = useState(false)
  const [discovering, setDiscovering] = useState(false)
  const [testingConnectionId, setTestingConnectionId] = useState("")
  const [updatingConnectionId, setUpdatingConnectionId] = useState("")
  useJustySignal(
    error
      ? "confused"
      : running || validating
        ? "thinking"
        : loading || saving || deleting
          ? "focused"
          : undefined
  )
  const [validationMessage, setValidationMessage] = useState("")
  const [validationTarget, setValidationTarget] =
    useState<WorkflowValidationTarget>(null)
  const [validationTone, setValidationTone] =
    useState<WorkflowValidationTone>("info")
  const [discoveryMessage, setDiscoveryMessage] = useState("")

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const [connectionResult, workflowResult, runResult, spaceResult] =
        await Promise.all([
          api.get<{ connections: AgentConnection[] }>(
            "/api/v1/agent-connections"
          ),
          api.get<{ workflows: AgentWorkflow[] }>("/api/v1/agent-workflows"),
          api.get<{ runs: AgentRun[]; nextCursor?: string }>(
            "/api/v1/agent-runs"
          ),
          api
            .get<{ spaces: KnowledgeSpace[] }>("/api/v1/knowledge/spaces")
            .catch(() => ({ spaces: [] })),
        ])
      setConnections(connectionResult.connections ?? [])
      setWorkflows(workflowResult.workflows ?? [])
      setRuns(runResult.runs ?? [])
      setRunsCursor(runResult.nextCursor ?? "")
      setKnowledgeSpaces(spaceResult.spaces ?? [])
      setError("")
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The agent workspace could not be loaded."
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0)
    return () => window.clearTimeout(timer)
  }, [refresh])

  const openNative = useCallback((agent?: Agent) => {
    setEditingAgent(agent ?? null)
    setEditingConnection(null)
    setNativeForm(agent ? nativeFormFromAgent(agent) : emptyNativeForm)
    setError("")
    setNativeOpen(true)
  }, [])

  const openNativeTemplate = useCallback(
    (template: AgentTemplate) => {
      setEditingAgent(null)
      setEditingConnection(null)
      setNativeForm({
        ...emptyNativeForm,
        name: t(template.name),
        description: t(template.description),
        instructions: template.instructions,
        useMemory: template.useMemory,
        deepContext: template.deepContext,
      })
      setError("")
      setNativeOpen(true)
    },
    [t]
  )

  const openRemote = useCallback(
    (agent?: Agent) => {
      const connection = agent?.connectionId
        ? (connections.find((item) => item.id === agent.connectionId) ?? null)
        : null
      setEditingAgent(agent ?? null)
      setEditingConnection(connection)
      setRemoteForm(
        agent && connection
          ? {
              ...emptyRemoteForm,
              name: agent.name || connection.name,
              description: agent.description,
              endpointUrl: connection.endpointUrl,
              authType: connection.authType,
              visibility:
                agent.visibility === "workspace" ? "workspace" : "private",
              connectionScope:
                connection.scopeType === "organization"
                  ? "organization"
                  : "user",
              trustedReadOnly: connection.trustedReadOnly,
            }
          : { ...emptyRemoteForm }
      )
      setError("")
      setDiscoveryMessage("")
      setRemoteOpen(true)
    },
    [connections]
  )

  const openAgent = useCallback(
    (agent?: Agent) => {
      if (agent?.kind === "remote") {
        openRemote(agent)
      } else {
        openNative(agent)
      }
    },
    [openNative, openRemote]
  )

  async function saveNative(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    if (!nativeForm.name.trim() || !nativeForm.instructions.trim() || saving) {
      setError("Name and instructions are required for a native agent.")
      return
    }
    setSaving(true)
    setError("")
    try {
      const body = {
        kind: "native",
        ...nativeForm,
        endpointId: nativeForm.endpointId || undefined,
        model: nativeForm.model || undefined,
      }
      const result = editingAgent
        ? await api.patch<{ agent: Agent }>(
            `/api/v1/agents/${editingAgent.id}`,
            body
          )
        : await api.post<{ agent: Agent }>("/api/v1/agents", body)
      onAgentsChange(
        editingAgent
          ? agents.map((item) =>
              item.id === result.agent.id ? result.agent : item
            )
          : [result.agent, ...agents]
      )
      notifySuccess(
        editingAgent ? "Native agent updated" : "Native agent created",
        result.agent.name
      )
      if (!editingAgent && !agents.length) agentCreated()
      // Stay in the builder: the saved version can be tested right away.
      setEditingAgent(result.agent)
      setNativeForm(nativeFormFromAgent(result.agent))
    } catch (caught) {
      setError(
        notifyError(
          "Native agent could not be saved",
          caught,
          "The native agent could not be saved."
        )
      )
    } finally {
      setSaving(false)
    }
  }

  function removeAgent(agent: Agent) {
    setDeleteTarget({ kind: "agent", item: agent })
  }

  async function discoverRemote() {
    if (!remoteForm.endpointUrl.trim() || discovering) return
    setDiscovering(true)
    setDiscoveryMessage("Discovering Agent Card…")
    try {
      const result = await api.post<{ name?: string; description?: string }>(
        "/api/v1/agent-connections/discover",
        { endpointUrl: remoteForm.endpointUrl }
      )
      setRemoteForm((current) => ({
        ...current,
        name: current.name || result.name || "",
        description: current.description || result.description || "",
      }))
      setDiscoveryMessage(
        "Agent Card found. Review the access policy before saving."
      )
    } catch (caught) {
      setDiscoveryMessage(
        caught instanceof Error
          ? caught.message
          : t("Agent Card discovery failed.")
      )
    } finally {
      setDiscovering(false)
    }
  }

  async function saveRemote(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    if (!remoteForm.name.trim() || !remoteForm.endpointUrl.trim()) {
      setError("Give the remote agent a name and endpoint URL.")
      return
    }
    if (
      remoteForm.visibility === "workspace" &&
      remoteForm.connectionScope !== "organization"
    ) {
      setError("Workspace agents require a workspace connection.")
      return
    }
    setSaving(true)
    setError("")
    const connectionPayload = remoteConnectionPayload(remoteForm)
    const shouldStartOAuth =
      remoteForm.authType === "oauth2" || remoteForm.authType === "oidc"
    try {
      let connection: AgentConnection
      let agent: Agent

      if (editingAgent?.kind === "remote" && editingConnection) {
        const connectionResult = await api.patch<{
          connection: AgentConnection
        }>(
          `/api/v1/agent-connections/${editingConnection.id}`,
          connectionPayload
        )
        connection = connectionResult.connection
        const agentResult = await api.patch<{ agent: Agent }>(
          `/api/v1/agents/${editingAgent.id}`,
          {
            kind: "remote",
            name: remoteForm.name.trim(),
            description: remoteForm.description.trim(),
            visibility: remoteForm.visibility,
            connectionId: connection.id,
          }
        )
        agent = agentResult.agent
        onAgentsChange(
          agents.map((item) => (item.id === agent.id ? agent : item))
        )
        setConnections((current) =>
          current.map((item) => (item.id === connection.id ? connection : item))
        )
      } else {
        const connectionResult = await api.post<{
          connection: AgentConnection
        }>("/api/v1/agent-connections", connectionPayload)
        connection = connectionResult.connection
        try {
          const agentResult = await api.post<{ agent: Agent }>(
            "/api/v1/agents",
            {
              kind: "remote",
              name: remoteForm.name.trim(),
              description: remoteForm.description.trim(),
              visibility: remoteForm.visibility,
              connectionId: connection.id,
            }
          )
          agent = agentResult.agent
        } catch (caught) {
          // Creating a connection and agent are two API operations. Roll back
          // the connection if the second operation fails so a half-created
          // remote setup does not remain in the workspace.
          await api
            .delete(`/api/v1/agent-connections/${connection.id}`)
            .catch(() => undefined)
          throw caught
        }
        onAgentsChange([agent, ...agents])
        if (!agents.length) agentCreated()
        setConnections((current) => [connection, ...current])
      }
      setRemoteOpen(false)
      setRemoteForm(emptyRemoteForm)
      setEditingAgent(null)
      setEditingConnection(null)
      setDiscoveryMessage("")
      notifySuccess(
        editingAgent ? "Remote agent updated" : "Remote agent connected",
        agent.name
      )
      if (shouldStartOAuth) {
        const oauth = await api.get<{ authorizationUrl: string }>(
          `/api/v1/agent-connections/${connection.id}/oauth/start`
        )
        window.location.assign(oauth.authorizationUrl)
      }
    } catch (caught) {
      setError(
        notifyError(
          "Remote agent could not be connected",
          caught,
          "The remote agent could not be connected."
        )
      )
    } finally {
      setSaving(false)
    }
  }

  async function testConnection(connection: AgentConnection) {
    if (testingConnectionId) return
    setTestingConnectionId(connection.id)
    try {
      await api.post(`/api/v1/agent-connections/${connection.id}/test`)
      notifySuccess("Connection test passed", connection.name)
      await refresh()
    } catch (caught) {
      setError(
        notifyError(
          "Connection test failed",
          caught,
          "The connection test failed."
        )
      )
      await refresh()
    } finally {
      setTestingConnectionId("")
    }
  }

  async function toggleConnection(
    connection: AgentConnection,
    enabled: boolean
  ) {
    if (updatingConnectionId) return
    setUpdatingConnectionId(connection.id)
    try {
      const result = await api.patch<{ connection: AgentConnection }>(
        `/api/v1/agent-connections/${connection.id}`,
        { enabled }
      )
      setConnections((current) =>
        current.map((item) =>
          item.id === connection.id ? result.connection : item
        )
      )
    } catch (caught) {
      setError(
        notifyError(
          "Connection could not be updated",
          caught,
          "The connection could not be updated."
        )
      )
    } finally {
      setUpdatingConnectionId("")
    }
  }

  function deleteConnection(connection: AgentConnection) {
    setDeleteTarget({ kind: "connection", item: connection })
  }

  const openWorkflow = useCallback(
    (workflow?: AgentWorkflow) => {
      const next = workflow ? cloneWorkflow(workflow) : emptyWorkflow()
      if (!workflow) {
        next.definition.nodes = next.definition.nodes.map((node) => ({
          ...node,
          agentId: agents[0]?.id ?? node.agentId,
          instruction: t(node.instruction),
        }))
      }
      setWorkflowDraft(next)
      setSelectedNodeId(next.definition.nodes[0]?.id ?? "")
      setPositions({})
      setValidationMessage("")
      setValidationTarget(null)
      setValidationTone("info")
    },
    [agents, t]
  )

  const openWorkflowTemplate = useCallback(
    (templateID: WorkflowTemplateId) => {
      const next = workflowTemplateDraft(templateID)
      next.name = t(next.name)
      next.description = t(next.description)
      if (agents[0]) {
        next.definition.nodes = next.definition.nodes.map((node) => ({
          ...node,
          agentId: agents[0].id,
        }))
      }
      setWorkflowDraft(next)
      setSelectedNodeId(next.definition.nodes[0]?.id ?? "")
      setPositions({})
      setValidationMessage(
        "Template loaded. Choose agents and review the mappings before saving."
      )
      setValidationTarget("build")
      setValidationTone("info")
    },
    [agents, t]
  )

  const updateWorkflow = useCallback((patch: Partial<WorkflowDraft>) => {
    setWorkflowDraft((current) =>
      current ? { ...current, ...patch } : current
    )
  }, [])

  const updateWorkflowNode = useCallback(
    (nodeID: string, patch: Partial<AgentWorkflowNode>) => {
      setWorkflowDraft((current) => {
        if (!current) return current
        return {
          ...current,
          definition: {
            ...current.definition,
            nodes: current.definition.nodes.map((node) =>
              node.id === nodeID ? { ...node, ...patch } : node
            ),
          },
        }
      })
    },
    []
  )

  function addWorkflowNode() {
    if (!workflowDraft || workflowDraft.definition.nodes.length >= 16) return
    let suffix = workflowDraft.definition.nodes.length + 1
    while (
      workflowDraft.definition.nodes.some(
        (node) => node.id === `agent-${suffix}`
      )
    )
      suffix++
    const id = `agent-${suffix}`
    const node: AgentWorkflowNode = {
      id,
      type: "agent",
      agentId: agents[0]?.id,
      instruction: t("Complete the assigned task and return a concise result."),
      approvalMode: "read_only_auto",
      retry: { maxAttempts: 3 },
      timeoutSeconds: 600,
      context: {},
    }
    setWorkflowDraft({
      ...workflowDraft,
      definition: {
        ...workflowDraft.definition,
        nodes: [...workflowDraft.definition.nodes, node],
      },
    })
    setSelectedNodeId(id)
  }

  function removeWorkflowNode() {
    if (!workflowDraft || !selectedNodeId) return
    const nodes = workflowDraft.definition.nodes.filter(
      (node) => node.id !== selectedNodeId
    )
    if (!nodes.length) return
    setWorkflowDraft({
      ...workflowDraft,
      definition: {
        nodes,
        edges: workflowDraft.definition.edges.filter(
          (edge) => edge.from !== selectedNodeId && edge.to !== selectedNodeId
        ),
      },
    })
    setSelectedNodeId(nodes[0]?.id ?? "")
  }

  function handleConnect(connection: { source: string; target: string }) {
    if (!workflowDraft || !connection.source || !connection.target) return
    if (
      workflowDraft.definition.edges.some(
        (edge) =>
          edge.from === connection.source && edge.to === connection.target
      )
    )
      return
    const next = {
      ...workflowDraft.definition,
      edges: [
        ...workflowDraft.definition.edges,
        { from: connection.source, to: connection.target },
      ],
    }
    setWorkflowDraft({ ...workflowDraft, definition: next })
  }

  async function validateWorkflow() {
    if (!workflowDraft) return
    const unassignedNode = workflowDraft.definition.nodes.find(
      (node) => !node.agentId
    )
    if (unassignedNode) {
      setValidationMessage(`Node ${unassignedNode.id} needs an agent.`)
      setValidationTarget("build")
      setValidationTone("error")
      setSelectedNodeId(unassignedNode.id)
      return
    }
    const localError = validateWorkflowDefinition(workflowDraft.definition)
    if (localError) {
      setValidationMessage(localError)
      setValidationTarget("build")
      setValidationTone("error")
      return
    }
    const resourceError = validateWorkflowResources(
      workflowDraft.definition,
      workflowDraft.visibility,
      agents,
      connections
    )
    if (resourceError) {
      setValidationMessage(resourceError)
      setValidationTarget("build")
      setValidationTone("error")
      return
    }
    if (!workflowDraft.id) {
      setValidationMessage("Valid bounded DAG · ready to save")
      setValidationTarget(null)
      setValidationTone("success")
      return
    }
    setValidating(true)
    try {
      const result = await api.post<{
        valid: boolean
        error?: string
        maxDepth?: number
      }>(`/api/v1/agent-workflows/${workflowDraft.id}/validate`)
      setValidationMessage(
        result.valid
          ? `Valid bounded DAG · depth ${result.maxDepth ?? "within limit"}`
          : result.error || "Workflow is invalid"
      )
      setValidationTarget(result.valid ? null : "build")
      setValidationTone(result.valid ? "success" : "error")
    } catch (caught) {
      setValidationMessage(
        caught instanceof Error
          ? caught.message
          : t("Workflow validation failed.")
      )
      setValidationTarget(null)
      setValidationTone("error")
    } finally {
      setValidating(false)
    }
  }

  async function saveWorkflow() {
    if (!workflowDraft) return
    if (!workflowDraft.name.trim()) {
      setValidationMessage(
        "A workflow name is required. Enter a name in Settings, then save again."
      )
      setValidationTarget("name")
      setValidationTone("error")
      return
    }
    const unassignedNode = workflowDraft.definition.nodes.find(
      (node) => !node.agentId
    )
    if (unassignedNode) {
      setValidationMessage(`Node ${unassignedNode.id} needs an agent.`)
      setValidationTarget("build")
      setValidationTone("error")
      setSelectedNodeId(unassignedNode.id)
      return
    }
    const localError = validateWorkflowDefinition(workflowDraft.definition)
    if (localError) {
      setValidationMessage(localError)
      setValidationTarget("build")
      setValidationTone("error")
      return
    }
    const resourceError = validateWorkflowResources(
      workflowDraft.definition,
      workflowDraft.visibility,
      agents,
      connections
    )
    if (resourceError) {
      setValidationMessage(resourceError)
      setValidationTarget("build")
      setValidationTone("error")
      return
    }
    setSaving(true)
    try {
      const body = {
        name: workflowDraft.name,
        description: workflowDraft.description,
        visibility: workflowDraft.visibility,
        definition: workflowDraft.definition,
        schedule: workflowDraft.schedule,
        timezone: workflowDraft.timezone,
        enabled: workflowDraft.enabled,
      }
      const result = workflowDraft.id
        ? await api.patch<{ workflow: AgentWorkflow }>(
            `/api/v1/agent-workflows/${workflowDraft.id}`,
            body
          )
        : await api.post<{ workflow: AgentWorkflow }>(
            "/api/v1/agent-workflows",
            body
          )
      setWorkflows((current) =>
        workflowDraft.id
          ? current.map((item) =>
              item.id === result.workflow.id ? result.workflow : item
            )
          : [result.workflow, ...current]
      )
      setWorkflowDraft(cloneWorkflow(result.workflow))
      setValidationMessage(
        "Saved. Runs use an immutable workflow and agent-version snapshot."
      )
      setValidationTarget(null)
      setValidationTone("success")
    } catch (caught) {
      setValidationMessage(
        caught instanceof Error
          ? caught.message
          : t("The workflow could not be saved.")
      )
      setValidationTarget(null)
      setValidationTone("error")
    } finally {
      setSaving(false)
    }
  }

  function openRunDialog() {
    if (!workflowDraft?.id) {
      setValidationMessage(t("Save the workflow before running it."))
      setValidationTarget(workflowDraft?.name.trim() ? null : "name")
      setValidationTone("error")
      return
    }
    const names = workflowInputNames(workflowDraft.definition)
    // Nothing to ask for: start the run instead of showing an empty form.
    if (!names.length) {
      void runWorkflow({} as WorkflowRunInput)
      return
    }
    setRunInput(
      Object.fromEntries(names.map((name) => [name, ""])) as WorkflowRunInput
    )
    setRunDialogOpen(true)
  }

  async function runWorkflow(
    input: WorkflowRunInput,
    event?: React.FormEvent<HTMLFormElement>
  ) {
    event?.preventDefault()
    if (!workflowDraft?.id || running) return
    setRunning(true)
    try {
      const result = await api.post<{ run: AgentRun }>(
        `/api/v1/agent-workflows/${workflowDraft.id}/runs`,
        { input }
      )
      setRuns((current) => [result.run, ...current])
      setRunDialogOpen(false)
      onTabChange("tasks")
      updateAgentRunURL(result.run.id)
    } catch (caught) {
      setValidationMessage(
        notifyError(
          "Workflow could not be started",
          caught,
          "The workflow could not be started."
        )
      )
    } finally {
      setRunning(false)
    }
  }

  async function toggleWorkflow(workflow: AgentWorkflow, enabled: boolean) {
    // Flip it right away; the server's copy replaces it, or the old one returns.
    const swap = (next: AgentWorkflow) =>
      setWorkflows((current) =>
        current.map((item) => (item.id === next.id ? next : item))
      )
    swap({ ...workflow, enabled })
    try {
      const result = await api.patch<{ workflow: AgentWorkflow }>(
        `/api/v1/agent-workflows/${workflow.id}`,
        { enabled }
      )
      swap(result.workflow)
    } catch (caught) {
      swap(workflow)
      notifyError(
        enabled
          ? "Routine could not be resumed"
          : "Routine could not be paused",
        caught,
        "The schedule could not be changed."
      )
    }
  }

  function deleteWorkflow(workflow: AgentWorkflow) {
    setDeleteTarget({ kind: "workflow", item: workflow })
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return
    const target = deleteTarget
    setDeleting(true)
    setError("")
    try {
      if (target.kind === "agent") {
        await api.delete(`/api/v1/agents/${target.item.id}`)
        onAgentsChange(agents.filter((item) => item.id !== target.item.id))
      } else if (target.kind === "connection") {
        await api.delete(`/api/v1/agent-connections/${target.item.id}`)
        setConnections((current) =>
          current.filter((item) => item.id !== target.item.id)
        )
      } else {
        await api.delete(`/api/v1/agent-workflows/${target.item.id}`)
        setWorkflows((current) =>
          current.filter((item) => item.id !== target.item.id)
        )
        if (workflowDraft?.id === target.item.id) setWorkflowDraft(null)
      }
      notifySuccess(
        target.kind === "agent"
          ? "Agent deleted"
          : target.kind === "connection"
            ? "Connection removed"
            : "Workflow deleted"
      )
      setDeleteTarget(null)
    } catch (caught) {
      setError(
        notifyError(
          target.kind === "agent"
            ? "Agent could not be deleted"
            : target.kind === "connection"
              ? "Connection could not be removed"
              : "Workflow could not be deleted",
          caught,
          target.kind === "agent"
            ? "The agent could not be deleted."
            : target.kind === "connection"
              ? "The connection could not be removed."
              : "The workflow could not be deleted."
        )
      )
    } finally {
      setDeleting(false)
    }
  }

  const selectedNode = workflowDraft?.definition.nodes.find(
    (node) => node.id === selectedNodeId
  )
  const graphNodes = useMemo<GraphNode[]>(() => {
    if (!workflowDraft) return []
    const layout = layoutAgentGraph(
      workflowDraft.definition.nodes.map((node) => node.id),
      workflowDraft.definition.edges
    )
    return workflowDraft.definition.nodes.map((node) => ({
      id: node.id,
      type: "agent",
      position: positions[node.id] ?? layout[node.id],
      data: {
        label: node.id,
        agentName: agentToSavedLabel(
          agents.find((agent) => agent.id === node.agentId)
        ),
        instruction: node.instruction,
        selected: node.id === selectedNodeId,
      },
    }))
  }, [agents, positions, selectedNodeId, workflowDraft])
  const currentRunInputNames = workflowDraft
    ? workflowInputNames(workflowDraft.definition)
    : []

  const editingWorkflow = activeTab === "routines" && workflowDraft !== null

  return (
    <Page>
      {disabled && (
        <PuAlert role="status" tone="info">
          <PuAlert.Icon>
            <ShieldCheck />
          </PuAlert.Icon>
          <PuAlert.Title>{t("Agents are disabled")}</PuAlert.Title>
          <PuAlert.Description>
            {t(
              "The platform administrator disabled new agent runs and scheduling. Existing agents, workflows, and run history remain inspectable."
            )}
          </PuAlert.Description>
        </PuAlert>
      )}
      {/* In the builder the header is empty; keep only its heading for screen readers. */}
      <PageHeader className={editingWorkflow ? "sr-only" : undefined}>
        <PageHeading>
          <PageTitle>{t("Agent workspace")}</PageTitle>
          {!editingWorkflow && (
            <PageDescription>
              {t(
                "Manage your team of agents, design workflows, and monitor execution."
              )}
            </PageDescription>
          )}
        </PageHeading>
        <PageActions>
          {!editingWorkflow && <HelpLink article="user/agents" />}
          {activeTab === "agents" && !disabled && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => openRemote()} variant="outline">
                <Link2 />
                {t("Connect remote")}
              </Button>
              <Button data-justy="agent-new" onClick={() => openNative()}>
                <Plus />
                {t("New native agent")}
              </Button>
            </div>
          )}
        </PageActions>
      </PageHeader>

      {error && <ToastFeedback message={error} type={"destructive"} />}

      <PuTabs
        onValueChange={(value) => onTabChange(value as AgentTab)}
        value={activeTab}
      >
        <PuTabs.List
          aria-label={t("Agent workspace sections")}
          className={editingWorkflow ? "hidden" : undefined}
        >
          {(
            [
              {
                value: "tasks",
                label: t("Tasks"),
                icon: Activity,
                count: runs.filter(
                  (run) =>
                    run.status === "running" ||
                    run.status === "queued" ||
                    run.status === "waiting_approval"
                ).length,
              },
              {
                value: "approvals",
                label: t("Approvals"),
                icon: ShieldCheck,
                count: runs.filter((run) => run.status === "waiting_approval")
                  .length,
              },
              {
                value: "routines",
                label: t("Routines"),
                icon: GitBranch,
                count: workflows.length,
              },
              {
                value: "agents",
                label: t("Agents"),
                icon: Bot,
                count: agents.length,
              },
            ] satisfies Array<{
              value: AgentTab
              label: string
              icon: typeof Bot
              count: number
            }>
          ).map(({ value, label, icon: Icon, count }) => (
            <PuTabs.Trigger key={value} value={value}>
              <Icon />
              {label}
              {count > 0 && <PuTabs.Badge>{count}</PuTabs.Badge>}
            </PuTabs.Trigger>
          ))}
        </PuTabs.List>
        <PuTabs.Content value="agents" className="pt-1">
          {loading && !agents.length ? (
            <LoadingState label={t("Loading agents…")} />
          ) : (
            <div className="flex flex-col gap-10">
              <AgentsPanel
                agents={agents}
                connections={connections}
                onEdit={openAgent}
                onDelete={removeAgent}
                onTest={testConnection}
                onToggleConnection={toggleConnection}
                onDeleteConnection={deleteConnection}
                onCreateNative={() => openNative()}
                onConnectRemote={() => openRemote()}
                testingConnectionId={testingConnectionId}
                updatingConnectionId={updatingConnectionId}
                disabled={disabled}
              />
              <TemplateGallery
                disabled={disabled}
                kind="agent"
                onUseAgent={openNativeTemplate}
              />
            </div>
          )}
        </PuTabs.Content>
        <PuTabs.Content value="routines" className="pt-1">
          <WorkflowsPanel
            workflows={workflows}
            draft={workflowDraft}
            agents={agents}
            connections={connections}
            mcpServers={mcpServers}
            knowledgeSpaces={knowledgeSpaces}
            knowledgeSources={knowledgeSources}
            selectedNode={selectedNode}
            selectedNodeId={selectedNodeId}
            graphNodes={graphNodes}
            validationMessage={validationMessage}
            validationTarget={validationTarget}
            validationTone={validationTone}
            saving={saving}
            validating={validating}
            onOpen={openWorkflow}
            onClose={() => setWorkflowDraft(null)}
            onOpenTemplate={openWorkflowTemplate}
            onDelete={deleteWorkflow}
            onToggle={toggleWorkflow}
            onUpdate={updateWorkflow}
            onUpdateNode={updateWorkflowNode}
            onSelectNode={setSelectedNodeId}
            onAddNode={addWorkflowNode}
            onRemoveNode={removeWorkflowNode}
            onConnect={handleConnect}
            onPositionChange={(id, position) =>
              setPositions((current) => ({ ...current, [id]: position }))
            }
            onValidate={() => void validateWorkflow()}
            onSave={() => void saveWorkflow()}
            onRun={openRunDialog}
            onValidationDismiss={() => setValidationTarget(null)}
            disabled={disabled}
          />
        </PuTabs.Content>
        <PuTabs.Content value="approvals" className="pt-1">
          <ApprovalsPanel
            agents={agents}
            disabled={disabled}
            onRunChange={(run) =>
              setRuns((current) =>
                current.map((item) =>
                  item.id === run.id ? { ...item, ...run } : item
                )
              )
            }
          />
        </PuTabs.Content>
        <PuTabs.Content value="tasks" className="pt-1">
          <RunsPanel
            nextCursor={runsCursor}
            onCursorChange={setRunsCursor}
            runs={runs}
            onRunsChange={setRuns}
            agents={agents}
            workflows={workflows}
            disabled={disabled}
          />
        </PuTabs.Content>
      </PuTabs>

      <AgentBuilder
        agent={editingAgent?.kind === "remote" ? null : editingAgent}
        agents={agents}
        endpoints={endpoints}
        error={error}
        form={nativeForm}
        mcpServers={mcpServers}
        onFormChange={setNativeForm}
        onOpenChange={setNativeOpen}
        onSave={() => void saveNative()}
        open={nativeOpen}
        saving={saving}
      />

      <Dialog
        open={remoteOpen}
        onOpenChange={(open) => {
          setRemoteOpen(open)
          if (!open) {
            setEditingAgent(null)
            setEditingConnection(null)
          }
        }}
      >
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>
              {editingAgent
                ? t("Configure A2A agent")
                : t("Connect an A2A agent")}
            </DialogTitle>
            <DialogDescription>
              {t(
                "Connect an agent that speaks the A2A protocol. Credentials are stored encrypted and never shown in prompts or logs."
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {error && <ToastFeedback message={error} type={"destructive"} />}
            <form
              id="agent-remote-form"
              onSubmit={(event) => void saveRemote(event)}
            >
              <FieldGroup>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="remote-agent-name">
                      {t("Display name")}
                    </FieldLabel>
                    <Input
                      id="remote-agent-name"
                      value={remoteForm.name}
                      onChange={(event) =>
                        setRemoteForm({
                          ...remoteForm,
                          name: event.target.value,
                        })
                      }
                      placeholder={t("Vendor research agent")}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="remote-agent-visibility">
                      {t("Visibility")}
                    </FieldLabel>
                    <Select
                      value={remoteForm.visibility}
                      onValueChange={(value) =>
                        setRemoteForm({
                          ...remoteForm,
                          visibility: (value ??
                            "private") as RemoteAgentForm["visibility"],
                          connectionScope:
                            value === "workspace"
                              ? "organization"
                              : remoteForm.connectionScope,
                        })
                      }
                    >
                      <SelectTrigger id="remote-agent-visibility">
                        <SelectValue>
                          {t(visibilityLabel(remoteForm.visibility))}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="private">
                            {t("Private")}
                          </SelectItem>
                          <SelectItem value="workspace">
                            {t("Workspace shared")}
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field className="sm:col-span-2">
                    <FieldLabel htmlFor="remote-connection-scope">
                      {t("Connection scope")}
                    </FieldLabel>
                    <Select
                      value={remoteForm.connectionScope}
                      disabled={remoteForm.visibility === "workspace"}
                      onValueChange={(value) =>
                        setRemoteForm({
                          ...remoteForm,
                          connectionScope: (value ??
                            "user") as RemoteAgentForm["connectionScope"],
                        })
                      }
                    >
                      <SelectTrigger id="remote-connection-scope">
                        <SelectValue>
                          {t(connectionScopeLabel(remoteForm.connectionScope))}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="user">
                            {t("Private connection")}
                          </SelectItem>
                          <SelectItem value="organization">
                            {t("Workspace connection")}
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <FieldDescription>
                      {t(
                        "Workspace agents require a workspace connection. Shared connections are managed by owners and admins."
                      )}
                    </FieldDescription>
                  </Field>
                </div>
                <Field>
                  <FieldLabel htmlFor="remote-agent-url">
                    {t("A2A endpoint URL")}
                  </FieldLabel>
                  <div className="flex gap-2">
                    <Input
                      id="remote-agent-url"
                      value={remoteForm.endpointUrl}
                      onChange={(event) =>
                        setRemoteForm({
                          ...remoteForm,
                          endpointUrl: event.target.value,
                        })
                      }
                      placeholder="https://agent.example/a2a"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void discoverRemote()}
                      disabled={discovering || !remoteForm.endpointUrl.trim()}
                    >
                      <Cloud
                        className={discovering ? "animate-pulse" : ""}
                        data-icon="inline-start"
                      />
                      {discovering ? t("Discovering…") : t("Discover")}
                    </Button>
                  </div>
                  <FieldDescription>
                    {t(
                      "Private network targets are controlled by the backend safe-dial policy."
                    )}
                  </FieldDescription>
                </Field>
                {discoveryMessage && (
                  <Alert aria-live="polite" role="status">
                    <Cloud data-icon="inline-start" />
                    <AlertDescription>{discoveryMessage}</AlertDescription>
                  </Alert>
                )}
                <Field>
                  <FieldLabel htmlFor="remote-authentication">
                    {t("Authentication")}
                  </FieldLabel>
                  <Select
                    value={remoteForm.authType}
                    onValueChange={(value) =>
                      setRemoteForm({
                        ...remoteForm,
                        authType: (value ??
                          "none") as RemoteAgentForm["authType"],
                      })
                    }
                  >
                    <SelectTrigger id="remote-authentication">
                      <SelectValue>
                        {t(authTypeLabel(remoteForm.authType))}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="none">
                          {t("No authentication")}
                        </SelectItem>
                        <SelectItem value="api_key">{t("API key")}</SelectItem>
                        <SelectItem value="http">
                          {t("HTTP Basic / auth header")}
                        </SelectItem>
                        <SelectItem value="oauth2">OAuth2</SelectItem>
                        <SelectItem value="oidc">OIDC</SelectItem>
                        <SelectItem value="mtls">
                          {t("mTLS certificate")}
                        </SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                {remoteForm.authType === "api_key" && (
                  <Field>
                    <FieldLabel htmlFor="remote-api-key">
                      {t("API key")}
                    </FieldLabel>
                    <Input
                      id="remote-api-key"
                      type="password"
                      value={remoteForm.credential}
                      onChange={(event) =>
                        setRemoteForm({
                          ...remoteForm,
                          credential: event.target.value,
                        })
                      }
                      autoComplete="new-password"
                    />
                  </Field>
                )}
                {remoteForm.authType === "http" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="remote-username">
                        {t("Username")}
                      </FieldLabel>
                      <Input
                        id="remote-username"
                        value={remoteForm.username}
                        onChange={(event) =>
                          setRemoteForm({
                            ...remoteForm,
                            username: event.target.value,
                          })
                        }
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="remote-password">
                        {t("Password")}
                      </FieldLabel>
                      <Input
                        id="remote-password"
                        type="password"
                        value={remoteForm.password}
                        onChange={(event) =>
                          setRemoteForm({
                            ...remoteForm,
                            password: event.target.value,
                          })
                        }
                        autoComplete="new-password"
                      />
                    </Field>
                  </div>
                )}
                {(remoteForm.authType === "oauth2" ||
                  remoteForm.authType === "oidc") && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="remote-oauth-client">
                        {t("Client ID")}
                      </FieldLabel>
                      <Input
                        id="remote-oauth-client"
                        value={remoteForm.oauthClientId}
                        onChange={(event) =>
                          setRemoteForm({
                            ...remoteForm,
                            oauthClientId: event.target.value,
                          })
                        }
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="remote-oauth-scopes">
                        {t("Scopes")}
                      </FieldLabel>
                      <Input
                        id="remote-oauth-scopes"
                        value={remoteForm.oauthScopes}
                        onChange={(event) =>
                          setRemoteForm({
                            ...remoteForm,
                            oauthScopes: event.target.value,
                          })
                        }
                        placeholder="openid agent:run"
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="remote-oauth-auth">
                        {t("Authorization URL")}
                      </FieldLabel>
                      <Input
                        id="remote-oauth-auth"
                        value={remoteForm.oauthAuthorizationUrl}
                        onChange={(event) =>
                          setRemoteForm({
                            ...remoteForm,
                            oauthAuthorizationUrl: event.target.value,
                          })
                        }
                        placeholder="https://idp.example/authorize"
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="remote-oauth-token">
                        {t("Token URL")}
                      </FieldLabel>
                      <Input
                        id="remote-oauth-token"
                        value={remoteForm.oauthTokenUrl}
                        onChange={(event) =>
                          setRemoteForm({
                            ...remoteForm,
                            oauthTokenUrl: event.target.value,
                          })
                        }
                        placeholder="https://idp.example/token"
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="remote-client-secret">
                        {t("Client secret")}
                      </FieldLabel>
                      <Input
                        id="remote-client-secret"
                        type="password"
                        value={remoteForm.clientSecret}
                        onChange={(event) =>
                          setRemoteForm({
                            ...remoteForm,
                            clientSecret: event.target.value,
                          })
                        }
                        autoComplete="new-password"
                      />
                    </Field>
                  </div>
                )}
                {remoteForm.authType === "mtls" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="remote-certificate">
                        {t("Client certificate")}
                      </FieldLabel>
                      <Textarea
                        id="remote-certificate"
                        rows={5}
                        value={remoteForm.certificate}
                        onChange={(event) =>
                          setRemoteForm({
                            ...remoteForm,
                            certificate: event.target.value,
                          })
                        }
                        placeholder="-----BEGIN CERTIFICATE-----"
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="remote-private-key">
                        {t("Private key")}
                      </FieldLabel>
                      <Textarea
                        id="remote-private-key"
                        rows={5}
                        value={remoteForm.privateKey}
                        onChange={(event) =>
                          setRemoteForm({
                            ...remoteForm,
                            privateKey: event.target.value,
                          })
                        }
                        placeholder="-----BEGIN PRIVATE KEY-----"
                      />
                    </Field>
                  </div>
                )}
                <Field orientation="horizontal">
                  <Switch
                    aria-label={t("Trust read-only operations")}
                    checked={remoteForm.trustedReadOnly}
                    onCheckedChange={(checked) =>
                      setRemoteForm({ ...remoteForm, trustedReadOnly: checked })
                    }
                  />
                  <div>
                    <FieldLabel>{t("Trust read-only operations")}</FieldLabel>
                    <FieldDescription>
                      {t(
                        "Only enable this for a connection you control. Otherwise remote runs pause for approval."
                      )}
                    </FieldDescription>
                  </div>
                </Field>
              </FieldGroup>
            </form>
          </DialogBody>
          <DialogFooter>
            <Button
              variant="outline"
              type="button"
              onClick={() => setRemoteOpen(false)}
            >
              {t("Cancel")}
            </Button>
            <Button
              disabled={
                saving ||
                !remoteForm.name.trim() ||
                !remoteForm.endpointUrl.trim()
              }
              form="agent-remote-form"
              type="submit"
            >
              <LockKeyhole data-icon="inline-start" />
              {saving
                ? editingAgent
                  ? t("Saving…")
                  : t("Connecting…")
                : editingAgent
                  ? t("Save changes")
                  : t("Save connection")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={runDialogOpen}
        onOpenChange={(open) => {
          if (!running) setRunDialogOpen(open)
        }}
      >
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{t("Run workflow")}</DialogTitle>
            <DialogDescription>
              {t(
                "Provide the values declared by this workflow. They are captured with the immutable run snapshot and passed only to mapped nodes."
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form
              id="agent-run-form"
              onSubmit={(event) => void runWorkflow(runInput, event)}
            >
              {currentRunInputNames.length ? (
                <FieldGroup>
                  {currentRunInputNames.map((name) => (
                    <Field key={name}>
                      <FieldLabel htmlFor={`workflow-run-input-${name}`}>
                        {name}
                      </FieldLabel>
                      <Textarea
                        id={`workflow-run-input-${name}`}
                        rows={3}
                        value={runInput[name] ?? ""}
                        onChange={(event) =>
                          setRunInput((current) => ({
                            ...current,
                            [name]: event.target.value,
                          }))
                        }
                        placeholder={t("Enter a value")}
                      />
                    </Field>
                  ))}
                </FieldGroup>
              ) : (
                <Alert>
                  <ListChecks data-icon="inline-start" />
                  <AlertDescription>
                    {t(
                      "This workflow has no declared inputs. Add a “Workflow input” binding to a node if the run should accept a value."
                    )}
                  </AlertDescription>
                </Alert>
              )}
            </form>
          </DialogBody>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRunDialogOpen(false)}
              type="button"
              disabled={running}
            >
              {t("Cancel")}
            </Button>
            <Button form="agent-run-form" type="submit" disabled={running}>
              {running ? t("Starting…") : t("Start run")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={deleteTarget !== null}
        title={
          deleteTarget?.kind === "agent"
            ? t("Delete {value0}?", { value0: deleteTarget.item.name })
            : deleteTarget?.kind === "connection"
              ? t("Remove the {value0} connection?", {
                  value0: deleteTarget.item.name,
                })
              : t("Delete {value0}?", {
                  value0: deleteTarget?.item.name ?? "this workflow",
                })
        }
        description={
          deleteTarget?.kind === "agent"
            ? t(
                "Existing conversations keep their pinned agent version. New runs will no longer be able to select this agent."
              )
            : deleteTarget?.kind === "connection"
              ? t(
                  "Remote agents using this connection may stop working. This cannot be undone."
                )
              : t(
                  "Existing runs stay inspectable, but this workflow will no longer be available for new runs or schedules."
                )
        }
        confirmLabel={
          deleteTarget?.kind === "connection"
            ? t("Remove connection")
            : deleteTarget?.kind === "agent"
              ? t("Delete agent")
              : t("Delete workflow")
        }
        pending={deleting}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null)
        }}
        onConfirm={() => void confirmDelete()}
      />
    </Page>
  )
}
