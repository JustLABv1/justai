"use client"

import {
  GitBranch,
  ListTodo,
  MoreHorizontal,
  RotateCcw,
  Search,
  Square,
  Trash2,
} from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"

import { AgentAvatar } from "@/components/agent-avatar"
import {
  LoadingState,
  updateAgentRunURL,
} from "@/components/agents/agent-shared"
import { RunDetail, runTitle } from "@/components/agents/run-detail"
import {
  activeRunStatuses,
  formatRunDuration,
  runSourceText,
  RunStatusIcon,
  runStatusText,
  type TaskFilter,
  taskFilters,
} from "@/components/agents/run-status"
import { TaskComposer } from "@/components/agents/task-composer"
import { useRunEventStream } from "@/components/agents/use-run-stream"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Frame } from "@/components/panelui/frame"
import { Input } from "@/components/panelui/input"
import { Menu } from "@/components/panelui/menu"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/panelui/sheet"
import { Tabs as PuTabs } from "@/components/panelui/tabs"
import { ToastFeedback } from "@/components/toast-feedback"
import { api } from "@/lib/api"
import { notifyError, notifySuccess } from "@/lib/feedback"
import type {
  Agent,
  AgentApproval,
  AgentRun,
  AgentRunEvent,
  AgentWorkflow,
} from "@/lib/types"
import { cn } from "@/lib/utils"

