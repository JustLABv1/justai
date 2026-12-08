"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { GitBranch, MoreHorizontal, Plus, Search, Trash2 } from "lucide-react"

import { AgentAvatar } from "@/components/agent-avatar"
import {
  RunStatusIcon,
  runStatusText,
  useRelativeTime,
} from "@/components/agents/run-status"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Card } from "@/components/panelui/card"
import { Input } from "@/components/panelui/input"
import { Menu } from "@/components/panelui/menu"
import { Switch } from "@/components/panelui/switch"
import { api } from "@/lib/api"
import { workflowScheduleDescription } from "@/lib/agent-workflow-logic"
import type { Agent, AgentWorkflow } from "@/lib/types"
import { cn } from "@/lib/utils"

/** One recent run of a routine, as the activity endpoint returns it. */
type RoutineRun = {
  id: string
  status: string
  startedAt: string
  finishedAt?: string
}

/** How many recent runs the history strip shows. */
const historySize = 14

const isScheduled = (workflow: AgentWorkflow) =>
  Boolean(workflow.schedule?.kind && workflow.schedule.kind !== "manual")

/**
 * The routines: each workflow with its schedule, the next and last run, an
 * on/off switch for the schedule and a strip of its recent runs.
 */
export function RoutinesList({
  workflows,
  agents,
  disabled = false,
  onOpen,
  onDelete,
  onToggle,
}: {
  workflows: AgentWorkflow[]
  agents: Agent[]
  disabled?: boolean
  onOpen: (workflow?: AgentWorkflow) => void
  onDelete: (workflow: AgentWorkflow) => void
  onToggle: (workflow: AgentWorkflow, enabled: boolean) => Promise<void>
}) {
  const { t } = useTranslations()
  const [query, setQuery] = useState("")
  const [activity, setActivity] = useState<Record<string, RoutineRun[]>>({})

  // Reload the history whenever the routines change: a new run or a new routine.
  useEffect(() => {
    let cancelled = false
    api
      .get<{ activity: Record<string, RoutineRun[]> }>(
        "/api/v1/agent-workflow-activity"
      )
      .then((result) => {
        if (!cancelled) setActivity(result.activity ?? {})
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [workflows])

  const scheduled = workflows.filter(isScheduled)
  const active = scheduled.filter((workflow) => workflow.enabled)
  const visible = workflows.filter((workflow) =>
    `${workflow.name} ${workflow.description}`
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  )

  return (
    <Card>
      <Card.Header>
        <Card.Title>{t("Routines")}</Card.Title>
        <Card.Description>
          {scheduled.length
            ? t("{value0} of {value1} on schedule", {
                value0: active.length,
                value1: scheduled.length,
              })
            : t("Workflows you start yourself or on a schedule.")}
        </Card.Description>
        <Card.Action className="flex items-center gap-2">
          {workflows.length > 5 && (
            <Input.Group className="hidden w-56 sm:flex" size="sm">
              <Input.Addon>
                <Search aria-hidden="true" />
              </Input.Addon>
              <Input
                aria-label={t("Search routines")}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("Search routines…")}
                value={query}
              />
            </Input.Group>
          )}
          {!disabled && (
            <Button onClick={() => onOpen()} size="sm" variant="outline">
              <Plus data-icon="inline-start" />
              {t("New routine")}
            </Button>
          )}
        </Card.Action>
      </Card.Header>
      <Card.Content>
        {workflows.length === 0 ? (
          <div className="flex min-h-40 flex-col items-center justify-center gap-2 text-center">
            <GitBranch
              aria-hidden="true"
              className="size-5 text-muted-foreground"
            />
            <p className="max-w-sm text-sm text-muted-foreground">
              {t(
                "No routines yet. Create one, or start from a template below."
              )}
            </p>
          </div>
        ) : visible.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("No routines match your search.")}
          </p>
        ) : (
          <ul className="flex flex-col divide-y">
            {visible.map((workflow) => (
              <RoutineRow
                agents={agents}
                disabled={disabled}
                key={workflow.id}
                onDelete={() => onDelete(workflow)}
                onOpen={() => onOpen(workflow)}
                onToggle={(enabled) => onToggle(workflow, enabled)}
                runs={activity[workflow.id] ?? []}
                workflow={workflow}
              />
            ))}
          </ul>
        )}
      </Card.Content>
    </Card>
  )
}

