"use client"

import {
  ArrowDownToLine,
  ArrowRight,
  Bell,
  BellOff,
  CalendarClock,
  Check,
  ChevronDown,
  Copy,
  FileText,
  Ellipsis,
  Play,
  Search,
  Settings2,
  Sparkles,
  Users,
  X,
  Square,
} from "lucide-react"
import { Mascot } from "@/components/mascot"
import { TopicNotifyIcon, TopicQuietIcon } from "@/components/topic-icons"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useId, useState, type ReactNode } from "react"

import { HelpLink } from "@/components/help-link"
import {
  notableDelay,
  plannedMinutes,
  topicSchedule,
} from "@/lib/topic-schedule"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Checkbox } from "@/components/panelui/checkbox"
import { Switch } from "@/components/panelui/switch"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/panelui/input"
import { Spinner } from "@/components/panelui/spinner"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Inspector } from "@/components/panelui/inspector"
import { ProcessingStepRow } from "@/components/processing-step-row"
import { ProcessingTimeline } from "@/components/processing-timeline"
import type {
  TimelineModel,
  TimelineSegmentState,
} from "@/lib/processing-timeline"
import { api } from "@/lib/api"
import type { TopicBoundaryProposal, TranscriptionTopic } from "@/lib/types"
import { cn } from "@/lib/utils"
import { workspacePath } from "@/lib/workspace-routes"
import { topicMoved } from "@/components/scheduled-capture-card"
import { SittingScheduleStrip } from "@/components/sitting-schedule-strip"
import { TopicExportMenu } from "@/components/topic-export-menu"
import {
  TopicSubscribeButton,
  TopicSubscriptionCard,
} from "@/components/topic-subscriptions"
import { ProtocolLinkCard } from "@/components/bundestag-protocol-import"
import { useBundestagEnabled } from "@/components/platform-config"
import {
  TopicCallSearchDialog,
  TopicSpeakersDialog,
} from "@/components/transcript-owner-controls"

function focusAgendaTopic(id: string) {
  const row = document.getElementById(`agenda-topic-${id}`)
  row?.focus({ preventScroll: true })
  row?.scrollIntoView({ block: "nearest" })
}

