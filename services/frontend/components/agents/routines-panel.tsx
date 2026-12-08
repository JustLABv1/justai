"use client"

import { RoutinesList } from "@/components/agents/routines-list"
import { TemplateGallery } from "@/components/agents/template-gallery"
import { WorkflowNotifications } from "@/components/workflow-notifications"
import { useTranslations } from "@/components/locale-provider"
import { type ReactNode } from "react"
import { Plus, Trash2, X } from "lucide-react"
import { layoutAgentGraph } from "@/lib/agent-graph-layout"
import { Inspector } from "@/components/panelui/inspector"
import { WorkflowEditor } from "@/components/workflow-editor"
import {
  KnowledgeItemPicker,
  MCPToolPicker,
} from "@/components/agent-context-pickers"
import {
  formatWorkflowNextRun,
  workflowScheduleDescription,
} from "@/lib/agent-workflow-logic"
import type {
  Agent,
  AgentConnection,
  AgentInputBinding,
  AgentSchedule,
  AgentWorkflow,
  AgentWorkflowNode,
  KnowledgeSpace,
  KnowledgeSource,
  MCPServer,
} from "@/lib/types"
import { cn } from "@/lib/utils"
import { Checkbox } from "@/components/panelui/checkbox"
import { Button } from "@/components/panelui/button"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSet,
  FieldLegend,
} from "@/components/ui/field"
import { Input } from "@/components/panelui/input"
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
import {
  GraphNode,
  WorkflowDraft,
  WorkflowTemplateId,
  WorkflowValidationTarget,
  WorkflowValidationTone,
  agentToSavedLabel,
  approvalModeLabel,
  connectionScopeLabel,
  knowledgeSpacePath,
  outputFormatLabel,
  scheduleKindLabel,
  updateContext,
  visibilityLabel,
  weekdayLabel,
} from "@/components/agents/agent-shared"