export function RunsPanel({
  nextCursor,
  onCursorChange,
  runs,
  onRunsChange,
  agents,
  workflows,
  disabled = false,
}: {
  nextCursor: string
  onCursorChange: (cursor: string) => void
  runs: AgentRun[]
  onRunsChange: (runs: AgentRun[]) => void
  agents: Agent[]
  workflows: AgentWorkflow[]
  disabled?: boolean
}) {
  const { t } = useTranslations()

  const [selectedID, setSelectedID] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const requested = new URLSearchParams(window.location.search).get("run")
      if (requested) return requested
    }
    return runs[0]?.id ?? null
  })
  const [page, setPage] = useState(0)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<TaskFilter>("all")
  const [showDetail, setShowDetail] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).has("run")
  )
  const [detail, setDetail] = useState<AgentRun | null>(null)
  const [events, setEvents] = useState<AgentRunEvent[]>([])
  const [error, setError] = useState("")
  const [deleteRunTarget, setDeleteRunTarget] = useState<AgentRun | null>(null)
  const [deletingRun, setDeletingRun] = useState(false)
  const selectedIDRef = useRef(selectedID)
  const runsRef = useRef(runs)
  const onRunsChangeRef = useRef(onRunsChange)
  const runStatusRef = useRef<string | undefined>(undefined)
  const selectedSummary = runs.find((run) => run.id === selectedID)
  const selectedRunStatus = detail?.status ?? selectedSummary?.status

  useEffect(() => {
    if (showDetail && selectedID) updateAgentRunURL(selectedID)
  }, [selectedID, showDetail])

  useEffect(() => {
    runStatusRef.current = selectedRunStatus
  }, [selectedRunStatus])

  useEffect(() => {
    runsRef.current = runs
  }, [runs])

  useEffect(() => {
    onRunsChangeRef.current = onRunsChange
  }, [onRunsChange])

  useEffect(() => {
    if (selectedID || !runs[0]) return
    const timer = window.setTimeout(() => setSelectedID(runs[0].id), 0)
    return () => window.clearTimeout(timer)
  }, [runs, selectedID])

  useEffect(() => {
    selectedIDRef.current = selectedID
  }, [selectedID])

  const reload = useCallback(async (id: string) => {
    try {
      const result = await api.get<{ run: AgentRun }>(
        `/api/v1/agent-runs/${id}`
      )
      if (selectedIDRef.current !== id) return
      setDetail(result.run)
      onRunsChangeRef.current(
        runsRef.current.map((run) =>
          run.id === result.run.id ? { ...run, ...result.run } : run
        )
      )
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The run could not be loaded."
      )
    }
  }, [])

  const appendEvent = useCallback((event: AgentRunEvent) => {
    if (!event.id || !event.eventType) return
    setEvents((current) => {
      if (current.some((item) => item.id === event.id)) return current
      return [...current, event].sort((left, right) => left.id - right.id)
    })
  }, [])

  useEffect(() => {
    if (!selectedID || !showDetail) return
    const timer = window.setTimeout(() => void reload(selectedID), 0)
    return () => window.clearTimeout(timer)
  }, [reload, selectedID, showDetail])

  useRunEventStream({
    runId: showDetail ? selectedID : null,
    status: () => runStatusRef.current,
    onEvent: appendEvent,
    onActivity: () => {
      if (selectedIDRef.current) void reload(selectedIDRef.current)
    },
  })

  async function cancelRun(id: string) {
    try {
      const result = await api.post<{ run: AgentRun }>(
        `/api/v1/agent-runs/${id}/cancel`
      )
      onRunsChange(
        runsRef.current.map((run) =>
          run.id === id ? { ...run, ...result.run } : run
        )
      )
      if (id !== selectedIDRef.current) return
      setDetail(result.run)
      await reload(id)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The run could not be cancelled."
      )
    }
  }

  async function retryRun(id: string) {
    try {
      const result = await api.post<{ run: AgentRun }>(
        `/api/v1/agent-runs/${id}/retry`
      )
      onRunsChange([result.run, ...runsRef.current])
      selectRun(result.run.id)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The run could not be retried."
      )
    }
  }

  async function deleteRun() {
    if (!deleteRunTarget || deletingRun) return
    setDeletingRun(true)
    setError("")
    try {
      await api.delete(`/api/v1/agent-runs/${deleteRunTarget.id}`)
      const remaining = runsRef.current.filter(
        (run) => run.id !== deleteRunTarget.id
      )
      onRunsChange(remaining)
      if (selectedID === deleteRunTarget.id) {
        selectedIDRef.current = null
        setSelectedID(null)
        setDetail(null)
        setEvents([])
        setShowDetail(false)
        updateAgentRunURL()
      }
      setDeleteRunTarget(null)
      notifySuccess("Run deleted")
    } catch (caught) {
      setError(
        notifyError(
          "Run could not be deleted",
          caught,
          "The run could not be deleted."
        )
      )
    } finally {
      setDeletingRun(false)
    }
  }

  async function decide(
    approval: AgentApproval,
    decision: "approved" | "rejected"
  ) {
    if (!selectedID) return
    try {
      const result = await api.post<{ run: AgentRun }>(
        `/api/v1/agent-runs/${selectedID}/approvals/${approval.id}/decision`,
        { decision, argumentHash: approval.argumentHash }
      )
      setDetail(result.run)
      await reload(selectedID)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The approval decision could not be saved."
      )
    }
  }

  const selectedWorkflow = workflows.find(
    (workflow) => workflow.id === (detail ?? selectedSummary)?.workflowId
  )

  function selectRun(id: string) {
    setShowDetail(true)
    if (id === selectedID) return
    selectedIDRef.current = id
    setError("")
    setDetail(null)
    setEvents([])
    setSelectedID(id)
    updateAgentRunURL(id)
  }

  async function loadOlderRuns() {
    if (!nextCursor || loadingOlder) return
    setLoadingOlder(true)
    try {
      const result = await api.get<{ runs: AgentRun[]; nextCursor?: string }>(
        `/api/v1/agent-runs?cursor=${encodeURIComponent(nextCursor)}`
      )
      const existing = new Set(runsRef.current.map((run) => run.id))
      onRunsChange([
        ...runsRef.current,
        ...result.runs.filter((run) => !existing.has(run.id)),
      ])
      onCursorChange(result.nextCursor ?? "")
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Older runs could not be loaded."
      )
    } finally {
      setLoadingOlder(false)
    }
  }

  const runName = (run: AgentRun) =>
    runTitle(
      run,
      workflows.find((workflow) => workflow.id === run.workflowId),
      run.sourceType === "chat" ? t("Chat delegation") : t("Agent run")
    )
  const filterOf = (id: TaskFilter) =>
    taskFilters.find((filter) => filter.id === id) ?? taskFilters[0]
  const matchesFilter = (run: AgentRun, id: TaskFilter) => {
    const statuses: readonly string[] = filterOf(id).statuses
    return !statuses.length || statuses.includes(run.status)
  }
  const filteredRuns = [...runs]
    .filter(
      (run) =>
        matchesFilter(run, statusFilter) &&
        `${runName(run)} ${run.id} ${run.summary ?? ""} ${run.error ?? ""}`
          .toLowerCase()
          .includes(query.toLowerCase())
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const pageCount = Math.max(1, Math.ceil(filteredRuns.length / 25))
  const currentPage = Math.min(page, pageCount - 1)
  const pageRuns = filteredRuns.slice(currentPage * 25, (currentPage + 1) * 25)
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {error && <ToastFeedback message={error} type={"destructive"} />}
      <TaskComposer
        agents={agents}
        disabled={disabled}
        onStarted={(run) => {
          onRunsChange([run, ...runsRef.current])
          setStatusFilter("all")
          selectRun(run.id)
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PuTabs
          onValueChange={(value) => {
            setStatusFilter(value as TaskFilter)
            setPage(0)
          }}
          value={statusFilter}
        >
          <PuTabs.List aria-label={t("Filter tasks")}>
            {taskFilters.map((filter) => (
              <PuTabs.Trigger key={filter.id} value={filter.id}>
                {t(filter.label)}
                <PuTabs.Badge>
                  {runs.filter((run) => matchesFilter(run, filter.id)).length}
                </PuTabs.Badge>
              </PuTabs.Trigger>
            ))}
          </PuTabs.List>
        </PuTabs>
        <Input.Group className="w-full min-w-56 flex-1 sm:max-w-72">
          <Input.Addon>
            <Search aria-hidden="true" />
          </Input.Addon>
          <Input
            aria-label={t("Search tasks")}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(0)
            }}
            placeholder={t("Search tasks…")}
            value={query}
          />
        </Input.Group>
      </div>
      <Frame>
        <Frame.Panel>
          {pageRuns.length === 0 ? (
            <Frame.Row>
              <Frame.Content className="flex flex-col items-center gap-2 py-10 text-center">
                <span className="rounded-full bg-muted p-3 text-muted-foreground">
                  <ListTodo aria-hidden="true" className="size-5" />
                </span>
                <Frame.Title as="p">
                  {runs.length
                    ? t("No tasks match this view.")
                    : t("No tasks yet")}
                </Frame.Title>
                {!runs.length && (
                  <Frame.Description className="max-w-xs">
                    {t(
                      "Run a routine or delegate from chat and its progress will appear here."
                    )}
                  </Frame.Description>
                )}
              </Frame.Content>
            </Frame.Row>
          ) : (
            pageRuns.map((run) => (
              <TaskRow
                agent={agents.find((agent) => agent.id === run.rootAgentId)}
                disabled={disabled}
                key={run.id}
                onCancel={() => void cancelRun(run.id)}
                onDelete={() => setDeleteRunTarget(run)}
                onOpen={() => selectRun(run.id)}
                onRetry={() => void retryRun(run.id)}
                run={run}
                selected={showDetail && selectedID === run.id}
                title={runName(run)}
                workflow={workflows.find(
                  (workflow) => workflow.id === run.workflowId
                )}
              />
            ))
          )}
        </Frame.Panel>
        {(pageCount > 1 || nextCursor) && (
          <Frame.Footer>
            <nav
              aria-label={t("Task pagination")}
              className="flex w-full flex-wrap items-center justify-between gap-3"
            >
              <span
                className="text-xs text-muted-foreground"
                aria-live="polite"
              >
                {currentPage * 25 + 1}–
                {Math.min((currentPage + 1) * 25, filteredRuns.length)}{" "}
                {t("of")} {filteredRuns.length}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === 0}
                  onClick={() => setPage(currentPage - 1)}
                >
                  {t("Previous")}
                </Button>
                <span className="text-xs">
                  {t("Page")} {currentPage + 1} {t("of")} {pageCount}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= pageCount - 1}
                  onClick={() => setPage(currentPage + 1)}
                >
                  {t("Next")}
                </Button>
                {nextCursor && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={loadingOlder}
                    onClick={() => void loadOlderRuns()}
                  >
                    {loadingOlder ? t("Loading…") : t("Load older tasks")}
                  </Button>
                )}
              </div>
            </nav>
          </Frame.Footer>
        )}
      </Frame>
      <Sheet
        open={showDetail}
        side="right"
        onOpenChange={(open) => {
          setShowDetail(open)
          if (!open) updateAgentRunURL()
        }}
      >
        <SheetContent className="w-[min(52rem,calc(100vw-2*var(--sheet-gap)))]!">
          <SheetHeader className="sr-only">
            <SheetTitle>{t("Task details")}</SheetTitle>
            <SheetDescription>
              {t("Steps, approvals and the result of this task.")}
            </SheetDescription>
          </SheetHeader>
          <div
            key={selectedID}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            {error && <ToastFeedback message={error} type={"destructive"} />}
            {showDetail && (detail || selectedSummary) ? (
              <RunDetail
                run={detail ?? selectedSummary!}
                agents={agents}
                workflow={selectedWorkflow}
                events={events}
                onCancel={() => selectedID && void cancelRun(selectedID)}
                onRetry={() => selectedID && void retryRun(selectedID)}
                onDelete={() => setDeleteRunTarget(detail ?? selectedSummary!)}
                onDecision={(approval, decision) =>
                  void decide(approval, decision)
                }
                disabled={disabled}
              />
            ) : showDetail ? (
              <div className="p-6">
                <LoadingState label={t("Loading task…")} />
              </div>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
      <ConfirmActionDialog
        open={deleteRunTarget !== null}
        title={t("Delete this task?")}
        description={t(
          "This permanently removes the run, its execution events, approvals, and generated artifacts. This cannot be undone."
        )}
        confirmLabel={t("Delete task")}
        pending={deletingRun}
        onOpenChange={(open) => {
          if (!open && !deletingRun) setDeleteRunTarget(null)
        }}
        onConfirm={deleteRun}
      />
    </div>
  )
}

