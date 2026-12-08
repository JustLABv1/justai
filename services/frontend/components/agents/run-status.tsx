"use client"

import {
  CircleCheck,
  CircleDashed,
  CircleMinus,
  CircleSlash,
  CircleX,
  Hand,
} from "lucide-react"

import { useTranslations } from "@/components/locale-provider"
import { Spinner } from "@/components/panelui/spinner"
import { cn } from "@/lib/utils"

/** Statuses of a run that is still going and can be cancelled. */
export const activeRunStatuses = ["queued", "running", "waiting_approval"]

/** The task filters: each groups one or more run statuses. */
export const taskFilters = [
  { id: "all", label: "All", statuses: [] as string[] },
  { id: "active", label: "Running", statuses: ["running", "queued"] },
  { id: "waiting", label: "Waiting for you", statuses: ["waiting_approval"] },
  { id: "done", label: "Done", statuses: ["completed"] },
  { id: "failed", label: "Failed", statuses: ["failed", "cancelled"] },
] as const

export type TaskFilter = (typeof taskFilters)[number]["id"]

/** A short, human status for runs and their steps. */
export function runStatusText(status: string): string {
  switch (status) {
    case "running":
      return "Running"
    case "queued":
    case "pending":
      return "Queued"
    case "waiting_approval":
      return "Waiting for you"
    case "completed":
      return "Done"
    case "failed":
      return "Failed"
    case "cancelled":
      return "Cancelled"
    case "skipped":
      return "Skipped"
    default:
      return status
        .replaceAll("_", " ")
        .replace(/^\w/, (letter) => letter.toUpperCase())
  }
}

/** Where a run came from, as a short label. */
export function runSourceText(sourceType: string): string {
  switch (sourceType) {
    case "manual":
      return "Manual"
    case "schedule":
      return "Scheduled"
    case "chat":
      return "Chat"
    case "delegation":
      return "Delegation"
    default:
      return sourceType
  }
}

/** The status as an icon in its tone; running spins. */
export function RunStatusIcon({
  status,
  className,
}: {
  status: string
  className?: string
}) {
  const base = cn("size-4 shrink-0", className)
  switch (status) {
    case "running":
      return <Spinner className={cn(base, "text-info")} label="" />
    case "waiting_approval":
      return <Hand aria-hidden className={cn(base, "text-warning")} />
    case "completed":
      return <CircleCheck aria-hidden className={cn(base, "text-success")} />
    case "failed":
      return <CircleX aria-hidden className={cn(base, "text-destructive")} />
    case "cancelled":
      return (
        <CircleSlash
          aria-hidden
          className={cn(base, "text-muted-foreground")}
        />
      )
    case "skipped":
      return (
        <CircleMinus
          aria-hidden
          className={cn(base, "text-muted-foreground")}
        />
      )
    default:
      return (
        <CircleDashed
          aria-hidden
          className={cn(base, "text-muted-foreground")}
        />
      )
  }
}

/** Elapsed time between two timestamps (or until now), as `4s`, `2m 5s`, `1h 3m`. */
export function formatRunDuration(
  startedAt?: string | null,
  finishedAt?: string | null
) {
  if (!startedAt) return "—"
  const start = new Date(startedAt).getTime()
  const end = finishedAt ? new Date(finishedAt).getTime() : Date.now()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start)
    return "—"
  const milliseconds = end - start
  if (milliseconds < 10_000) return `${(milliseconds / 1000).toFixed(1)}s`
  const seconds = Math.round(milliseconds / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const remaining = seconds % 60
  if (minutes < 60)
    return remaining ? `${minutes}m ${remaining}s` : `${minutes}m`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ${minutes % 60}m`
}

export { runLevels } from "@/lib/agent-run-levels"

/** "in 2 hours", "3 minutes ago": a time relative to now, in the UI language. */
export function useRelativeTime() {
  const { locale } = useTranslations()
  return (value: string) => {
    const seconds = (new Date(value).getTime() - Date.now()) / 1000
    if (!Number.isFinite(seconds)) return ""
    const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" })
    const steps: Array<[Intl.RelativeTimeFormatUnit, number]> = [
      ["second", 60],
      ["minute", 60],
      ["hour", 24],
      ["day", 7],
      ["week", 4.35],
      ["month", 12],
    ]
    let amount = seconds
    for (const [unit, size] of steps) {
      if (Math.abs(amount) < size)
        return format.format(Math.round(amount), unit)
      amount /= size
    }
    return format.format(Math.round(amount), "year")
  }
}
