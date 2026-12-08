"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Check, ChevronRight, ExternalLink, ShieldCheck, X } from "lucide-react"

import { AgentAvatar } from "@/components/agent-avatar"
import { LoadingState } from "@/components/agents/agent-shared"
import {
  approvalDetails,
  approvalTitle,
  formatRunValue,
  runInputText,
} from "@/components/agents/run-detail"
import { RunStatusIcon, useRelativeTime } from "@/components/agents/run-status"
import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Card } from "@/components/panelui/card"
import { Micro } from "@/components/panelui/micro"
import { ToastFeedback } from "@/components/toast-feedback"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { api } from "@/lib/api"
import { notifyError } from "@/lib/feedback"
import type { Agent, AgentApprovalInboxItem, AgentRun } from "@/lib/types"
import { cn } from "@/lib/utils"

type Decision = "approved" | "rejected"

/** An approval's arguments as rows when they are flat, else as JSON. */
function ApprovalArguments({ value }: { value: unknown }) {
  const entries =
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.entries(value as Record<string, unknown>)
      : null
  const flat =
    entries &&
    entries.length > 0 &&
    entries.length <= 12 &&
    entries.every(
      ([, item]) =>
        item === null ||
        ["string", "number", "boolean"].includes(typeof item) ||
        (Array.isArray(item) &&
          item.every((part) => ["string", "number"].includes(typeof part)))
    )
  if (entries && entries.length === 0) return null
  if (flat) {
    return (
      <dl className="grid grid-cols-[minmax(6rem,auto)_minmax(0,1fr)] gap-x-6 gap-y-2.5 rounded-xl bg-muted/50 px-4 py-3 text-sm">
        {entries.map(([key, item]) => (
          <div className="contents" key={key}>
            <dt className="text-muted-foreground">{key}</dt>
            <dd className="font-mono text-[13px] break-words whitespace-pre-wrap">
              {Array.isArray(item) ? item.join(", ") : String(item)}
            </dd>
          </div>
        ))}
      </dl>
    )
  }
  return (
    <pre className="max-h-64 overflow-auto rounded-xl bg-muted/50 px-4 py-3 font-mono text-xs leading-5 whitespace-pre-wrap">
      {formatRunValue(value)}
    </pre>
  )
}

/**
 * Every open approval of the workspace in one place: the first one open with
 * its arguments and the decision, the rest queued below. J/K move, A approves,
 * D rejects.
 */
