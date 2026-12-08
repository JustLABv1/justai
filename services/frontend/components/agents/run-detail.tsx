"use client"

import { Fragment, type ReactNode, useState } from "react"
import {
  Check,
  ChevronDown,
  CircleX,
  Hand,
  Sparkles,
  Terminal,
  FileText,
  GitBranch,
  MoreHorizontal,
  RotateCcw,
  Square,
  Trash2,
  UserRound,
  Wrench,
} from "lucide-react"

import { AgentAvatar } from "@/components/agent-avatar"
import { RunFiles } from "@/components/agent-run-files"
import {
  activeRunStatuses,
  formatRunDuration,
  runLevels,
  runSourceText,
  RunStatusIcon,
  runStatusText,
} from "@/components/agents/run-status"
import { StaticAssistantMarkdown } from "@/components/assistant-ui/markdown-text"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Menu } from "@/components/panelui/menu"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import type {
  Agent,
  AgentApproval,
  AgentRun,
  AgentRunEvent,
  AgentRunNode,
  AgentWorkflow,
} from "@/lib/types"
import { cn } from "@/lib/utils"

/** Branch colours of parallel steps, in order. */
const branchColors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
]

type DecisionHandler = (
  approval: AgentApproval,
  decision: "approved" | "rejected"
) => void

/** What the run was asked to do, for its heading. */
export function runTitle(
  run: AgentRun,
  workflow: AgentWorkflow | undefined,
  fallback: string
) {
  const input = runInputText(run.input)
  if (input && input.length <= 120 && !input.includes("\n")) return input
  return workflow?.name ?? fallback
}

/** What a step was asked to do, or its title when that is unknown. */
function nodeInstruction(node: AgentRunNode) {
  return node.definition?.instruction?.trim() || stepTitle(node)
}

/** A node key such as `draft_reply` as a heading: "Draft reply". */
function stepTitle(node: AgentRunNode) {
  const words = node.nodeKey.replace(/[_-]+/g, " ").trim()
  return words ? words[0].toUpperCase() + words.slice(1) : node.nodeKey
}

