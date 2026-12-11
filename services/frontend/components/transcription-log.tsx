"use client"

import {
  ArrowRight,
  CalendarClock,
  CalendarX,
  CircleAlert,
  CircleCheck,
  CirclePlay,
  CircleStop,
  FileText,
  History,
  LifeBuoy,
  ListX,
  Pause,
  Plus,
  Radio,
  Settings2,
  Sparkles,
  SquareCheck,
  SquareX,
  Tag,
  Unplug,
  Wrench,
  type LucideIcon,
} from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Sheet } from "@/components/panelui/sheet"
import { Spinner } from "@/components/panelui/spinner"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"

export type TranscriptionEvent = {
  id: number
  kind: string
  data: Record<string, unknown>
  actorId?: string
  actorName?: string
  createdAt: string
}

type Translate = ReturnType<typeof useTranslations>["t"]
type Tone = "default" | "primary" | "success" | "warning" | "destructive"
type Described = {
  icon: LucideIcon
  text: string
  detail?: string
  tone?: Tone
  group: "capture" | "topics"
}

const toneClass: Record<Tone, string> = {
  default: "bg-muted text-muted-foreground",
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  destructive: "bg-destructive/10 text-destructive",
}

/** Why a capture ended, as the backend records it, in the user's words. */
const finishReasons: Record<string, string> = {
  "scheduled end reached": "the planned end was reached",
  "no speech for the configured time": "no more speech was heard",
  "stream ended": "the stream ended",
  "sitting closed": "the sitting was closed",
  "all selected topics finished": "all selected topics are finished",
  aborted: "the stream did not come back",
}

function text(value: unknown) {
  return typeof value === "string" ? value : ""
}