function RoutineRow({
  workflow,
  agents,
  runs,
  disabled,
  onOpen,
  onDelete,
  onToggle,
}: {
  workflow: AgentWorkflow
  agents: Agent[]
  runs: RoutineRun[]
  disabled: boolean
  onOpen: () => void
  onDelete: () => void
  onToggle: (enabled: boolean) => Promise<void>
}) {
  const { t, locale } = useTranslations()
  const relative = useRelativeTime()
  const [toggling, setToggling] = useState(false)
  const scheduled = isScheduled(workflow)
  const paused = scheduled && !workflow.enabled
  const lastRun = runs.at(-1)
  const lastRunAt = lastRun?.startedAt ?? workflow.lastRunAt ?? undefined
  const stepAgents = [
    ...new Set(
      workflow.definition.nodes.flatMap((node) =>
        node.agentId ? [node.agentId] : []
      )
    ),
  ].flatMap((id) => agents.find((agent) => agent.id === id) ?? [])
  const steps = workflow.definition.nodes.length

  const toggle = async (enabled: boolean) => {
    setToggling(true)
    try {
      await onToggle(enabled)
    } finally {
      setToggling(false)
    }
  }

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="flex min-w-0 flex-col gap-1.5">
        <button
          className={cn(
            "w-fit max-w-full cursor-pointer truncate rounded-sm text-left text-base font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
            paused && "text-muted-foreground"
          )}
          onClick={onOpen}
          type="button"
        >
          {workflow.name}
        </button>
        <p className="text-sm text-muted-foreground">
          {workflowScheduleDescription(workflow.schedule, t)}
          {scheduled && (
            <>
              {" · "}
              {paused
                ? t("Paused")
                : workflow.nextRunAt
                  ? t("Next run {value0}", {
                      value0: relative(workflow.nextRunAt),
                    })
                  : null}
            </>
          )}
        </p>
        <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          {stepAgents.length > 0 && (
            <span className="flex shrink-0 items-center -space-x-1">
              {stepAgents.slice(0, 4).map((agent) => (
                <span className="flex" key={agent.id} title={agent.name}>
                  <AgentAvatar seedKey={agent.id} size={20} />
                </span>
              ))}
            </span>
          )}
          <span className="truncate">
            {stepAgents.length === 1 ? `${stepAgents[0].name} · ` : ""}
            {steps === 1 ? t("1 step") : t("{value0} steps", { value0: steps })}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2 sm:items-end">
        <div className="flex items-center gap-1 sm:-mt-1">
          {scheduled && (
            <Switch
              aria-label={t("Run {value0} on schedule", {
                value0: workflow.name,
              })}
              checked={workflow.enabled}
              disabled={disabled || toggling}
              onCheckedChange={(enabled) => void toggle(enabled)}
            />
          )}
          <Menu>
            <Menu.Trigger
              render={
                <Button
                  aria-label={t("More actions for {value0}", {
                    value0: workflow.name,
                  })}
                  disabled={disabled}
                  size="icon-sm"
                  variant="ghost"
                />
              }
            >
              <MoreHorizontal />
            </Menu.Trigger>
            <Menu.Content align="end">
              <Menu.Item onClick={onOpen}>{t("Open builder")}</Menu.Item>
              <Menu.Separator />
              <Menu.Item onClick={onDelete} variant="destructive">
                <Trash2 />
                {t("Delete")}
              </Menu.Item>
            </Menu.Content>
          </Menu>
        </div>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {lastRunAt ? (
            <>
              {lastRun && <RunStatusIcon status={lastRun.status} />}
              <time
                dateTime={lastRunAt}
                title={new Date(lastRunAt).toLocaleString(locale)}
              >
                {t("Last run {value0}", { value0: relative(lastRunAt) })}
              </time>
            </>
          ) : (
            t("Not run yet")
          )}
        </p>
        <RunHistory runs={runs} />
      </div>
    </li>
  )
}

const historyColor: Record<string, string> = {
  completed: "bg-success/70",
  failed: "bg-destructive",
  cancelled: "bg-muted-foreground/50",
  waiting_approval: "bg-warning",
  running: "bg-primary animate-pulse motion-reduce:animate-none",
  queued: "bg-primary/50",
}

/** The latest runs as bars, oldest left; each one opens its task. */
function RunHistory({ runs }: { runs: RoutineRun[] }) {
  const { t, locale } = useTranslations()
  const recent = runs.slice(-historySize)
  const empty = historySize - recent.length
  return (
    <div
      aria-label={t("Recent runs")}
      className="flex h-5 items-stretch gap-[3px]"
      role="list"
    >
      {Array.from({ length: empty }, (_, index) => (
        <span
          aria-hidden="true"
          className="w-1 rounded-full bg-muted"
          key={`empty-${index}`}
        />
      ))}
      {recent.map((run) => {
        const label = `${t(runStatusText(run.status))} · ${new Date(
          run.startedAt
        ).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" })}`
        return (
          <Link
            aria-label={label}
            className={cn(
              "w-1 rounded-full outline-none hover:opacity-70 focus-visible:ring-2 focus-visible:ring-ring",
              historyColor[run.status] ?? "bg-muted-foreground/40"
            )}
            href={`/agents?tab=tasks&run=${run.id}`}
            key={run.id}
            role="listitem"
            title={label}
          />
        )
      })}
    </div>
  )
}