export function RunDetail({
  run,
  agents,
  workflow,
  events,
  onCancel,
  onRetry,
  onDelete,
  onDecision,
  disabled = false,
}: {
  run: AgentRun
  agents: Agent[]
  workflow?: AgentWorkflow
  events: AgentRunEvent[]
  onCancel: () => void
  onRetry: () => void
  onDelete: () => void
  onDecision: DecisionHandler
  disabled?: boolean
}) {
  const { t, locale } = useTranslations()
  const nodes = run.nodes ?? []
  const approvals = (run.approvals ?? []).filter(
    (approval) => approval.status === "pending"
  )
  const levels = runLevels(
    nodes.map((node) => node.nodeKey),
    workflow?.definition.edges ?? []
  )
  const byKey = new Map(nodes.map((node) => [node.nodeKey, node]))
  const orderedNodes = levels.flat().flatMap((key) => byKey.get(key) ?? [])
  const parallel = levels.some((level) => level.length > 1)
  const agentOf = (node: AgentRunNode) =>
    agents.find((agent) => agent.id === node.agentId)
  const rootAgent = agents.find((agent) => agent.id === run.rootAgentId)
  const leadAgent = rootAgent ?? (nodes[0] ? agentOf(nodes[0]) : undefined)
  const active = activeRunStatuses.includes(run.status)
  const input = runInputText(run.input)
  const title = runTitle(run, workflow, t("Agent run"))

  // Steps that need a look start open: running or failed.
  const [openSteps, setOpenSteps] = useState<Set<string>>(
    () =>
      new Set(
        nodes
          .filter((node) => ["running", "failed"].includes(node.status))
          .map((node) => node.id)
      )
  )
  const toggleStep = (id: string, open: boolean) =>
    setOpenSteps((current) => {
      const next = new Set(current)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })
  const showStep = (id: string) => {
    toggleStep(id, true)
    window.requestAnimationFrame(() =>
      document
        .getElementById(`run-step-${id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" })
    )
  }

  return (
    <div className="flex min-w-0 flex-col">
      <header className="flex flex-col gap-3 border-b px-6 pt-6 pr-16 pb-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 text-lg leading-snug font-semibold break-words">
            {title}
          </h2>
          <div className="-mt-1 flex shrink-0 items-center gap-1">
            {active && (
              <Button
                disabled={disabled}
                onClick={onCancel}
                size="sm"
                variant="outline"
              >
                <Square data-icon="inline-start" />
                {t("Stop")}
              </Button>
            )}
            {["failed", "cancelled"].includes(run.status) && (
              <Button
                aria-label={t("Retry")}
                disabled={disabled}
                onClick={onRetry}
                size="icon-sm"
                title={t("Retry")}
                variant="ghost"
              >
                <RotateCcw />
              </Button>
            )}
            <Menu>
              <Menu.Trigger
                render={
                  <Button
                    aria-label={t("More actions for {value0}", {
                      value0: title,
                    })}
                    size="icon-sm"
                    variant="ghost"
                  />
                }
              >
                <MoreHorizontal />
              </Menu.Trigger>
              <Menu.Content align="end">
                {run.conversationId && (
                  <>
                    <Menu.Item render={<a href={`/${run.conversationId}`} />}>
                      <UserRound />
                      {t("Open chat")}
                    </Menu.Item>
                    <Menu.Separator />
                  </>
                )}
                <Menu.Item
                  disabled={disabled || active}
                  onClick={onDelete}
                  variant="destructive"
                >
                  <Trash2 />
                  {active
                    ? t("Cancel this run before deleting it")
                    : t("Delete run")}
                </Menu.Item>
              </Menu.Content>
            </Menu>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
            {leadAgent && (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-foreground">
                <AgentAvatar seedKey={leadAgent.id} size={18} />
                <span className="truncate">{leadAgent.name}</span>
              </span>
            )}
            {workflow && title !== workflow.name && (
              <span className="truncate">· {workflow.name}</span>
            )}
            <span>· {t(runSourceText(run.sourceType))}</span>
            <time dateTime={run.startedAt}>
              ·{" "}
              {new Date(run.startedAt).toLocaleString(locale, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </time>
          </div>
          <span className="inline-flex items-center gap-2">
            <RunStatusIcon status={run.status} />
            <span>{t(runStatusText(run.status))}</span>
            <span className="text-muted-foreground tabular-nums">
              {formatRunDuration(run.startedAt, run.finishedAt)}
            </span>
          </span>
        </div>
        {input && input !== title && (
          <p className="line-clamp-3 text-sm whitespace-pre-wrap text-muted-foreground">
            {input}
          </p>
        )}
      </header>

      {parallel && (
        <div className="border-b px-6 py-5">
          <RunOrchestrator
            agents={agents}
            byKey={byKey}
            events={events}
            levels={levels}
            onSelect={showStep}
          />
        </div>
      )}

      <div className="flex flex-col px-3 py-3">
        {orderedNodes.map((node) => (
          <Fragment key={node.id}>
            <RunStep
              agent={agentOf(node)}
              events={events.filter((event) => event.nodeId === node.id)}
              instruction={
                workflow?.definition.nodes.find(
                  (candidate) => candidate.id === node.nodeKey
                )?.instruction ?? node.definition?.instruction
              }
              node={node}
              onOpenChange={(open) => toggleStep(node.id, open)}
              open={openSteps.has(node.id)}
              showAgent={orderedNodes.length > 1}
            />
            {approvals
              .filter((approval) => approval.nodeId === node.id)
              .map((approval) => (
                <ApprovalCard
                  approval={approval}
                  key={approval.id}
                  onDecision={onDecision}
                />
              ))}
          </Fragment>
        ))}
        {approvals
          .filter(
            (approval) =>
              !approval.nodeId ||
              !nodes.some((node) => node.id === approval.nodeId)
          )
          .map((approval) => (
            <ApprovalCard
              approval={approval}
              key={approval.id}
              onDecision={onDecision}
            />
          ))}

        {run.summary ? (
          <RunRow
            defaultOpen
            icon={<FileText aria-hidden="true" />}
            label={t("Result")}
          >
            <StaticAssistantMarkdown
              className="text-sm break-words [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
              content={run.summary}
            />
          </RunRow>
        ) : run.error ? (
          <RunRow
            defaultOpen
            icon={<CircleX aria-hidden="true" className="text-destructive" />}
            label={t("Run error")}
          >
            <p className="text-sm break-words whitespace-pre-wrap text-destructive">
              {run.error}
            </p>
          </RunRow>
        ) : active ? (
          <p className="px-3 py-2.5 pl-11 text-sm text-muted-foreground">
            {t("The result will appear here when the run completes.")}
          </p>
        ) : null}

        {(run.artifacts?.length ?? 0) > 0 && (
          <div className="px-3 py-3 pl-11">
            <RunFiles run={run} />
          </div>
        )}

        <RunRow
          icon={<Terminal aria-hidden="true" />}
          label={t("Activity log")}
          meta={t("{value0} events", { value0: events.length })}
        >
          <RunEventLog agents={agents} events={events} nodes={nodes} />
        </RunRow>
      </div>
    </div>
  )
}

/**
 * One line of a run, as in a timeline: an icon, what happened, how long it
 * took and how it ended. It opens to show the details.
 */
function RunRow({
  icon,
  label,
  meta,
  duration,
  status,
  open,
  defaultOpen = false,
  onOpenChange,
  id,
  children,
}: {
  icon: ReactNode
  label: ReactNode
  meta?: ReactNode
  duration?: string
  status?: string
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  id?: string
  children?: ReactNode
}) {
  const [ownOpen, setOwnOpen] = useState(defaultOpen)
  const isOpen = open ?? ownOpen
  const setOpen = (next: boolean) => {
    setOwnOpen(next)
    onOpenChange?.(next)
  }
  return (
    <Collapsible id={id} onOpenChange={setOpen} open={isOpen}>
      <CollapsibleTrigger
        className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
        disabled={!children}
      >
        <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-[18px]">
          {icon}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm">
          {label}
          {meta && <span className="text-muted-foreground"> · {meta}</span>}
        </span>
        {duration && (
          <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
            {duration}
          </span>
        )}
        {status && <RunStatusIcon status={status} />}
        {children && (
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform",
              isOpen && "rotate-180"
            )}
          />
        )}
      </CollapsibleTrigger>
      {children && (
        <CollapsibleContent>
          <div className="pt-1 pr-3 pb-3 pl-11">{children}</div>
        </CollapsibleContent>
      )}
    </Collapsible>
  )
}

/**
 * Parallel workflows as a fan-out: single steps as rows, side-by-side steps
 * as cards hanging off a shared rail, each branch in its own colour.
 */
function RunOrchestrator({
  levels,
  byKey,
  agents,
  events,
  onSelect,
}: {
  levels: string[][]
  byKey: Map<string, AgentRunNode>
  agents: Agent[]
  events: AgentRunEvent[]
  onSelect: (nodeId: string) => void
}) {
  const { t } = useTranslations()
  const first = (levels[0] ?? []).flatMap((key) => byKey.get(key) ?? [])
  const fanOut = first.length > 1
  const returned = first.filter((node) => node.status === "completed").length
  const fanOutStatus = first.some((node) => node.status === "failed")
    ? "failed"
    : returned === first.length
      ? "completed"
      : first.some((node) => node.status === "waiting_approval")
        ? "waiting_approval"
        : "running"
  return (
    <div className="@container flex flex-col">
      {/* A run that starts in parallel: what it split into, before the cards. */}
      {fanOut && (
        <div className="flex flex-col">
          <div className="flex min-w-0 items-center gap-3 py-1.5">
            <span className="flex size-[22px] shrink-0 items-center justify-center text-muted-foreground">
              <GitBranch aria-hidden="true" className="size-4" />
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              {t("{value0} steps in parallel", { value0: first.length })}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
              <RunStatusIcon status={fanOutStatus} />
              {t("{value0} of {value1} returned", {
                value0: returned,
                value1: first.length,
              })}
            </span>
          </div>
          <ul className="ml-[11px] flex flex-col gap-1.5 border-l py-2 pl-5">
            {first.map((node, position) => (
              <li
                className="flex min-w-0 items-center gap-2.5 text-sm text-muted-foreground"
                key={node.id}
              >
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full"
                  style={{
                    background: branchColors[position % branchColors.length],
                  }}
                />
                <span className="truncate">{nodeInstruction(node)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {levels.map((level, index) => {
        const levelNodes = level.flatMap((key) => byKey.get(key) ?? [])
        const connector = index > 0 && (
          <span
            aria-hidden="true"
            className="ml-[11px] h-4 w-px shrink-0 bg-border"
          />
        )
        if (levelNodes.length === 1) {
          const node = levelNodes[0]
          const agent = agents.find((item) => item.id === node.agentId)
          return (
            <div className="flex flex-col" key={level.join()}>
              {connector}
              <button
                className="flex min-w-0 cursor-pointer items-center gap-3 rounded-lg py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onSelect(node.id)}
                type="button"
              >
                <AgentAvatar seedKey={agent?.id ?? node.nodeKey} size={22} />
                <span className="min-w-0 flex-1 truncate text-sm">
                  <span className="font-medium">
                    {agent?.name ?? t("Agent unavailable")}
                  </span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {stepTitle(node)}
                  </span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  <RunStatusIcon status={node.status} />
                  <span className="hidden @md:inline">
                    {t(runStatusText(node.status))}
                  </span>
                  <span className="tabular-nums">
                    {node.startedAt
                      ? formatRunDuration(node.startedAt, node.finishedAt)
                      : ""}
                  </span>
                </span>
              </button>
            </div>
          )
        }
        const columns = Math.min(levelNodes.length, 4)
        const fansIn = index < levels.length - 1
        // Rails run from the timeline on the left to the last card's centre.
        const rail = {
          left: 11,
          right: `${50 / columns}%`,
        }
        return (
          <div className="flex flex-col" key={level.join()}>
            {connector}
            <div
              className={cn(
                "relative grid gap-3 @2xl:grid-cols-[repeat(var(--columns),minmax(0,1fr))] @2xl:pt-5",
                fansIn && "@2xl:pb-5"
              )}
              style={{ "--columns": columns } as React.CSSProperties}
            >
              {/* The rail the parallel steps hang off. */}
              <span
                aria-hidden="true"
                className="absolute top-0 hidden h-px bg-border @2xl:block"
                style={rail}
              />
              {/* Where their results come back together. */}
              {fansIn && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 hidden h-px bg-border @2xl:block"
                  style={rail}
                />
              )}
              {levelNodes.map((node, position) => {
                const agent = agents.find((item) => item.id === node.agentId)
                const color = branchColors[position % branchColors.length]
                const output = runNodeOutputText(node.output)
                const tools = toolCalls(
                  events.filter((event) => event.nodeId === node.id)
                ).length
                return (
                  <button
                    className="relative flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-xl bg-muted/50 p-3 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                    key={node.id}
                    onClick={() => onSelect(node.id)}
                    type="button"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute -top-5 left-1/2 hidden h-5 w-px -translate-x-1/2 @2xl:block"
                      style={{ background: color }}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 left-1/2 hidden size-2 -translate-x-1/2 rounded-full @2xl:block"
                      style={{ background: color }}
                    />
                    {fansIn && (
                      <>
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-5 left-1/2 hidden h-5 w-px -translate-x-1/2 @2xl:block"
                          style={{ background: color }}
                        />
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-1 left-1/2 hidden size-2 -translate-x-1/2 rounded-full @2xl:block"
                          style={{ background: color }}
                        />
                      </>
                    )}
                    <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                      <AgentAvatar
                        seedKey={agent?.id ?? node.nodeKey}
                        size={16}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {agent?.name ?? t("Agent unavailable")}
                      </span>
                      <span className="tabular-nums">
                        {node.startedAt
                          ? formatRunDuration(node.startedAt, node.finishedAt)
                          : ""}
                      </span>
                    </span>
                    <span className="truncate text-sm font-medium">
                      {stepTitle(node)}
                    </span>
                    <span className="flex min-w-0 items-center gap-1.5 text-xs">
                      <RunStatusIcon
                        className="size-3.5"
                        status={node.status}
                      />
                      <span className="truncate">
                        {tools
                          ? t("{value0} · {value1} tool calls", {
                              value0: t(runStatusText(node.status)),
                              value1: tools,
                            })
                          : t(runStatusText(node.status))}
                      </span>
                    </span>
                    {(node.error || output) && (
                      <span
                        className={cn(
                          "line-clamp-2 text-xs text-muted-foreground",
                          node.error && "text-destructive"
                        )}
                      >
                        {node.error || output}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

type ToolCall = {
  id: number
  tool: string
  server: string
  status: "running" | "completed" | "failed"
  startedAt: string
  finishedAt?: string
  error?: string
}

/** Pairs a node's tool events into calls, each with its outcome. */
function toolCalls(events: AgentRunEvent[]): ToolCall[] {
  const calls: ToolCall[] = []
  for (const event of events) {
    const payload = asRunRecord(event.payload)
    const tool = typeof payload?.tool === "string" ? payload.tool : "MCP tool"
    if (event.eventType === "tool.started") {
      calls.push({
        id: event.id,
        tool,
        server:
          typeof payload?.serverName === "string" ? payload.serverName : "",
        status: "running",
        startedAt: event.createdAt,
      })
    } else if (
      event.eventType === "tool.completed" ||
      event.eventType === "tool.failed"
    ) {
      const call = [...calls]
        .reverse()
        .find((item) => item.tool === tool && item.status === "running")
      if (!call) continue
      call.status =
        event.eventType === "tool.completed" ? "completed" : "failed"
      call.finishedAt = event.createdAt
      if (typeof payload?.error === "string") call.error = payload.error
    }
  }
  return calls
}

/** One step of a run: a row that opens to its tool calls, answer and raw values. */
function RunStep({
  node,
  agent,
  instruction,
  events,
  open,
  onOpenChange,
  showAgent,
}: {
  node: AgentRunNode
  agent?: Agent
  instruction?: string
  events: AgentRunEvent[]
  open: boolean
  onOpenChange: (open: boolean) => void
  /** With several agents in a run, each row names its own. */
  showAgent: boolean
}) {
  const { t, locale } = useTranslations()
  const calls = toolCalls(events)
  const output = runNodeOutputText(node.output)
  const progress = events
    .filter((event) => event.eventType === "node.progress")
    .map((event) => eventText(event))
    .join("")
  const response = output || progress
  const working = activeRunStatuses.includes(node.status)
  const label =
    instruction?.split("\n").find((line) => line.trim()) ?? stepTitle(node)

  return (
    <RunRow
      duration={
        node.startedAt
          ? formatRunDuration(node.startedAt, node.finishedAt)
          : undefined
      }
      icon={
        showAgent ? (
          <AgentAvatar seedKey={agent?.id ?? node.nodeKey} size={20} />
        ) : (
          <Sparkles aria-hidden="true" />
        )
      }
      id={`run-step-${node.id}`}
      label={label}
      meta={
        [
          showAgent ? (agent?.name ?? t("Agent unavailable")) : "",
          calls.length
            ? t("{value0} tool calls", { value0: calls.length })
            : "",
          node.attempt > 1
            ? t("attempt {value0}", { value0: node.attempt })
            : "",
        ]
          .filter(Boolean)
          .join(" · ") || undefined
      }
      onOpenChange={onOpenChange}
      open={open}
      status={node.status}
    >
      <div className="flex flex-col gap-3">
        {calls.length > 0 && (
          <ul className="-ml-8 flex flex-col">
            {calls.map((call) => (
              <li
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm"
                key={call.id}
              >
                <Wrench
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-mono text-[13px]">{call.tool}</span>
                  {call.server && (
                    <span className="text-muted-foreground">
                      {" "}
                      · {call.server}
                    </span>
                  )}
                  {call.error && (
                    <span className="block truncate text-xs text-destructive">
                      {call.error}
                    </span>
                  )}
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {call.finishedAt
                    ? formatRunDuration(call.startedAt, call.finishedAt)
                    : ""}
                </span>
                <RunStatusIcon status={call.status} />
              </li>
            ))}
          </ul>
        )}
        {response ? (
          <StaticAssistantMarkdown
            className="text-sm break-words text-muted-foreground [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
            content={response}
          />
        ) : working ? (
          <p className="text-sm text-muted-foreground">
            {t("Agent is working…")}
          </p>
        ) : !node.error ? (
          <p className="text-sm text-muted-foreground">
            {t("This agent did not return a response.")}
          </p>
        ) : null}
        {node.error && (
          <p className="text-sm break-words whitespace-pre-wrap text-destructive">
            {node.error}
          </p>
        )}
        <details className="group text-xs">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1 text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronDown className="size-3 transition-transform group-open:rotate-180" />
            {t("Execution details")}
          </summary>
          <div className="mt-2 flex flex-col gap-3">
            {instruction && (
              <RunDetailValue label={t("Instruction")} value={instruction} />
            )}
            <RunDetailValue label={t("Input")} value={node.input} />
            <RunDetailValue label={t("Output")} value={node.output} />
            {node.providerTaskId && (
              <RunDetailValue
                label={t("Remote task")}
                value={node.providerTaskId}
              />
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
              {node.startedAt && (
                <span>
                  {t("Started")}{" "}
                  {new Date(node.startedAt).toLocaleString(locale)}
                </span>
              )}
              {node.finishedAt && (
                <span>
                  {t("Finished")}{" "}
                  {new Date(node.finishedAt).toLocaleString(locale)}
                </span>
              )}
            </div>
          </div>
        </details>
      </div>
    </RunRow>
  )
}

/**
 * A pending approval in the run's timeline: what the agent wants to do, its
 * arguments, and the decision. Nothing runs until it is approved.
 */
export function ApprovalCard({
  approval,
  onDecision,
}: {
  approval: AgentApproval
  onDecision: DecisionHandler
}) {
  const { t, locale } = useTranslations()
  const [deciding, setDeciding] = useState(false)
  const decide = (decision: "approved" | "rejected") => {
    setDeciding(true)
    onDecision(approval, decision)
  }
  return (
    <div className="flex flex-col gap-3 px-3 py-2.5">
      <div className="flex items-center gap-3">
        <span className="flex size-5 shrink-0 items-center justify-center">
          <Hand aria-hidden="true" className="size-[18px] text-warning" />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {approvalTitle(approval, t)}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {t("Expires {value0}", {
            value0: new Date(approval.expiresAt).toLocaleString(locale, {
              dateStyle: "short",
              timeStyle: "short",
            }),
          })}
        </span>
      </div>
      <div className="ml-8 overflow-hidden rounded-xl border">
        <pre className="max-h-72 overflow-auto bg-muted/40 px-4 py-3 font-mono text-xs leading-5 whitespace-pre-wrap">
          {formatRunValue(approvalDetails(approval))}
        </pre>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
          <span className="text-sm text-muted-foreground">
            {t("Nothing runs until you approve.")}
          </span>
          <div className="flex gap-2">
            <Button
              disabled={deciding}
              onClick={() => decide("rejected")}
              size="sm"
              variant="outline"
            >
              {t("Reject")}
            </Button>
            <Button
              disabled={deciding}
              onClick={() => decide("approved")}
              size="sm"
            >
              <Check data-icon="inline-start" />
              {t("Approve")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** A heading for an approval: the tool it calls, or the step it starts. */
export function approvalTitle(
  approval: AgentApproval,
  t: (key: string, values?: Record<string, string | number>) => string
) {
  const action = asRunRecord(approval.action)
  if (approval.actionType === "mcp.execute") {
    const tool = typeof action?.tool === "string" ? action.tool : ""
    return tool ? t("Run tool {value0}", { value0: tool }) : t("Run a tool")
  }
  if (approval.actionType === "agent.execute") return t("Start agent step")
  return t(
    approval.actionType
      .replace(/[._]/g, " ")
      .replace(/^\w/, (letter) => letter.toUpperCase())
  )
}

/** The part of an approval's action worth reading: its arguments or input. */
export function approvalDetails(approval: AgentApproval): unknown {
  const action = asRunRecord(approval.action)
  if (action && "arguments" in action) return action.arguments
  if (action && "input" in action) return action.input
  return approval.action
}

function RunEventLog({
  events,
  nodes,
  agents,
}: {
  events: AgentRunEvent[]
  nodes: AgentRunNode[]
  agents: Agent[]
}) {
  const { t, locale } = useTranslations()

  type ActivityItem =
    | { kind: "event"; event: AgentRunEvent }
    | {
        kind: "progress"
        event: AgentRunEvent
        count: number
        characters: number
      }
  const activityItems: ActivityItem[] = []
  const progressByNode = new Map<
    string,
    Extract<ActivityItem, { kind: "progress" }>
  >()
  for (const event of events) {
    if (event.eventType !== "node.progress") {
      activityItems.push({ kind: "event", event })
      continue
    }
    const key = event.nodeId ?? "run"
    const existing = progressByNode.get(key)
    const text = t(eventText(event))
    if (existing) {
      existing.count += 1
      existing.characters += text.length
      continue
    }
    const item: Extract<ActivityItem, { kind: "progress" }> = {
      kind: "progress",
      event,
      count: 1,
      characters: text.length,
    }
    progressByNode.set(key, item)
    activityItems.push(item)
  }

  return (
    <section className="flex flex-col gap-3">
      {activityItems.length ? (
        <div className="max-h-[28rem] overflow-y-auto">
          <div className="flex flex-col">
            {activityItems.map((item, index) => {
              const event = item.event
              const node = event.nodeId
                ? nodes.find((candidate) => candidate.id === event.nodeId)
                : undefined
              const agent = node
                ? agents.find((candidate) => candidate.id === node.agentId)
                : undefined
              return (
                <div
                  key={`${item.kind}-${event.id}`}
                  className="flex gap-3 py-2 first:pt-0 last:pb-0"
                >
                  <div className="flex w-3 shrink-0 flex-col items-center">
                    <span className="mt-1.5 size-2 rounded-full bg-primary" />
                    {index < activityItems.length - 1 && (
                      <span className="mt-1 w-px flex-1 bg-border" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 pb-2">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="text-xs font-medium">
                        {item.kind === "progress"
                          ? t("Response generated")
                          : formatEventType(event.eventType)}
                      </span>
                      {agent && (
                        <span className="text-[11px] text-muted-foreground">
                          · {agent.name}
                        </span>
                      )}
                      <time className="text-[11px] text-muted-foreground">
                        {formatRunTime(event.createdAt, locale)}
                      </time>
                    </div>
                    <p className="mt-1 text-xs leading-5 break-words whitespace-pre-wrap text-muted-foreground">
                      {item.kind === "progress"
                        ? t(
                            "{value0} streaming chunks combined · {value1} characters",
                            {
                              value0: item.count,
                              value1: item.characters.toLocaleString(locale),
                            }
                          )
                        : t(eventText(event))}
                    </p>
                    {item.kind === "event" && (
                      <details className="group mt-1.5 text-[11px]">
                        <summary className="flex cursor-pointer list-none items-center gap-1 text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                          <ChevronDown className="size-3 transition-transform group-open:rotate-180" />
                          {t("View event payload")}
                        </summary>
                        <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-background p-2 font-mono text-[11px] leading-4 whitespace-pre-wrap">
                          {formatRunValue(event.payload)}
                        </pre>
                      </details>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="py-3 text-sm text-muted-foreground">
          {t("No persisted activity events are available for this run yet.")}
        </div>
      )}
    </section>
  )
}

function RunDetailValue({ label, value }: { label: string; value: unknown }) {
  if (!hasRunValue(value)) return null
  return (
    <div>
      <p className="mb-1 font-medium text-muted-foreground">{label}</p>
      <pre className="max-h-48 overflow-auto rounded-lg bg-background p-2 font-mono text-[11px] leading-4 whitespace-pre-wrap">
        {formatRunValue(value)}
      </pre>
    </div>
  )
}

export function runInputText(input: unknown): string {
  const value = asRunRecord(input)
  if (value) {
    for (const key of ["text", "prompt", "task", "message", "request"]) {
      if (typeof value[key] === "string" && value[key].trim()) {
        return value[key].trim()
      }
    }
  }
  return hasRunValue(input) ? formatRunValue(input) : ""
}

export function runNodeOutputText(output: unknown): string {
  const value = asRunRecord(output)
  if (!value || !Object.keys(value).length) return ""
  if (typeof value.summary === "string" && value.summary.trim()) {
    return value.summary.trim()
  }
  const visible = Object.fromEntries(
    Object.entries(value).filter(([key]) => key !== "providerTaskId")
  )
  return Object.keys(visible).length ? formatRunValue(visible) : ""
}

function eventText(event: AgentRunEvent): string {
  const payload = asRunRecord(event.payload)
  const stringValue = (...keys: string[]) => {
    for (const key of keys) {
      const candidate = payload?.[key]
      if (typeof candidate === "string" && candidate.trim()) {
        return candidate.trim()
      }
    }
    return ""
  }

  switch (event.eventType) {
    case "run.created":
      return `Run created from ${stringValue("sourceType") || "request"}.`
    case "run.started":
      return "Worker claimed the run and started execution."
    case "node.started":
      return "Agent started processing this node."
    case "node.progress":
      return typeof payload?.delta === "string" && payload.delta
        ? payload.delta
        : "Agent sent a progress update."
    case "tool.started":
      return `Calling ${stringValue("tool") || "MCP tool"}${stringValue("serverName") ? ` on ${stringValue("serverName")}` : ""}.`
    case "tool.completed":
      return `${stringValue("tool") || "MCP tool"} completed successfully.`
    case "tool.failed":
      return `${stringValue("tool") || "MCP tool"} failed${stringValue("error") ? `: ${stringValue("error")}` : "."}`
    case "node.completed":
      return stringValue("summary") || "Agent completed this node."
    case "node.retry":
      return `Retrying attempt ${payload?.attempt ?? ""}${stringValue("error") ? `: ${stringValue("error")}` : "."}`
    case "node.failed":
      return stringValue("error") || "Agent node failed."
    case "approval.requested":
      return `Approval requested for ${stringValue("actionType") || "an agent action"}.`
    case "approval.approved":
      return "The exact requested action was approved."
    case "approval.rejected":
      return "The requested action was rejected."
    case "approval.expired":
      return "The approval expired before the action was approved."
    case "run.completed":
      return stringValue("summary") || "Workflow completed."
    case "run.failed":
      return stringValue("error") || "Workflow failed."
    case "run.cancelled":
      return stringValue("reason") || "Workflow was cancelled."
    case "run.cancel_requested":
      return "Cancellation was requested."
    default:
      return hasRunValue(event.payload)
        ? formatRunValue(event.payload)
        : "Event recorded."
  }
}

function formatEventType(eventType: string): string {
  return eventType
    .split(".")
    .map((part) =>
      part
        .replace(/[_-]/g, " ")
        .replace(/\b\w/g, (character) => character.toUpperCase())
    )
    .join(" · ")
}

function formatRunTime(value?: string | null, locale?: string): string {
  if (!value) return ""
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
}

function asRunRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function hasRunValue(value: unknown): boolean {
  if (value === null || value === undefined) return false
  if (typeof value === "string") return value.trim().length > 0
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === "object") return Object.keys(value).length > 0
  return true
}

export function formatRunValue(value: unknown): string {
  if (typeof value === "string") return value
  try {
    const formatted = JSON.stringify(value, null, 2)
    return formatted === undefined ? String(value) : formatted
  } catch {
    return String(value)
  }
}
