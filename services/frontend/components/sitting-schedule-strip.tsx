"use client"

import {
  Bell,
  CircleCheck,
  BellOff,
  FileText,
  LocateFixed,
  Play,
  Square,
  SquareCheck,
  SquareX,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { type ReactNode, useEffect, useRef, useState } from "react"

import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { ScrollArea } from "@/components/panelui/scroll-area"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { api } from "@/lib/api"
import { notableDelay, topicSchedule } from "@/lib/topic-schedule"
import type { TranscriptionTopic } from "@/lib/types"
import { cn } from "@/lib/utils"
import { workspacePath } from "@/lib/workspace-routes"

const HOUR = 3_600_000
/** Scale of the track: wide enough that a five-minute item still shows its label. */
const PX_PER_MINUTE = 4
/** How long a scroll after one we started counts as ours, not the user's. */
const OWN_SCROLL_MS = 1_000

/** "TOP 7, ZP 3" → "TOP 7": the first number is enough on the track. */
const shortLabel = (topic: TranscriptionTopic) =>
  (topic.label || topic.title).split(",")[0].trim()

/**
 * A sitting's agenda on its planned clock: one block per item, as wide as its slot,
 * with now and where the plenary actually is. Wide enough to read, so it lives in the
 * main area rather than the topics sidebar.
 */
export function SittingScheduleStrip({
  topics,
  topicsOnly,
  capturing,
  paused,
  actions,
  canEdit = true,
}: {
  topics: TranscriptionTopic[]
  /** Only selected items are recorded; those are highlighted. */
  topicsOnly: boolean
  /** The stream is being transcribed, so an item can be started by hand. */
  capturing: boolean
  /** The capture waits for the next selected item; starting one resumes it. */
  paused: boolean
  /** Buttons for the whole agenda (notifications, export, help). */
  actions?: ReactNode
  /** The viewer may change the agenda (select, start and finish items). */
  canEdit?: boolean
}) {
  const { t, locale } = useTranslations()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const schedule = topicSchedule(topics, now)
  const span = schedule.span
  const valid = span !== null && span.end > span.start
  // What stays in view: where the plenary is, else the running item, else now.
  const focusMs = !valid
    ? null
    : schedule.plenaryShare !== null
      ? span.start + schedule.plenaryShare * (span.end - span.start)
      : schedule.current?.plannedStartAt
        ? Date.parse(schedule.current.plannedStartAt)
        : Math.max(span.start, Math.min(span.end, now))
  const widthPx = valid ? ((span.end - span.start) / 60_000) * PX_PER_MINUTE : 0

  // Follow the focus until the user scrolls the track; "back to now" resumes it.
  const scrollRef = useRef<HTMLDivElement>(null)
  const ownScrollUntil = useRef(0)
  const [following, setFollowing] = useState(true)
  useEffect(() => {
    const box = scrollRef.current
    if (!box || !following || focusMs === null || !valid) return
    const x = ((focusMs - span.start) / 60_000) * PX_PER_MINUTE
    const left = Math.max(0, x - box.clientWidth / 2)
    if (Math.abs(box.scrollLeft - left) < 2) return
    ownScrollUntil.current = Date.now() + OWN_SCROLL_MS
    box.scrollTo({
      left,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    })
  }, [focusMs, following, valid, span?.start, widthPx])
  // A scroll we did not start is the user's: stop following.
  useEffect(() => {
    const box = scrollRef.current
    if (!box) return
    const onScroll = () => {
      if (Date.now() > ownScrollUntil.current) setFollowing(false)
    }
    box.addEventListener("scroll", onScroll, { passive: true })
    return () => box.removeEventListener("scroll", onScroll)
  }, [valid])

  if (!valid) return null
  const length = span.end - span.start
  const at = (ms: number) => `${((ms - span.start) / length) * 100}%`
  const clock = new Intl.DateTimeFormat(locale, {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
  })
  const format = (ms: number) => clock.format(new Date(ms))

  const reached = Math.max(
    -1,
    ...topics
      .filter(
        (topic) => topic.status !== "planned" && topic.detectedBy !== "missed"
      )
      .map((topic) => topic.order)
  )
  const hours: number[] = []
  for (
    let hour = Math.ceil(span.start / HOUR) * HOUR;
    hour < span.end;
    hour += HOUR
  )
    hours.push(hour)

  const delay = schedule.delayMs
  const delayMinutes = delay !== null ? Math.round(delay / 60_000) : 0
  const showNow = now > span.start && now < span.end
  // The plenary runs late enough that the next selected item will start later than planned.
  const expectedLate =
    schedule.next !== null && notableDelay(delay) && delayMinutes > 0
  const plenaryAt =
    schedule.plenaryShare !== null
      ? span.start + schedule.plenaryShare * length
      : null

  return (
    <section
      aria-label={t("Sitting schedule")}
      className="flex flex-col gap-3 border-b pb-4"
    >
      <div className="flex items-start gap-3">
        <dl className="flex min-w-0 flex-1 flex-wrap gap-x-8 gap-y-2 text-sm">
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">
              {t("In the plenary")}
            </dt>
            <dd className="font-medium">
              {schedule.current
                ? [schedule.current.label, schedule.current.title]
                    .filter(Boolean)
                    .join(" · ")
                : t("No call recognised yet")}
              {schedule.currentSince !== null ? (
                <span className="font-normal text-muted-foreground">
                  {" "}
                  ·{" "}
                  {t("since {value0}", {
                    value0: format(schedule.currentSince),
                  })}
                </span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t("Schedule")}</dt>
            <dd
              className={cn(
                "font-medium",
                notableDelay(delay) && delayMinutes > 0 && "text-warning"
              )}
            >
              {delay === null
                ? t("Not known until an item is called")
                : !notableDelay(delay)
                  ? t("On schedule")
                  : delayMinutes > 0
                    ? t("{value0} min behind the plan", {
                        value0: delayMinutes,
                      })
                    : t("{value0} min ahead of the plan", {
                        value0: -delayMinutes,
                      })}
            </dd>
          </div>
          {schedule.next ? (
            // Shown on the track; said here for screen readers.
            <div className="sr-only">
              <dt>{t("Next selected topic")}</dt>
              <dd>
                {shortLabel(schedule.next.topic)},{" "}
                {expectedLate
                  ? t("expected around {value0}", {
                      value0: format(schedule.next.expectedAt),
                    })
                  : t("planned for {value0}", {
                      value0: format(schedule.next.expectedAt),
                    })}
              </dd>
            </div>
          ) : null}
        </dl>
        {actions ? (
          <div className="flex shrink-0 items-center gap-0.5">{actions}</div>
        ) : null}
      </div>

      <div className="relative">
        <ScrollArea
          className="-mx-1"
          orientation="horizontal"
          viewportClassName="px-1 pb-2"
          viewportRef={scrollRef}
        >
          <div className="relative" style={{ width: widthPx }}>
            {/* Hours of the planned day. */}
            <div aria-hidden="true" className="relative h-4">
              {hours.map((hour) => (
                <span
                  className="absolute -translate-x-1/2 text-[10px] text-muted-foreground tabular-nums"
                  key={hour}
                  style={{ left: at(hour) }}
                >
                  {format(hour)}
                </span>
              ))}
            </div>

            <ol aria-label={t("Agenda")} className="relative mt-1 h-9">
              {topics.map((topic) => {
                const start = Date.parse(topic.plannedStartAt ?? "")
                const end = Date.parse(topic.plannedEndAt ?? "")
                if (!Number.isFinite(start) || !Number.isFinite(end))
                  return null
                const active = topic.status === "active"
                const over =
                  (topic.status === "planned" && topic.order < reached) ||
                  topic.detectedBy === "missed"
                const done = topic.status === "done" && !over
                const selected = topicsOnly && topic.starred
                return (
                  <li
                    className="absolute inset-y-0"
                    key={topic.id}
                    style={{
                      left: `calc(${at(start)} + 1px)`,
                      width: `calc(${((end - start) / length) * 100}% - 2px)`,
                    }}
                  >
                    <StripTopic
                      canEdit={canEdit}
                      capturing={capturing}
                      expectedAt={
                        expectedLate && schedule.next?.topic.id === topic.id
                          ? schedule.next.expectedAt
                          : null
                      }
                      delayMs={delay}
                      format={format}
                      paused={paused}
                      state={
                        active
                          ? "active"
                          : done
                            ? topic.recorded
                              ? "ready"
                              : "done"
                            : over
                              ? "over"
                              : selected
                                ? "selected"
                                : "planned"
                      }
                      topic={topic}
                      topicsOnly={topicsOnly}
                    />
                  </li>
                )
              })}
            </ol>

            {/* Where the plan says the sitting should be now. */}
            {showNow ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-4 bottom-0 w-px bg-foreground"
                style={{ left: at(now) }}
              >
                <span className="absolute -bottom-0.5 left-1 text-[10px] whitespace-nowrap text-foreground">
                  {t("Now")} {format(now)}
                </span>
              </div>
            ) : null}
            {/* When the next selected item is expected, given the delay. */}
            {expectedLate && schedule.next ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-4 bottom-5 border-l border-dashed border-primary"
                style={{ left: at(schedule.next.expectedAt) }}
              />
            ) : null}
            {/* Where the plenary actually is, when it is behind or ahead. */}
            {plenaryAt !== null && notableDelay(delay) ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-4 bottom-0 w-0.5 bg-warning"
                style={{ left: at(plenaryAt) }}
              >
                <span className="absolute right-1.5 -bottom-0.5 text-[10px] whitespace-nowrap text-warning">
                  {t("Plenary")}
                </span>
              </div>
            ) : null}
            <div aria-hidden="true" className="h-5" />
          </div>
        </ScrollArea>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ul
          aria-hidden="true"
          className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground"
        >
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm border border-primary bg-primary/20" />
            {t("Running")}
          </li>
          {topicsOnly ? (
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm border border-primary/60 bg-primary/10" />
              {t("Selected for recording")}
            </li>
          ) : null}
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm border border-success/50 bg-success/15" />
            {t("Transcript ready")}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-foreground/15" />
            {t("Finished")}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-muted/50" />
            {t("Passed")}
          </li>
          {expectedLate ? (
            <li className="flex items-center gap-1.5">
              <span className="h-3 border-l border-dashed border-primary" />
              {t("Expected start")}
            </li>
          ) : null}
        </ul>
        {!following ? (
          <Button onClick={() => setFollowing(true)} size="sm" variant="ghost">
            <LocateFixed data-icon="inline-start" />
            {t("Back to now")}
          </Button>
        ) : (
          <span className="text-[11px] text-muted-foreground">
            {t("Click a topic for details and actions")}
          </span>
        )}
      </div>
    </section>
  )
}