export function WorkflowsPanel({
  workflows,
  draft,
  agents,
  connections,
  mcpServers,
  knowledgeSpaces,
  knowledgeSources,
  selectedNode,
  selectedNodeId,
  graphNodes,
  validationMessage,
  validationTarget,
  validationTone,
  saving,
  validating,
  onOpen,
  onClose,
  onOpenTemplate,
  onDelete,
  onToggle,
  onUpdate,
  onUpdateNode,
  onSelectNode,
  onAddNode,
  onRemoveNode,
  onConnect,
  onPositionChange,
  onValidate,
  onSave,
  onRun,
  onValidationDismiss,
  disabled = false,
}: {
  workflows: AgentWorkflow[]
  draft: WorkflowDraft | null
  agents: Agent[]
  connections: AgentConnection[]
  mcpServers: MCPServer[]
  knowledgeSpaces: KnowledgeSpace[]
  knowledgeSources: KnowledgeSource[]
  selectedNode?: AgentWorkflowNode
  selectedNodeId: string
  graphNodes: GraphNode[]
  validationMessage: string
  validationTarget: WorkflowValidationTarget
  validationTone: WorkflowValidationTone
  saving: boolean
  validating: boolean
  onOpen: (workflow?: AgentWorkflow) => void
  onClose: () => void
  onOpenTemplate: (templateID: WorkflowTemplateId) => void
  onDelete: (workflow: AgentWorkflow) => void
  onToggle: (workflow: AgentWorkflow, enabled: boolean) => Promise<void>
  onUpdate: (patch: Partial<WorkflowDraft>) => void
  onUpdateNode: (id: string, patch: Partial<AgentWorkflowNode>) => void
  onSelectNode: (id: string) => void
  onAddNode: () => void
  onRemoveNode: () => void
  onConnect: (connection: { source: string; target: string }) => void
  onPositionChange: (id: string, position: { x: number; y: number }) => void
  onValidate: () => void
  onSave: () => void
  onRun: () => void
  onValidationDismiss: () => void
  disabled?: boolean
}) {
  const { t } = useTranslations()

  return (
    <div className={cn("grid gap-5", !draft && "grid-cols-1")}>
      {!draft && (
        <div className="flex flex-col gap-8">
          <RoutinesList
            agents={agents}
            disabled={disabled}
            onDelete={onDelete}
            onOpen={onOpen}
            onToggle={onToggle}
            workflows={workflows}
          />
          <TemplateGallery
            disabled={disabled}
            kind="routine"
            onUseRoutine={onOpenTemplate}
          />
        </div>
      )}
      {draft ? (
        <WorkflowEditor
          canDelete={Boolean(draft.id)}
          description={draft.description}
          disabled={disabled}
          edges={draft.definition.edges}
          graphKey={draft.id || "new"}
          isNew={!draft.id}
          maxNodes={16}
          nodePanel={
            <NodeInspector
              node={selectedNode}
              selectedNodeId={selectedNodeId}
              agents={agents}
              connections={connections}
              workflowNodes={draft.definition.nodes}
              mcpServers={mcpServers}
              knowledgeSpaces={knowledgeSpaces}
              knowledgeSources={knowledgeSources}
              onUpdate={onUpdateNode}
              onRemove={onRemoveNode}
              disabled={disabled}
            />
          }
          nodes={graphNodes.map((node) => ({
            id: node.id,
            position: node.position,
            agentName: node.data.agentName,
            instruction: node.data.instruction,
            selected: Boolean(node.data.selected),
            status: node.data.status,
          }))}
          onAddNode={onAddNode}
          onAutoLayout={() => {
            const layout = layoutAgentGraph(
              draft.definition.nodes.map((node) => node.id),
              draft.definition.edges
            )
            Object.entries(layout).forEach(([id, position]) =>
              onPositionChange(id, position)
            )
          }}
          onClose={onClose}
          onConnect={onConnect}
          onDelete={() => {
            const workflow = workflows.find((item) => item.id === draft.id)
            if (workflow) onDelete(workflow)
          }}
          onPositionChange={onPositionChange}
          onRemoveEdge={(edge) =>
            onUpdate({
              definition: {
                ...draft.definition,
                edges: draft.definition.edges.filter(
                  (candidate) =>
                    candidate.from !== edge.from || candidate.to !== edge.to
                ),
              },
            })
          }
          onRun={onRun}
          onSave={onSave}
          onSelectNode={onSelectNode}
          onValidate={onValidate}
          onValidationDismiss={onValidationDismiss}
          saving={saving}
          schedulePanel={
            <>
              <ScheduleEditor
                schedule={draft.schedule}
                enabled={draft.enabled}
                nextRunAt={
                  draft.id
                    ? workflows.find((workflow) => workflow.id === draft.id)
                        ?.nextRunAt
                    : null
                }
                timezone={draft.timezone}
                onScheduleChange={(schedule) => onUpdate({ schedule })}
                onEnabledChange={(enabled) => onUpdate({ enabled })}
                disabled={disabled}
              />
              {draft.id ? (
                <WorkflowNotifications
                  disabled={disabled}
                  workflowId={draft.id}
                />
              ) : null}
            </>
          }
          settingsPanel={
            <Inspector.Section>
              <Inspector.SectionTitle>
                {t("Workflow settings")}
              </Inspector.SectionTitle>
              <Inspector.SectionContent>
                <Field data-invalid={validationTarget === "name"}>
                  <FieldLabel htmlFor="workflow-name">{t("Name")}</FieldLabel>
                  <Input
                    id="workflow-name"
                    aria-invalid={validationTarget === "name"}
                    autoFocus={validationTarget === "name"}
                    value={draft.name}
                    disabled={disabled}
                    onChange={(event) => onUpdate({ name: event.target.value })}
                    placeholder={t("Research then synthesize")}
                  />
                  {validationTarget === "name" && (
                    <FieldDescription>
                      {t(
                        "Enter a name so this workflow can be saved and found later."
                      )}
                    </FieldDescription>
                  )}
                </Field>
                <Field>
                  <FieldLabel htmlFor="workflow-description">
                    {t("Description")}
                  </FieldLabel>
                  <Textarea
                    id="workflow-description"
                    minRows={2}
                    value={draft.description}
                    disabled={disabled}
                    onChange={(event) =>
                      onUpdate({ description: event.target.value })
                    }
                    placeholder={t("What this workflow produces")}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="workflow-visibility">
                    {t("Visibility")}
                  </FieldLabel>
                  <Select
                    value={draft.visibility}
                    disabled={disabled}
                    onValueChange={(value) =>
                      onUpdate({
                        visibility: (value ??
                          "private") as WorkflowDraft["visibility"],
                      })
                    }
                  >
                    <SelectTrigger id="workflow-visibility">
                      <SelectValue>
                        {t(visibilityLabel(draft.visibility))}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="private">{t("Private")}</SelectItem>
                        <SelectItem value="workspace">
                          {t("Workspace shared")}
                        </SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="workflow-timezone">
                    {t("Timezone")}
                  </FieldLabel>
                  <Input
                    id="workflow-timezone"
                    value={draft.timezone}
                    disabled={disabled}
                    onChange={(event) =>
                      onUpdate({ timezone: event.target.value })
                    }
                    placeholder="Europe/Berlin"
                  />
                </Field>
              </Inspector.SectionContent>
            </Inspector.Section>
          }
          title={draft.name}
          validating={validating}
          validationMessage={validationMessage}
          validationTarget={validationTarget}
          validationTone={validationTone}
        />
      ) : null}
    </div>
  )
}

function InspectorSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <Inspector.Section collapsible defaultOpen={false}>
      <Inspector.SectionTitle>{title}</Inspector.SectionTitle>
      <Inspector.SectionContent className="flex flex-col gap-4">
        {children}
      </Inspector.SectionContent>
    </Inspector.Section>
  )
}

function NodeInspector({
  node,
  selectedNodeId,
  agents,
  connections,
  workflowNodes,
  mcpServers,
  knowledgeSpaces,
  knowledgeSources,
  onUpdate,
  onRemove,
  disabled = false,
}: {
  node?: AgentWorkflowNode
  selectedNodeId: string
  agents: Agent[]
  connections: AgentConnection[]
  workflowNodes: AgentWorkflowNode[]
  mcpServers: MCPServer[]
  knowledgeSpaces: KnowledgeSpace[]
  knowledgeSources: KnowledgeSource[]
  onUpdate: (id: string, patch: Partial<AgentWorkflowNode>) => void
  onRemove: () => void
  disabled?: boolean
}) {
  const { t } = useTranslations()

  if (!node)
    return (
      <p className="flex min-h-48 items-center justify-center px-4 text-center text-sm text-muted-foreground">
        {t("Select a node to configure its agent, context, and safety policy.")}
      </p>
    )
  const context = node.context ?? {}
  const inputBindings = node.inputBindings ?? []
  const otherNodes = workflowNodes.filter(
    (candidate) => candidate.id !== node.id
  )
  const selectedAgent = agents.find((agent) => agent.id === node.agentId)
  const selectedConnection = selectedAgent?.connectionId
    ? connections.find(
        (connection) => connection.id === selectedAgent.connectionId
      )
    : undefined

  const updateBinding = (index: number, patch: Partial<AgentInputBinding>) => {
    const next = inputBindings.map((binding, bindingIndex) =>
      bindingIndex === index ? { ...binding, ...patch } : binding
    )
    onUpdate(node.id, { inputBindings: next })
  }

  const addBinding = () => {
    const existingNames = new Set(inputBindings.map((binding) => binding.name))
    let name = "input"
    let suffix = 2
    while (existingNames.has(name)) {
      name = `input_${suffix}`
      suffix += 1
    }
    onUpdate(node.id, {
      inputBindings: [...inputBindings, { name, source: "input" }],
    })
  }

  const removeBinding = (index: number) => {
    onUpdate(node.id, {
      inputBindings: inputBindings.filter(
        (_, bindingIndex) => bindingIndex !== index
      ),
    })
  }

  return (
    <>
      <Inspector.Section>
        <Inspector.SectionTitle>
          {t("Step")} · {selectedNodeId}
        </Inspector.SectionTitle>
        <Inspector.SectionAction>
          <Button
            size="icon-sm"
            variant="ghost"
            disabled={disabled}
            onClick={onRemove}
            aria-label={t("Remove selected node")}
          >
            <Trash2 />
          </Button>
        </Inspector.SectionAction>
        <Inspector.SectionContent className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor={`agent-${node.id}`}>{t("Agent")}</FieldLabel>
            <Select
              value={node.agentId}
              disabled={disabled}
              onValueChange={(value) =>
                onUpdate(node.id, {
                  agentId: value ?? undefined,
                })
              }
            >
              <SelectTrigger id={`agent-${node.id}`}>
                <SelectValue>
                  {selectedAgent
                    ? `${agentToSavedLabel(selectedAgent)} · ${t(
                        selectedAgent.kind === "remote" ? "Remote" : "Native"
                      )}${
                        selectedAgent.kind === "remote" && selectedConnection
                          ? ` · ${t(connectionScopeLabel(selectedConnection.scopeType))}`
                          : ""
                      }`
                    : t("Select an agent")}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {agents.map((agent) => {
                    const connection = agent.connectionId
                      ? connections.find(
                          (candidate) => candidate.id === agent.connectionId
                        )
                      : undefined
                    return (
                      <SelectItem key={agent.id} value={agent.id}>
                        {agent.name} ·{" "}
                        {t(agent.kind === "remote" ? "Remote" : "Native")}
                        {agent.kind === "remote" && connection
                          ? ` · ${t(connectionScopeLabel(connection.scopeType))}`
                          : ""}
                      </SelectItem>
                    )
                  })}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor={`instruction-${node.id}`}>
              {t("Instruction")}
            </FieldLabel>
            <Textarea
              id={`instruction-${node.id}`}
              rows={5}
              value={node.instruction}
              disabled={disabled}
              onChange={(event) =>
                onUpdate(node.id, { instruction: event.target.value })
              }
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={`output-format-${node.id}`}>
              {t("Output format")}
            </FieldLabel>
            <Select
              value={node.outputFormat || "response"}
              disabled={disabled}
              onValueChange={(value) =>
                onUpdate(node.id, {
                  outputFormat: (value === "response"
                    ? ""
                    : value) as AgentWorkflowNode["outputFormat"],
                })
              }
            >
              <SelectTrigger
                aria-label={t("Output format")}
                className="w-full"
                id={`output-format-${node.id}`}
              >
                <SelectValue>
                  {t(outputFormatLabel(node.outputFormat))}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="response">{t("Response only")}</SelectItem>
                  {["pdf", "md", "txt", "json", "csv", "html"].map((format) => (
                    <SelectItem key={format} value={format}>
                      {format.toUpperCase()} file
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription>
              {t(
                "The final response is saved as a downloadable file. Agents can also create files when instructed."
              )}
            </FieldDescription>
          </Field>
        </Inspector.SectionContent>
      </Inspector.Section>
      <InspectorSection title={t("Safety & execution")}>
        {" "}
        <div className="grid gap-3">
          <Field>
            <FieldLabel htmlFor={`approval-${node.id}`}>
              {t("Approval")}
            </FieldLabel>
            <Select
              value={node.approvalMode || "review"}
              disabled={disabled}
              onValueChange={(value) =>
                onUpdate(node.id, { approvalMode: value ?? "review" })
              }
            >
              <SelectTrigger id={`approval-${node.id}`}>
                <SelectValue>
                  {t(approvalModeLabel(node.approvalMode || "review"))}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="read_only_auto">
                    {t("Auto trusted read-only")}
                  </SelectItem>
                  <SelectItem value="review">{t("Always review")}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor={`max-attempts-${node.id}`}>
              {t("Max attempts")}
            </FieldLabel>
            <Input
              id={`max-attempts-${node.id}`}
              type="number"
              min={1}
              max={3}
              value={node.retry?.maxAttempts ?? 3}
              disabled={disabled}
              onChange={(event) =>
                onUpdate(node.id, {
                  retry: {
                    maxAttempts: Math.max(
                      1,
                      Math.min(3, Number(event.target.value) || 1)
                    ),
                  },
                })
              }
            />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor={`timeout-${node.id}`}>
            {t("Node timeout (seconds)")}
          </FieldLabel>
          <Input
            id={`timeout-${node.id}`}
            type="number"
            min={1}
            max={600}
            value={node.timeoutSeconds ?? 600}
            disabled={disabled}
            onChange={(event) =>
              onUpdate(node.id, {
                timeoutSeconds: Math.max(
                  1,
                  Math.min(600, Number(event.target.value) || 600)
                ),
              })
            }
          />
        </Field>
      </InspectorSection>
      <InspectorSection title={t("Input & output mappings")}>
        {" "}
        <FieldSet>
          <div className="flex items-start justify-between gap-3">
            <div>
              <FieldLegend variant="label">
                {t("Input and output mappings")}
              </FieldLegend>
              <FieldDescription>
                {t(
                  "Give this node named values from the workflow run or a connected previous node."
                )}
              </FieldDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={addBinding}
              disabled={disabled}
            >
              <Plus data-icon="inline-start" />
              {t("Add mapping")}
            </Button>
          </div>
          {inputBindings.length ? (
            <div className="flex flex-col gap-3">
              {inputBindings.map((binding, index) => {
                const source = binding.source.trim().toLowerCase()
                return (
                  <div
                    key={`${node.id}-binding-${index}`}
                    className="rounded-xl bg-muted/50 p-3"
                  >
                    <div className="grid gap-3">
                      <Field>
                        <FieldLabel
                          htmlFor={`binding-name-${node.id}-${index}`}
                        >
                          {t("Name")}
                        </FieldLabel>
                        <Input
                          id={`binding-name-${node.id}-${index}`}
                          value={binding.name}
                          disabled={disabled}
                          onChange={(event) =>
                            updateBinding(index, { name: event.target.value })
                          }
                          placeholder="research_question"
                        />
                      </Field>
                      <Field>
                        <FieldLabel
                          htmlFor={`binding-source-${node.id}-${index}`}
                        >
                          {t("Source")}
                        </FieldLabel>
                        <Select
                          value={source === "node" ? "node" : "input"}
                          disabled={disabled}
                          onValueChange={(value) =>
                            updateBinding(index, {
                              source: value === "node" ? "node" : "input",
                              nodeId:
                                value === "node" ? binding.nodeId : undefined,
                              path: value === "node" ? binding.path : undefined,
                            })
                          }
                        >
                          <SelectTrigger
                            id={`binding-source-${node.id}-${index}`}
                          >
                            <SelectValue>
                              {source === "node"
                                ? t("Previous output")
                                : t("Workflow input")}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="input">
                                {t("Workflow input")}
                              </SelectItem>
                              <SelectItem value="node">
                                {t("Previous output")}
                              </SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="self-end"
                        onClick={() => removeBinding(index)}
                        disabled={disabled}
                        aria-label={t("Remove {value0} mapping", {
                          value0: binding.name || "input",
                        })}
                      >
                        <X data-icon="inline-start" />
                      </Button>
                    </div>
                    {source === "node" && (
                      <div className="mt-3 grid gap-3">
                        <Field>
                          <FieldLabel
                            htmlFor={`binding-node-${node.id}-${index}`}
                          >
                            {t("Previous node")}
                          </FieldLabel>
                          <Select
                            value={binding.nodeId ?? "none"}
                            disabled={disabled || !otherNodes.length}
                            onValueChange={(value) =>
                              updateBinding(index, {
                                nodeId:
                                  value === "none"
                                    ? undefined
                                    : (value ?? undefined),
                              })
                            }
                          >
                            <SelectTrigger
                              id={`binding-node-${node.id}-${index}`}
                            >
                              <SelectValue>
                                {otherNodes.find(
                                  (candidate) => candidate.id === binding.nodeId
                                )?.id ?? t("Choose a connected node")}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem value="none">
                                  {t("Choose a connected node")}
                                </SelectItem>
                                {otherNodes.map((candidate) => (
                                  <SelectItem
                                    key={candidate.id}
                                    value={candidate.id}
                                  >
                                    {candidate.id}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </Field>
                        <Field>
                          <FieldLabel
                            htmlFor={`binding-path-${node.id}-${index}`}
                          >
                            {t("Output path (optional)")}
                          </FieldLabel>
                          <Input
                            id={`binding-path-${node.id}-${index}`}
                            value={binding.path ?? ""}
                            disabled={disabled}
                            onChange={(event) =>
                              updateBinding(index, {
                                path: event.target.value || undefined,
                              })
                            }
                            placeholder="result.summary"
                          />
                        </Field>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t(
                "No mappings yet. Nodes receive the workflow context by default."
              )}
            </p>
          )}
        </FieldSet>
      </InspectorSection>
      <InspectorSection title={t("Context & permissions")}>
        {" "}
        <FieldSet>
          <FieldLegend variant="label">{t("Delegation allowlist")}</FieldLegend>
          <FieldDescription>
            {t(
              "These agents may be selected by this node when it delegates work."
            )}
          </FieldDescription>
          <div className="flex max-h-32 flex-col gap-2 overflow-y-auto">
            {agents.length ? (
              agents
                .filter((agent) => agent.id !== node.agentId)
                .map((agent) => (
                  <label
                    key={agent.id}
                    className="flex items-center gap-2 text-xs"
                  >
                    <Checkbox
                      checked={
                        node.delegationAgentIds?.includes(agent.id) ?? false
                      }
                      disabled={disabled}
                      onCheckedChange={() => {
                        const current = node.delegationAgentIds ?? []
                        onUpdate(node.id, {
                          delegationAgentIds: current.includes(agent.id)
                            ? current.filter((id) => id !== agent.id)
                            : [...current, agent.id],
                        })
                      }}
                    />
                    <span className="truncate">{agent.name}</span>
                    <span className="text-muted-foreground">
                      {t(agent.kind === "remote" ? "Remote" : "Native")}
                    </span>
                  </label>
                ))
            ) : (
              <span className="text-xs text-muted-foreground">
                {t("Add another agent to enable delegation.")}
              </span>
            )}
          </div>
        </FieldSet>
        <FieldSet>
          <FieldLegend variant="label">{t("MCP grants")}</FieldLegend>
          <FieldDescription>
            {t(
              "Only selected servers and tools enter this node’s immutable context scope."
            )}
          </FieldDescription>
          <div className="flex max-h-32 flex-col gap-2 overflow-y-auto">
            {mcpServers.length ? (
              mcpServers.map((server) => (
                <label
                  key={server.id}
                  className="flex items-center gap-2 text-xs"
                >
                  <Checkbox
                    checked={context.mcpServerIds?.includes(server.id) ?? false}
                    disabled={disabled}
                    onCheckedChange={() => {
                      const current = context.mcpServerIds ?? []
                      onUpdate(node.id, {
                        context: updateContext(context, {
                          mcpServerIds: current.includes(server.id)
                            ? current.filter((id) => id !== server.id)
                            : [...current, server.id],
                        }),
                      })
                    }}
                  />
                  <span className="truncate">{server.name}</span>
                </label>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">
                {t("No MCP servers connected.")}
              </span>
            )}
          </div>
          {mcpServers
            .filter((server) => context.mcpServerIds?.includes(server.id))
            .map((server) => (
              <MCPToolPicker
                key={server.id}
                server={server}
                value={context.mcpTools}
                disabled={disabled}
                onChange={(mcpTools) =>
                  onUpdate(node.id, {
                    context: updateContext(context, { mcpTools }),
                  })
                }
              />
            ))}
        </FieldSet>
        <FieldSet>
          <FieldLegend variant="label">
            {t("Storage folder grants")}
          </FieldLegend>
          <FieldDescription>
            {t(
              "Every run reads the current contents of the selected folder and all of its subfolders. The resolved files are frozen in the run snapshot for auditability."
            )}
          </FieldDescription>
          <div className="flex max-h-32 flex-col gap-2 overflow-y-auto">
            {knowledgeSpaces.length ? (
              knowledgeSpaces.map((space) => (
                <label
                  key={space.id}
                  className="flex items-center gap-2 text-xs"
                >
                  <Checkbox
                    checked={
                      context.knowledgeSpaceIds?.includes(space.id) ?? false
                    }
                    disabled={disabled}
                    onCheckedChange={() => {
                      const current = context.knowledgeSpaceIds ?? []
                      onUpdate(node.id, {
                        context: updateContext(context, {
                          knowledgeSpaceIds: current.includes(space.id)
                            ? current.filter((id) => id !== space.id)
                            : [...current, space.id],
                        }),
                      })
                    }}
                  />
                  <span className="truncate">
                    {knowledgeSpacePath(space, knowledgeSpaces)}
                  </span>
                  <span className="text-muted-foreground">
                    {space.itemCount}
                  </span>
                </label>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">
                {t("Create a folder in Storage first.")}
              </span>
            )}
          </div>
        </FieldSet>
        <FieldSet>
          <FieldLegend variant="label">
            {t("Individual file grants")}
          </FieldLegend>
          <div className="flex max-h-24 flex-col gap-2 overflow-y-auto">
            {knowledgeSources.length ? (
              knowledgeSources.map((source) => (
                <label
                  key={source.id}
                  className="flex items-center gap-2 text-xs"
                >
                  <Checkbox
                    checked={
                      context.knowledgeSourceIds?.includes(source.id) ?? false
                    }
                    disabled={disabled}
                    onCheckedChange={() => {
                      const current = context.knowledgeSourceIds ?? []
                      onUpdate(node.id, {
                        context: updateContext(context, {
                          knowledgeSourceIds: current.includes(source.id)
                            ? current.filter((id) => id !== source.id)
                            : [...current, source.id],
                        }),
                      })
                    }}
                  />
                  <span className="truncate">{source.title}</span>
                </label>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">
                {t("No knowledge sources available.")}
              </span>
            )}
          </div>
        </FieldSet>
        <FieldSet>
          <FieldLegend variant="label">{t("More context")}</FieldLegend>
          <FieldDescription>
            {t("Access is checked at run time and stays limited to this node.")}
          </FieldDescription>
          <FieldGroup>
            <KnowledgeItemPicker
              id={`repositories-${node.id}`}
              type="repository"
              value={context.repositoryIds}
              disabled={disabled}
              onChange={(repositoryIds) =>
                onUpdate(node.id, {
                  context: updateContext(context, { repositoryIds }),
                })
              }
            />
            <KnowledgeItemPicker
              id={`notes-${node.id}`}
              type="note"
              value={context.noteIds}
              disabled={disabled}
              onChange={(noteIds) =>
                onUpdate(node.id, {
                  context: updateContext(context, { noteIds }),
                })
              }
            />
            <KnowledgeItemPicker
              id={`transcriptions-${node.id}`}
              type="transcript"
              value={context.transcriptionSessionIds}
              disabled={disabled}
              onChange={(transcriptionSessionIds) =>
                onUpdate(node.id, {
                  context: updateContext(context, {
                    transcriptionSessionIds,
                  }),
                })
              }
            />
          </FieldGroup>
        </FieldSet>
      </InspectorSection>
    </>
  )
}

function ScheduleEditor({
  schedule,
  enabled,
  nextRunAt,
  timezone,
  onScheduleChange,
  onEnabledChange,
  disabled = false,
}: {
  schedule: AgentSchedule
  enabled: boolean
  nextRunAt?: string | null
  timezone: string
  onScheduleChange: (schedule: AgentSchedule) => void
  onEnabledChange: (enabled: boolean) => void
  disabled?: boolean
}) {
  const { t, locale } = useTranslations()

  const kind = schedule.kind || "manual"
  return (
    <section className="flex flex-col gap-3 rounded-xl bg-muted/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium">{t("Schedule")}</h3>
          <p className="text-xs text-muted-foreground">
            {t(
              "Daily, weekly, and monthly recurrence use the workflow timezone."
            )}
          </p>
        </div>
        <Field orientation="horizontal">
          <Switch
            aria-label={t("Enable schedule")}
            id="schedule-enabled"
            checked={enabled}
            disabled={disabled}
            onCheckedChange={onEnabledChange}
          />
          <FieldLabel htmlFor="schedule-enabled">{t("Enabled")}</FieldLabel>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field>
          <FieldLabel htmlFor="schedule-recurrence">
            {t("Recurrence")}
          </FieldLabel>
          <Select
            value={kind}
            disabled={disabled}
            onValueChange={(value) =>
              onScheduleChange(
                value === "manual"
                  ? { kind: "manual" }
                  : {
                      ...schedule,
                      kind: value ?? "manual",
                      interval: schedule.interval || 1,
                      time: schedule.time || "09:00",
                      weekday:
                        schedule.weekday || (value === "monthly" ? 1 : 1),
                    }
              )
            }
          >
            <SelectTrigger id="schedule-recurrence">
              <SelectValue>{t(scheduleKindLabel(kind))}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="manual">{t("Manual only")}</SelectItem>
                <SelectItem value="daily">{t("Daily")}</SelectItem>
                <SelectItem value="weekly">{t("Weekly")}</SelectItem>
                <SelectItem value="monthly">{t("Monthly")}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        {kind !== "manual" && (
          <>
            <Field>
              <FieldLabel htmlFor="schedule-interval">{t("Every")}</FieldLabel>
              <Input
                id="schedule-interval"
                type="number"
                min={1}
                max={365}
                value={schedule.interval ?? 1}
                disabled={disabled}
                onChange={(event) =>
                  onScheduleChange({
                    ...schedule,
                    interval: Math.max(1, Number(event.target.value) || 1),
                  })
                }
              />
            </Field>
            {kind === "weekly" && (
              <Field>
                <FieldLabel htmlFor="schedule-weekday">
                  {t("Weekday")}
                </FieldLabel>
                <Select
                  value={String(schedule.weekday ?? 1)}
                  disabled={disabled}
                  onValueChange={(value) =>
                    onScheduleChange({
                      ...schedule,
                      weekday: Number(value ?? 1),
                    })
                  }
                >
                  <SelectTrigger id="schedule-weekday">
                    <SelectValue>{weekdayLabel(schedule.weekday)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {[
                        t("Sunday"),
                        t("Monday"),
                        t("Tuesday"),
                        t("Wednesday"),
                        t("Thursday"),
                        t("Friday"),
                        t("Saturday"),
                      ].map((day, index) => (
                        <SelectItem key={day} value={String(index)}>
                          {day}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            )}
            {kind === "monthly" && (
              <Field>
                <FieldLabel htmlFor="schedule-day-of-month">
                  {t("Day of month")}
                </FieldLabel>
                <Input
                  id="schedule-day-of-month"
                  type="number"
                  min={1}
                  max={31}
                  value={schedule.weekday ?? 1}
                  disabled={disabled}
                  onChange={(event) =>
                    onScheduleChange({
                      ...schedule,
                      weekday: Math.max(
                        1,
                        Math.min(31, Number(event.target.value) || 1)
                      ),
                    })
                  }
                />
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="schedule-time">{t("Time")}</FieldLabel>
              <Input
                id="schedule-time"
                type="time"
                value={schedule.time ?? "09:00"}
                disabled={disabled}
                onChange={(event) =>
                  onScheduleChange({ ...schedule, time: event.target.value })
                }
              />
            </Field>
          </>
        )}
      </div>
      <div className="rounded-lg border bg-background/70 px-3 py-2 text-xs">
        <p className="font-medium">
          {workflowScheduleDescription(schedule, t)}
        </p>
        {schedule.kind && schedule.kind !== "manual" ? (
          <p className="mt-1 text-muted-foreground">
            {t("Next run:")}{" "}
            {formatWorkflowNextRun(nextRunAt, timezone, t, locale)}
          </p>
        ) : null}
      </div>
    </section>
  )
}