export function ApprovalsPanel({
  agents,
  disabled = false,
  onRunChange,
}: {
  agents: Agent[]
  disabled?: boolean
  /** A decision moved a run on; the task list should show it. */
  onRunChange: (run: AgentRun) => void
}) {
  const { t } = useTranslations()
  const relative = useRelativeTime()
  const [items, setItems] = useState<AgentApprovalInboxItem[] | null>(null)
  const [decided, setDecided] = useState<AgentApprovalInboxItem[] | null>(null)
  const [selectedID, setSelectedID] = useState<string | null>(null)
  const [deciding, setDeciding] = useState<string | null>(null)
  const [error, setError] = useState("")
  const panelRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    try {
      const result = await api.get<{ approvals: AgentApprovalInboxItem[] }>(
        "/api/v1/agent-approvals"
      )
      setItems(result.approvals ?? [])
      setError("")
    } catch (caught) {
      setItems((current) => current ?? [])
      setError(
        caught instanceof Error
          ? caught.message
          : "Approvals could not be loaded."
      )
    }
  }, [])

  const loadDecided = useCallback(async () => {
    try {
      const result = await api.get<{ approvals: AgentApprovalInboxItem[] }>(
        "/api/v1/agent-approvals?status=decided"
      )
      setDecided(result.approvals ?? [])
    } catch {
      setDecided([])
    }
  }, [])

  // New approvals arrive while the page is open; look again every 15s.
  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const timer = window.setInterval(() => void load(), 15_000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
    }
  }, [load])

  const pending = useMemo(() => items ?? [], [items])
  const selected =
    pending.find((item) => item.id === selectedID) ?? pending[0] ?? null

  const decide = useCallback(
    async (item: AgentApprovalInboxItem, decision: Decision) => {
      if (disabled || deciding) return
      setDeciding(item.id)
      try {
        const result = await api.post<{ run: AgentRun }>(
          `/api/v1/agent-runs/${item.runId}/approvals/${item.id}/decision`,
          { decision, argumentHash: item.argumentHash }
        )
        if (result.run) onRunChange(result.run)
        // The next approval in the queue takes the decided one's place.
        const index = pending.findIndex((entry) => entry.id === item.id)
        const rest = pending.filter((entry) => entry.id !== item.id)
        setSelectedID(rest[Math.min(index, rest.length - 1)]?.id ?? null)
        setItems((current) =>
          (current ?? []).filter((entry) => entry.id !== item.id)
        )
        if (decided) void loadDecided()
      } catch (caught) {
        setError(
          notifyError(
            "The decision could not be saved",
            caught,
            "The approval decision could not be saved."
          )
        )
        void load()
      } finally {
        setDeciding(null)
      }
    },
    [decided, deciding, disabled, load, loadDecided, onRunChange, pending]
  )

  // Keyboard: J/K move through the queue, A approves, D rejects.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target instanceof Element ? event.target : null
      if (
        target?.closest("input, textarea, select, [contenteditable=true]") ||
        target?.closest("[role=dialog], [role=menu]")
      )
        return
      if (!panelRef.current?.isConnected || !selected) return
      const index = pending.findIndex((item) => item.id === selected.id)
      const key = event.key.toLowerCase()
      if (key === "j" || key === "k") {
        event.preventDefault()
        const next = pending[index + (key === "j" ? 1 : -1)]
        if (next) setSelectedID(next.id)
      } else if (key === "a") {
        event.preventDefault()
        void decide(selected, "approved")
      } else if (key === "d") {
        event.preventDefault()
        void decide(selected, "rejected")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [decide, pending, selected])

  const agentOf = (item: AgentApprovalInboxItem) =>
    agents.find((agent) => agent.id === (item.agentId ?? item.rootAgentId))
  const subtitle = (item: AgentApprovalInboxItem) =>
    item.workflowName || runInputText(item.runInput).split("\n")[0]

  if (items === null) return <LoadingState label={t("Loading approvals…")} />

  return (
    <div className="flex min-w-0 flex-col gap-4" ref={panelRef}>
      {error && <ToastFeedback message={error} type={"destructive"} />}
      <Card className="gap-0 py-0">
        <Card.Header className="flex items-baseline gap-2 px-5 pt-5 pb-3">
          <Card.Title className="text-base">{t("Approvals")}</Card.Title>
          <span className="text-sm text-muted-foreground">
            {t("{value0} pending", { value0: pending.length })}
          </span>
        </Card.Header>

        {selected ? (
          <SelectedApproval
            agent={agentOf(selected)}
            deciding={deciding === selected.id}
            disabled={disabled}
            item={selected}
            onDecide={(decision) => void decide(selected, decision)}
            relative={relative}
            subtitle={subtitle(selected)}
          />
        ) : (
          <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
            <span className="rounded-full bg-muted p-3 text-muted-foreground">
              <ShieldCheck aria-hidden="true" className="size-5" />
            </span>
            <p className="text-sm font-medium">
              {t("Nothing waiting for you")}
            </p>
            <p className="max-w-xs text-sm text-muted-foreground">
              {t(
                "When an agent needs your OK before it acts, the request appears here."
              )}
            </p>
          </div>
        )}

        {pending.length > 1 && (
          <ul className="border-t">
            {pending
              .filter((item) => item.id !== selected?.id)
              .map((item) => {
                const agent = agentOf(item)
                return (
                  <li className="border-b last:border-b-0" key={item.id}>
                    <button
                      className="flex w-full cursor-pointer items-center gap-3 px-5 py-3 text-left outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
                      onClick={() => setSelectedID(item.id)}
                      type="button"
                    >
                      <AgentAvatar
                        seedKey={agent?.id ?? item.runId}
                        size={20}
                      />
                      <span className="min-w-0 flex-1 truncate text-sm">
                        <span className="font-medium">
                          {approvalTitle(item, t)}
                        </span>
                        <span className="text-muted-foreground">
                          {" "}
                          {agent?.name ?? subtitle(item)}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {relative(item.createdAt)}
                      </span>
                    </button>
                  </li>
                )
              })}
          </ul>
        )}

        <Card.Footer className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3">
          <Collapsible
            className="w-full"
            onOpenChange={(open) => {
              if (open && decided === null) void loadDecided()
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CollapsibleTrigger className="group flex cursor-pointer items-center gap-1.5 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 transition-transform group-data-[panel-open]:rotate-90"
                />
                {t("Resolved")}
                {decided && ` · ${decided.length}`}
              </CollapsibleTrigger>
              {pending.length > 0 && (
                <div className="hidden items-center gap-3 text-xs text-muted-foreground sm:flex">
                  <span className="inline-flex items-center gap-1">
                    <Micro.Kbd>J</Micro.Kbd>
                    <Micro.Kbd>K</Micro.Kbd>
                    {t("Move")}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Micro.Kbd>A</Micro.Kbd>
                    {t("Approve")}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Micro.Kbd>D</Micro.Kbd>
                    {t("Reject")}
                  </span>
                </div>
              )}
            </div>
            <CollapsibleContent>
              <ul className="mt-3 flex flex-col">
                {decided === null ? (
                  <li className="py-2 text-sm text-muted-foreground">
                    {t("Loading…")}
                  </li>
                ) : decided.length === 0 ? (
                  <li className="py-2 text-sm text-muted-foreground">
                    {t("No decisions yet.")}
                  </li>
                ) : (
                  decided.map((item) => (
                    <li
                      className="flex items-center gap-3 py-2 text-sm"
                      key={item.id}
                    >
                      <RunStatusIcon
                        status={
                          item.status === "approved"
                            ? "completed"
                            : item.status === "rejected"
                              ? "failed"
                              : "cancelled"
                        }
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {approvalTitle(item, t)}
                        <span className="text-muted-foreground">
                          {" "}
                          {subtitle(item)}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {t(
                          item.status === "approved"
                            ? "Approved"
                            : item.status === "rejected"
                              ? "Rejected"
                              : "Expired"
                        )}{" "}
                        · {relative(item.decidedAt ?? item.createdAt)}
                      </span>
                    </li>
                  ))
                )}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        </Card.Footer>
      </Card>
    </div>
  )
}

function SelectedApproval({
  item,
  agent,
  subtitle,
  relative,
  deciding,
  disabled,
  onDecide,
}: {
  item: AgentApprovalInboxItem
  agent?: Agent
  subtitle: string
  relative: (value: string) => string
  deciding: boolean
  disabled: boolean
  onDecide: (decision: Decision) => void
}) {
  const { t, locale } = useTranslations()
  const task = runInputText(item.runInput)
  return (
    <section
      aria-label={approvalTitle(item, t)}
      className="flex flex-col gap-4 px-5 pb-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
        <span className="inline-flex min-w-0 items-center gap-2">
          <AgentAvatar seedKey={agent?.id ?? item.runId} size={20} />
          <span className="truncate font-medium">
            {agent?.name ?? t("Agent")}
          </span>
          {subtitle && (
            <span className="truncate text-muted-foreground">{subtitle}</span>
          )}
          <span className="shrink-0 text-muted-foreground">
            · {relative(item.createdAt)}
          </span>
        </span>
        <Badge size="sm" variant="warning">
          {t("Expires {value0}", {
            value0: new Date(item.expiresAt).toLocaleString(locale, {
              dateStyle: "short",
              timeStyle: "short",
            }),
          })}
        </Badge>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-xl font-semibold tracking-tight break-words">
          {approvalTitle(item, t)}
        </h3>
        {task && (
          <p className="line-clamp-3 text-sm whitespace-pre-wrap text-muted-foreground">
            {task}
          </p>
        )}
      </div>
      <ApprovalArguments value={approvalDetails(item)} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          disabled={disabled || deciding}
          onClick={() => onDecide("rejected")}
          variant="ghost"
        >
          <X data-icon="inline-start" />
          {t("Reject")}
        </Button>
        <div className="flex items-center gap-2">
          <Button
            render={<Link href={`/agents?tab=tasks&run=${item.runId}`} />}
            variant="ghost"
          >
            {t("Open task")}
            <ExternalLink data-icon="inline-end" />
          </Button>
          <Button
            className={cn(deciding && "opacity-70")}
            disabled={disabled || deciding}
            onClick={() => onDecide("approved")}
          >
            <Check data-icon="inline-start" />
            {t("Approve")}
          </Button>
        </div>
      </div>
    </section>
  )
}