function offset(value: unknown) {
  if (typeof value !== "number" || value < 0) return ""
  const seconds = Math.floor(value / 1000)
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return h
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`
}

/** Says in one line what an event of the log means, with its details below. */
export function describeEvent(
  event: TranscriptionEvent,
  t: Translate,
  when: (value: unknown) => string
): Described {
  const d = event.data ?? {}
  const label = text(d.label)
  const title = text(d.title)
  const topic = [label, title].filter(Boolean).join(" · ")
  const at = offset(d.offsetMs)
  const atText = at ? t("at {value0} in the transcript", { value0: at }) : ""
  const by = text(d.by)
  switch (event.kind) {
    case "session_created":
      return d.origin === "subscription"
        ? {
            icon: Tag,
            text: t("Created by the topic subscription {value0}", {
              value0: `„${text(d.subscription)}“`,
            }),
            group: "capture",
          }
        : d.origin === "protocol"
          ? {
              icon: FileText,
              text: t("Imported from the plenary protocol"),
              group: "capture",
            }
          : { icon: Plus, text: t("Transcription created"), group: "capture" }
    case "capture_scheduled": {
      const topics = Array.isArray(d.topics)
        ? (d.topics as { label?: string }[])
            .map((item) => item.label)
            .filter(Boolean)
        : []
      return {
        icon: CalendarClock,
        text: d.startAt
          ? t("Capture scheduled for {value0}", { value0: when(d.startAt) })
          : t("Capture set up to start right away"),
        detail:
          d.scope === "topics"
            ? t("Only selected topics: {value0}", {
                value0: topics.join(", "),
              })
            : t("Whole sitting"),
        group: "capture",
      }
    }
    case "capture_started":
      return {
        icon: CirclePlay,
        text: t("Capture started"),
        tone: "primary",
        group: "capture",
      }
    case "capture_resumed":
      return {
        icon: CirclePlay,
        text: t("Capture resumed"),
        tone: "primary",
        group: "capture",
      }
    case "waiting_broadcast":
      return {
        icon: Radio,
        text: t("Waiting for the broadcast to begin"),
        group: "capture",
      }
    case "connection_lost":
      return {
        icon: Unplug,
        text: t("Connection to the stream lost"),
        detail: text(d.error),
        tone: "warning",
        group: "capture",
      }
    case "reconnected":
      return {
        icon: CirclePlay,
        text: t("Connection restored"),
        tone: "success",
        group: "capture",
      }
    case "capture_failed":
      return {
        icon: CircleAlert,
        text: t("Capture failed"),
        detail: text(d.error),
        tone: "destructive",
        group: "capture",
      }
    case "capture_paused":
      return {
        icon: Pause,
        text: t("Paused until {value0}", { value0: when(d.resumeAt) }),
        detail: t("Next selected topic: {value0}", { value0: topic }),
        group: "capture",
      }
    case "capture_rescheduled":
      if (d.manual)
        return {
          icon: CirclePlay,
          text: t("Capture resumed because a topic was started by hand"),
          group: "capture",
        }
      return {
        icon: CalendarClock,
        text: d.planChanged
          ? t("The plan changed: capture now starts at {value0}", {
              value0: when(d.startAt),
            })
          : t("Selection changed: capture now starts at {value0}", {
              value0: when(d.startAt),
            }),
        detail: d.fromStartAt
          ? t("Before: {value0}", { value0: when(d.fromStartAt) })
          : undefined,
        tone: d.planChanged ? "warning" : "default",
        group: "capture",
      }
    case "capture_finished": {
      const reason =
        d.endReason === "aborted" ? "aborted" : text(d.reason).trim()
      return {
        icon: CircleStop,
        text: t("Capture ended"),
        detail: finishReasons[reason]
          ? t(finishReasons[reason])
          : reason || undefined,
        group: "capture",
      }
    }
    case "all_topics_done":
      return {
        icon: CircleCheck,
        text: t("All selected topics are finished"),
        tone: "success",
        group: "topics",
      }
    case "topic_started":
      return {
        icon: CirclePlay,
        text: t("{value0} called up", { value0: label || title }),
        detail: [
          label ? title : "",
          by === "announcement"
            ? d.joined
              ? t("recognised from the chair's announcement over several lines")
              : t("recognised from the chair's announcement")
            : by === "ai"
              ? t("recognised by the AI")
              : by === "manual"
                ? t("started by hand")
                : "",
          atText,
          text(d.call) ? `„${text(d.call)}“` : "",
        ]
          .filter(Boolean)
          .join(" · "),
        tone: "primary",
        group: "topics",
      }
    case "topic_recovered":
      return {
        icon: History,
        text: t("{value0} recovered afterwards", { value0: label || title }),
        detail: [
          label ? title : "",
          t(
            "Its call was found later in the speech heard outside the selected topics; {value0} lines were added to the transcript.",
            { value0: typeof d.lines === "number" ? d.lines : 0 }
          ),
          text(d.call) ? `„${text(d.call)}“` : "",
        ]
          .filter(Boolean)
          .join(" · "),
        tone: "success",
        group: "topics",
      }
    case "call_unmatched":
      return {
        icon: CircleAlert,
        text:
          d.reason === "out_of_order"
            ? t(
                "Call of {value0} heard, but the sitting is already past it; checking the title read out next",
                { value0: label || t("an earlier item") }
              )
            : d.reason === "unknown_number"
              ? t("Call heard, but the number is not an open item of the plan")
              : t("Call heard, but no item could be matched"),
        detail: [atText, text(d.call) ? `„${text(d.call)}“` : ""]
          .filter(Boolean)
          .join(" · "),
        tone: "warning",
        group: "topics",
      }
    case "topic_finished":
      return {
        icon: CircleCheck,
        text: t("{value0} finished", { value0: label || title }),
        detail: [
          label ? title : "",
          by === "next_topic"
            ? t("the next item was called up")
            : by === "manual"
              ? t("ended by hand")
              : by === "sitting_closed"
                ? t("the sitting was closed")
                : by === "stream_ended"
                  ? t("the capture ended")
                  : "",
          atText,
        ]
          .filter(Boolean)
          .join(" · "),
        tone: "success",
        group: "topics",
      }
    case "topic_missed":
      return {
        icon: CalendarX,
        text: t("{value0} missed", { value0: label || title }),
        detail: d.unrecognised
          ? t(
              "It was called up while the capture was running, but the call was not recognised."
            )
          : d.uncalled
            ? t("It was not called up before the capture ended.")
            : t("It was called up before the capture began."),
        tone: "warning",
        group: "topics",
      }
    case "topic_moved":
      return {
        icon: CalendarClock,
        text: t("{value0} moved in the plan", { value0: label || title }),
        detail: `${label ? `${title} · ` : ""}${when(d.fromStart)} → ${when(d.toStart)}`,
        tone: "warning",
        group: "topics",
      }
    case "topic_removed":
      return {
        icon: CalendarX,
        text: t("{value0} is no longer on the plan", {
          value0: label || title,
        }),
        detail: [label ? title : "", d.selected ? t("it was selected") : ""]
          .filter(Boolean)
          .join(" · "),
        group: "topics",
      }
    case "topic_selected":
    case "topic_deselected": {
      const selected = event.kind === "topic_selected"
      return {
        icon: selected ? SquareCheck : SquareX,
        text: t(
          selected
            ? "{value0} selected for recording"
            : "{value0} no longer selected",
          { value0: label || title }
        ),
        detail: [
          label ? title : "",
          by === "chat"
            ? t("in the chat")
            : by === "plan"
              ? t("taken over from the renumbered item")
              : by === "started"
                ? t("because it was started or confirmed by hand")
                : "",
        ]
          .filter(Boolean)
          .join(" · "),
        group: "topics",
      }
    }
    case "boundary_proposed":
      return {
        icon: Sparkles,
        text:
          by === "announcement"
            ? t("{value0} was called up {value1}; waiting for confirmation", {
                value0: text(d.nextLabel) || text(d.nextTitle),
                value1: atText,
              })
            : t("The AI suspects {value0} began {value1}", {
                value0: text(d.nextLabel) || text(d.nextTitle),
                value1: atText,
              }),
        detail: text(d.quote) ? `„${text(d.quote)}“` : undefined,
        tone: "primary",
        group: "topics",
      }
    case "boundary_decided":
      return {
        icon: Sparkles,
        text: d.accepted
          ? by === "manual"
            ? t("AI suggestion accepted")
            : t("AI suggestion applied automatically")
          : t("AI suggestion rejected"),
        detail: topic,
        group: "topics",
      }
    case "topic_split":
      return {
        icon: ArrowRight,
        text: t("Corrected afterwards: {value0} began {value1}", {
          value0: text(d.nextLabel) || text(d.nextTitle),
          value1: atText,
        }),
        detail: t("The call was found in {value0}.", { value0: topic }),
        group: "topics",
      }
    case "protocol_linked":
      return {
        icon: FileText,
        text: t("Linked with the plenary protocol"),
        detail:
          typeof d.namedSpeakers === "number" && d.namedSpeakers > 0
            ? t("{value0} speakers named from the protocol", {
                value0: d.namedSpeakers,
              })
            : undefined,
        tone: "success",
        group: "capture",
      }
    case "topic_corrected": {
      const end = offset(d.endMs)
      return {
        icon: Tag,
        text: t("{value0} corrected by hand", { value0: label || title }),
        detail: [
          label ? title : "",
          end
            ? t("now {value0}–{value1}", {
                value0: offset(d.startMs),
                value1: end,
              })
            : t("now from {value0}", { value0: offset(d.startMs) }),
          by === "search"
            ? t("found in the recording")
            : by === "chat"
              ? t("from the chat")
              : "",
        ]
          .filter(Boolean)
          .join(" · "),
        tone: "primary",
        group: "topics",
      }
    }
    case "repaired": {
      const count = typeof d.count === "number" ? d.count : 0
      const action = text(d.action)
      return {
        icon: Wrench,
        text:
          action === "finish_open_topics"
            ? t("Topics still running were closed")
            : action === "reset_stuck_speakers"
              ? t("Hanging speaker separations were reset")
              : t("Repaired"),
        detail: t("{value0} changed", { value0: count }),
        group: "capture",
      }
    }
    case "support_access":
      return d.ended
        ? {
            icon: LifeBuoy,
            text: t("Support access ended"),
            group: "capture",
          }
        : {
            icon: LifeBuoy,
            text: t("A workspace admin works on this transcription"),
            detail: [
              text(d.reason) ? `„${text(d.reason)}“` : "",
              d.until ? t("until {value0}", { value0: when(d.until) }) : "",
            ]
              .filter(Boolean)
              .join(" · "),
            tone: "warning",
            group: "capture",
          }
    case "repeats_hidden": {
      const count = typeof d.count === "number" ? d.count : 0
      return {
        icon: ListX,
        text: d.restored
          ? t("{value0} hidden repeated lines brought back", { value0: count })
          : t("{value0} repeated lines hidden", { value0: count }),
        group: "capture",
      }
    }
    case "topic_detection_changed": {
      const modes: Record<string, string> = {
        auto: t("Switch topics automatically"),
        confirm: t("Propose, I confirm"),
        off: t("Switch topics by hand"),
      }
      return {
        icon: Settings2,
        text: t("Topic detection: {value0}", {
          value0: modes[text(d.mode)] ?? text(d.mode),
        }),
        group: "topics",
      }
    }
    default:
      return { icon: History, text: event.kind, group: "capture" }
  }
}

type Filter = "all" | "topics" | "capture"

/** The log of a transcription in a side sheet, refreshed while it is open. */
export function TranscriptionLogSheet({
  sessionId,
  open,
  onOpenChange,
}: {
  sessionId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t, locale } = useTranslations()
  const [state, setState] = useState<{
    events: TranscriptionEvent[]
    error: string
  } | null>(null)
  const [filter, setFilter] = useState<Filter>("all")

  const load = useCallback(async () => {
    try {
      const result = await api.get<{ events: TranscriptionEvent[] }>(
        `/api/v1/transcription/sessions/${sessionId}/events`
      )
      setState({ events: result.events, error: "" })
    } catch (caught) {
      setState((current) => ({
        events: current?.events ?? [],
        error:
          caught instanceof Error
            ? caught.message
            : "The log could not be loaded.",
      }))
    }
  }, [sessionId])

  useEffect(() => {
    if (!open) return
    queueMicrotask(() => void load())
    const timer = window.setInterval(() => void load(), 10_000)
    return () => window.clearInterval(timer)
  }, [open, load])

  const dayFormat = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
  const timeFormat = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
  const shortFormat = new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
  const when = (value: unknown) =>
    typeof value === "string" && value
      ? shortFormat.format(new Date(value))
      : "–"

  const described = (state?.events ?? [])
    .map((event) => ({ event, ...describeEvent(event, t, when) }))
    .filter((entry) => filter === "all" || entry.group === filter)
    .reverse()

  return (
    <Sheet onOpenChange={onOpenChange} open={open} side="right">
      <Sheet.Content className="w-[min(34rem,calc(100vw-2*var(--sheet-gap)))]!">
        <Sheet.Header>
          <Sheet.Title>{t("Log")}</Sheet.Title>
          <Sheet.Description>
            {t(
              "What happened in this transcription: when it was set up and started, which topics were recognised, and what changed."
            )}
          </Sheet.Description>
          <div className="mt-3 flex flex-wrap gap-2">
            {(
              [
                ["all", t("All")],
                ["topics", t("Topics")],
                ["capture", t("Recording")],
              ] as const
            ).map(([value, name]) => (
              <Button
                aria-pressed={filter === value}
                key={value}
                onClick={() => setFilter(value)}
                size="sm"
                variant={filter === value ? "default" : "outline"}
              >
                {name}
              </Button>
            ))}
          </div>
        </Sheet.Header>
        <Sheet.Body>
          {state === null ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner /> {t("Loading the log…")}
            </p>
          ) : state.error && state.events.length === 0 ? (
            <p className="text-sm text-destructive" role="alert">
              {t(state.error)}
            </p>
          ) : described.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t(
                "Nothing has been logged yet. Transcriptions created before the log was introduced have no entries."
              )}
            </p>
          ) : (
            <ol className="flex flex-col">
              {described.map(({ event, icon: Icon, text, detail, tone }, i) => {
                const day = dayFormat.format(new Date(event.createdAt))
                const previous = described[i - 1]
                const newDay =
                  !previous ||
                  dayFormat.format(new Date(previous.event.createdAt)) !== day
                return (
                  <li key={event.id}>
                    {newDay ? (
                      <h3 className="pt-3 pb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase first:pt-0">
                        {day}
                      </h3>
                    ) : null}
                    <div className="flex gap-3 py-2">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md",
                          toneClass[tone ?? "default"]
                        )}
                      >
                        <Icon className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="min-w-0 text-sm font-medium">{text}</p>
                          <time
                            className="shrink-0 text-xs text-muted-foreground tabular-nums"
                            dateTime={event.createdAt}
                          >
                            {timeFormat.format(new Date(event.createdAt))}
                          </time>
                        </div>
                        {detail ? (
                          <p className="mt-0.5 text-xs break-words text-muted-foreground">
                            {detail}
                          </p>
                        ) : null}
                        {event.actorName ? (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {t("by {value0}", { value0: event.actorName })}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </Sheet.Body>
      </Sheet.Content>
    </Sheet>
  )
}

/** Opens the log of a transcription. */
export function TranscriptionLogButton({
  sessionId,
  iconOnly = false,
}: {
  sessionId: string
  iconOnly?: boolean
}) {
  const { t } = useTranslations()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        aria-label={iconOnly ? t("Log") : undefined}
        onClick={() => setOpen(true)}
        size={iconOnly ? "icon-sm" : "sm"}
        title={iconOnly ? t("Log") : undefined}
        variant="secondary"
      >
        <History data-icon={iconOnly ? undefined : "inline-start"} />
        {iconOnly ? null : t("Log")}
      </Button>
      <TranscriptionLogSheet
        onOpenChange={setOpen}
        open={open}
        sessionId={sessionId}
      />
    </>
  )
}