/** One task in the list: what it is, who runs it, where it stands. */
function TaskRow({
  run,
  title,
  agent,
  workflow,
  selected,
  disabled,
  onOpen,
  onCancel,
  onRetry,
  onDelete,
}: {
  run: AgentRun
  title: string
  agent?: Agent
  workflow?: AgentWorkflow
  selected: boolean
  disabled: boolean
  onOpen: () => void
  onCancel: () => void
  onRetry: () => void
  onDelete: () => void
}) {
  const { t, locale } = useTranslations()
  const active = activeRunStatuses.includes(run.status)
  const note = run.error || run.summary
  return (
    <Frame.Row
      className="relative items-start"
      data-state={selected ? "selected" : undefined}
    >
      <Frame.Content className="gap-1.5">
        <div className="flex min-w-0 items-baseline justify-between gap-3">
          {/* The title's hit area covers the row; the actions sit above it. */}
          <button
            className="min-w-0 cursor-pointer truncate text-left text-sm font-medium outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-2 focus-visible:after:ring-ring"
            onClick={onOpen}
            type="button"
          >
            {title}
          </button>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {formatRunDuration(run.startedAt, run.finishedAt)}
          </span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {agent && (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <AgentAvatar seedKey={agent.id} size={14} />
              <span className="truncate">{agent.name}</span>
            </span>
          )}
          {workflow && workflow.name !== title && (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <GitBranch aria-hidden="true" className="size-3.5" />
              <span className="truncate">{workflow.name}</span>
            </span>
          )}
          <span>{t(runSourceText(run.sourceType))}</span>
          <time dateTime={run.createdAt}>
            {new Date(run.createdAt).toLocaleString(locale, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </time>
        </div>
        <div className="flex min-w-0 items-center gap-1.5 text-sm">
          <RunStatusIcon status={run.status} />
          <span className="shrink-0">{t(runStatusText(run.status))}</span>
          {note && (
            <span
              className={cn(
                "min-w-0 truncate text-muted-foreground",
                run.error && "text-destructive/80"
              )}
            >
              · {note.split("\n")[0]}
            </span>
          )}
        </div>
      </Frame.Content>
      <Frame.Actions className="relative z-10 self-center">
        {run.status === "waiting_approval" ? (
          <Button onClick={onOpen} size="sm">
            {t("Review")}
          </Button>
        ) : active ? (
          <Button
            disabled={disabled}
            onClick={onCancel}
            size="sm"
            variant="outline"
          >
            <Square data-icon="inline-start" />
            {t("Stop")}
          </Button>
        ) : ["failed", "cancelled"].includes(run.status) ? (
          <Button
            disabled={disabled}
            onClick={onRetry}
            size="sm"
            variant="outline"
          >
            <RotateCcw data-icon="inline-start" />
            {t("Retry")}
          </Button>
        ) : null}
        <Menu>
          <Menu.Trigger
            render={
              <Button
                aria-label={t("More actions for {value0}", { value0: title })}
                size="icon-sm"
                variant="ghost"
              />
            }
          >
            <MoreHorizontal />
          </Menu.Trigger>
          <Menu.Content align="end">
            <Menu.Item onClick={onOpen}>{t("Task details")}</Menu.Item>
            <Menu.Separator />
            <Menu.Item
              disabled={disabled || active}
              onClick={onDelete}
              variant="destructive"
            >
              <Trash2 />
              {active
                ? t("Cancel this run before deleting it")
                : t("Delete task")}
            </Menu.Item>
          </Menu.Content>
        </Menu>
      </Frame.Actions>
    </Frame.Row>
  )
}
