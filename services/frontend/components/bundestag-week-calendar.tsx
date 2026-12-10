"use client"

import { ArrowRight, Mic, Tag } from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"

import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { workspacePath } from "@/lib/workspace-routes"

export type CalendarPlanItem = {
  key: string
  label: string
  title: string
  startAt: string
  endAt: string
  note?: string
}

export type CalendarRecording = {
  sessionId: string
  title: string
  status: string
  scope: "all" | "topics"
  topicKeys: string[]
}

export type CalendarSitting = {
  number: number
  startAt: string
  endAt: string
  items: CalendarPlanItem[]
  recordings?: CalendarRecording[]
  /** Agenda item key → names of the viewer's topic subscriptions that match it. */
  subscriptions?: Record<string, string[]>
}

/** Vertical scale: pixels per minute of the plan. */
const PX_PER_MINUTE = 1.4
/** Short items (a 5-minute vote) still get a block that can be read and clicked. */
const MIN_BLOCK_PX = 24
/** Sittings run late, so an item can still be recorded this long after its planned end. */
const RECORD_GRACE_MS = 60 * 60_000
const ZONE = "Europe/Berlin"

/** Minutes since midnight in Berlin, where the plan's times are meant. */
function berlinMinutes(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)
  const part = (type: string) =>
    Number(parts.find((entry) => entry.type === type)?.value ?? 0)
  return part("hour") * 60 + part("minute")
}

function berlinDay(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(date)
}

/** Where a sitting can be set up for recording, optionally with one topic chosen. */
export function recordSittingHref(sitting: number, topicKey?: string) {
  const params = new URLSearchParams({ create: "1", sitting: String(sitting) })
  if (topicKey) params.set("topics", topicKey)
  return `/live-transcription?${params}`
}

type Block = {
  item: CalendarPlanItem
  top: number
  height: number
  /** The viewer's session that records this item, if any. */
  recordingId: string | null
  subscriptions: string[]
  over: boolean
}

/**
 * The coming sittings as a week: one column per sitting day, time running down, each
 * agenda item a block as tall as its planned slot. Items the viewer records or that
 * match their topic subscriptions stand out; choosing one shows it with its actions.
 */