type StripState =
  | "active"
  /** Finished and its transcript is there. */
  | "ready"
  | "done"
  | "over"
  | "selected"
  | "planned"

/** One agenda item on the track; it opens its details and what can be done with it. */
function StripTopic({
  topic,
  state,
  topicsOnly,
  capturing,
  paused,
  canEdit,
  delayMs,
  format,
  expectedAt,
}: {
  topic: TranscriptionTopic
  state: StripState
  /** The next selected item, running late: when it is now expected to start. */
  expectedAt: number | null
  topicsOnly: boolean
  capturing: boolean
  paused: boolean
  canEdit: boolean
  delayMs: number | null
  format: (ms: number) => string
}) {
  const { t } = useTranslations()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const start = Date.parse(topic.plannedStartAt ?? "")
  const end = Date.parse(topic.plannedEndAt ?? "")

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError("")
    try {
      await action()
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : t("The action failed.")
      )
    } finally {
      setBusy(false)
    }
  }
  // The live view hears about every change, so the track updates by itself.
  const setStarred = (starred: boolean) =>
    run(async () => {
      await api.patch(`/api/v1/transcription/topics/${topic.id}`, { starred })
    })
  const startNow = () =>
    run(async () => {
      await api.post(`/api/v1/transcription/topics/${topic.id}/start`)
      setOpen(false)
    })
  const finish = () =>
    run(async () => {
      await api.post(`/api/v1/transcription/topics/${topic.id}/finish`)
    })
  const openTranscript = () =>
    run(async () => {
      const sessionId =
        topic.transcriptSessionId ??
        (
          await api.post<{ sessionId: string }>(
            `/api/v1/transcription/topics/${topic.id}/transcript-session`
          )
        ).sessionId
      router.push(workspacePath("transcription", null, sessionId))
    })

  const live = capturing || paused
  const planned = topic.status === "planned" && state !== "over"
  const recorded = !topicsOnly || topic.starred
  const expected =
    planned && notableDelay(delayMs) && delayMs! > 0 && Number.isFinite(start)
      ? start + delayMs!
      : null
  const status =
    state === "active"
      ? topic.calledAt
        ? t("Running since {value0}", {
            value0: format(Date.parse(topic.calledAt)),
          })
        : t("Running now")
      : state === "done" || state === "ready"
        ? topic.recorded
          ? t("Finished")
          : t("Finished · not recorded")
        : state === "over"
          ? topic.detectedBy === "missed"
            ? t("Missed")
            : t("Passed")
          : state === "selected"
            ? t("Selected for recording")
            : t("Planned")

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        className={cn(
          "flex size-full items-center overflow-hidden rounded-md border px-1.5 text-left text-[11px] leading-none outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-colors",
          state === "active"
            ? "border-primary bg-primary/20 font-semibold text-foreground hover:bg-primary/30"
            : state === "ready"
              ? "border-success/50 bg-success/15 text-foreground hover:bg-success/25"
              : state === "done"
                ? "border-transparent bg-foreground/15 text-foreground hover:bg-foreground/25"
                : state === "over"
                  ? "border-transparent bg-muted/50 text-muted-foreground/60 line-through hover:bg-muted"
                  : state === "selected"
                    ? "border-primary/60 bg-primary/10 font-medium text-foreground hover:bg-primary/20"
                    : "border-border bg-muted/60 text-muted-foreground hover:bg-muted",
          open && "ring-2 ring-primary"
        )}
        render={<button type="button" />}
        title={`${topic.label ? `${topic.label} · ` : ""}${topic.title}`}
      >
        {state === "ready" ? (
          <CircleCheck
            aria-hidden="true"
            className="mr-1 size-3 shrink-0 text-success"
          />
        ) : null}
        {state === "selected" ? (
          <span
            aria-hidden="true"
            className="mr-1 size-1.5 shrink-0 rounded-full bg-primary"
          />
        ) : null}
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate">{shortLabel(topic)}</span>
          {expectedAt !== null ? (
            <span className="truncate text-[10px] font-normal text-primary">
              ≈ {format(expectedAt)}
            </span>
          ) : null}
        </span>
        <span className="sr-only">
          {" "}
          {topic.title}, {status}
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <PopoverHeader>
          <p className="text-xs text-muted-foreground">
            {topic.label}
            {Number.isFinite(start) && Number.isFinite(end)
              ? ` · ${t("planned {value0}–{value1}", {
                  value0: format(start),
                  value1: format(end),
                })}`
              : ""}
          </p>
          <PopoverTitle>{topic.title}</PopoverTitle>
          <PopoverDescription>
            {status}
            {expected !== null
              ? ` · ${t("expected around {value0}", { value0: format(expected) })}`
              : ""}
          </PopoverDescription>
        </PopoverHeader>
        {topic.summary ? (
          <p className="line-clamp-6 text-xs text-muted-foreground">
            {topic.summary}
          </p>
        ) : null}
        {error ? (
          <p className="text-xs text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-col gap-1.5">
          {planned && canEdit ? (
            <Button
              disabled={busy}
              onClick={() => void setStarred(!topic.starred)}
              size="sm"
              variant={topic.starred ? "outline" : "default"}
            >
              {topicsOnly ? (
                topic.starred ? (
                  <>
                    <SquareX data-icon="inline-start" />
                    {t("Do not record")}
                  </>
                ) : (
                  <>
                    <SquareCheck data-icon="inline-start" />
                    {t("Record this topic")}
                  </>
                )
              ) : topic.starred ? (
                <>
                  <BellOff data-icon="inline-start" />
                  {t("Do not notify me when this topic is finished")}
                </>
              ) : (
                <>
                  <Bell data-icon="inline-start" />
                  {t("Notify me when this topic is finished")}
                </>
              )}
            </Button>
          ) : null}
          {planned && live && canEdit ? (
            <Button
              disabled={busy}
              onClick={() => void startNow()}
              size="sm"
              title={t("Use if the announcement was not recognised.")}
              variant="outline"
            >
              <Play data-icon="inline-start" />
              {t("Start now")}
            </Button>
          ) : null}
          {state === "active" && recorded && live && canEdit ? (
            <Button
              disabled={busy}
              onClick={() => void finish()}
              size="sm"
              variant="outline"
            >
              <Square data-icon="inline-start" />
              {t("Finish")}
            </Button>
          ) : null}
          {(state === "done" || state === "ready") && topic.recorded ? (
            <Button
              disabled={busy}
              onClick={() => void openTranscript()}
              size="sm"
              variant="outline"
            >
              <FileText data-icon="inline-start" />
              {t("Open transcript")}
            </Button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}