function formatOffset(ms?: number) {
  if (ms === undefined) return ""
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${h}:${pad(m)}:${pad(s)}`
}

/**
 * The topic passed without being captured, so it has no transcript. With "only
 * selected topics" an unselected item is called up while the capture runs and gets a
 * time range, but no lines.
 */
function notRecorded(topic: TranscriptionTopic) {
  return (
    topic.status === "done" &&
    (topic.detectedBy === "missed" ||
      topic.startedOffsetMs == null ||
      topic.recorded === false)
  )
}

/** Sittings often run late, so an item stays selectable this long after its planned end. */
const SELECT_GRACE_MS = 60 * 60_000

/**
 * The planned slot ended so long ago that the item will not come any more. Used before
 * the capture has observed the sitting; afterwards the reached item is the better guide.
 */
function slotOver(topic: TranscriptionTopic, now: number) {
  return (
    topic.status === "planned" &&
    topic.plannedEndAt != null &&
    now > Date.parse(topic.plannedEndAt) + SELECT_GRACE_MS
  )
}

/** A running item that is not being recorded ("only selected topics"). */
function notBeingRecorded(topic: TranscriptionTopic, topicsOnly: boolean) {
  return (
    topic.status === "active" &&
    topicsOnly &&
    !topic.starred &&
    topic.recorded === false
  )
}

/**
 * Agenda items of a live session. Each item can be read, exported and summarised as
 * soon as it is finished, without waiting for the whole session to end.
 */
export function LiveTranscriptionTopics({
  sessionId,
  topics,
  onTopics,
  finishedNotice,
  onDismissNotice,
  defaultSittingNo,
  capturing = true,
  paused = false,
  topicsOnly = false,
  onJump,
  currentOffsetMs,
  inline = false,
  canEdit = true,
  ended = false,
  extraActions,
}: {
  sessionId: string
  topics: TranscriptionTopic[]
  onTopics: (topics: TranscriptionTopic[]) => void
  /** A starred topic that has just finished. */
  finishedNotice: TranscriptionTopic | null
  onDismissNotice: () => void
  defaultSittingNo?: number
  /** A stream is being transcribed, so a topic can be started by hand. */
  capturing?: boolean
  /** The capture waits for the next selected topic; starting one by hand resumes it. */
  paused?: boolean
  /** Only starred topics are recorded ("only selected topics"). */
  topicsOnly?: boolean
  /** Shows the transcript where a topic begins (in a finished transcript). */
  onJump?: (offsetMs: number) => void
  /** The transcript position; the topic it falls in is marked. */
  currentOffsetMs?: number
  /**
   * Shown in the main area of a live sitting instead of a sidebar: the agenda is the
   * schedule strip, whose items open their actions, and only what needs a decision
   * (boundary proposals, a finished topic) is shown below it.
   */
  inline?: boolean
  /** The viewer may change the agenda; someone it was shared with to read may not. */
  canEdit?: boolean
  /**
   * The capture is over: the recorded topics are the result and come first; the rest
   * of the agenda is folded away.
   */
  ended?: boolean
  /** More controls beside the agenda's own (topic detection, repair). */
  extraActions?: ReactNode
}) {
  const { t, locale } = useTranslations()
  // An item whose call is looked for in the recording, or whose speakers are
  // separated again.
  const [searchTopic, setSearchTopic] = useState<TranscriptionTopic | null>(
    null
  )
  const [speakersTopic, setSpeakersTopic] = useState<TranscriptionTopic | null>(
    null
  )
  const router = useRouter()
  const bundestagEnabled = useBundestagEnabled()
  const agendaId = useId()
  const [openId, setOpenId] = useState<string | null>(null)
  const [sittingNo, setSittingNo] = useState(
    defaultSittingNo ? String(defaultSittingNo) : ""
  )
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const openTopic = topics.find((topic) => topic.id === openId) ?? null

  const isCurrent = (topic: TranscriptionTopic) =>
    currentOffsetMs !== undefined &&
    topic.startedOffsetMs !== undefined &&
    currentOffsetMs >= topic.startedOffsetMs &&
    (topic.endedOffsetMs === undefined || currentOffsetMs < topic.endedOffsetMs)

  const upsert = useCallback(
    (topic: TranscriptionTopic) =>
      onTopics(
        topics.some((item) => item.id === topic.id)
          ? topics.map((item) => (item.id === topic.id ? topic : item))
          : [...topics, topic]
      ),
    [onTopics, topics]
  )

  // Ticks each minute so planned slots go out of reach while the page is open.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const activeTopic = topics.find((topic) => topic.status === "active")
  const currentStep = topics.findIndex(
    currentOffsetMs === undefined ? (topic) => topic === activeTopic : isCurrent
  )
  // The agenda has moved past an item once a later one has started; its slot time is
  // no guide, since sittings often run late.
  const reachedOrder = Math.max(
    -1,
    ...topics
      .filter(
        (topic) =>
          (topic.status === "active" || topic.status === "done") &&
          topic.detectedBy !== "missed" &&
          topic.startedOffsetMs != null
      )
      .map((topic) => topic.order)
  )
  const passed = (topic: TranscriptionTopic) =>
    topic.status === "planned" && topic.order < reachedOrder
  const nextSelectedTopic = topicsOnly
    ? topics
        .filter(
          (topic) =>
            topic.starred && topic.status === "planned" && !passed(topic)
        )
        .sort((a, b) => a.order - b.order)[0]
    : undefined
  const time = new Intl.DateTimeFormat(locale, {
    ...(topicsOnly ? { timeZone: "Europe/Berlin" } : {}),
    hour: "2-digit",
    minute: "2-digit",
  })

  const run = async (id: string, action: () => Promise<void>) => {
    setBusyId(id)
    setError("")
    try {
      await action()
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : t("The action failed.")
      )
    } finally {
      setBusyId(null)
    }
  }

  const loadTopics = async () => {
    setLoading(true)
    setError("")
    try {
      const result = await api.post<{ topics: TranscriptionTopic[] }>(
        `/api/v1/transcription/sessions/${sessionId}/topics/sync`,
        sittingNo ? { sessionNo: Number(sittingNo) } : {}
      )
      onTopics(result.topics)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : t("The agenda items could not be loaded.")
      )
    } finally {
      setLoading(false)
    }
  }

  const toggleStarred = (topic: TranscriptionTopic, starred: boolean) =>
    void run(topic.id, async () => {
      const result = await api.patch<{ topic: TranscriptionTopic }>(
        `/api/v1/transcription/topics/${topic.id}`,
        { starred }
      )
      upsert(result.topic)
    })

  // A finished topic opens as a transcript of its own, with speakers, summaries and
  // export. A running topic still grows, so it opens as a live text preview.
  const openTranscript = (topic: TranscriptionTopic) => {
    if (topic.status !== "done") {
      setOpenId(topic.id)
      return
    }
    void run(topic.id, async () => {
      const sessionId =
        topic.transcriptSessionId ??
        (
          await api.post<{ sessionId: string }>(
            `/api/v1/transcription/topics/${topic.id}/transcript-session`
          )
        ).sessionId
      router.push(workspacePath("transcription", null, sessionId))
    })
  }

  const finishedCount = topics.filter((topic) => topic.status === "done").length
  const activeStatus = (topic: TranscriptionTopic) =>
    notBeingRecorded(topic, topicsOnly)
      ? "Now in the plenary · Not being recorded"
      : capturing && (!topicsOnly || topic.recorded)
        ? "Recording in progress"
        : "Topic in progress"

  const topicState = (
    topic: TranscriptionTopic,
    index: number
  ): TimelineSegmentState => {
    if (index === currentStep) return "active"
    if (passed(topic) || notRecorded(topic)) return "skipped"
    return topic.status === "done" ? "completed" : "pending"
  }

  const live = capturing || paused
  const schedule = topicSchedule(topics, now)
  // Items are as wide as their planned slot.
  const timeline: TimelineModel = {
    segments: topics.map((topic, index) => ({
      key: topic.id,
      label: topic.label || topic.title,
      state: topicState(topic, index),
      progress: null,
      weight: plannedMinutes(topic),
    })),
    lanes: null,
    laneStepKey: null,
    fusing: false,
  }

  const agendaActions = (
    <>
      {extraActions}
      <SessionNotifyToggle sessionId={sessionId} />
      {topics.some((topic) => topic.startedOffsetMs !== undefined) ? (
        <TopicExportMenu
          fileName={t("Topics")}
          iconOnly
          label={t("Export topics")}
          onError={setError}
          path={`/api/v1/transcription/sessions/${sessionId}/topics/export`}
        />
      ) : null}
      {inline && bundestagEnabled ? (
        <TopicSubscribeButton sessionId={sessionId} />
      ) : null}
      <HelpLink anchor="topic-list" article="user/bundestag" size="icon-sm" />
    </>
  )

  const agendaTitle = (topic: TranscriptionTopic) => (
    <a
      className="line-clamp-2 rounded-sm font-medium underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      href={`#agenda-topic-${topic.id}`}
      title={topic.title}
    >
      {topic.title}
    </a>
  )

  // Once the capture is over, the topics with a transcript are the result.
  const isRecorded = (topic: TranscriptionTopic) =>
    topic.status !== "planned" &&
    !notRecorded(topic) &&
    !notBeingRecorded(topic, topicsOnly)
  const recordedTopics = topics.filter(isRecorded)
  const firstRecordedOrder = Math.min(
    ...recordedTopics.map((topic) => topic.order)
  )
  const lastRecordedOrder = Math.max(
    ...recordedTopics.map((topic) => topic.order),
    reachedOrder
  )
  // Items the sitting never reached while recording sit before or after the recorded
  // range; everything else was called up but not recorded.
  const otherGroup = (topic: TranscriptionTopic) =>
    topic.status === "planned" && recordedTopics.length > 0
      ? topic.order < firstRecordedOrder
        ? "before"
        : topic.order > lastRecordedOrder
          ? "after"
          : "unrecorded"
      : "unrecorded"
  const otherGroups = [
    { key: "before", label: t("Before the recording started") },
    { key: "unrecorded", label: t("Not recorded") },
    { key: "after", label: t("After the recording ended") },
  ]
    .map((group) => ({
      ...group,
      topics: topics.filter(
        (topic) => !isRecorded(topic) && otherGroup(topic) === group.key
      ),
    }))
    .filter((group) => group.topics.length > 0)
  const otherCount = topics.length - recordedTopics.length
  // The group heading already says why; a row only notes what differs from it.
  const endedNote = (topic: TranscriptionTopic) =>
    isRecorded(topic)
      ? null
      : topic.status === "done" && topicsOnly && !topic.starred
        ? t("Not selected")
        : null

  const renderTopicRow = (topic: TranscriptionTopic) => {
    const index = topics.indexOf(topic)
    const active = topic.status === "active"
    const skipped = passed(topic)
    const missed = notRecorded(topic)
    // Running in the plenary but not captured: shown like an upcoming row,
    // so nothing suggests that JustAI records it.
    const unrecorded = notBeingRecorded(topic, topicsOnly)
    // Items the sitting has gone past will not come any more.
    const over = !skipped && slotOver(topic, now)
    const selectable =
      canEdit && topicsOnly && topic.status === "planned" && !skipped && !over
    const canStart =
      canEdit && topic.status === "planned" && (capturing || paused) && !skipped
    // A missed item, or one never reached, may have been called up after all.
    const canSearch =
      canEdit && (missed || (ended && topic.status === "planned"))
    const canSeparate =
      canEdit &&
      topic.status === "done" &&
      !missed &&
      Boolean(topic.transcriptSessionId)
    const notifyLabel = topic.starred
      ? t("Do not notify me when this topic is finished")
      : t("Notify me when this topic is finished")
    const moved = topic.status === "planned" && topicMoved(topic)
    const start = topic.plannedStartAt
      ? time.format(new Date(topic.plannedStartAt))
      : null
    const end = topic.plannedEndAt
      ? time.format(new Date(topic.plannedEndAt))
      : null
    const status = ended
      ? endedNote(topic)
      : active
        ? t(activeStatus(topic))
        : missed
          ? t("Not recorded")
          : topic.status === "done"
            ? t("Finished")
            : skipped
              ? t("Skipped")
              : over && topicsOnly
                ? t("over")
                : null
    const selectionId = `${agendaId}-record-${topic.id}`
    // A topic copied from a sitting without its timing reads 0:00:00–0:00:00; say nothing then.
    const offsets =
      topic.startedOffsetMs !== undefined &&
      !missed &&
      !unrecorded &&
      Math.max(topic.startedOffsetMs, topic.endedOffsetMs ?? 0) >= 1000
        ? `${formatOffset(topic.startedOffsetMs)}${
            topic.endedOffsetMs !== undefined
              ? `–${formatOffset(topic.endedOffsetMs)}`
              : ""
          }`
        : null
    // Only a topic that can still finish has anything to notify about.
    const canNotify =
      !topicsOnly &&
      !canStart &&
      canEdit &&
      !ended &&
      !missed &&
      !skipped &&
      !over &&
      (topic.status === "planned" || topic.status === "active")
    const canOpen =
      topic.status !== "planned" &&
      !missed &&
      !notBeingRecorded(topic, topicsOnly)

    return (
      <ProcessingStepRow
        action={
          canNotify || canOpen || canStart || canSearch || canSeparate ? (
            <div className="-me-1 flex items-center">
              {canNotify ? (
                <Button
                  aria-label={notifyLabel}
                  aria-pressed={topic.starred}
                  disabled={busyId === topic.id}
                  onClick={() => toggleStarred(topic, !topic.starred)}
                  size="icon-sm"
                  title={notifyLabel}
                  variant="ghost"
                >
                  {topic.starred ? (
                    <TopicNotifyIcon className="size-4 text-primary" />
                  ) : (
                    <TopicQuietIcon className="size-4 text-muted-foreground" />
                  )}
                </Button>
              ) : null}
              {canOpen ? (
                <Button
                  aria-label={t("Open transcript")}
                  disabled={busyId === topic.id}
                  onClick={() => openTranscript(topic)}
                  size="icon-sm"
                  title={t("Open transcript")}
                  variant="ghost"
                >
                  <FileText />
                </Button>
              ) : null}
              {canStart || canSearch || canSeparate ? (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        aria-label={t("More actions for {value0}", {
                          value0: topic.title,
                        })}
                        disabled={busyId === topic.id}
                        size="icon-sm"
                        variant="ghost"
                      />
                    }
                  >
                    <Ellipsis />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuGroup>
                      {canStart ? (
                        <DropdownMenuItem
                          onClick={() =>
                            void run(topic.id, async () => {
                              const result = await api.post<{
                                topic: TranscriptionTopic
                              }>(
                                `/api/v1/transcription/topics/${topic.id}/start`
                              )
                              upsert(result.topic)
                            })
                          }
                          title={t(
                            "Use if the announcement was not recognised."
                          )}
                        >
                          <Play /> {t("Start now")}
                        </DropdownMenuItem>
                      ) : null}
                      {canSearch ? (
                        <DropdownMenuItem onClick={() => setSearchTopic(topic)}>
                          <Search /> {t("Search the recording…")}
                        </DropdownMenuItem>
                      ) : null}
                      {canSeparate ? (
                        <DropdownMenuItem
                          onClick={() => setSpeakersTopic(topic)}
                        >
                          <Users /> {t("Separate speakers again…")}
                        </DropdownMenuItem>
                      ) : null}
                      {canStart && !topicsOnly ? (
                        <DropdownMenuItem
                          onClick={() => toggleStarred(topic, !topic.starred)}
                        >
                          {topic.starred ? (
                            <TopicNotifyIcon />
                          ) : (
                            <TopicQuietIcon />
                          )}
                          {notifyLabel}
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          ) : null
        }
        className="scroll-mt-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        detail={[
          status,
          topic.label,
          offsets,
          start && !moved && !(ended && isRecorded(topic))
            ? `${t("planned")} ${start}${end ? `–${end}` : ""}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        id={`agenda-topic-${topic.id}`}
        index={index}
        key={topic.id}
        label={
          onJump &&
          topic.startedOffsetMs !== undefined &&
          !missed &&
          !unrecorded ? (
            <button
              className="rounded-sm text-left hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => onJump(topic.startedOffsetMs!)}
              title={t("Jump to this topic in the transcript")}
              type="button"
            >
              {topic.title}
            </button>
          ) : (
            topic.title
          )
        }
        active={unrecorded ? false : undefined}
        showSpinner={active && index === currentStep && !unrecorded}
        state={topicState(topic, index)}
        tabIndex={-1}
      >
        <div className="flex flex-col gap-1 not-empty:pt-1 empty:hidden">
          {moved ? (
            <p className="flex items-center gap-1.5 text-xs text-warning-foreground">
              <CalendarClock aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="flex flex-wrap items-center gap-x-1 tabular-nums">
                {t("Schedule changed")}
                <span className="line-through">
                  {time.format(new Date(topic.originalStartAt!))}
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="size-3 shrink-0 rtl:rotate-180"
                />
                <strong className="font-semibold">
                  {start}
                  {end ? `–${end}` : ""}
                </strong>
              </span>
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
            {selectable ? (
              <div className="me-auto flex min-h-8 items-center gap-2">
                <Checkbox
                  aria-label={t("Record “{value0}”", {
                    value0: topic.title,
                  })}
                  checked={topic.starred}
                  disabled={busyId === topic.id}
                  id={selectionId}
                  onCheckedChange={(next) =>
                    toggleStarred(topic, Boolean(next))
                  }
                />
                <label
                  className={cn(
                    "cursor-pointer text-xs",
                    topic.starred
                      ? "font-medium text-primary"
                      : "text-muted-foreground"
                  )}
                  htmlFor={selectionId}
                >
                  {t(
                    topic.starred
                      ? "Selected for recording"
                      : "Record this topic"
                  )}
                </label>
              </div>
            ) : null}
            {topic.status === "active" && !unrecorded && canEdit ? (
              <Button
                disabled={busyId === topic.id}
                onClick={() =>
                  void run(topic.id, async () => {
                    const result = await api.post<{
                      topic: TranscriptionTopic
                    }>(`/api/v1/transcription/topics/${topic.id}/finish`)
                    upsert(result.topic)
                  })
                }
                size="sm"
                variant="secondary"
              >
                <Square data-icon="inline-start" /> {t("Finish")}
              </Button>
            ) : null}
          </div>
        </div>
      </ProcessingStepRow>
    )
  }

  return (
    <section
      aria-label={t("Topics")}
      className="flex flex-col gap-2 text-left text-sm"
    >
      {inline ? (
        <SittingScheduleStrip
          actions={agendaActions}
          canEdit={canEdit}
          capturing={capturing}
          paused={paused}
          topics={topics}
          topicsOnly={topicsOnly}
        />
      ) : (
        <Inspector.Section className="py-0">
          <Inspector.SectionTitle>{t("Topics")}</Inspector.SectionTitle>
          {topics.length > 0 ? (
            <Inspector.SectionAction className="gap-0.5">
              {agendaActions}
            </Inspector.SectionAction>
          ) : null}
        </Inspector.Section>
      )}

      {topics.map((topic) =>
        topic.boundaryProposal && canEdit ? (
          <BoundaryProposalCard
            busy={busyId === topic.id}
            key={`proposal-${topic.id}`}
            nextTitle={
              topics.find((item) => item.id === topic.boundaryProposal?.topicId)
                ?.title ?? ""
            }
            onDecide={(decision) =>
              void run(topic.id, async () => {
                const result = await api.post<{
                  topics: TranscriptionTopic[]
                }>(`/api/v1/transcription/topics/${topic.id}/boundary`, {
                  decision,
                })
                onTopics(result.topics)
              })
            }
            proposal={topic.boundaryProposal}
          />
        ) : null
      )}

      <p className="sr-only" role="status" aria-atomic="true">
        {activeTopic
          ? `${t(activeStatus(activeTopic))} · ${activeTopic.title}`
          : ""}
      </p>

      {nextSelectedTopic && !inline ? (
        <div className="rounded-xl bg-muted/50" aria-live="polite">
          <div className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-start gap-2.5 px-3 py-2.5">
            <span className="grid size-7 place-items-center rounded-full bg-background text-muted-foreground">
              <CalendarClock aria-hidden="true" className="size-4" />
            </span>
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                {t("Next selected topic")}
              </p>
              {agendaTitle(nextSelectedTopic)}
              {nextSelectedTopic.plannedStartAt ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t("Planned for {value0} (Berlin time)", {
                    value0: time.format(
                      new Date(nextSelectedTopic.plannedStartAt)
                    ),
                  })}
                  {notableDelay(schedule.delayMs) &&
                  schedule.delayMs! > 0 &&
                  schedule.next?.topic.id === nextSelectedTopic.id
                    ? ` · ${t("expected around {value0}", {
                        value0: time.format(new Date(schedule.next.expectedAt)),
                      })}`
                    : null}
                </p>
              ) : null}
              {!activeTopic?.starred ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("Transcription begins when a selected topic is called.")}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {finishedNotice ? (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-emerald-900 dark:text-emerald-200"
          role="status"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Mascot mood="celebrating" size={32} />
            {t("“{value0}” is finished. The transcript is ready.", {
              value0: finishedNotice.title,
            })}
          </span>
          <span className="flex gap-2">
            <Button
              onClick={() => {
                openTranscript(finishedNotice)
                onDismissNotice()
              }}
              size="sm"
            >
              {t("Open transcript")}
            </Button>
            <Button onClick={onDismissNotice} size="sm" variant="ghost">
              {t("Dismiss")}
            </Button>
          </span>
        </div>
      ) : null}

      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {topics.length === 0 && canEdit ? (
        <form
          className="space-y-3 rounded-lg bg-muted/40 p-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!loading) void loadTopics()
          }}
        >
          <p className="text-xs text-muted-foreground">
            {t("Load the Bundestag agenda to follow individual topics live.")}
          </p>
          <div className="space-y-1.5">
            <label
              htmlFor={`${agendaId}-sitting`}
              className="block text-xs font-medium"
            >
              {t("Sitting number")}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id={`${agendaId}-sitting`}
                className="h-8 w-20"
                inputMode="numeric"
                onChange={(event) =>
                  setSittingNo(event.target.value.replace(/\D/g, ""))
                }
                placeholder="110"
                value={sittingNo}
              />
              <Button disabled={loading} size="sm" type="submit">
                {loading ? <Spinner /> : null}
                {t("Load agenda")}
              </Button>
            </div>
          </div>
        </form>
      ) : inline ? null : (
        <div className="-mx-2 flex min-w-0 flex-col">
          {/* While live, the schedule is shown wide in the main area. */}
          {!ended && (!live || activeTopic) ? (
            <div className="px-2 pb-3">
              {!live ? (
                <ProcessingTimeline
                  label={t("{value0} of {value1} finished", {
                    value0: finishedCount,
                    value1: topics.length,
                  })}
                  model={timeline}
                  showActiveLabel={false}
                />
              ) : null}
              {activeTopic ? (
                <Button
                  className="mt-1"
                  onClick={() => focusAgendaTopic(activeTopic.id)}
                  size="sm"
                  variant="ghost"
                >
                  <ArrowDownToLine data-icon="inline-start" />
                  {t("Go to current topic")}
                </Button>
              ) : null}
            </div>
          ) : null}
          <div>
            <div className="px-2 pb-1.5">
              <span className="text-xs text-muted-foreground tabular-nums">
                {ended
                  ? recordedTopics.length === 1
                    ? t("1 topic recorded")
                    : t("{value0} topics recorded", {
                        value0: recordedTopics.length,
                      })
                  : t("{value0} of {value1} finished", {
                      value0: finishedCount,
                      value1: topics.length,
                    })}
              </span>
            </div>
            <ul aria-label={t("Topics")} className="flex flex-col gap-0.5">
              {(ended ? recordedTopics : topics).map(renderTopicRow)}
            </ul>
            {ended && recordedTopics.length === 0 ? (
              <p className="px-2 py-1 text-xs text-muted-foreground">
                {t("No agenda item was recognised in this transcript.")}
              </p>
            ) : null}
            {ended && otherCount > 0 ? (
              <Collapsible
                className="mx-2 mt-2 border-t border-foreground/[0.08] pt-2"
                defaultOpen={recordedTopics.length === 0}
              >
                <CollapsibleTrigger className="group/other -mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[13px] font-medium text-muted-foreground outline-none hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="flex-1">
                    {t("Other agenda items ({value0})", {
                      value0: otherCount,
                    })}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 transition-transform group-data-[panel-open]/other:rotate-180"
                  />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  {otherGroups.map((group) => (
                    <div className="-mx-2 pt-2" key={group.key}>
                      <h4 className="px-2 pb-1 text-xs text-muted-foreground">
                        {group.label}
                      </h4>
                      <ul
                        aria-label={group.label}
                        className="flex flex-col gap-0.5"
                      >
                        {group.topics.map(renderTopicRow)}
                      </ul>
                    </div>
                  ))}
                </CollapsibleContent>
              </Collapsible>
            ) : null}
          </div>
        </div>
      )}

      {topics.length > 0 && bundestagEnabled && !inline ? (
        <ProtocolLinkCard capturing={capturing} sessionId={sessionId} />
      ) : null}
      {topics.length > 0 && bundestagEnabled && !inline ? (
        <TopicSubscriptionCard sessionId={sessionId} />
      ) : null}

      {openTopic ? (
        <TopicTranscriptDialog
          canEdit={canEdit}
          onClose={() => setOpenId(null)}
          onTopic={upsert}
          topic={openTopic}
        />
      ) : null}
      {searchTopic ? (
        <TopicCallSearchDialog
          onOpenChange={(open) => {
            if (!open) setSearchTopic(null)
          }}
          onTopics={onTopics}
          open
          sessionId={sessionId}
          topic={searchTopic}
        />
      ) : null}
      {speakersTopic ? (
        <TopicSpeakersDialog
          onOpenChange={(open) => {
            if (!open) setSpeakersTopic(null)
          }}
          onStarted={() => undefined}
          open
          topic={speakersTopic}
        />
      ) : null}
    </section>
  )
}

/**
 * Notifications about this transcript (each finished topic and the end), for the
 * current user. Opens a popover that explains them and has the switch.
 */
function SessionNotifyToggle({ sessionId }: { sessionId: string }) {
  const { t } = useTranslations()
  const router = useRouter()
  const [muted, setMuted] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let cancelled = false
    void api
      .get<{ muted: boolean }>(
        `/api/v1/transcription/sessions/${sessionId}/notifications`
      )
      .then((result) => {
        if (!cancelled) setMuted(result.muted)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [sessionId])
  if (muted === null) return null
  const label = muted
    ? t("Notifications for this transcript are off")
    : t("Notifications for this transcript are on")
  const setOn = (on: boolean) => {
    setBusy(true)
    void api
      .put<{ muted: boolean }>(
        `/api/v1/transcription/sessions/${sessionId}/notifications`,
        { muted: !on }
      )
      .then((result) => setMuted(result.muted))
      .catch(() => undefined)
      .finally(() => setBusy(false))
  }
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            aria-label={label}
            size="icon-sm"
            title={label}
            variant="ghost"
          >
            {muted ? (
              <BellOff className="text-muted-foreground" />
            ) : (
              <Bell className="text-primary" />
            )}
          </Button>
        }
      />
      <PopoverContent align="end" className="w-80 gap-3 p-4">
        <PopoverHeader>
          <PopoverTitle>{t("Notifications for this transcript")}</PopoverTitle>
          <PopoverDescription className="text-sm">
            {t(
              "JustAI tells you when a recorded topic is finished and when the whole transcript is done. Everyone it is shared with decides this for themselves."
            )}
          </PopoverDescription>
        </PopoverHeader>
        <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2.5">
          <label
            className="text-sm font-medium"
            htmlFor={`notify-${sessionId}`}
          >
            {t("Notify me")}
          </label>
          <Switch
            checked={!muted}
            disabled={busy}
            id={`notify-${sessionId}`}
            onCheckedChange={(checked) => setOn(checked)}
            pending={busy}
            size="sm"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{t("Browser and e-mail are set in your profile.")}</span>
          <Button
            onClick={() => router.push("/profile?tab=notifications")}
            size="sm"
            variant="ghost"
          >
            <Settings2 data-icon="inline-start" />
            {t("Settings")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/**
 * Live detection missed an agenda change and an AI model found it in the transcript.
 * The user can accept or reject; otherwise JustAI applies it when the time is up.
 */
function BoundaryProposalCard({
  proposal,
  nextTitle,
  busy,
  onDecide,
}: {
  proposal: TopicBoundaryProposal
  nextTitle: string
  busy: boolean
  onDecide: (decision: "accept" | "reject") => void
}) {
  const { t } = useTranslations()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])
  const minutes = proposal.deadline
    ? Math.ceil((new Date(proposal.deadline).getTime() - now) / 60_000)
    : null

  return (
    <div
      className="flex flex-col gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3"
      role="status"
    >
      <p className="flex items-center gap-2 text-xs font-medium text-primary">
        <Sparkles aria-hidden="true" className="size-4" />
        {t("Topic change detected")}
      </p>
      <p className="font-medium">
        {t("“{value0}” probably began at {value1}.", {
          value0: nextTitle,
          value1: formatOffset(proposal.offsetMs),
        })}
      </p>
      {proposal.quote ? (
        <blockquote className="border-l-2 border-primary/40 pl-2 text-xs text-muted-foreground italic">
          „{proposal.quote}“
        </blockquote>
      ) : null}
      {proposal.reason ? (
        <p className="text-xs text-muted-foreground">{proposal.reason}</p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {minutes === null
            ? t("Nothing changes until you decide.")
            : minutes > 0
              ? t("JustAI applies this in {value0} min unless you decide.", {
                  value0: minutes,
                })
              : t("JustAI applies this now.")}
        </p>
        <div className="ml-auto flex shrink-0 gap-1.5">
          <Button
            disabled={busy}
            onClick={() => onDecide("reject")}
            size="sm"
            variant="ghost"
          >
            <X data-icon="inline-start" /> {t("Reject change")}
          </Button>
          <Button disabled={busy} onClick={() => onDecide("accept")} size="sm">
            <Check data-icon="inline-start" /> {t("Accept change")}
          </Button>
        </div>
      </div>
    </div>
  )
}

function TopicTranscriptDialog({
  topic,
  onClose,
  onTopic,
  canEdit,
}: {
  topic: TranscriptionTopic
  onClose: () => void
  onTopic: (topic: TranscriptionTopic) => void
  canEdit: boolean
}) {
  const { t } = useTranslations()
  const [text, setText] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState(false)
  const [summarizing, setSummarizing] = useState(false)
  const running = topic.status === "active"

  // A running topic keeps growing, so refresh it while the dialog is open.
  useEffect(() => {
    let cancelled = false
    const fetchText = () =>
      api
        .get<{ text: string }>(
          `/api/v1/transcription/topics/${topic.id}/transcript`
        )
        .then((result) => {
          if (cancelled) return
          setText(result.text)
          setError("")
          setLoading(false)
        })
        .catch((caught) => {
          if (cancelled) return
          setError(
            caught instanceof Error
              ? caught.message
              : t("The transcript could not be loaded.")
          )
          setLoading(false)
        })
    void fetchText()
    if (!running) {
      return () => {
        cancelled = true
      }
    }
    const timer = window.setInterval(() => void fetchText(), 10_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [running, t, topic.id, topic.status])

  const summarize = async () => {
    setSummarizing(true)
    setError("")
    try {
      const result = await api.post<{ topic: TranscriptionTopic }>(
        `/api/v1/transcription/topics/${topic.id}/summary`
      )
      onTopic(result.topic)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : t("The summary could not be started.")
      )
    } finally {
      setSummarizing(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{topic.title}</DialogTitle>
          <DialogDescription>
            {running
              ? t(
                  "This topic is still running. The transcript updates while it goes on."
                )
              : t("This topic is finished.")}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          {topic.summaryStatus === "completed" && topic.summary ? (
            <div className="rounded-lg bg-muted/50 p-3 text-sm">
              <p className="mb-1 flex items-center gap-1.5 font-medium">
                <Sparkles className="size-4" /> {t("Summary")}
              </p>
              <p className="whitespace-pre-wrap">{topic.summary}</p>
            </div>
          ) : null}
          {topic.summaryStatus === "processing" ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner /> {t("The summary is being written…")}
            </p>
          ) : null}
          {topic.summaryStatus === "failed" ? (
            <p className="text-sm text-destructive" role="alert">
              {topic.summaryError || t("The summary failed.")}
            </p>
          ) : null}
          {loading ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner /> {t("Loading…")}
            </p>
          ) : (
            <pre className="max-h-[50vh] overflow-auto rounded-lg bg-muted/40 p-3 text-xs leading-5 whitespace-pre-wrap">
              {text}
            </pre>
          )}
        </DialogBody>
        <DialogFooter>
          <Button
            onClick={() => {
              void navigator.clipboard
                .writeText(text)
                .then(() => {
                  setCopied(true)
                  window.setTimeout(() => setCopied(false), 2000)
                })
                .catch(() => setError(t("Copying is not available here.")))
            }}
            variant="outline"
          >
            {copied ? (
              <Check data-icon="inline-start" />
            ) : (
              <Copy data-icon="inline-start" />
            )}
            {copied ? t("Copied") : t("Copy")}
          </Button>
          <TopicExportMenu
            fileName={topic.label || topic.title}
            onError={setError}
            path={`/api/v1/transcription/topics/${topic.id}/export`}
          />
          {canEdit ? (
            <Button
              disabled={
                summarizing || topic.summaryStatus === "processing" || loading
              }
              onClick={() => void summarize()}
            >
              <Sparkles data-icon="inline-start" />
              {topic.summaryStatus === "completed"
                ? t("Summarise again")
                : t("Summarise")}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