export function BundestagWeekCalendar({
  sittings,
}: {
  sittings: CalendarSitting[]
}) {
  const { t, locale } = useTranslations()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const [selected, setSelected] = useState<{
    sitting: number
    key: string
  } | null>(null)
  const [mobileDay, setMobileDay] = useState(sittings[0]?.number ?? 0)
  const scroller = useRef<HTMLDivElement>(null)

  const time = new Intl.DateTimeFormat(locale, {
    timeZone: ZONE,
    hour: "2-digit",
    minute: "2-digit",
  })
  const day = new Intl.DateTimeFormat(locale, {
    timeZone: ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
  })

  // One scale for all columns: from the earliest start to the latest end, in hours.
  const columns = useMemo(() => {
    return sittings.map((sitting) => {
      const start = new Date(sitting.startAt)
      // Midnight of the sitting day; items after midnight run past 24:00.
      const midnight = start.getTime() - berlinMinutes(start) * 60_000
      const minutes = (value: string) =>
        Math.round((new Date(value).getTime() - midnight) / 60_000)
      return { sitting, midnight, minutes }
    })
  }, [sittings])
  const firstHour = Math.floor(
    Math.min(...columns.map((c) => c.minutes(c.sitting.startAt))) / 60
  )
  const lastHour = Math.ceil(
    Math.max(...columns.map((c) => c.minutes(c.sitting.endAt))) / 60
  )
  const origin = firstHour * 60

  const laidOut = columns.map(({ sitting, midnight, minutes }) => {
    const recordings = sitting.recordings ?? []
    let bottom = 0
    const blocks: Block[] = [...sitting.items]
      .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))
      .map((item) => {
        const from = (minutes(item.startAt) - origin) * PX_PER_MINUTE
        const to = (minutes(item.endAt) - origin) * PX_PER_MINUTE
        // Short items would overlap their neighbours; push them down a little.
        const top = Math.max(from, bottom)
        const height = Math.max(to - from - 2, MIN_BLOCK_PX)
        bottom = top + height + 2
        return {
          item,
          top,
          height,
          recordingId:
            recordings.find(
              (recording) =>
                !["failed", "cancelled"].includes(recording.status) &&
                (recording.scope === "all" ||
                  recording.topicKeys.includes(item.key))
            )?.sessionId ?? null,
          subscriptions: sitting.subscriptions?.[item.key] ?? [],
          over: now > Date.parse(item.endAt) + RECORD_GRACE_MS,
        }
      })
    const isToday =
      berlinDay(new Date(midnight + 12 * 3_600_000)) ===
      berlinDay(new Date(now))
    return { sitting, blocks, bottom, isToday }
  })
  const height = Math.max(
    (lastHour - firstHour) * 60 * PX_PER_MINUTE,
    ...laidOut.map((column) => column.bottom)
  )
  const nowTop = (berlinMinutes(new Date(now)) - origin) * PX_PER_MINUTE

  // Open at the present when a sitting runs today, else at the first item.
  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const today = laidOut.some((column) => column.isToday)
    element.scrollTop = Math.max(0, (today ? nowTop : 0) - 120)
    // Only when the plan arrives, not on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sittings])

  const hours = Array.from(
    { length: lastHour - firstHour + 1 },
    (_, index) => firstHour + index
  )
  const recordingFor = (sitting: CalendarSitting) =>
    (sitting.recordings ?? []).find(
      (recording) => !["failed", "cancelled"].includes(recording.status)
    )

  /** What a chosen agenda item shows beside its block, with what can be done. */
  const details = (sitting: CalendarSitting, block: Block) => (
    <>
      <PopoverHeader>
        <span className="text-xs text-muted-foreground tabular-nums">
          {t("{value0}. sitting", { value0: sitting.number })} ·{" "}
          {day.format(new Date(block.item.startAt))},{" "}
          {time.format(new Date(block.item.startAt))}–
          {time.format(new Date(block.item.endAt))} · {block.item.label}
          {block.over ? ` · ${t("over")}` : ""}
        </span>
        <PopoverTitle>{block.item.title}</PopoverTitle>
        {block.item.note ? (
          <PopoverDescription>{block.item.note}</PopoverDescription>
        ) : null}
      </PopoverHeader>
      {block.subscriptions.length ? (
        <p className="flex items-center gap-1.5 text-muted-foreground">
          <Tag aria-hidden="true" className="size-3.5 shrink-0 text-warning" />
          {t("Matches your subscription {value0}", {
            value0: block.subscriptions.map((name) => `„${name}“`).join(", "),
          })}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {block.recordingId ? (
          <Button
            render={
              <Link
                href={workspacePath("bundestag", null, block.recordingId)}
              />
            }
            size="sm"
            variant="secondary"
          >
            <Mic data-icon="inline-start" /> {t("Open recording")}
          </Button>
        ) : !block.over ? (
          <Button
            render={
              <Link href={recordSittingHref(sitting.number, block.item.key)} />
            }
            size="sm"
          >
            <Mic data-icon="inline-start" /> {t("Record this topic")}
          </Button>
        ) : null}
        {!recordingFor(sitting) ? (
          <Button
            render={<Link href={recordSittingHref(sitting.number)} />}
            size="sm"
            variant="outline"
          >
            {t("Record the whole sitting")}{" "}
            <ArrowRight data-icon="inline-end" />
          </Button>
        ) : null}
      </div>
    </>
  )

  return (
    <div className="flex flex-col gap-3">
      {/* Phones show one day at a time. */}
      <div className="flex gap-2 md:hidden" role="tablist">
        {sittings.map((sitting) => (
          <Button
            aria-selected={mobileDay === sitting.number}
            key={sitting.number}
            onClick={() => setMobileDay(sitting.number)}
            role="tab"
            size="sm"
            variant={mobileDay === sitting.number ? "default" : "outline"}
          >
            {day.format(new Date(sitting.startAt))}
          </Button>
        ))}
      </div>

      <div
        className="max-h-[70vh] overflow-y-auto rounded-xl border border-border/60"
        ref={scroller}
      >
        <div
          className="grid grid-cols-[3rem_minmax(0,1fr)] md:grid-cols-[3rem_repeat(var(--days),minmax(0,1fr))]"
          style={{ "--days": sittings.length } as React.CSSProperties}
        >
          {/* Column headers */}
          <div className="sticky top-0 z-20 border-b border-border/60 bg-background" />
          {laidOut.map(({ sitting, isToday }) => {
            const recording = recordingFor(sitting)
            return (
              <div
                className={cn(
                  "sticky top-0 z-20 flex min-w-0 flex-col gap-1 border-b border-l border-border/60 bg-background px-3 py-2",
                  mobileDay !== sitting.number && "hidden md:flex"
                )}
                key={sitting.number}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={cn(
                      "text-sm font-medium",
                      isToday && "text-primary"
                    )}
                  >
                    {day.format(new Date(sitting.startAt))}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {time.format(new Date(sitting.startAt))}–
                    {time.format(new Date(sitting.endAt))}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <span className="text-xs text-muted-foreground">
                    {t("{value0}. sitting", { value0: sitting.number })} ·{" "}
                    {t("{value0} agenda items", {
                      value0: sitting.items.length,
                    })}
                  </span>
                  {recording ? (
                    <Link
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      href={workspacePath(
                        "bundestag",
                        null,
                        recording.sessionId
                      )}
                    >
                      <Mic aria-hidden="true" className="size-3" />
                      {recording.scope === "all"
                        ? t("Whole sitting is recorded")
                        : t("{value0} topics are recorded", {
                            value0: recording.topicKeys.length,
                          })}
                    </Link>
                  ) : (
                    <Link
                      className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
                      href={recordSittingHref(sitting.number)}
                    >
                      <Mic aria-hidden="true" className="size-3" />
                      {t("Record")}
                    </Link>
                  )}
                </div>
              </div>
            )
          })}

          {/* Hour axis */}
          <div className="relative" style={{ height }}>
            {hours.map((hour) => (
              <span
                className="absolute right-2 -translate-y-1/2 text-[11px] text-muted-foreground tabular-nums first:translate-y-0"
                key={hour}
                style={{ top: (hour - firstHour) * 60 * PX_PER_MINUTE }}
              >
                {String(hour % 24).padStart(2, "0")}:00
              </span>
            ))}
          </div>

          {laidOut.map(({ sitting, blocks, isToday }) => (
            <div
              className={cn(
                "relative border-l border-border/60",
                mobileDay !== sitting.number && "hidden md:block"
              )}
              key={sitting.number}
              style={{ height }}
            >
              {hours.map((hour) => (
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 border-t border-border/40"
                  key={hour}
                  style={{ top: (hour - firstHour) * 60 * PX_PER_MINUTE }}
                />
              ))}
              {blocks.map((block) => {
                const active =
                  selected?.sitting === sitting.number &&
                  selected.key === block.item.key
                const roomy = block.height >= 44
                return (
                  <Popover
                    key={block.item.key}
                    onOpenChange={(open) =>
                      setSelected(
                        open
                          ? { sitting: sitting.number, key: block.item.key }
                          : null
                      )
                    }
                    open={active}
                  >
                    <PopoverTrigger
                      render={<button type="button" />}
                      className={cn(
                        "absolute inset-x-1 flex min-w-0 flex-col overflow-hidden rounded-md border px-2 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-colors",
                        roomy ? "justify-start py-1" : "justify-center",
                        block.recordingId
                          ? "border-primary/50 bg-primary/15 hover:bg-primary/25"
                          : block.subscriptions.length
                            ? "border-warning/50 bg-warning/10 hover:bg-warning/20"
                            : "border-border/60 bg-muted/60 hover:bg-muted",
                        block.over && "opacity-50",
                        active && "ring-2 ring-primary"
                      )}
                      style={{ top: block.top, height: block.height }}
                      title={`${time.format(new Date(block.item.startAt))} ${block.item.label} · ${block.item.title}`}
                    >
                      <span className="flex min-w-0 items-center gap-1 text-muted-foreground tabular-nums">
                        {block.recordingId ? (
                          <Mic
                            aria-label={t("Selected for recording")}
                            className="size-3 shrink-0 text-primary"
                          />
                        ) : null}
                        {block.subscriptions.length ? (
                          <Tag
                            aria-label={t("Matches your topic subscriptions")}
                            className="size-3 shrink-0 text-warning"
                          />
                        ) : null}
                        <span className="shrink-0">
                          {time.format(new Date(block.item.startAt))}
                        </span>
                        <span className="truncate">{block.item.label}</span>
                        {!roomy ? (
                          <span className="truncate font-medium text-foreground">
                            {block.item.title}
                          </span>
                        ) : null}
                      </span>
                      {roomy ? (
                        <span
                          className="font-medium text-foreground"
                          style={{
                            display: "-webkit-box",
                            WebkitBoxOrient: "vertical",
                            WebkitLineClamp: Math.max(
                              1,
                              Math.floor((block.height - 22) / 16)
                            ),
                            overflow: "hidden",
                          }}
                        >
                          {block.item.title}
                        </span>
                      ) : null}
                    </PopoverTrigger>
                    <PopoverContent
                      align="start"
                      className="w-80 gap-3 p-4"
                      side="right"
                    >
                      {details(sitting, block)}
                    </PopoverContent>
                  </Popover>
                )
              })}
              {isToday && nowTop >= 0 && nowTop <= height ? (
                <div
                  aria-label={t("Now")}
                  className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-destructive"
                  role="img"
                  style={{ top: nowTop }}
                >
                  <span className="absolute -top-1 -left-1 size-2 rounded-full bg-destructive" />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
