"use client"

import { Spinner } from "@/components/panelui/spinner"
import { ScrollArea } from "@/components/panelui/scroll-area"
import {
  MediaPlayerBar,
  type PlayerSegment,
} from "@/components/media-player-bar"
import {
  useTranslations,
  useTranslatedConfig,
} from "@/components/locale-provider"
import Link from "next/link"
import {
  SpeakerVideoCaptions,
  type CaptionRun,
} from "@/components/speaker-video-captions"

import {
  Bookmark,
  Eye,
  EyeOff,
  PanelRight,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Clock3,
  Copy,
  Download,
  FileText,
  FileVideo,
  GitBranch,
  GitMerge,
  ImageIcon,
  ListChecks,
  MessageSquarePlus,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UserRoundPen,
  Users,
  Ellipsis,
} from "lucide-react"
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/panelui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogBody,
} from "@/components/panelui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/panelui/input"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Menu } from "@/components/panelui/menu"
import { Inspector } from "@/components/panelui/inspector"
import { Soundwave } from "@/components/panelui/soundwave"
import { Toolbar } from "@/components/panelui/toolbar"
import { Workbench, useWorkbench } from "@/components/panelui/workbench"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectTrigger,
  SelectValue,
} from "@/components/panelui/select"
import { Textarea } from "@/components/panelui/textarea"
import { Checkbox } from "@/components/panelui/checkbox"
import { seekMedia } from "@/lib/media-seek"
import { api } from "@/lib/api"
import { TranscriptionExportDialog } from "@/components/transcription-export-dialog"
import {
  SummaryTemplatePicker,
  SummaryTemplateEditor,
} from "@/components/transcription-summary-templates"
import { SummaryOmissionReview } from "@/components/transcription-summary-omissions"
import { TranscriptionSummaryReadingView } from "@/components/transcription-summary-reading-view"
import {
  defaultSummaryStandard,
  summaryTimeOffset,
  resolveSummaryTemplateDefaults,
  type SummaryStandard,
  type SummaryTemplate,
  type SummaryTemplateDraft,
  type SummaryExportDraft,
} from "@/lib/transcription-summary-standard"
import { workflowInputNames } from "@/lib/agent-workflow-logic"
import {
  TRANSCRIPTION_WORKFLOW_TRANSCRIPT_LIMIT,
  transcriptionWorkflowInput,
  transcriptionWorkflowPrefill,
  transcriptionWorkflowTranscript,
  type TranscriptionWorkflowSource,
} from "@/lib/transcription-workflow"
import {
  activeTranscriptionMessageId,
  activeTranscriptionSegmentId,
  groupTranscriptionSegments,
  joinTranscriptText,
  type TranscriptionMessage,
} from "@/lib/transcription"
import { TopicIcon } from "@/components/topic-icons"
import {
  createReadingPosition,
  type ReadingPosition,
  useReadingOffset,
} from "@/components/reading-position"
import { useVirtualRows } from "@/components/use-virtual-rows"
import {
  LineCorrectionMenu,
  type LineMenuTarget,
  SpeakerChoice,
  SpeakerRangeDialog,
  speakerTarget,
  topicAt,
} from "@/components/transcript-owner-controls"
import { cn } from "@/lib/utils"
import type { ReactNode } from "react"
import type {
  AgentRun,
  AgentWorkflow,
  TranscriptionAnnotation,
  TranscriptionInsights,
  TranscriptionRecording,
  TranscriptionSegment,
  TranscriptionSession,
  TranscriptionSpeaker,
  TranscriptionTopic,
  TranscriptionVideoPreviewSegment,
  TranscriptionVideoUpload,
} from "@/lib/types"

export type TranscriptWorkspaceSnapshot = {
  session: TranscriptionSession
  segments: TranscriptionSegment[]
  speakers: TranscriptionSpeaker[]
  annotations?: TranscriptionAnnotation[]
  insights?: TranscriptionInsights
  recordings?: TranscriptionRecording[]
  videoUpload?: TranscriptionVideoUpload | null
  /** Still images of a TV livestream were kept: speaker names can be read from them. */
  liveFrames?: boolean
}

export type TranscriptWorkspaceMediaKind = "video" | "audio" | "none"

export type TranscriptWorkspaceProps = {
  snapshot: TranscriptWorkspaceSnapshot
  onSnapshotChange: (
    updater: (
      snapshot: TranscriptWorkspaceSnapshot
    ) => TranscriptWorkspaceSnapshot
  ) => void
  videoRef: RefObject<HTMLVideoElement | null>
  currentTimeMs: number
  onCurrentTimeChange: (value: number) => void
  videoDurationMs: number
  onVideoDurationChange: (value: number) => void
  videoPlaybackError: string
  onVideoPlaybackError: (value: string) => void
  onRefreshPlayback: () => Promise<void>
  onRenameSpeaker: (speaker: TranscriptionSpeaker) => void
  onStartChat: (sessionId: string) => Promise<void>
  /** Hide the "Ask about this" button when the page offers it elsewhere. */
  hideAskAction?: boolean
  onError: (value: string) => void
  mediaKind?: TranscriptWorkspaceMediaKind
  /**
   * Post-processing progress while it runs or needs attention. It gets its own
   * side panel tab, which then opens first.
   */
  processingStatus?: ReactNode
  /** Processing is still running, so its tab opens first. Once done it stays available but is not chosen. */
  processingActive?: boolean
  /** Why the speakers look the way they do, shown above them (an agenda item's copy). */
  speakerNotice?: ReactNode
  /** Shown above the transcript, for what the transcript itself does not say. */
  transcriptNotice?: ReactNode
  /** Live sessions can separate their speakers again from the recording. */
  speakerSeparation?: {
    running: boolean
    onRunAgain: () => void
  }
  /**
   * The agenda items of a sitting, in a side panel tab of their own that opens first.
   * Inside it, useTranscriptTopicTools jumps the transcript to a moment.
   */
  topicsPanel?: ReactNode
  /** The sitting's agenda: the transcript says which item the reader is in. */
  agendaTopics?: TranscriptionTopic[]
  /**
   * The sitting's agenda, for correcting from a line where an item began or ended.
   * Only for a sitting itself, not for an item's own transcript.
   */
  lineTopics?: {
    sessionId: string
    topics: TranscriptionTopic[]
    onTopics: (topics: TranscriptionTopic[]) => void
  }
  /**
   * Shared with the viewer to read only: the transcript, speakers and summaries can be
   * read and exported, but nothing in it can be changed.
   */
  readOnly?: boolean
}

export type TranscriptTopicTools = {
  /** Shows the transcript at this moment (and moves the media there, paused). */
  jumpTo: (offsetMs: number) => void
  currentTimeMs: number
  /** The line the reader is at. Without media to play, it is the one place in the transcript. */
  readingPosition: ReadingPosition
  canSeek: boolean
}

const TranscriptTopicToolsContext = createContext<TranscriptTopicTools | null>(
  null
)

/** The transcript position and a way to move it, for the topics panel. */
export function useTranscriptTopicTools() {
  return useContext(TranscriptTopicToolsContext)
}

/**
 * Kept as a compatibility alias for the video pipeline while the workspace
 * itself is shared by every completed transcript session.
 */
export type VideoTranscriptSnapshot = TranscriptWorkspaceSnapshot

type VideoTranscriptWorkspaceProps = TranscriptWorkspaceProps

type TranscriptMode = "verbatim" | "polished" | "edited"
type WorkspaceView =
  "review" | "insights" | "speakers" | "details" | "processing" | "topics"

type AnnotationTarget = {
  segmentId: string
  startOffsetMs: number
  endOffsetMs: number
}

type SpeakerSummary = {
  speaker: TranscriptionSpeaker
  segmentCount: number
  speakingMs: number
  sampleStartMs: number | null
  sampleEndMs: number | null
  sampleText: string
}

const insightLanguageOptionsMessages = [
  { value: "auto", label: "Auto (transcript language)" },
  { value: "en", label: "English" },
  { value: "de", label: "German" },
  { value: "fr", label: "French" },
  { value: "es", label: "Spanish" },
  { value: "it", label: "Italian" },
  { value: "pt", label: "Portuguese" },
  { value: "nl", label: "Dutch" },
  { value: "pl", label: "Polish" },
  { value: "uk", label: "Ukrainian" },
  { value: "tr", label: "Turkish" },
  { value: "ar", label: "Arabic" },
  { value: "ja", label: "Japanese" },
  { value: "ko", label: "Korean" },
  { value: "zh", label: "Chinese" },
] as const

const MIN_INSPECTOR_WIDTH = 320
const MAX_INSPECTOR_WIDTH = 760

/** A drag handle on the edge between the transcript and the side panel. */
function InspectorResizeHandle({
  width,
  onWidthChange,
  label,
}: {
  width: number
  onWidthChange: (width: number | null) => void
  label: string
}) {
  const { compact, focus } = useWorkbench()
  if (compact || focus) return null
  const clamp = (value: number, container: number) =>
    Math.round(
      Math.min(
        Math.max(value, MIN_INSPECTOR_WIDTH),
        Math.min(MAX_INSPECTOR_WIDTH, container - 360)
      )
    )
  return (
    <div
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemax={MAX_INSPECTOR_WIDTH}
      aria-valuemin={MIN_INSPECTOR_WIDTH}
      aria-valuenow={width}
      className="absolute inset-y-3 z-20 flex w-3 cursor-col-resize touch-none items-center justify-center outline-none after:h-10 after:w-1 after:rounded-full after:bg-foreground/25 after:transition-[background-color,height] after:duration-150 after:content-[''] hover:after:h-16 hover:after:bg-foreground/50 focus-visible:after:h-16 focus-visible:after:bg-ring data-active:after:h-16 data-active:after:bg-primary"
      onDoubleClick={() => onWidthChange(null)}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 80 : 24
        if (event.key === "ArrowLeft") {
          event.preventDefault()
          onWidthChange(clamp(width + step, 2000))
        } else if (event.key === "ArrowRight") {
          event.preventDefault()
          onWidthChange(clamp(width - step, 2000))
        } else if (event.key === "Home") {
          event.preventDefault()
          onWidthChange(null)
        }
      }}
      onPointerDown={(event) => {
        event.preventDefault()
        const handle = event.currentTarget
        const workbench = handle.closest<HTMLElement>('[data-slot="workbench"]')
        const container = workbench?.clientWidth ?? 2000
        const startX = event.clientX
        const startWidth = width
        try {
          handle.setPointerCapture(event.pointerId)
        } catch {
          // Capture is a nicety; dragging still works while the pointer stays on the handle.
        }
        // While dragging, the width goes straight to the page: rendering the
        // transcript again on every move makes long transcripts stutter. It is
        // stored once, when the handle is let go.
        let next = startWidth
        workbench?.setAttribute("data-resizing", "")
        handle.setAttribute("data-active", "")
        const move = (moveEvent: PointerEvent) => {
          next = clamp(startWidth + (startX - moveEvent.clientX), container)
          workbench?.style.setProperty("--wb-inspector", `${next}px`)
          handle.style.right = `${12 + next - 13}px`
        }
        const end = () => {
          handle.removeEventListener("pointermove", move)
          handle.removeEventListener("pointerup", end)
          handle.removeEventListener("pointercancel", end)
          workbench?.removeAttribute("data-resizing")
          handle.removeAttribute("data-active")
          if (next !== startWidth) onWidthChange(next)
        }
        handle.addEventListener("pointermove", move)
        handle.addEventListener("pointerup", end)
        handle.addEventListener("pointercancel", end)
      }}
      role="separator"
      style={{ right: 12 + width - 13 }}
      tabIndex={0}
      title={label}
    ></div>
  )
}

/** What a transcript line can ask of the workspace. The object stays the same between renders. */
type TranscriptLineActions = {
  seek: (offsetMs: number) => void
  renameSpeaker: (speaker: TranscriptionSpeaker) => void
  annotate: (kind: "bookmark" | "comment", target: AnnotationTarget) => void
  openLineMenu: (target: LineMenuTarget) => void
  speakerFromHere: (startOffsetMs: number, speakerKey: string) => void
  register: (messageId: string, element: HTMLDivElement | null) => void
}

/**
 * One line of the transcript. Lines are memoised: a sitting holds thousands of
 * them, and rendering all again for every playback tick or loaded detail made
 * the page stall.
 */
const TranscriptLine = memo(function TranscriptLine({
  message,
  speaker,
  segmentById,
  active,
  activeSegmentId,
  canSeek,
  currentMatch,
  readOnly,
  lineMenu,
  showIssues,
  query,
  actions,
}: {
  message: TranscriptionMessage
  speaker: TranscriptionSpeaker | undefined
  segmentById: Map<string, TranscriptionSegment>
  active: boolean
  activeSegmentId: string | null
  canSeek: boolean
  /** The search match the user is at. */
  currentMatch: boolean
  readOnly: boolean
  lineMenu: boolean
  showIssues: boolean
  query: string
  actions: TranscriptLineActions
}) {
  const { t } = useTranslations()
  const messageSegments = message.segmentIds
    .map((segmentId) => segmentById.get(segmentId))
    .filter((segment): segment is TranscriptionSegment => Boolean(segment))
  const firstSegment = messageSegments[0]
  const issues = showIssues
    ? message.segmentIds
        .flatMap((id) =>
          qualityIssues(
            segmentById.get(id) ?? ({ text: "" } as TranscriptionSegment)
          )
        )
        .filter((issue, index, list) => list.indexOf(issue) === index)
    : []
  const annotationTarget = (): AnnotationTarget => ({
    segmentId: firstSegment?.id ?? message.segmentIds[0],
    startOffsetMs: message.startOffsetMs,
    endOffsetMs: message.endOffsetMs,
  })
  const name = speakerDisplayName(speaker, t)
  // A long line may not fit the view: once the list has scrolled to it, the
  // matched word itself is brought into view.
  const lineRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!currentMatch) return
    const timer = window.setTimeout(() => {
      const mark = lineRef.current?.querySelector("mark")
      const scroller = lineRef.current?.closest<HTMLElement>(
        "[data-slot=scroll-area-viewport]"
      )
      if (!mark || !scroller) return
      const view = scroller.getBoundingClientRect()
      const box = mark.getBoundingClientRect()
      if (box.top >= view.top + 24 && box.bottom <= view.bottom - 24) return
      scroller.scrollBy({
        top: box.top - view.top - view.height / 2,
        behavior: "smooth",
      })
    }, 520)
    return () => window.clearTimeout(timer)
  }, [currentMatch, query])
  return (
    <div
      className={cn(
        "group flex w-full flex-col gap-1.5 rounded-xl px-3 py-2.5 text-left transition-colors",
        active ? "bg-primary/10 ring-1 ring-primary/30" : "hover:bg-muted/50",
        currentMatch && "ring-2 ring-primary/60"
      )}
      ref={(element) => {
        lineRef.current = element
        actions.register(message.id, element)
      }}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            aria-current={active ? "true" : undefined}
            aria-label={t("Jump to {value0}", {
              value0: formatVideoTimestamp(message.startOffsetMs),
            })}
            disabled={!canSeek}
            className={cn(
              "flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-left font-mono text-[11px] tabular-nums transition-colors hover:bg-muted",
              active ? "text-primary" : "text-muted-foreground"
            )}
            onClick={() => actions.seek(message.startOffsetMs)}
            type="button"
          >
            {active ? (
              <Play aria-hidden="true" className="mt-0.5 size-3 fill-current" />
            ) : null}
            {formatVideoTimestamp(message.startOffsetMs)}
          </button>

          {speaker ? (
            <Button
              aria-label={t("Rename {value0}", { value0: name })}
              className="group/speaker-name h-auto max-w-full justify-start p-0 hover:bg-transparent"
              disabled={readOnly}
              onClick={() => actions.renameSpeaker(speaker)}
              size="sm"
              title={t("Rename speaker")}
              variant="ghost"
            >
              <Badge className="max-w-full truncate" variant="outline">
                {name}
              </Badge>
              <Pencil
                aria-hidden="true"
                className="text-muted-foreground transition-colors group-hover/speaker-name:text-foreground"
                data-icon="inline-end"
              />
            </Button>
          ) : null}
          {issues.map((issue) => (
            <Badge className="text-[10px]" key={issue} variant="destructive">
              {issue}
            </Badge>
          ))}
          <div className="ml-auto flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
            <Button
              aria-label={t("Add bookmark")}
              onClick={() => actions.annotate("bookmark", annotationTarget())}
              size="icon-sm"
              title={t("Add bookmark")}
              variant="ghost"
            >
              <Bookmark />
            </Button>
            <Button
              aria-label={t("Add comment")}
              onClick={() => actions.annotate("comment", annotationTarget())}
              size="icon-sm"
              title={t("Add comment")}
              variant="ghost"
            >
              <MessageSquarePlus />
            </Button>
            {lineMenu ? (
              <Button
                aria-label={t("Correct this line")}
                onClick={(event) =>
                  actions.openLineMenu({
                    anchor: event.currentTarget,
                    startOffsetMs: message.startOffsetMs,
                    endOffsetMs: message.endOffsetMs,
                    speakerKey: message.speakerKey,
                  })
                }
                size="icon-sm"
                title={t("Correct this line")}
                variant="ghost"
              >
                <Ellipsis />
              </Button>
            ) : !readOnly ? (
              <Button
                aria-label={t("Speaker from here…")}
                onClick={() =>
                  actions.speakerFromHere(
                    message.startOffsetMs,
                    message.speakerKey
                  )
                }
                size="icon-sm"
                title={t("Speaker from here…")}
                variant="ghost"
              >
                <UserRoundPen />
              </Button>
            ) : null}
          </div>
        </div>
        <button
          className="block min-w-0 text-left text-sm leading-6 text-foreground"
          disabled={!canSeek}
          onClick={() => actions.seek(message.startOffsetMs)}
          type="button"
        >
          {highlightActiveTranscriptSegment(
            message.text,
            messageSegments,
            activeSegmentId,
            query
          )}
        </button>
      </div>
    </div>
  )
})

type TranscriptListHandle = {
  scrollToIndex: (index: number, align: "center" | "nearest") => void
}

/**
 * The transcript's lines, of which only those in view are rendered. Its scroll
 * position and measured line heights stay in here, so scrolling or resizing
 * does not render the whole workspace again.
 */
const VirtualTranscriptList = memo(function VirtualTranscriptList({
  messages,
  scrollRef,
  handleRef,
  activeMessageId,
  currentMatchId,
  readingPosition,
  activeSegmentId,
  speakerById,
  segmentById,
  canSeek,
  readOnly,
  lineMenu,
  showIssues,
  query,
  actions,
}: {
  messages: TranscriptionMessage[]
  scrollRef: RefObject<HTMLDivElement | null>
  handleRef: RefObject<TranscriptListHandle | null>
  activeMessageId: string | null | undefined
  currentMatchId: string | undefined
  readingPosition: ReadingPosition
  activeSegmentId: string | null | undefined
  speakerById: Map<string, TranscriptionSpeaker>
  segmentById: Map<string, TranscriptionSegment>
  canSeek: boolean
  readOnly: boolean
  lineMenu: boolean
  showIssues: boolean
  query: string
  actions: TranscriptLineActions
}) {
  const listRef = useRef<HTMLDivElement>(null)
  const keyAt = useCallback((index: number) => messages[index].id, [messages])
  const { rows, total, measure, scrollToIndex, centerIndex } = useVirtualRows({
    count: messages.length,
    keyAt,
    estimate: 110,
    scrollRef,
    listRef,
  })
  useImperativeHandle(handleRef, () => ({ scrollToIndex }), [scrollToIndex])
  useEffect(() => {
    const message = centerIndex >= 0 ? messages[centerIndex] : undefined
    // On the line jumped or played to, that moment says more than the line's
    // start: an agenda item may begin in the middle of it.
    readingPosition.set(
      message && message.id !== activeMessageId
        ? message.startOffsetMs
        : undefined
    )
  }, [activeMessageId, centerIndex, messages, readingPosition])
  return (
    <div className="relative" ref={listRef} style={{ height: total }}>
      {rows.map(({ index, key, top }) => {
        const message = messages[index]
        const active = message.id === activeMessageId
        return (
          <div
            className="absolute inset-x-0 top-0 pb-1"
            data-virtual-key={key}
            key={key}
            ref={measure}
            style={{ transform: `translateY(${top}px)` }}
          >
            <TranscriptLine
              actions={actions}
              active={active}
              activeSegmentId={active ? (activeSegmentId ?? null) : null}
              canSeek={canSeek}
              currentMatch={message.id === currentMatchId}
              lineMenu={lineMenu}
              message={message}
              query={query}
              readOnly={readOnly}
              segmentById={segmentById}
              showIssues={showIssues}
              speaker={speakerById.get(message.speakerKey)}
            />
          </div>
        )
      })}
    </div>
  )
})

/**
 * The agenda item at the line being read, or at the playback while it runs. It
 * renders on its own as the reader scrolls; the transcript does not.
 */
function ReadingTopic({
  topics,
  position,
  playbackMs,
  currentMs,
  onOpen,
}: {
  topics: TranscriptionTopic[]
  position: ReadingPosition
  /** Set while the media plays: then the playback says where the reader is. */
  playbackMs: number | undefined
  /** The moment last jumped to, for the line it is in. */
  currentMs: number
  onOpen: () => void
}) {
  const { t } = useTranslations()
  const reading = useReadingOffset(position)
  const at = playbackMs ?? reading ?? currentMs
  const topic = at === undefined ? undefined : topicAt(topics, at)
  if (!topic) return null
  return (
    <button
      className="mt-1 flex max-w-full min-w-0 items-center gap-1.5 rounded-sm text-left text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      onClick={onOpen}
      title={t("Show in topics")}
      type="button"
    >
      <TopicIcon aria-hidden="true" className="size-3.5 shrink-0" />
      {topic.label ? (
        <span className="shrink-0 font-medium">{topic.label}</span>
      ) : null}
      <span className="truncate">{topic.title}</span>
    </button>
  )
}

function Empty({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 text-center",
        className
      )}
      {...props}
    />
  )
}
function EmptyHeader(props: React.ComponentProps<"div">) {
  return <div className="flex flex-col items-center gap-1" {...props} />
}
function EmptyTitle(props: React.ComponentProps<"p">) {
  return <p className="text-sm font-medium" {...props} />
}
function EmptyDescription(props: React.ComponentProps<"p">) {
  return <p className="max-w-sm text-xs text-muted-foreground" {...props} />
}

function formatVideoDuration(durationMs: number) {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return hours > 0
    ? `${hours}h ${String(minutes).padStart(2, "0")}m`
    : `${minutes}m ${String(seconds).padStart(2, "0")}s`
}

function formatVideoTimestamp(value: number) {
  const totalSeconds = Math.max(0, Math.floor(value / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
}

function speakerInitials(value: string) {
  const initials = value
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
  return initials || "S"
}

export function speakerDisplayName(
  speaker: TranscriptionSpeaker | undefined,
  translate?: ReturnType<typeof useTranslations>["t"]
) {
  const name = speaker?.displayName || speaker?.label || ""
  const generic = /^SPEAKER[_ -]?(\d+)$/i.exec(name)
  if (generic)
    return translate
      ? translate("Speaker {value0}", { value0: Number(generic[1]) })
      : `Speaker ${Number(generic[1])}`
  return name || (translate ? translate("Unknown speaker") : "Unknown speaker")
}

function qualityIssues(segment: TranscriptionSegment) {
  const issues: string[] = []
  if (typeof segment.confidence === "number" && segment.confidence < 0.65) {
    issues.push("Low confidence")
  }
  if (segment.endOffsetMs < segment.startOffsetMs) {
    issues.push("Invalid timing")
  }
  const words = segment.text
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}' ]/gu, " ")
    .split(/\s+/u)
    .filter(Boolean)
  for (let size = 2; size <= 6; size += 1) {
    if (words.length < size * 2) continue
    const left = words.slice(-size)
    const right = words.slice(-size * 2, -size)
    if (left.join(" ") === right.join(" ")) {
      issues.push("Repeated phrase")
      break
    }
  }
  return issues
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function highlightText(value: string, query: string) {
  const normalized = query.trim()
  if (!normalized) return value
  const parts = value.split(new RegExp(`(${escapeRegExp(normalized)})`, "ig"))
  return parts.map((part, index) =>
    part.toLocaleLowerCase() === normalized.toLocaleLowerCase() ? (
      <mark
        className="rounded bg-primary/20 px-0.5 text-inherit"
        key={`${part}-${index}`}
      >
        {part}
      </mark>
    ) : (
      part
    )
  )
}

function highlightActiveTranscriptSegment(
  messageText: string,
  segments: TranscriptionSegment[],
  activeSegmentId: string | null,
  query: string
) {
  const activeIndex = segments.findIndex(
    (segment) => segment.id === activeSegmentId
  )
  const activeText = segments[activeIndex]?.text.trim()
  if (!activeText) return highlightText(messageText, query)

  let prefix = ""
  for (let index = 0; index < activeIndex; index += 1) {
    prefix = joinTranscriptText(prefix, segments[index]?.text ?? "")
  }
  const start = messageText.indexOf(activeText, prefix.length)
  if (start < 0) return highlightText(messageText, query)

  const end = start + activeText.length
  return (
    <>
      {highlightText(messageText.slice(0, start), query)}
      <span
        className="rounded bg-primary/20 px-0.5 ring-1 ring-primary/25"
        data-active-segment=""
      >
        {highlightText(messageText.slice(start, end), query)}
      </span>
      {highlightText(messageText.slice(end), query)}
    </>
  )
}

function transcriptMatches(
  segment: TranscriptionSegment,
  query: string,
  speakerFilter: string,
  speakerById: Map<string, TranscriptionSpeaker>,
  onlyQuality: boolean,
  translate: ReturnType<typeof useTranslations>["t"]
) {
  if (speakerFilter !== "all" && segment.speakerId !== speakerFilter) {
    return false
  }
  if (onlyQuality && qualityIssues(segment).length === 0) return false
  const normalizedQuery = query.trim().toLocaleLowerCase()
  if (!normalizedQuery) return true
  const speaker = speakerDisplayName(
    segment.speakerId ? speakerById.get(segment.speakerId) : undefined,
    translate
  )
  const originalLabel = segment.speakerId
    ? (speakerById.get(segment.speakerId)?.label ?? "")
    : ""
  return `${speaker} ${originalLabel} ${segment.text}`
    .toLocaleLowerCase()
    .includes(normalizedQuery)
}

function livePreviewSegments(
  upload: TranscriptionVideoUpload | null | undefined,
  processing: boolean
) {
  const parallelProgress = upload?.pipeline?.find(
    (step) => step.key === "transcription"
  )?.parallel
  if (
    !processing ||
    !["preparing", "transcribing", "fusing"].includes(
      parallelProgress?.phase ?? ""
    )
  ) {
    return [] as TranscriptionVideoPreviewSegment[]
  }
  return [...(parallelProgress?.previewSegments ?? [])]
    .filter((segment) => segment.text.trim())
    .sort((left, right) => left.startOffsetMs - right.startOffsetMs)
}

export function TranscriptWorkspace({
  snapshot,
  onSnapshotChange,
  videoRef,
  currentTimeMs,
  onCurrentTimeChange,
  videoDurationMs,
  onVideoDurationChange,
  videoPlaybackError,
  onVideoPlaybackError,
  onRefreshPlayback,
  onRenameSpeaker,
  onStartChat,
  hideAskAction = false,
  processingStatus,
  processingActive = false,
  speakerNotice,
  transcriptNotice,
  speakerSeparation,
  readOnly = false,
  topicsPanel,
  agendaTopics,
  lineTopics,
  onError,
  mediaKind = "video",
}: VideoTranscriptWorkspaceProps) {
  const insightLanguageOptions = useTranslatedConfig(
    insightLanguageOptionsMessages
  )

  const { t, locale } = useTranslations()
  const speakerName = (speaker: TranscriptionSpeaker | undefined) =>
    speakerDisplayName(speaker, t)

  const [transcriptMode, setTranscriptMode] = useState<TranscriptMode>(() =>
    snapshot.segments.some((segment) => segment.editedText != null)
      ? "edited"
      : snapshot.segments.some((segment) => segment.polishedText?.trim())
        ? "polished"
        : "verbatim"
  )
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>(
    processingStatus && processingActive
      ? "processing"
      : topicsPanel
        ? "topics"
        : "insights"
  )
  // When processing finishes its tab goes away; the speakers show what it found.
  if (workspaceView === "processing" && !processingStatus) {
    setWorkspaceView("speakers")
  }
  if (workspaceView === "topics" && !topicsPanel) {
    setWorkspaceView("insights")
  }
  // Topics load after the transcript; they open first unless a tab was picked.
  const [viewPicked, setViewPicked] = useState(false)
  if (topicsPanel && !viewPicked && workspaceView === "insights") {
    setWorkspaceView("topics")
  }
  const [captionRun, setCaptionRun] = useState<CaptionRun | null>(null)
  const [selectedCaptionImage, setSelectedCaptionImage] = useState<{
    runId: string
    index: number
  } | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState("")
  const [editorOpen, setEditorOpen] = useState(false)
  const [transcriptQuery, setTranscriptQuery] = useState("")
  const [speakerFilter, setSpeakerFilter] = useState("all")
  const [qualityOnly, setQualityOnly] = useState(false)
  const [matchIndex, setMatchIndex] = useState(0)
  const [readingPosition] = useState(createReadingPosition)
  const [savingSegmentId, setSavingSegmentId] = useState<string | null>(null)
  const [paragraphDrafts, setParagraphDrafts] = useState<
    Record<string, string>
  >({})
  const [selectedSegmentIds, setSelectedSegmentIds] = useState<string[]>([])
  const [assignmentSpeakerId, setAssignmentSpeakerId] = useState("")
  const [assignmentNewName, setAssignmentNewName] = useState("")
  // "Speaker from here": the line it starts at.
  const [speakerRangeFrom, setSpeakerRangeFrom] = useState<{
    startOffsetMs: number
    speakerKey: string
  } | null>(null)
  const openLineMenuRef = useRef<((target: LineMenuTarget) => void) | null>(
    null
  )
  const reloadSnapshot = async () => {
    const next = await api.get<TranscriptWorkspaceSnapshot>(
      `/api/v1/transcription/sessions/${snapshot.session.id}`
    )
    onSnapshotChange((current) => ({ ...current, ...next }))
  }
  const [annotationTarget, setAnnotationTarget] =
    useState<AnnotationTarget | null>(null)
  const [annotationKind, setAnnotationKind] = useState<"bookmark" | "comment">(
    "comment"
  )
  const [annotationNote, setAnnotationNote] = useState("")
  const [annotationSaving, setAnnotationSaving] = useState(false)
  const [mergeOpen, setMergeOpen] = useState(false)
  const [mergeSourceId, setMergeSourceId] = useState("")
  const [mergeTargetId, setMergeTargetId] = useState("")
  const [mergeSaving, setMergeSaving] = useState(false)
  const [identifyOpen, setIdentifyOpen] = useState(false)
  const [identifyParticipants, setIdentifyParticipants] = useState("")
  const [identifyRunning, setIdentifyRunning] = useState(false)
  const [mediaPlaying, setMediaPlaying] = useState(false)
  const [captionActionSlot, setCaptionActionSlot] =
    useState<HTMLElement | null>(null)
  const [captionPlayerActionSlot, setCaptionPlayerActionSlot] =
    useState<HTMLElement | null>(null)
  // The video is hidden by default on the Summary page, where people read, and
  // shown elsewhere. Each choice is remembered separately in this browser.
  const readVideoHidden = (key: string, fallback: boolean) => {
    try {
      const stored = window.localStorage.getItem(key)
      return stored === null ? fallback : stored === "1"
    } catch {
      return fallback
    }
  }
  const [videoHiddenOnSummary, setVideoHiddenOnSummary] = useState(() =>
    readVideoHidden("transcript-video-hidden-summary", true)
  )
  const [videoHiddenElsewhere, setVideoHiddenElsewhere] = useState(() =>
    readVideoHidden("transcript-video-hidden", false)
  )
  const videoHidden =
    workspaceView === "insights" ? videoHiddenOnSummary : videoHiddenElsewhere
  const setVideoHidden = (hidden: boolean) => {
    const onSummary = workspaceView === "insights"
    if (onSummary) setVideoHiddenOnSummary(hidden)
    else setVideoHiddenElsewhere(hidden)
    try {
      window.localStorage.setItem(
        onSummary
          ? "transcript-video-hidden-summary"
          : "transcript-video-hidden",
        hidden ? "1" : "0"
      )
    } catch {
      // The choice just isn't remembered.
    }
  }
  const [audioSource, setAudioSource] = useState<{
    recordingId: string
    url: string
    error: string
  } | null>(null)
  const [audioDurationMs, setAudioDurationMs] = useState(0)
  const [selectedRecordingId, setSelectedRecordingId] = useState(
    () => snapshot.recordings?.[0]?.id ?? ""
  )
  const [polishGenerating, setPolishGenerating] = useState(false)
  const [insightsGenerating, setInsightsGenerating] = useState(false)
  const insightsPollingRef = useRef(false)
  const [chatStarting, setChatStarting] = useState(false)
  const [insightLanguage, setInsightLanguage] = useState(
    () => snapshot.insights?.language ?? "auto"
  )
  const [exportFormat, setExportFormat] = useState("pdf")
  const [includeInsightsInExport, setIncludeInsightsInExport] = useState(true)
  const [insightsOnlyExport, setInsightsOnlyExport] = useState(false)
  const [summaryExportOptions, setSummaryExportOptions] = useState({
    summary: true,
    chapters: true,
    topics: true,
    actionItems: true,
    boldSpeakers: false,
  })
  const [summaryInstructions, setSummaryInstructions] = useState(
    snapshot.insights?.customization?.instructions ?? ""
  )
  const [standardName, setStandardName] = useState("")
  const [savedStandard, setSavedStandard] = useState<SummaryStandard | null>(
    null
  )
  const [standardLoading, setStandardLoading] = useState(true)
  const [standardSaving, setStandardSaving] = useState(false)
  const [standardMessage, setStandardMessage] = useState("")
  const [standardError, setStandardError] = useState("")
  const [summarySetupOpen, setSummarySetupOpen] = useState(false)
  const [summaryTemplates, setSummaryTemplates] = useState<SummaryTemplate[]>(
    []
  )
  const [summaryTemplateId, setSummaryTemplateId] = useState(
    snapshot.insights?.customization?.templateId ?? ""
  )
  const [summaryExclusionRules, setSummaryExclusionRules] = useState(
    snapshot.insights?.customization?.exclusionRules ?? ""
  )
  const [restoredSummaryIds, setRestoredSummaryIds] = useState<string[]>(
    snapshot.insights?.customization?.restoredSegmentIds ?? []
  )
  const [templateDraft, setTemplateDraft] =
    useState<SummaryTemplateDraft | null>(null)
  const [templateSaving, setTemplateSaving] = useState(false)
  const [templateError, setTemplateError] = useState("")
  const [templateSuggestion, setTemplateSuggestion] = useState(false)
  const [ruleProposing, setRuleProposing] = useState(false)

  const [sourceSearch, setSourceSearch] = useState("")
  const [sourceFrom, setSourceFrom] = useState("")
  const [sourceTo, setSourceTo] = useState("")
  const [sourceSpeaker, setSourceSpeaker] = useState("all")
  const sourceFromMs = summaryTimeOffset(sourceFrom)
  const sourceToMs = summaryTimeOffset(sourceTo)
  const sourceTimeRangeValid =
    sourceFromMs !== null &&
    sourceToMs !== null &&
    (sourceFromMs === undefined ||
      sourceToMs === undefined ||
      sourceFromMs <= sourceToMs)
  const { matchingSourceSegments, sourcePassages } = useMemo(() => {
    const matching = snapshot.segments.filter(
      (segment) =>
        (segment.editedText ?? segment.polishedText ?? segment.text)
          .toLocaleLowerCase()
          .includes(sourceSearch.toLocaleLowerCase()) &&
        (sourceSpeaker === "all" || segment.speakerId === sourceSpeaker) &&
        sourceTimeRangeValid &&
        (sourceFromMs === undefined ||
          (segment.endOffsetMs || segment.startOffsetMs) >=
            (sourceFromMs ?? 0)) &&
        (sourceToMs === undefined || segment.startOffsetMs <= (sourceToMs ?? 0))
    )
    return {
      matchingSourceSegments: matching,
      sourcePassages: groupTranscriptionSegments(
        matching.map((segment) => ({
          ...segment,
          text: segment.editedText ?? segment.polishedText ?? segment.text,
        })),
        4000,
        1200,
        90000
      ),
    }
  }, [
    snapshot.segments,
    sourceSearch,
    sourceSpeaker,
    sourceTimeRangeValid,
    sourceFromMs,
    sourceToMs,
  ])

  const [sourceSelection, setSourceSelection] = useState<{
    sessionId: string
    ids: string[]
  }>({
    sessionId: snapshot.session.id,
    ids: snapshot.insights?.customization?.excludedSegmentIds ?? [],
  })
  const sourceSegmentIds = new Set(
    snapshot.segments.map((segment) => segment.id)
  )
  const excludedSourceIds =
    sourceSelection.sessionId === snapshot.session.id
      ? sourceSelection.ids.filter((id) => sourceSegmentIds.has(id))
      : (snapshot.insights?.customization?.excludedSegmentIds ?? []).filter(
          (id) => sourceSegmentIds.has(id)
        )
  const setExcludedSourceIds = (ids: string[]) => {
    setSourceSelection({ sessionId: snapshot.session.id, ids })
    setRestoredSummaryIds((current) =>
      current.filter((id) => !ids.includes(id))
    )
  }
  const [exportDraft, setExportDraft] = useState<SummaryExportDraft | null>(
    null
  )
  const applySummaryExportPreferences = useCallback(
    (standard: SummaryStandard) => {
      setExportFormat(standard.format)
      setSummaryExportOptions({
        summary: standard.summary,
        chapters: standard.chapters,
        topics: standard.topics,
        actionItems: standard.actionItems,
        boldSpeakers: standard.boldSpeakers,
      })
    },
    []
  )
  const applySummaryStandard = useCallback(
    (standard: SummaryStandard) => {
      setStandardName(standard.name)
      setSummaryInstructions(standard.instructions)
      applySummaryExportPreferences(standard)
    },
    [applySummaryExportPreferences]
  )
  const initialSummaryCustomization = useRef(
    snapshot.insights && snapshot.insights.status !== "idle"
      ? snapshot.insights.customization
      : undefined
  )
  useEffect(() => {
    let active = true
    Promise.all([
      api.get<{ standard: SummaryStandard | null }>(
        "/api/v1/profile/transcription-summary-standard"
      ),
      api.get<{ templates: SummaryTemplate[]; selectedTemplateId: string }>(
        "/api/v1/transcription/summary-templates"
      ),
    ])
      .then(([{ standard }, catalog]) => {
        if (!active) return
        setSavedStandard(standard)
        setSummaryTemplates(catalog.templates)
        const defaults = resolveSummaryTemplateDefaults(
          catalog.templates,
          catalog.selectedTemplateId,
          standard,
          initialSummaryCustomization.current
        )
        setSummaryTemplateId(defaults.template?.id ?? "")
        applySummaryStandard({
          ...defaults.exportPreferences,
          name: defaults.template?.name ?? standard?.name ?? "",
          instructions: defaults.instructions,
        })
        setSummaryExclusionRules(defaults.exclusionRules)
      })
      .catch((error: unknown) => {
        if (active)
          setStandardError(
            error instanceof Error
              ? error.message
              : "Could not load summary standard."
          )
      })
      .finally(() => {
        if (active) setStandardLoading(false)
      })
    return () => {
      active = false
    }
  }, [applySummaryStandard])
  const saveSummaryStandard = async (
    instructions = summaryInstructions,
    writingStyleOnly = false
  ) => {
    setStandardSaving(true)
    setStandardMessage("")
    setStandardError("")
    try {
      const { standard } = await api.put<{ standard: SummaryStandard }>(
        "/api/v1/profile/transcription-summary-standard",
        writingStyleOnly
          ? { ...(savedStandard ?? defaultSummaryStandard), instructions }
          : {
              ...summaryExportOptions,
              name: standardName,
              instructions,
              format: exportFormat,
            }
      )
      setSavedStandard(standard)
      setStandardMessage(
        "Your standard will apply to future summaries and exports across devices."
      )
      return true
    } catch (error) {
      setStandardError(
        error instanceof Error
          ? error.message
          : "Could not save summary standard."
      )
      return false
    } finally {
      setStandardSaving(false)
    }
  }
  const chooseSummaryTemplate = (id: string) => {
    setSummaryTemplateId(id)
    setTemplateError("")
    const template = summaryTemplates.find((item) => item.id === id)
    if (template) {
      applySummaryStandard(template)
      setSummaryExclusionRules(template.exclusionRules)
    } else {
      setSummaryExclusionRules("")
      setSummaryInstructions(savedStandard?.instructions ?? "")
    }
    void api
      .put("/api/v1/transcription/summary-template-choice", { templateId: id })
      .catch((error: unknown) =>
        setTemplateError(
          error instanceof Error
            ? error.message
            : "Could not remember the selected template."
        )
      )
  }
  const saveTeamSummaryTemplate = async () => {
    if (!templateDraft || templateSaving) return
    setTemplateSaving(true)
    setTemplateError("")
    try {
      const result = templateDraft.id
        ? await api.put<{ template: SummaryTemplate }>(
            `/api/v1/transcription/summary-templates/${templateDraft.id}`,
            templateDraft
          )
        : await api.post<{ template: SummaryTemplate }>(
            "/api/v1/transcription/summary-templates",
            templateDraft
          )
      setSummaryTemplates((current) =>
        [
          ...current.filter((item) => item.id !== result.template.id),
          result.template,
        ].sort((a, b) => a.name.localeCompare(b.name))
      )
      setSummaryTemplateId(result.template.id)
      applySummaryStandard(result.template)
      setSummaryExclusionRules(result.template.exclusionRules)
      try {
        await api.put("/api/v1/transcription/summary-template-choice", {
          templateId: result.template.id,
        })
      } catch (error) {
        // The shared save already succeeded. A failed personal choice must not create another template on retry.
        onError(
          error instanceof Error
            ? error.message
            : t("Could not remember the selected template.")
        )
      }
      setTemplateDraft(null)
      setTemplateSuggestion(false)
    } catch (error) {
      setTemplateError(
        error instanceof Error
          ? error.message
          : "Could not save the team template."
      )
    } finally {
      setTemplateSaving(false)
    }
  }
  const deleteTeamSummaryTemplate = async () => {
    if (!templateDraft?.id || templateSaving) return
    setTemplateSaving(true)
    setTemplateError("")
    try {
      await api.delete(
        `/api/v1/transcription/summary-templates/${templateDraft.id}`
      )
      setSummaryTemplates((current) =>
        current.filter((item) => item.id !== templateDraft.id)
      )
      if (summaryTemplateId === templateDraft.id) {
        setSummaryTemplateId("")
        setSummaryExclusionRules("")
      }
      setTemplateDraft(null)
    } catch (error) {
      setTemplateError(
        error instanceof Error
          ? error.message
          : "Could not delete the team template."
      )
    } finally {
      setTemplateSaving(false)
    }
  }
  const proposeSummaryRule = async (text: string) => {
    if (ruleProposing) return
    setRuleProposing(true)
    setTemplateError("")
    try {
      const { rule } = await api.post<{ rule: string }>(
        `/api/v1/transcription/sessions/${snapshot.session.id}/summary-rule-proposal`,
        { text, language: locale },
        { timeoutMs: 150000 }
      )
      const original = summaryTemplates.find(
        (item) =>
          item.id ===
          (snapshot.insights?.customization?.templateId ?? summaryTemplateId)
      )
      const base = original ?? {
        ...defaultSummaryStandard,
        ...summaryExportOptions,
        format: exportFormat,
        name: t("My team's summary"),
        instructions: summaryInstructions,
        exclusionRules: summaryExclusionRules,
      }
      setTemplateDraft({
        ...base,
        id: original?.canEdit ? original.id : undefined,
        revision: original?.canEdit ? original.updatedAt : undefined,
        name:
          original && !original.canEdit
            ? t("{value0} (copy)", { value0: original.name })
            : base.name,
        exclusionRules: [base.exclusionRules, rule]
          .filter(Boolean)
          .join("\n\n"),
      })
      setTemplateSuggestion(true)
    } catch (error) {
      onError(
        error instanceof Error ? error.message : t("Could not suggest a rule.")
      )
    } finally {
      setRuleProposing(false)
    }
  }
  // Built only while the summary dialog is open: it lists every passage of the
  // transcript, which is costly to prepare on each render of a long sitting.
  const summaryStandardControls = () => (
    <FieldGroup>
      <Field>
        <FieldLabel>{t("Language")}</FieldLabel>
        <Select
          disabled={
            insightsGenerating || snapshot.insights?.status === "processing"
          }
          items={insightLanguageOptions}
          value={insightLanguage}
          onValueChange={(value) => setInsightLanguage(value ?? "auto")}
        >
          <SelectTrigger aria-label={t("AI insight output language")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {insightLanguageOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel htmlFor="summary-exclusion-rules">
          {t("What should be left out?")}
        </FieldLabel>
        <Textarea
          id="summary-exclusion-rules"
          maxLength={6000}
          value={summaryExclusionRules}
          onChange={(event) => setSummaryExclusionRules(event.target.value)}
          placeholder={t(
            "For example: Leave out purely organizational openings and closings. Keep substantive statements, including from the chair."
          )}
        />
      </Field>
      {templateError ? (
        <p role="alert" className="text-sm text-destructive">
          {t(templateError)}
        </p>
      ) : null}

      <Field>
        <FieldLabel htmlFor="summary-writing-style">
          {t("How should your summary read?")}
        </FieldLabel>
        <Textarea
          id="summary-writing-style"
          maxLength={4000}
          value={summaryInstructions}
          onChange={(event) => setSummaryInstructions(event.target.value)}
          placeholder={t(
            "For example: keep it brief, focus on decisions, and leave out small talk."
          )}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={standardLoading || standardSaving}
          onClick={() => void saveSummaryStandard(summaryInstructions, true)}
        >
          {t(standardSaving ? "Saving…" : "Remember writing style")}
        </Button>
        {savedStandard ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSummaryInstructions(savedStandard.instructions)}
          >
            {t("Use saved style")}
          </Button>
        ) : null}
      </div>
      {standardMessage ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("Saved for your next summaries.")}
        </p>
      ) : null}
      {standardError ? (
        <p role="alert" className="text-sm text-destructive">
          {t(standardError)}
        </p>
      ) : null}
    </FieldGroup>
  )
  const summaryExportQuery = () =>
    new URLSearchParams(
      Object.fromEntries(
        Object.entries(summaryExportOptions).map(([key, value]) => [
          key,
          String(value),
        ])
      )
    )
  const [actionItemsCopied, setActionItemsCopied] = useState(false)
  const [workflowDialogOpen, setWorkflowDialogOpen] = useState(false)
  const [workflowChoices, setWorkflowChoices] = useState<AgentWorkflow[]>([])
  const [workflowLoading, setWorkflowLoading] = useState(false)
  const [workflowId, setWorkflowId] = useState("")
  const [workflowFields, setWorkflowFields] = useState<Record<string, string>>(
    {}
  )
  const [workflowRunning, setWorkflowRunning] = useState(false)
  const [workflowRunId, setWorkflowRunId] = useState("")
  const [workflowError, setWorkflowError] = useState("")
  const [workflowTranscriptTruncated, setWorkflowTranscriptTruncated] =
    useState(false)
  const [speakerSample, setSpeakerSample] = useState<{
    speakerId: string
    endOffsetMs: number
  } | null>(null)
  const messageRefs = useRef(new Map<string, HTMLDivElement>())
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const recordings = useMemo(
    () => snapshot.recordings ?? [],
    [snapshot.recordings]
  )
  const effectiveRecordingId = recordings.some(
    (recording) => recording.id === selectedRecordingId
  )
    ? selectedRecordingId
    : (recordings[0]?.id ?? "")
  const selectedRecording = recordings.find(
    (recording) => recording.id === effectiveRecordingId
  )
  const audioSourceURL =
    mediaKind === "audio" &&
    audioSource?.recordingId === effectiveRecordingId &&
    !audioSource.error
      ? audioSource.url
      : ""
  const audioPlaybackError =
    mediaKind === "audio" && audioSource?.recordingId === effectiveRecordingId
      ? audioSource.error
      : ""
  const canSeek =
    mediaKind === "video"
      ? Boolean(snapshot.videoUpload?.playbackUrl)
      : mediaKind === "audio"
        ? Boolean(audioSourceURL)
        : false

  useEffect(() => {
    if (mediaKind !== "audio" || !effectiveRecordingId) {
      return
    }
    let cancelled = false
    let objectURL = ""
    const recordingId = effectiveRecordingId
    void api
      .getBlob(`/api/v1/transcription/recordings/${recordingId}`)
      .then((blob) => {
        if (cancelled) return
        objectURL = URL.createObjectURL(blob)
        setAudioSource({
          recordingId,
          url: objectURL,
          error: "",
        })
      })
      .catch((caught) => {
        if (cancelled) return
        setAudioSource({
          recordingId,
          url: "",
          error:
            caught instanceof Error
              ? caught.message
              : "Audio could not be loaded.",
        })
      })
    return () => {
      cancelled = true
      if (objectURL) URL.revokeObjectURL(objectURL)
    }
  }, [effectiveRecordingId, mediaKind])

  const updateSnapshot = useCallback(
    (
      updater: (current: VideoTranscriptSnapshot) => VideoTranscriptSnapshot
    ) => {
      onSnapshotChange(updater)
    },
    [onSnapshotChange]
  )

  const speakerById = useMemo(
    () => new Map(snapshot.speakers.map((speaker) => [speaker.id, speaker])),
    [snapshot.speakers]
  )
  const displaySegments = useMemo(
    () =>
      snapshot.segments.map((segment) => {
        const verbatim = segment.text.trim() || segment.rawText?.trim() || ""
        const polished = segment.polishedText?.trim() || verbatim
        const edited = segment.editedText?.trim()
        return {
          ...segment,
          text:
            transcriptMode === "polished"
              ? polished
              : transcriptMode === "edited"
                ? (edited ?? polished)
                : verbatim,
        }
      }),
    [snapshot.segments, transcriptMode]
  )
  const displaySegmentById = useMemo(
    () => new Map(displaySegments.map((segment) => [segment.id, segment])),
    [displaySegments]
  )
  const transcript = useMemo(
    () => groupTranscriptionSegments(displaySegments),
    [displaySegments]
  )
  const isVideoProcessing = ["uploading", "queued", "processing"].includes(
    snapshot.videoUpload?.status ?? ""
  )
  const preview = useMemo(
    () => livePreviewSegments(snapshot.videoUpload, isVideoProcessing),
    [isVideoProcessing, snapshot.videoUpload]
  )
  const polishedAvailable = snapshot.segments.some((segment) =>
    segment.polishedText?.trim()
  )
  const editedAvailable = snapshot.segments.some(
    (segment) => segment.editedText != null
  )
  // The speaker and review filters take lines out; the search only marks its
  // matches, so they are read in their context.
  const filteredTranscript = useMemo(
    () =>
      speakerFilter === "all" && !qualityOnly
        ? transcript
        : transcript.filter((message) =>
            message.segmentIds.some((segmentId) => {
              const segment = displaySegmentById.get(segmentId)
              return (
                segment &&
                transcriptMatches(
                  segment,
                  "",
                  speakerFilter,
                  speakerById,
                  qualityOnly,
                  t
                )
              )
            })
          ),
    [displaySegmentById, qualityOnly, speakerById, speakerFilter, transcript, t]
  )
  const searchMatches = useMemo(() => {
    if (!transcriptQuery.trim()) return []
    const found: number[] = []
    filteredTranscript.forEach((message, index) => {
      if (
        message.segmentIds.some((segmentId) => {
          const segment = displaySegmentById.get(segmentId)
          return (
            segment &&
            transcriptMatches(
              segment,
              transcriptQuery,
              "all",
              speakerById,
              false,
              t
            )
          )
        })
      )
        found.push(index)
    })
    return found
  }, [displaySegmentById, filteredTranscript, speakerById, transcriptQuery, t])
  const filteredSegments = useMemo(
    () =>
      displaySegments.filter((segment) =>
        transcriptMatches(
          segment,
          transcriptQuery,
          speakerFilter,
          speakerById,
          qualityOnly,
          t
        )
      ),
    [
      displaySegments,
      qualityOnly,
      speakerById,
      speakerFilter,
      transcriptQuery,
      t,
    ]
  )
  const editParagraphs = useMemo(
    () =>
      groupTranscriptionSegments(
        snapshot.segments.map((segment) => ({
          ...segment,
          text:
            segment.editedText?.trim() ??
            segment.polishedText?.trim() ??
            segment.text.trim(),
        })),
        4000,
        850,
        45_000
      ).filter((message) =>
        message.segmentIds.some((id) =>
          filteredSegments.some((segment) => segment.id === id)
        )
      ),
    [snapshot.segments, filteredSegments]
  )
  const activeMessageId = useMemo(
    () => activeTranscriptionMessageId(transcript, currentTimeMs),
    [currentTimeMs, transcript]
  )
  const activeSegmentId = useMemo(
    () => activeTranscriptionSegmentId(displaySegments, currentTimeMs),
    [currentTimeMs, displaySegments]
  )
  const playerSegments = useMemo<PlayerSegment[]>(
    () =>
      displaySegments
        .filter(
          (segment) =>
            segment.text && segment.endOffsetMs > segment.startOffsetMs
        )
        .map((segment) => {
          const speaker = segment.speakerId
            ? speakerById.get(segment.speakerId)
            : undefined
          return {
            id: segment.id,
            startOffsetMs: segment.startOffsetMs,
            endOffsetMs: segment.endOffsetMs,
            color: speaker?.color,
            speaker: speaker ? speakerDisplayName(speaker, t) : undefined,
            text: segment.text,
          }
        }),
    [displaySegments, speakerById, t]
  )
  const displayDurationMs =
    mediaKind === "audio"
      ? audioDurationMs
      : mediaKind === "video"
        ? videoDurationMs || snapshot.videoUpload?.durationMs || 0
        : 0
  const hasActiveFilter = Boolean(
    transcriptQuery.trim() || speakerFilter !== "all" || qualityOnly
  )
  const activeMatchIndex = Math.min(
    matchIndex,
    Math.max(0, searchMatches.length - 1)
  )
  const currentMatchId =
    searchMatches.length > 0
      ? filteredTranscript[searchMatches[activeMatchIndex]]?.id
      : undefined
  const stepMatch = (step: 1 | -1) =>
    setMatchIndex((current) =>
      searchMatches.length === 0
        ? 0
        : (Math.min(current, searchMatches.length - 1) +
            step +
            searchMatches.length) %
          searchMatches.length
    )
  const annotations = snapshot.annotations ?? []
  const insights = snapshot.insights ?? {
    sessionId: snapshot.session.id,
    status: "idle" as const,
    language: "auto",
    chapters: [],
    topics: [],
    actionItems: [],
    updatedAt: "",
  }
  const summaryLanguage =
    insights.language === "auto" ? snapshot.session.language : insights.language
  const selectedWorkflow = workflowChoices.find(
    (item) => item.id === workflowId
  )
  const workflowInputFields = selectedWorkflow
    ? workflowInputNames(selectedWorkflow.definition)
    : []
  const validInsightChapters = useMemo(() => {
    const chapters = insights.chapters ?? []
    return chapters.filter(
      (chapter) =>
        Number.isFinite(chapter.startOffsetMs) &&
        chapter.startOffsetMs >= 0 &&
        (displayDurationMs <= 0 || chapter.startOffsetMs <= displayDurationMs)
    )
  }, [displayDurationMs, insights.chapters])
  const hiddenInsightChapterCount = Math.max(
    0,
    (insights.chapters?.length ?? 0) - validInsightChapters.length
  )
  const exportSupportsInsights = ["pdf", "docx", "md", "txt"].includes(
    exportFormat
  )
  const insightsReady = insights.status === "completed"
  const insightsProcessing =
    insightsGenerating || insights.status === "processing"
  const polishProcessing =
    polishGenerating || snapshot.session.polishStatus === "processing"
  const canPolishTranscript =
    !readOnly &&
    snapshot.session.kind === "live" &&
    Boolean(snapshot.session.grammarEndpointId) &&
    snapshot.segments.length > 0
  const speakerSummaries = useMemo<SpeakerSummary[]>(() => {
    const segmentsBySpeaker = new Map<string, TranscriptionSegment[]>()
    for (const segment of displaySegments) {
      if (!segment.speakerId) continue
      const items = segmentsBySpeaker.get(segment.speakerId) ?? []
      items.push(segment)
      segmentsBySpeaker.set(segment.speakerId, items)
    }
    return snapshot.speakers.map((speaker) => {
      const segments = segmentsBySpeaker.get(speaker.id) ?? []
      const first = segments[0]
      const start = first ? Math.max(0, first.startOffsetMs) : null
      const end = first
        ? Math.max(start ?? 0, first.endOffsetMs || (start ?? 0) + 2500)
        : null
      const sampleEnd =
        start === null || end === null
          ? null
          : Math.min(
              displayDurationMs > start ? displayDurationMs : start + 8000,
              Math.max(start + 1500, Math.min(start + 8000, end + 4000))
            )
      return {
        speaker,
        segmentCount: segments.length,
        speakingMs: segments.reduce((total, item) => {
          const duration = item.endOffsetMs - item.startOffsetMs
          return total + (duration > 0 ? duration : 0)
        }, 0),
        sampleStartMs: start,
        sampleEndMs: sampleEnd,
        sampleText: first?.text.trim() ?? "",
      }
    })
  }, [displayDurationMs, displaySegments, snapshot.speakers])

  // Only the lines in view are rendered; a long sitting has thousands.
  const transcriptScrollRef = useRef<HTMLDivElement>(null)
  const transcriptListHandle = useRef<TranscriptListHandle>(null)
  const scrollToTranscriptLine = useCallback(
    (index: number, align: "center" | "nearest") =>
      transcriptListHandle.current?.scrollToIndex(index, align),
    []
  )
  const transcriptIndexById = useMemo(
    () =>
      new Map(filteredTranscript.map((message, index) => [message.id, index])),
    [filteredTranscript]
  )

  useEffect(() => {
    if (searchMatches.length === 0) return
    scrollToTranscriptLine(
      searchMatches[Math.min(matchIndex, searchMatches.length - 1)],
      "center"
    )
  }, [searchMatches, matchIndex, scrollToTranscriptLine])

  useEffect(() => {
    if (!mediaPlaying || editorOpen || hasActiveFilter || !activeMessageId) {
      return
    }
    const index = transcriptIndexById.get(activeMessageId)
    if (index === undefined) return
    const frame = window.requestAnimationFrame(() =>
      scrollToTranscriptLine(index, "center")
    )
    return () => window.cancelAnimationFrame(frame)
  }, [
    activeMessageId,
    editorOpen,
    hasActiveFilter,
    mediaPlaying,
    workspaceView,
    transcriptIndexById,
    scrollToTranscriptLine,
  ])

  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get("t")
    const offset = raw ? Number(raw) : NaN
    const media = mediaKind === "audio" ? audioRef.current : videoRef.current
    if (!Number.isFinite(offset) || offset < 0 || !media) return
    // Apply a shared timestamp link once per media source; seekMedia waits
    // for metadata itself, so a later reload does not jump back to it.
    void seekMedia(media, offset, false)
    onCurrentTimeChange(offset)
  }, [
    audioSourceURL,
    mediaKind,
    onCurrentTimeChange,
    snapshot.videoUpload?.playbackUrl,
    videoRef,
  ])

  const seekTo = useCallback(
    (offsetMs: number, play = true) => {
      const media = mediaKind === "audio" ? audioRef.current : videoRef.current
      if (!media) return
      setSpeakerSample(null)
      const durationFromElementMs =
        Number.isFinite(media.duration) && media.duration > 0
          ? media.duration * 1000
          : 0
      const knownDurationMs = Math.max(displayDurationMs, durationFromElementMs)
      const safeOffsetMs = Math.max(0, offsetMs)
      const boundedOffsetMs =
        knownDurationMs > 0
          ? Math.min(safeOffsetMs, knownDurationMs)
          : safeOffsetMs
      onCurrentTimeChange(boundedOffsetMs)
      void seekMedia(media, boundedOffsetMs, play).catch(() => undefined)
    },
    [displayDurationMs, mediaKind, onCurrentTimeChange, videoRef]
  )

  // A jump shows the line said at that moment, which may sit deep inside a long
  // message of one speaker; it is scrolled to once it is highlighted.
  const pendingJump = useRef<string | null>(null)
  const [jumps, setJumps] = useState(0)
  // Lines get one unchanging actions object, so they can skip rendering; it calls
  // whatever the workspace currently does.
  const latestLineActions = useRef<TranscriptLineActions | null>(null)
  useEffect(() => {
    latestLineActions.current = {
      seek: (offsetMs) => seekTo(offsetMs),
      renameSpeaker: onRenameSpeaker,
      annotate: (kind, target) => {
        setAnnotationKind(kind)
        setAnnotationNote("")
        setAnnotationTarget(target)
      },
      openLineMenu: (target) => openLineMenuRef.current?.(target),
      speakerFromHere: (startOffsetMs, speakerKey) =>
        setSpeakerRangeFrom({ startOffsetMs, speakerKey }),
      register: () => {},
    }
  })
  const lineActions = useMemo<TranscriptLineActions>(
    () => ({
      seek: (offsetMs) => latestLineActions.current?.seek(offsetMs),
      renameSpeaker: (speaker) =>
        latestLineActions.current?.renameSpeaker(speaker),
      annotate: (kind, target) =>
        latestLineActions.current?.annotate(kind, target),
      openLineMenu: (target) => latestLineActions.current?.openLineMenu(target),
      speakerFromHere: (startOffsetMs, speakerKey) =>
        latestLineActions.current?.speakerFromHere(startOffsetMs, speakerKey),
      register: (messageId, element) => {
        if (element) messageRefs.current.set(messageId, element)
        else messageRefs.current.delete(messageId)
      },
    }),
    []
  )

  const jumpTo = useCallback(
    (offsetMs: number) => {
      // Just past the start, so the line beginning there is the active one rather
      // than the one ending there.
      const target = Math.max(0, offsetMs) + 1
      const segmentId = activeTranscriptionSegmentId(displaySegments, target)
      pendingJump.current =
        transcript.find(
          (item) => segmentId && item.segmentIds.includes(segmentId)
        )?.id ?? null
      if (canSeek) seekTo(target, false)
      else onCurrentTimeChange(target)
      setJumps((count) => count + 1)
    },
    [canSeek, displaySegments, onCurrentTimeChange, seekTo, transcript]
  )
  const topicTools = useMemo<TranscriptTopicTools>(
    () => ({ jumpTo, currentTimeMs, readingPosition, canSeek }),
    [jumpTo, currentTimeMs, readingPosition, canSeek]
  )
  useEffect(() => {
    const messageId = pendingJump.current
    if (!messageId) return
    pendingJump.current = null
    const index = transcriptIndexById.get(messageId)
    if (index !== undefined) scrollToTranscriptLine(index, "center")
  }, [currentTimeMs, jumps, transcriptIndexById, scrollToTranscriptLine])

  const playSpeakerSample = useCallback(
    (summary: SpeakerSummary) => {
      const media = mediaKind === "audio" ? audioRef.current : videoRef.current
      if (!media || !canSeek) return
      if (speakerSample?.speakerId === summary.speaker.id) {
        media.pause()
        setSpeakerSample(null)
        return
      }
      if (summary.sampleStartMs === null || summary.sampleEndMs === null) return
      onCurrentTimeChange(summary.sampleStartMs)
      setSpeakerSample({
        speakerId: summary.speaker.id,
        endOffsetMs: summary.sampleEndMs,
      })
      void seekMedia(media, summary.sampleStartMs, true).catch(() =>
        setSpeakerSample(null)
      )
    },
    [
      canSeek,
      mediaKind,
      onCurrentTimeChange,
      speakerSample?.speakerId,
      videoRef,
    ]
  )

  const saveParagraphEdit = async (
    message: (typeof editParagraphs)[number]
  ) => {
    const draft = paragraphDrafts[message.id]
    if (draft === undefined || draft.trim() === message.text.trim()) return
    const segments = message.segmentIds
      .map((id) => snapshot.segments.find((segment) => segment.id === id))
      .filter((segment): segment is TranscriptionSegment => Boolean(segment))
    if (!segments.length) return
    const words = draft.trim().split(/\s+/u).filter(Boolean)
    const originalCounts = segments.map(
      (segment) =>
        (
          segment.editedText?.trim() ||
          segment.polishedText?.trim() ||
          segment.text.trim()
        )
          .split(/\s+/u)
          .filter(Boolean).length
    )
    const total =
      originalCounts.reduce((sum, count) => sum + count, 0) || segments.length
    let position = 0
    const edits = segments.map((segment, index) => {
      const end =
        index === segments.length - 1
          ? words.length
          : Math.max(
              position,
              Math.round(
                (words.length *
                  originalCounts
                    .slice(0, index + 1)
                    .reduce((sum, count) => sum + count, 0)) /
                  total
              )
            )
      const editedText = words.slice(position, end).join(" ")
      position = end
      return { id: segment.id, editedText }
    })
    setSavingSegmentId(message.id)
    try {
      const result = await api.patch<{ segments: TranscriptionSegment[] }>(
        `/api/v1/transcription/sessions/${snapshot.session.id}/segments/batch`,
        { edits }
      )
      const updated = new Map(
        result.segments.map((segment) => [segment.id, segment])
      )
      updateSnapshot((current) => ({
        ...current,
        segments: current.segments.map((item) => updated.get(item.id) ?? item),
      }))
      setParagraphDrafts((current) => {
        const next = { ...current }
        delete next[message.id]
        return next
      })
      onError("")
    } catch (caught) {
      onError(
        caught instanceof Error
          ? caught.message
          : t("The paragraph could not be saved.")
      )
    } finally {
      setSavingSegmentId(null)
    }
  }

  const assignSelectedSpeaker = async () => {
    const target = speakerTarget(assignmentSpeakerId, assignmentNewName)
    if (!target || selectedSegmentIds.length === 0) return
    try {
      const result = await api.post<{ speakerId: string }>(
        `/api/v1/transcription/sessions/${snapshot.session.id}/segments/assign-speaker`,
        { segmentIds: selectedSegmentIds, ...target }
      )
      if ("newSpeakerName" in target) {
        // A speaker split off: the new speaker comes with the reloaded transcript.
        await reloadSnapshot()
        setAssignmentNewName("")
        setAssignmentSpeakerId(result.speakerId)
      } else {
        updateSnapshot((current) => ({
          ...current,
          segments: current.segments.map((segment) =>
            selectedSegmentIds.includes(segment.id)
              ? { ...segment, speakerId: assignmentSpeakerId }
              : segment
          ),
        }))
      }
      setSelectedSegmentIds([])
      onError("")
    } catch (caught) {
      onError(
        caught instanceof Error
          ? caught.message
          : t("Speaker assignment failed.")
      )
    }
  }

  const createAnnotation = async () => {
    if (
      !annotationTarget ||
      (annotationKind === "comment" && !annotationNote.trim())
    ) {
      return
    }
    setAnnotationSaving(true)
    try {
      const result = await api.post<{ annotation: TranscriptionAnnotation }>(
        `/api/v1/transcription/sessions/${snapshot.session.id}/annotations`,
        {
          kind: annotationKind,
          note: annotationNote.trim(),
          segmentId: annotationTarget.segmentId,
          startOffsetMs: annotationTarget.startOffsetMs,
          endOffsetMs: annotationTarget.endOffsetMs,
        }
      )
      updateSnapshot((current) => ({
        ...current,
        annotations: [...(current.annotations ?? []), result.annotation].sort(
          (left, right) => left.startOffsetMs - right.startOffsetMs
        ),
      }))
      setAnnotationTarget(null)
      setAnnotationNote("")
      onError("")
    } catch (caught) {
      onError(
        caught instanceof Error
          ? caught.message
          : t("The annotation could not be saved.")
      )
    } finally {
      setAnnotationSaving(false)
    }
  }

  const deleteAnnotation = async (annotation: TranscriptionAnnotation) => {
    try {
      await api.delete(
        `/api/v1/transcription/sessions/${snapshot.session.id}/annotations/${annotation.id}`
      )
      updateSnapshot((current) => ({
        ...current,
        annotations: (current.annotations ?? []).filter(
          (item) => item.id !== annotation.id
        ),
      }))
    } catch (caught) {
      onError(
        caught instanceof Error
          ? caught.message
          : t("The annotation could not be deleted.")
      )
    }
  }

  const copyTimestampLink = async (offsetMs: number) => {
    const url = new URL(window.location.href)
    url.searchParams.set("t", String(Math.max(0, Math.floor(offsetMs))))
    try {
      await navigator.clipboard.writeText(url.toString())
      onError("")
    } catch {
      onError("The timestamp link could not be copied.")
    }
  }

  const identifySpeakers = async () => {
    setIdentifyRunning(true)
    try {
      const participants = identifyParticipants
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [name, ...role] = line.split(/[,;]/)
          return { name: name.trim(), role: role.join(",").trim() }
        })
      const result = await api.post<{ speakers: TranscriptionSpeaker[] }>(
        `/api/v1/transcription/sessions/${snapshot.session.id}/speakers/identify`,
        { participants }
      )
      updateSnapshot((current) => ({ ...current, speakers: result.speakers }))
      setIdentifyOpen(false)
      onError("")
    } catch (caught) {
      onError(
        caught instanceof Error
          ? caught.message
          : t("The speakers could not be identified.")
      )
    } finally {
      setIdentifyRunning(false)
    }
  }

  const resolveSpeakerSuggestion = async (
    speaker: TranscriptionSpeaker,
    accept: boolean
  ) => {
    const base = `/api/v1/transcription/sessions/${snapshot.session.id}/speakers/${speaker.id}`
    const name = speaker.suggestedName?.trim()
    try {
      if (accept && name) {
        await api.patch(base, { displayName: name })
      } else {
        await api.delete(`${base}/suggestion`)
      }
      updateSnapshot((current) => ({
        ...current,
        speakers: current.speakers.map((item) =>
          item.id === speaker.id
            ? {
                ...item,
                ...(accept && name
                  ? { displayName: name, nameSource: "manual" as const }
                  : {}),
                suggestedName: "",
                suggestionConfidence: 0,
                suggestionEvidence: "",
              }
            : item
        ),
      }))
      onError("")
      return true
    } catch (caught) {
      onError(
        caught instanceof Error
          ? caught.message
          : t("The suggestion could not be saved.")
      )
      return false
    }
  }

  const mergeSpeakers = async () => {
    if (!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId)
      return
    setMergeSaving(true)
    try {
      await api.post(
        `/api/v1/transcription/sessions/${snapshot.session.id}/speakers/merge`,
        { sourceId: mergeSourceId, targetId: mergeTargetId }
      )
      updateSnapshot((current) => ({
        ...current,
        speakers: current.speakers.filter(
          (speaker) => speaker.id !== mergeSourceId
        ),
        segments: current.segments.map((segment) =>
          segment.speakerId === mergeSourceId
            ? { ...segment, speakerId: mergeTargetId }
            : segment
        ),
      }))
      setMergeOpen(false)
      onError("")
    } catch (caught) {
      onError(
        caught instanceof Error
          ? caught.message
          : t("The speakers could not be merged.")
      )
    } finally {
      setMergeSaving(false)
    }
  }

  const polishTranscript = async () => {
    if (!canPolishTranscript || polishProcessing) return
    setPolishGenerating(true)
    updateSnapshot((current) => ({
      ...current,
      session: { ...current.session, polishStatus: "processing" },
    }))
    try {
      const result = await api.post<{
        snapshot: TranscriptWorkspaceSnapshot
      }>(
        `/api/v1/transcription/sessions/${snapshot.session.id}/polish`,
        undefined,
        { timeoutMs: 15 * 60 * 1000 }
      )
      updateSnapshot(() => result.snapshot)
      setTranscriptMode("polished")
      onError("")
    } catch (caught) {
      onError(
        caught instanceof Error
          ? caught.message
          : t("Grammar polish could not be generated.")
      )
      updateSnapshot((current) => ({
        ...current,
        session: { ...current.session, polishStatus: "failed" },
      }))
    } finally {
      setPolishGenerating(false)
    }
  }

  const waitForInsights = async (initial: TranscriptionInsights) => {
    const insightsUrl = `/api/v1/transcription/sessions/${snapshot.session.id}/insights`
    const deadline = Date.now() + 35 * 60 * 1000
    let insights = initial
    while (insights.status === "processing") {
      if (Date.now() > deadline) {
        throw new Error("AI insights generation timed out.")
      }
      await new Promise((resolve) => setTimeout(resolve, 3000))
      insights = (
        await api.get<{ insights: TranscriptionInsights }>(insightsUrl)
      ).insights
    }
    if (insights.status === "failed") {
      throw new Error(
        insights.error || t("AI insights could not be generated.")
      )
    }
    return insights
  }

  // Resume polling after a reload while the backend is still generating.
  const insightsProcessingRemote = snapshot.insights?.status === "processing"
  useEffect(() => {
    if (!insightsProcessingRemote || !snapshot.insights) return
    if (insightsPollingRef.current) return
    insightsPollingRef.current = true
    let cancelled = false
    waitForInsights(snapshot.insights)
      .then((finished) => {
        if (!cancelled)
          updateSnapshot((current) => ({ ...current, insights: finished }))
      })
      .catch((caught) => {
        if (cancelled) return
        onError(
          caught instanceof Error
            ? caught.message
            : "AI insights could not be generated."
        )
        updateSnapshot((current) => ({
          ...current,
          insights: current.insights && {
            ...current.insights,
            status: "failed",
          },
        }))
      })
      .finally(() => {
        insightsPollingRef.current = false
      })
    return () => {
      cancelled = true
      insightsPollingRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insightsProcessingRemote, snapshot.session.id])

  const generateInsights = async () => {
    if (insightsPollingRef.current) return
    insightsPollingRef.current = true
    setActionItemsCopied(false)
    setInsightsGenerating(true)
    updateSnapshot((current) => ({
      ...current,
      insights: {
        ...(current.insights ?? {
          sessionId: current.session.id,
          language: insightLanguage,
          updatedAt: "",
        }),
        sessionId: current.session.id,
        language: insightLanguage,
        status: "processing",
      },
    }))
    try {
      // The backend generates in the background; poll so no single request
      // outlives the gateway timeout.
      const result = await api.post<{ insights: TranscriptionInsights }>(
        `/api/v1/transcription/sessions/${snapshot.session.id}/insights`,
        {
          language: insightLanguage,
          instructions: summaryInstructions,
          excludedSegmentIds: excludedSourceIds,
          templateId: summaryTemplateId,
          exclusionRules: summaryExclusionRules,
          restoredSegmentIds: restoredSummaryIds.filter((id) =>
            sourceSegmentIds.has(id)
          ),
        }
      )
      const finished = await waitForInsights(result.insights)
      updateSnapshot((current) => ({ ...current, insights: finished }))
      onError("")
    } catch (caught) {
      onError(
        caught instanceof Error
          ? caught.message
          : t("AI insights could not be generated.")
      )
      updateSnapshot((current) => ({
        ...current,
        insights: {
          ...(current.insights ?? {
            sessionId: current.session.id,
            language: insightLanguage,
            updatedAt: "",
          }),
          language: insightLanguage,
          status: "failed",
        },
      }))
    } finally {
      insightsPollingRef.current = false
      setInsightsGenerating(false)
    }
  }

  const copyActionItems = async () => {
    const actionItems = insights.actionItems ?? []
    if (!actionItems.length) return
    try {
      await navigator.clipboard.writeText(
        actionItems.map((item) => `- ${item}`).join("\n")
      )
      setActionItemsCopied(true)
      onError("")
    } catch {
      onError("Action items could not be copied. Check clipboard permissions.")
    }
  }

  const workflowSource = (): TranscriptionWorkflowSource => ({
    session: snapshot.session,
    segments: snapshot.segments,
    speakers: snapshot.speakers,
    insights,
    url:
      typeof window === "undefined"
        ? ""
        : `${window.location.origin}${window.location.pathname}`,
  })

  const openWorkflowDialog = async () => {
    setWorkflowDialogOpen(true)
    setWorkflowLoading(true)
    setWorkflowChoices([])
    setWorkflowError("")
    setWorkflowRunId("")
    setWorkflowTranscriptTruncated(
      transcriptionWorkflowTranscript(workflowSource()).truncated
    )
    try {
      const result = await api.get<{ workflows: AgentWorkflow[] }>(
        "/api/v1/agent-workflows"
      )
      setWorkflowChoices(result.workflows)
      const selected =
        result.workflows.find((item) => item.id === workflowId) ??
        result.workflows.find((item) =>
          item.name.toLowerCase().includes("meeting")
        ) ??
        result.workflows[0]
      setWorkflowId(selected?.id ?? "")
      setWorkflowFields(
        selected ? transcriptionWorkflowPrefill(selected, workflowSource()) : {}
      )
    } catch (caught) {
      setWorkflowError(
        caught instanceof Error
          ? caught.message
          : "Workflows could not be loaded."
      )
    } finally {
      setWorkflowLoading(false)
    }
  }

  const runInsightWorkflow = async () => {
    if (!workflowId || workflowRunning) return
    const input = transcriptionWorkflowInput(workflowSource(), workflowFields)
    if (new TextEncoder().encode(JSON.stringify(input)).length > 512 * 1024) {
      setWorkflowError(
        "The workflow input is too large. Shorten the transcript field before starting."
      )
      return
    }
    setWorkflowRunning(true)
    setWorkflowError("")
    try {
      const result = await api.post<{ run: AgentRun }>(
        `/api/v1/agent-workflows/${workflowId}/runs`,
        { input }
      )
      setWorkflowRunId(result.run.id)
    } catch (caught) {
      setWorkflowError(
        caught instanceof Error
          ? caught.message
          : "The workflow could not be started."
      )
    } finally {
      setWorkflowRunning(false)
    }
  }

  const startChat = async () => {
    if (chatStarting) return
    setChatStarting(true)
    try {
      await onStartChat(snapshot.session.id)
      onError("")
    } catch (caught) {
      onError(
        caught instanceof Error
          ? caught.message
          : t("A chat could not be started from this transcript.")
      )
    } finally {
      setChatStarting(false)
    }
  }

  const restoreSummaryPassages = (ids: string[]) => {
    const customization = snapshot.insights?.customization
    setSourceSelection({
      sessionId: snapshot.session.id,
      ids: excludedSourceIds.filter((id) => !ids.includes(id)),
    })
    setRestoredSummaryIds([...new Set([...restoredSummaryIds, ...ids])])
    if (customization) {
      setSummaryInstructions(customization.instructions)
      setSummaryExclusionRules(customization.exclusionRules ?? "")
      setSummaryTemplateId(
        summaryTemplates.some((item) => item.id === customization.templateId)
          ? (customization.templateId ?? "")
          : ""
      )
    }
    setExportOpen(false)
    setSummarySetupOpen(true)
  }

  const exportHasSummaryContent =
    (summaryExportOptions.summary &&
      (
        exportDraft?.summaryParagraphs ?? [snapshot.insights?.summary ?? ""]
      ).some((text) => text.trim())) ||
    (summaryExportOptions.chapters &&
      (exportDraft?.chapterIndices ?? snapshot.insights?.chapters ?? [])
        .length > 0) ||
    (summaryExportOptions.topics &&
      (exportDraft?.topicIndices ?? snapshot.insights?.topics ?? []).length >
        0) ||
    (summaryExportOptions.actionItems &&
      (exportDraft?.actionItemIndices ?? snapshot.insights?.actionItems ?? [])
        .length > 0)

  const exportTranscript = async (remember = false) => {
    if (exporting) return
    setExporting(true)
    setExportError("")
    try {
      if (
        remember &&
        !(await saveSummaryStandard(
          savedStandard?.instructions ?? summaryInstructions
        ))
      )
        return
      const includeInsights =
        exportSupportsInsights && includeInsightsInExport && insightsReady
      const query = summaryExportQuery()
      query.set("uiLanguage", locale)
      if (insightsOnlyExport) query.set("insightsOnly", "true")
      else if (includeInsights) query.set("includeInsights", "true")
      const exportUrl = `/api/v1/transcription/sessions/${snapshot.session.id}/export/${exportFormat}?${query}`
      const blob =
        exportDraft && (insightsOnlyExport || includeInsights)
          ? await api.postBlob(exportUrl, exportDraft)
          : await api.getBlob(exportUrl)
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `${snapshot.session.title || "transcript"}${insightsOnlyExport ? "-summary" : ""}.${exportFormat === "markdown" ? "md" : exportFormat}`
      link.click()
      URL.revokeObjectURL(url)
      setExportOpen(false)
      onError("")
    } catch (caught) {
      setExportError(
        caught instanceof Error
          ? caught.message
          : "The transcript export failed."
      )
    } finally {
      setExporting(false)
    }
  }

  const inspectorPage = workspaceView === "review" ? "notes" : workspaceView

  const [customInspectorWidth, setCustomInspectorWidth] = useState<
    number | null
  >(null)
  const defaultInspectorWidth = workspaceView === "insights" ? 520 : 400
  const inspectorWidth = customInspectorWidth ?? defaultInspectorWidth

  // Fill the page down to its bottom edge, whatever sits above the workbench.
  const workbenchWrap = useRef<HTMLDivElement>(null)
  const [workbenchHeight, setWorkbenchHeight] = useState<number | null>(null)
  useLayoutEffect(() => {
    const element = workbenchWrap.current
    if (!element) return
    const measure = () => {
      const top = element.getBoundingClientRect().top
      const clip = element.closest(".workspace-view-enter")
      const bottom = clip
        ? clip.getBoundingClientRect().bottom
        : window.innerHeight
      setWorkbenchHeight(Math.max(512, Math.floor(bottom - top - 24)))
    }
    measure()
    window.addEventListener("resize", measure)
    const observer = new ResizeObserver(measure)
    observer.observe(document.body)
    return () => {
      window.removeEventListener("resize", measure)
      observer.disconnect()
    }
  }, [])

  const openExport = (summaryOnly: boolean) => {
    setExportError("")
    setInsightsOnlyExport(summaryOnly)
    if (
      summaryOnly &&
      !["pdf", "docx", "md", "txt", "json"].includes(exportFormat)
    )
      setExportFormat(savedStandard?.format ?? "pdf")
    setExportDraft(null)
    setExportOpen(true)
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Dialog open={summarySetupOpen} onOpenChange={setSummarySetupOpen}>
        <DialogContent className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl sm:p-0">
          <DialogHeader className="shrink-0 px-5 pt-5 pr-12 pb-4 sm:px-6 sm:pr-12">
            <DialogTitle>{t("Create your summary")}</DialogTitle>
            <DialogDescription>
              {t("Choose a template. We will take care of the rest.")}
            </DialogDescription>
          </DialogHeader>
          <ScrollArea
            className="min-h-0"
            contentClassName="flex flex-col gap-4 px-5 pb-4 sm:px-6"
          >
            <SummaryTemplatePicker
              templates={summaryTemplates}
              selectedId={summaryTemplateId}
              onSelect={chooseSummaryTemplate}
              loading={standardLoading}
              onEdit={(draft) => {
                setTemplateSuggestion(false)
                setTemplateError("")
                setTemplateDraft(draft)
              }}
            />

            <details className="rounded-lg bg-muted p-3">
              <summary className="cursor-pointer text-sm font-medium">
                {t("Adjust for this summary")}
              </summary>
              <div className="mt-4">
                {summarySetupOpen ? summaryStandardControls() : null}
              </div>
            </details>
            {restoredSummaryIds.length ? (
              <p role="status" className="text-sm text-muted-foreground">
                {t(
                  "{value0} passages will be included even if a template rule matches. Create the summary again to apply this.",
                  { value0: restoredSummaryIds.length }
                )}
              </p>
            ) : null}
            <details className="rounded-lg bg-muted p-3">
              <summary className="cursor-pointer text-sm font-medium">
                {t("Choose specific passages")}
                {excludedSourceIds.length ? (
                  <span className="ml-2 text-xs text-muted-foreground">
                    {t("{value0} left out", {
                      value0: excludedSourceIds.length,
                    })}
                  </span>
                ) : null}
              </summary>
              {summarySetupOpen ? (
                <FieldGroup className="mt-4">
                  <p className="text-sm text-muted-foreground">
                    {t(
                      "The whole conversation is used by default. Only change this if you want to leave out a specific passage yourself."
                    )}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      {t("Use the checked passages")}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setExcludedSourceIds([])}
                      >
                        {t("Include all")}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setExcludedSourceIds(
                            snapshot.segments.map((segment) => segment.id)
                          )
                        }
                      >
                        {t("Exclude all")}
                      </Button>
                    </div>
                  </div>
                  <details className="rounded-lg bg-muted p-3">
                    <summary className="cursor-pointer text-sm font-medium">
                      {t("Find specific passages")}
                    </summary>
                    <div className="mt-3 flex flex-col gap-3">
                      <Input
                        aria-label={t("Search the conversation")}
                        placeholder={t("Search the conversation")}
                        value={sourceSearch}
                        onChange={(event) =>
                          setSourceSearch(event.target.value)
                        }
                      />
                      <div className="grid gap-3 sm:grid-cols-3">
                        <Field>
                          <FieldLabel htmlFor="summary-source-from">
                            {t("From")}
                          </FieldLabel>
                          <Input
                            id="summary-source-from"
                            placeholder="0:00"
                            aria-invalid={sourceFromMs === null}
                            value={sourceFrom}
                            onChange={(event) =>
                              setSourceFrom(event.target.value)
                            }
                          />
                        </Field>
                        <Field>
                          <FieldLabel htmlFor="summary-source-to">
                            {t("To")}
                          </FieldLabel>
                          <Input
                            id="summary-source-to"
                            placeholder="12:30"
                            aria-invalid={sourceToMs === null}
                            value={sourceTo}
                            onChange={(event) =>
                              setSourceTo(event.target.value)
                            }
                          />
                        </Field>
                        <Field>
                          <FieldLabel>{t("Speaker")}</FieldLabel>
                          <Select
                            value={sourceSpeaker}
                            onValueChange={(value) =>
                              setSourceSpeaker(value ?? "all")
                            }
                            items={[
                              { value: "all", label: t("All speakers") },
                              ...snapshot.speakers.map((speaker) => ({
                                value: speaker.id,
                                label: speaker.displayName || speaker.label,
                              })),
                            ]}
                          >
                            <SelectTrigger aria-label={t("Speaker")}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem value="all">
                                  {t("All speakers")}
                                </SelectItem>
                                {snapshot.speakers.map((speaker) => (
                                  <SelectItem
                                    key={speaker.id}
                                    value={speaker.id}
                                  >
                                    {speaker.displayName || speaker.label}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </Field>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!matchingSourceSegments.length}
                          onClick={() =>
                            setExcludedSourceIds([
                              ...new Set([
                                ...excludedSourceIds,
                                ...matchingSourceSegments.map(
                                  (segment) => segment.id
                                ),
                              ]),
                            ])
                          }
                        >
                          {t("Exclude matching passages")} (
                          {matchingSourceSegments.length})
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={!matchingSourceSegments.length}
                          onClick={() => {
                            const matching = new Set(
                              matchingSourceSegments.map(
                                (segment) => segment.id
                              )
                            )
                            setExcludedSourceIds(
                              excludedSourceIds.filter(
                                (id) => !matching.has(id)
                              )
                            )
                          }}
                        >
                          {t("Include matching passages")}
                        </Button>
                        {selectedSegmentIds.length ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setExcludedSourceIds([
                                ...new Set([
                                  ...excludedSourceIds,
                                  ...selectedSegmentIds,
                                ]),
                              ])
                            }
                          >
                            {t("Exclude selected transcript lines")} (
                            {selectedSegmentIds.length})
                          </Button>
                        ) : null}
                      </div>
                      {!sourceTimeRangeValid ? (
                        <p role="status" className="text-sm text-destructive">
                          {t(
                            "Enter a time like 2:30, with the end after the start."
                          )}
                        </p>
                      ) : null}
                    </div>
                  </details>
                  <ScrollArea
                    className="max-h-80 rounded-lg bg-muted"
                    contentClassName="flex flex-col gap-3 p-3"
                  >
                    {sourcePassages.map((passage) => {
                      const includedCount = passage.segmentIds.filter(
                        (id) => !excludedSourceIds.includes(id)
                      ).length
                      const speaker = snapshot.speakers.find(
                        (item) => item.id === passage.speakerKey
                      )
                      const rawName =
                        speaker?.displayName || speaker?.label || ""
                      const genericSpeaker = /^SPEAKER[_ -]?(\d+)$/i.exec(
                        rawName
                      )
                      const name = genericSpeaker
                        ? t("Speaker {value0}", {
                            value0: Number(genericSpeaker[1]),
                          })
                        : rawName || t("Speaker")
                      return (
                        <Field key={passage.id} orientation="horizontal">
                          <Checkbox
                            id={`summary-source-${passage.id}`}
                            checked={
                              includedCount === passage.segmentIds.length
                            }
                            indeterminate={
                              includedCount > 0 &&
                              includedCount < passage.segmentIds.length
                            }
                            onCheckedChange={(checked) => {
                              const groupIds = new Set(passage.segmentIds)
                              setExcludedSourceIds(
                                checked
                                  ? excludedSourceIds.filter(
                                      (id) => !groupIds.has(id)
                                    )
                                  : [
                                      ...new Set([
                                        ...excludedSourceIds,
                                        ...passage.segmentIds,
                                      ]),
                                    ]
                              )
                            }}
                          />
                          <FieldLabel htmlFor={`summary-source-${passage.id}`}>
                            <span className="flex flex-col gap-1">
                              <span className="text-xs text-muted-foreground">
                                {formatVideoDuration(passage.startOffsetMs)} ·{" "}
                                {name}
                              </span>
                              <span className="text-sm leading-6">
                                {passage.text}
                              </span>
                            </span>
                          </FieldLabel>
                        </Field>
                      )
                    })}
                  </ScrollArea>
                  <p className="text-sm text-muted-foreground">
                    {t(
                      "Generation replaces the shared summary, chapters, topics, and action items. The original transcript is preserved."
                    )}
                  </p>
                </FieldGroup>
              ) : null}
            </details>
            {snapshot.segments.length > 0 &&
            excludedSourceIds.length >= snapshot.segments.length ? (
              <p role="status" className="text-sm text-muted-foreground">
                {t("Keep at least one passage to create a summary.")}
              </p>
            ) : null}
            {templateError ? (
              <p role="alert" className="text-sm text-destructive">
                {t(templateError)}
              </p>
            ) : null}
            {standardError ? (
              <p role="alert" className="text-sm text-destructive">
                {t(standardError)}
              </p>
            ) : null}
          </ScrollArea>
          <DialogFooter className="shrink-0 px-5 py-4 sm:px-6">
            <Button variant="ghost" onClick={() => setSummarySetupOpen(false)}>
              {t("Cancel")}
            </Button>
            <Button
              disabled={
                readOnly ||
                standardLoading ||
                insightsProcessing ||
                excludedSourceIds.length >= snapshot.segments.length
              }
              onClick={() => {
                setSummarySetupOpen(false)
                void generateInsights()
              }}
            >
              {t("Generate summary")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <SummaryTemplateEditor
        key={templateDraft?.id ?? "new"}
        draft={templateDraft}
        onChange={setTemplateDraft}
        onClose={() => {
          setTemplateDraft(null)
          setTemplateSuggestion(false)
          setTemplateError("")
        }}
        onSave={() => void saveTeamSummaryTemplate()}
        onDelete={() => void deleteTeamSummaryTemplate()}
        saving={templateSaving}
        error={templateError}
        suggested={templateSuggestion}
      />
      <TranscriptionExportDialog
        key={String(exportOpen)}
        open={exportOpen}
        onOpenChange={setExportOpen}
        summaryOnly={insightsOnlyExport}
        title={snapshot.session.title}
        speakerNames={snapshot.speakers
          .flatMap((speaker) => [speaker.displayName, speaker.label])
          .filter((name): name is string => Boolean(name))}
        insights={insights}
        format={exportFormat}
        onFormatChange={setExportFormat}
        options={summaryExportOptions}
        onOptionsChange={setSummaryExportOptions}
        includeSummary={includeInsightsInExport}
        onIncludeSummaryChange={setIncludeInsightsInExport}
        omissions={insights.customization?.automaticOmissions ?? []}
        restoredIds={restoredSummaryIds}
        onRestorePassages={restoreSummaryPassages}
        onSuggestRule={(text) => void proposeSummaryRule(text)}
        ruleProposing={ruleProposing}
        onDraftChange={setExportDraft}
        onDownload={(remember) => void exportTranscript(remember)}
        exporting={exporting}
        loading={standardLoading || standardSaving}
        hasContent={exportHasSummaryContent}
        error={exportError}
        preferencesError={standardError}
        hasSavedPreferences={Boolean(savedStandard)}
        onApplyPreferences={() =>
          applySummaryExportPreferences(savedStandard ?? defaultSummaryStandard)
        }
      />

      <div ref={workbenchWrap}>
        <Workbench
          inspectorWidth={inspectorWidth}
          className="h-[max(32rem,calc(100dvh-17.5rem))] p-3"
          compactBelow={680}
          focusShortcut={false}
          style={workbenchHeight ? { height: workbenchHeight } : undefined}
        >
          <InspectorResizeHandle
            label={t("Resize side panel")}
            onWidthChange={setCustomInspectorWidth}
            width={inspectorWidth}
          />
          <Workbench.Bar>
            <Workbench.InspectorTrigger className="w-auto gap-1.5 px-3 text-sm font-medium">
              <PanelRight />
              {t("Inspector")}
            </Workbench.InspectorTrigger>
          </Workbench.Bar>
          <Workbench.Canvas className="p-0!">
            {/* The canvas centres its content; the transcript takes its full width. */}
            <div className="flex h-full min-h-0 w-full flex-col p-3">
              <Card
                className={cn(
                  "flex h-full min-h-[24rem] min-w-0 flex-col overflow-hidden shadow-none",
                  false
                )}
              >
                <CardHeader className="shrink-0 gap-3 px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <FileText
                          aria-hidden="true"
                          className="size-4 shrink-0"
                        />
                        {t("Transcript")}
                      </CardTitle>
                      {transcriptQuery.trim() ? (
                        <CardDescription>
                          {searchMatches.length > 0
                            ? t("{value0} matches", {
                                value0: searchMatches.length,
                              })
                            : t("No matching lines")}
                        </CardDescription>
                      ) : null}
                      {agendaTopics?.length ? (
                        <ReadingTopic
                          onOpen={() => {
                            if (!topicsPanel) return
                            setViewPicked(true)
                            setWorkspaceView("topics")
                          }}
                          currentMs={currentTimeMs}
                          playbackMs={mediaPlaying ? currentTimeMs : undefined}
                          position={readingPosition}
                          topics={agendaTopics}
                        />
                      ) : null}
                      {mediaPlaying && !hasActiveFilter ? (
                        <span className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-primary">
                          <span
                            aria-hidden="true"
                            className="size-1.5 rounded-full bg-primary motion-safe:animate-pulse motion-reduce:animate-none"
                          />
                          {t("Following playback")}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {hideAskAction ? null : (
                        <Button
                          disabled={chatStarting || !snapshot.segments.length}
                          onClick={() => void startChat()}
                          size="sm"
                          variant="ghost"
                        >
                          {chatStarting ? (
                            <Spinner data-icon="inline-start" />
                          ) : (
                            <MessageSquarePlus data-icon="inline-start" />
                          )}
                          {chatStarting
                            ? t("Starting chat…")
                            : t("Ask about this")}
                        </Button>
                      )}
                      <Button
                        aria-label={t("Download")}
                        disabled={!snapshot.segments.length}
                        onClick={() => openExport(false)}
                        size="icon-sm"
                        title={t("Download")}
                        variant="ghost"
                      >
                        <Download />
                      </Button>
                      {readOnly ? null : (
                        <Button
                          disabled={!snapshot.segments.length}
                          onClick={() => {
                            setEditorOpen((current) => !current)
                            setTranscriptMode(
                              editorOpen && !editedAvailable
                                ? "verbatim"
                                : "edited"
                            )
                          }}
                          size="sm"
                          variant={editorOpen ? "default" : "outline"}
                        >
                          {editorOpen ? (
                            <Check data-icon="inline-start" />
                          ) : (
                            <Pencil data-icon="inline-start" />
                          )}
                          {editorOpen ? t("Done editing") : t("Edit")}
                        </Button>
                      )}
                      <Menu>
                        <Menu.Trigger
                          render={
                            <Button
                              aria-label={t("Transcript tools")}
                              size="icon-sm"
                              variant="ghost"
                            />
                          }
                        >
                          <MoreHorizontal aria-hidden="true" />
                        </Menu.Trigger>
                        <Menu.Content align="end" className="w-52">
                          <Menu.Group>
                            <Menu.GroupLabel>
                              {t("Text version")}
                            </Menu.GroupLabel>
                            <Menu.RadioGroup
                              value={transcriptMode}
                              onValueChange={(value) => {
                                if (
                                  value === "verbatim" ||
                                  value === "polished" ||
                                  value === "edited"
                                )
                                  setTranscriptMode(value)
                              }}
                            >
                              <Menu.RadioItem
                                value="verbatim"
                                disabled={editorOpen}
                              >
                                {t("As spoken")}
                              </Menu.RadioItem>
                              <Menu.RadioItem
                                value="polished"
                                disabled={editorOpen || !polishedAvailable}
                              >
                                {t("Cleaned up")}
                              </Menu.RadioItem>
                              <Menu.RadioItem
                                value="edited"
                                disabled={editorOpen || !editedAvailable}
                              >
                                {t("My edits")}
                              </Menu.RadioItem>
                            </Menu.RadioGroup>
                            <Menu.Item
                              onClick={() =>
                                setFiltersOpen((current) => !current)
                              }
                            >
                              <CircleAlert data-icon="inline-start" />{" "}
                              {filtersOpen
                                ? t("Hide filters")
                                : t("Show filters")}
                            </Menu.Item>
                            {canPolishTranscript ? (
                              <Menu.Item
                                disabled={polishProcessing}
                                onClick={() => void polishTranscript()}
                              >
                                <Sparkles data-icon="inline-start" />
                                {polishProcessing
                                  ? t("Polishing…")
                                  : polishedAvailable
                                    ? t("Re-polish transcript")
                                    : t("Polish transcript")}
                              </Menu.Item>
                            ) : null}
                          </Menu.Group>
                        </Menu.Content>
                      </Menu>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative max-w-md min-w-48 flex-1">
                      <Search
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
                      />
                      <Input
                        aria-label={t("Search transcript")}
                        className="h-9 pl-9"
                        onChange={(event) => {
                          setTranscriptQuery(event.target.value)
                          setMatchIndex(0)
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Escape" && transcriptQuery) {
                            event.preventDefault()
                            setTranscriptQuery("")
                            setMatchIndex(0)
                          } else if (
                            event.key === "Enter" ||
                            event.key === "ArrowDown" ||
                            event.key === "ArrowUp"
                          ) {
                            if (searchMatches.length === 0) return
                            event.preventDefault()
                            stepMatch(
                              event.key === "ArrowUp" ||
                                (event.key === "Enter" && event.shiftKey)
                                ? -1
                                : 1
                            )
                          }
                        }}
                        placeholder={t("Search transcript")}
                        title={t(
                          "Enter or ↓ for the next match, ↑ for the previous one"
                        )}
                        value={transcriptQuery}
                      />
                    </div>
                    {filtersOpen ? (
                      <>
                        <Select
                          items={[
                            { value: "all", label: "All speakers" },
                            ...snapshot.speakers.map((speaker) => ({
                              value: speaker.id,
                              label: speakerName(speaker),
                            })),
                          ]}
                          onValueChange={(value) =>
                            setSpeakerFilter(value ?? "all")
                          }
                          value={speakerFilter}
                        >
                          <SelectTrigger
                            aria-label={t("Filter by speaker")}
                            className="h-9 w-40 text-xs"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">
                              {t("All speakers")}
                            </SelectItem>
                            {snapshot.speakers.map((speaker) => (
                              <SelectItem key={speaker.id} value={speaker.id}>
                                {speakerName(speaker)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          className="h-9"
                          onClick={() => setQualityOnly((current) => !current)}
                          size="sm"
                          variant={qualityOnly ? "default" : "outline"}
                        >
                          <CircleAlert data-icon="inline-start" />{" "}
                          {t("Review flags")}
                        </Button>
                      </>
                    ) : speakerFilter !== "all" || qualityOnly ? (
                      <Badge className="h-7" variant="outline">
                        {t("Filters active")}
                      </Badge>
                    ) : null}
                    {searchMatches.length > 0 && !editorOpen ? (
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Button
                          aria-label={t("Previous search match")}
                          disabled={searchMatches.length < 2}
                          onClick={() => stepMatch(-1)}
                          size="icon-sm"
                          variant="ghost"
                        >
                          <ChevronUp />
                        </Button>
                        <span
                          aria-live="polite"
                          className="min-w-16 text-center tabular-nums"
                        >
                          {activeMatchIndex + 1} / {searchMatches.length}
                        </span>
                        <Button
                          aria-label={t("Next search match")}
                          disabled={searchMatches.length < 2}
                          onClick={() => stepMatch(1)}
                          size="icon-sm"
                          variant="ghost"
                        >
                          <ChevronDown />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  {editorOpen && selectedSegmentIds.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 p-2 text-xs">
                      <span className="text-muted-foreground">
                        {selectedSegmentIds.length} {t("lines selected")}
                      </span>
                      <SpeakerChoice
                        label={t("Assign speaker")}
                        newName={assignmentNewName}
                        onNewName={setAssignmentNewName}
                        onValueChange={setAssignmentSpeakerId}
                        speakers={snapshot.speakers}
                        value={assignmentSpeakerId}
                      />
                      <Button
                        disabled={
                          !speakerTarget(assignmentSpeakerId, assignmentNewName)
                        }
                        onClick={() => void assignSelectedSpeaker()}
                        size="sm"
                      >
                        <Users data-icon="inline-start" /> {t("Assign speaker")}
                      </Button>
                      <Button
                        onClick={() => setSelectedSegmentIds([])}
                        size="sm"
                        variant="ghost"
                      >
                        {t("Clear")}
                      </Button>
                    </div>
                  ) : null}
                </CardHeader>
                <CardContent className="flex min-h-0 flex-1 flex-col p-0">
                  {transcriptNotice ? (
                    <div className="px-3 pt-3 sm:px-4">{transcriptNotice}</div>
                  ) : null}
                  <ScrollArea
                    className="min-h-0 flex-1"
                    contentClassName="px-3 pt-3 pb-8 sm:px-4"
                    fade
                    viewportRef={transcriptScrollRef}
                  >
                    {editorOpen ? (
                      editParagraphs.length > 0 ? (
                        <div className="flex flex-col gap-4">
                          <p className="text-xs text-muted-foreground">
                            {t(
                              "Edit the text below. Your recording stays unchanged."
                            )}
                          </p>
                          {editParagraphs.map((message) => {
                            const segments = message.segmentIds
                              .map((id) =>
                                snapshot.segments.find(
                                  (segment) => segment.id === id
                                )
                              )
                              .filter(
                                (segment): segment is TranscriptionSegment =>
                                  Boolean(segment)
                              )
                            const draft =
                              paragraphDrafts[message.id] ?? message.text
                            const selectedCount = segments.filter((segment) =>
                              selectedSegmentIds.includes(segment.id)
                            ).length
                            return (
                              <div
                                className="rounded-xl bg-muted/30 p-3 sm:p-4"
                                key={message.id}
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    aria-label={t(
                                      "Select paragraph at {value0}",
                                      {
                                        value0: formatVideoTimestamp(
                                          message.startOffsetMs
                                        ),
                                      }
                                    )}
                                    checked={
                                      segments.length > 0 &&
                                      selectedCount === segments.length
                                    }
                                    className="size-4 accent-primary"
                                    onChange={(event) =>
                                      setSelectedSegmentIds((current) =>
                                        event.target.checked
                                          ? [
                                              ...new Set([
                                                ...current,
                                                ...message.segmentIds,
                                              ]),
                                            ]
                                          : current.filter(
                                              (id) =>
                                                !message.segmentIds.includes(id)
                                            )
                                      )
                                    }
                                    type="checkbox"
                                  />
                                  <button
                                    className="font-mono text-xs text-primary hover:underline"
                                    disabled={!canSeek}
                                    onClick={() =>
                                      seekTo(message.startOffsetMs)
                                    }
                                    type="button"
                                  >
                                    {formatVideoTimestamp(
                                      message.startOffsetMs
                                    )}
                                  </button>
                                  <span className="text-xs text-muted-foreground">
                                    {speakerName(
                                      speakerById.get(message.speakerKey)
                                    )}
                                  </span>
                                  <Button
                                    className="ml-auto"
                                    disabled={
                                      savingSegmentId === message.id ||
                                      draft.trim() === message.text.trim()
                                    }
                                    onClick={() =>
                                      void saveParagraphEdit(message)
                                    }
                                    size="sm"
                                    variant="outline"
                                  >
                                    {savingSegmentId === message.id ? (
                                      <Spinner data-icon="inline-start" />
                                    ) : (
                                      <Check data-icon="inline-start" />
                                    )}
                                    {t("Save paragraph")}
                                  </Button>
                                </div>
                                <Textarea
                                  aria-label={t("Edit paragraph at {value0}", {
                                    value0: formatVideoTimestamp(
                                      message.startOffsetMs
                                    ),
                                  })}
                                  className="mt-3 min-h-32 resize-y bg-background text-sm leading-6"
                                  onChange={(event) =>
                                    setParagraphDrafts((current) => ({
                                      ...current,
                                      [message.id]: event.target.value,
                                    }))
                                  }
                                  value={draft}
                                />
                              </div>
                            )
                          })}
                        </div>
                      ) : (
                        <Empty className="min-h-48 border-0 p-4">
                          <EmptyHeader>
                            <EmptyTitle>{t("No lines need review")}</EmptyTitle>
                            <EmptyDescription>
                              {t(
                                "Try clearing a filter or turn off Review flags."
                              )}
                            </EmptyDescription>
                          </EmptyHeader>
                        </Empty>
                      )
                    ) : filteredTranscript.length > 0 ? (
                      <VirtualTranscriptList
                        actions={lineActions}
                        activeMessageId={activeMessageId}
                        activeSegmentId={activeSegmentId}
                        canSeek={canSeek}
                        handleRef={transcriptListHandle}
                        lineMenu={Boolean(lineTopics) && !readOnly}
                        currentMatchId={currentMatchId}
                        readingPosition={readingPosition}
                        messages={filteredTranscript}
                        query={transcriptQuery}
                        readOnly={readOnly}
                        scrollRef={transcriptScrollRef}
                        segmentById={displaySegmentById}
                        showIssues={filtersOpen || qualityOnly}
                        speakerById={speakerById}
                      />
                    ) : preview.length > 0 ? (
                      <LiveTranscriptPreview segments={preview} />
                    ) : isVideoProcessing ? (
                      <Empty className="min-h-48 border-0 p-4">
                        <EmptyHeader>
                          <EmptyTitle>
                            {t("Your transcript is on its way")}
                          </EmptyTitle>
                          <EmptyDescription>
                            {t(
                              "Text appears here as the recording is transcribed."
                            )}
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    ) : (
                      <Empty className="min-h-48 border-0 p-4">
                        <EmptyHeader>
                          <EmptyTitle>{t("No transcript yet")}</EmptyTitle>
                          <EmptyDescription>
                            {t(
                              "The transcript will appear here after video processing starts."
                            )}
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>
            </div>
          </Workbench.Canvas>
          <Workbench.Inspector
            className="-m-1.5 p-1.5 ps-5"
            title={t("Transcript tools")}
          >
            <Inspector
              onValueChange={(page) => {
                setViewPicked(true)
                if (page === "notes") {
                  setWorkspaceView("review")
                } else if (
                  page === "insights" ||
                  page === "speakers" ||
                  page === "details" ||
                  page === "processing" ||
                  page === "topics"
                ) {
                  setWorkspaceView(page)
                }
              }}
              value={inspectorPage}
            >
              <Inspector.Rail>
                {processingStatus ? (
                  <Inspector.Tab
                    label={t("Transcript post-processing")}
                    value="processing"
                  >
                    <ListChecks />
                  </Inspector.Tab>
                ) : null}
                {topicsPanel ? (
                  <Inspector.Tab label={t("Topics")} value="topics">
                    <TopicIcon />
                  </Inspector.Tab>
                ) : null}
                <Inspector.Tab label={t("Summary")} value="insights">
                  <Sparkles />
                </Inspector.Tab>
                <Inspector.Tab label={t("Speakers")} value="speakers">
                  <Users />
                </Inspector.Tab>
                <Inspector.Tab label={t("Notes")} value="notes">
                  <Bookmark />
                </Inspector.Tab>
                <Inspector.RailSeparator />
                <Inspector.Tab label={t("Transcript details")} value="details">
                  <Clock3 />
                </Inspector.Tab>
              </Inspector.Rail>
              <Inspector.Panel>
                {mediaKind !== "none" ? (
                  <div className="shrink-0">
                    <Card className="shrink-0 border-0 bg-transparent shadow-none ring-0">
                      <CardContent className="flex flex-col gap-3 px-3 pt-3 pb-1">
                        {mediaKind === "video" ? (
                          <>
                            {snapshot.videoUpload?.playbackUrl ? (
                              <div className="flex items-center justify-between gap-2">
                                {videoHidden ? (
                                  <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <Button
                                      aria-label={
                                        mediaPlaying ? t("Pause") : t("Play")
                                      }
                                      onClick={() => {
                                        const media = videoRef.current
                                        if (!media) return
                                        if (media.paused) void media.play()
                                        else media.pause()
                                      }}
                                      size="icon-sm"
                                      variant="outline"
                                    >
                                      {mediaPlaying ? <Pause /> : <Play />}
                                    </Button>
                                    <Soundwave
                                      barWidth={3}
                                      className="min-w-0 flex-1 text-primary"
                                      height={28}
                                      label={t("Audio playback")}
                                      paused={!mediaPlaying}
                                      state={mediaPlaying ? "speaking" : "idle"}
                                      variant="bars"
                                    />
                                    <span className="text-xs text-muted-foreground tabular-nums">
                                      {formatVideoTimestamp(currentTimeMs)}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-xs font-medium text-muted-foreground">
                                    {t("Recording")}
                                  </span>
                                )}
                                <Button
                                  onClick={() => setVideoHidden(!videoHidden)}
                                  size="sm"
                                  variant="ghost"
                                >
                                  {videoHidden ? (
                                    <Eye data-icon="inline-start" />
                                  ) : (
                                    <EyeOff data-icon="inline-start" />
                                  )}
                                  {videoHidden
                                    ? t("Show video")
                                    : t("Hide video")}
                                </Button>
                              </div>
                            ) : null}
                            <div
                              className={cn(
                                "overflow-hidden rounded-xl bg-muted",
                                videoHidden &&
                                  snapshot.videoUpload?.playbackUrl &&
                                  "hidden"
                              )}
                            >
                              {snapshot.videoUpload?.playbackUrl ? (
                                <video
                                  className="block aspect-video w-full bg-muted object-contain"
                                  controls
                                  onError={() => {
                                    setMediaPlaying(false)
                                    setSpeakerSample(null)
                                    onVideoPlaybackError(
                                      "The video link expired or the stored video is unavailable."
                                    )
                                  }}
                                  onLoadedMetadata={(event) => {
                                    if (
                                      Number.isFinite(
                                        event.currentTarget.duration
                                      )
                                    )
                                      onVideoDurationChange(
                                        Math.round(
                                          event.currentTarget.duration * 1000
                                        )
                                      )
                                  }}
                                  onEnded={() => {
                                    setMediaPlaying(false)
                                    setSpeakerSample(null)
                                  }}
                                  onPause={() => setMediaPlaying(false)}
                                  onPlay={() => setMediaPlaying(true)}
                                  onTimeUpdate={(event) => {
                                    const current = Math.round(
                                      event.currentTarget.currentTime * 1000
                                    )
                                    onCurrentTimeChange(current)
                                    // Ignore updates from before the sample
                                    // seek landed: the old position may lie
                                    // past the sample end.
                                    if (
                                      speakerSample &&
                                      !event.currentTarget.seeking &&
                                      current >= speakerSample.endOffsetMs &&
                                      current <=
                                        speakerSample.endOffsetMs + 3000
                                    ) {
                                      event.currentTarget.pause()
                                      setSpeakerSample(null)
                                    }
                                  }}
                                  playsInline
                                  preload="metadata"
                                  ref={videoRef}
                                  src={snapshot.videoUpload.playbackUrl}
                                />
                              ) : (
                                <div className="flex aspect-video flex-col items-center justify-center gap-2 px-6 text-center text-muted-foreground">
                                  <FileVideo aria-hidden="true" />
                                  <p className="text-xs">
                                    {t(
                                      "The video will be available here once the upload has finished."
                                    )}
                                  </p>
                                </div>
                              )}
                            </div>

                            {inspectorPage === "speakers" &&
                            !videoHidden &&
                            snapshot.videoUpload?.playbackUrl ? (
                              <div
                                className="flex flex-wrap justify-end gap-2"
                                ref={setCaptionPlayerActionSlot}
                              />
                            ) : null}
                            {videoPlaybackError ? (
                              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                                <p className="font-medium">
                                  {t("Playback unavailable")}
                                </p>
                                <p className="mt-1">{t(videoPlaybackError)}</p>
                                <Button
                                  className="mt-2"
                                  onClick={() => void onRefreshPlayback()}
                                  size="sm"
                                  variant="outline"
                                >
                                  <RefreshCw data-icon="inline-start" />{" "}
                                  {t("Refresh link")}
                                </Button>
                              </div>
                            ) : null}
                          </>
                        ) : mediaKind === "audio" ? (
                          <>
                            {recordings.length > 1 ? (
                              <Select
                                items={recordings.map((recording, index) => ({
                                  value: recording.id,
                                  label: t("Recording {value0}", {
                                    value0: index + 1,
                                  }),
                                }))}
                                onValueChange={(value) =>
                                  setSelectedRecordingId(value ?? "")
                                }
                                value={selectedRecordingId}
                              >
                                <SelectTrigger
                                  aria-label={t("Select source recording")}
                                >
                                  <SelectValue
                                    placeholder={t("Select recording")}
                                  />
                                </SelectTrigger>
                                <SelectContent>
                                  {recordings.map((recording, index) => (
                                    <SelectItem
                                      key={recording.id}
                                      value={recording.id}
                                    >
                                      {t("Recording {value0}", {
                                        value0: index + 1,
                                      })}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : null}
                            <div className="rounded-xl bg-muted/40 p-3">
                              {audioSourceURL ? (
                                <>
                                  <audio
                                    className="hidden"
                                    onEnded={() => {
                                      setMediaPlaying(false)
                                      setSpeakerSample(null)
                                    }}
                                    onError={() => {
                                      setMediaPlaying(false)
                                      setSpeakerSample(null)
                                      setAudioSource((current) =>
                                        current?.recordingId ===
                                        effectiveRecordingId
                                          ? {
                                              ...current,
                                              url: "",
                                              error:
                                                "The source recording could not be decoded.",
                                            }
                                          : current
                                      )
                                    }}
                                    onLoadedMetadata={(event) => {
                                      if (
                                        Number.isFinite(
                                          event.currentTarget.duration
                                        )
                                      )
                                        setAudioDurationMs(
                                          Math.round(
                                            event.currentTarget.duration * 1000
                                          )
                                        )
                                    }}
                                    onPause={() => setMediaPlaying(false)}
                                    onPlay={() => setMediaPlaying(true)}
                                    onTimeUpdate={(event) => {
                                      const current = Math.round(
                                        event.currentTarget.currentTime * 1000
                                      )
                                      onCurrentTimeChange(current)
                                      // Ignore updates from before the sample
                                      // seek landed: the old position may lie
                                      // past the sample end.
                                      if (
                                        speakerSample &&
                                        !event.currentTarget.seeking &&
                                        current >= speakerSample.endOffsetMs &&
                                        current <=
                                          speakerSample.endOffsetMs + 3000
                                      ) {
                                        event.currentTarget.pause()
                                        setSpeakerSample(null)
                                      }
                                    }}
                                    preload="metadata"
                                    ref={audioRef}
                                    src={audioSourceURL}
                                  />
                                  <MediaPlayerBar
                                    durationMs={audioDurationMs}
                                    mediaRef={audioRef}
                                    onSeek={jumpTo}
                                    playing={mediaPlaying}
                                    segments={playerSegments}
                                  />
                                </>
                              ) : (
                                <div className="flex min-h-20 items-center justify-center text-center text-xs text-muted-foreground">
                                  {audioPlaybackError ||
                                    (selectedRecording
                                      ? t("Loading the recording…")
                                      : t(
                                          "Record source audio to enable playback."
                                        ))}
                                </div>
                              )}
                            </div>
                            {inspectorPage === "speakers" &&
                            snapshot.liveFrames &&
                            audioSourceURL ? (
                              <div
                                className="flex flex-wrap justify-end gap-2"
                                ref={setCaptionPlayerActionSlot}
                              />
                            ) : null}
                          </>
                        ) : (
                          <div className="flex min-h-20 items-center gap-3 rounded-xl border border-dashed border-border bg-muted/20 px-4 text-xs text-muted-foreground">
                            <FileText
                              aria-hidden="true"
                              className="size-4 shrink-0"
                            />
                            <p>
                              {t(
                                "This session has no recording. The transcript remains fully editable and exportable."
                              )}
                            </p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                ) : null}
                <Inspector.Page value="insights">
                  {inspectorPage === "insights" ? (
                    <>
                      <Card
                        className={cn(
                          "min-w-0 gap-0 border-0 bg-transparent py-0 shadow-none ring-0",
                          false
                        )}
                      >
                        <TranscriptionSummaryReadingView
                          actions={
                            <Toolbar aria-label={t("Summary actions")}>
                              <Toolbar.Button
                                disabled={
                                  standardLoading ||
                                  insightsProcessing ||
                                  !snapshot.segments.length
                                }
                                label={t(
                                  insightsReady
                                    ? "Adjust summary"
                                    : "Generate summary"
                                )}
                                onClick={() => setSummarySetupOpen(true)}
                              >
                                <Pencil />
                              </Toolbar.Button>
                              <Toolbar.Button
                                disabled={
                                  !snapshot.segments.length ||
                                  !insightsReady ||
                                  standardLoading
                                }
                                label={t("Download")}
                                onClick={() => openExport(true)}
                              >
                                <Download />
                              </Toolbar.Button>
                              {insightsReady ? (
                                <Toolbar.Button
                                  label={t("Use in workflow")}
                                  onClick={() => void openWorkflowDialog()}
                                >
                                  <GitBranch />
                                </Toolbar.Button>
                              ) : null}
                            </Toolbar>
                          }
                          insights={insights}
                          processing={insightsProcessing}
                          chapters={validInsightChapters}
                          hiddenChapterCount={hiddenInsightChapterCount}
                          canSeek={canSeek}
                          onSeek={(offsetMs) => {
                            seekTo(offsetMs)
                          }}
                          onCreate={() => setSummarySetupOpen(true)}
                          createDisabled={
                            standardLoading ||
                            insightsProcessing ||
                            !snapshot.segments.length
                          }
                          onCopyActions={() => void copyActionItems()}
                          actionsCopied={actionItemsCopied}
                          speakerNames={snapshot.speakers
                            .flatMap((speaker) => [
                              speaker.displayName,
                              speaker.label,
                            ])
                            .filter((name): name is string => Boolean(name))}
                          languageLabel={
                            summaryLanguage === "auto"
                              ? ""
                              : (insightLanguageOptions.find(
                                  (option) => option.value === summaryLanguage
                                )?.label ?? summaryLanguage)
                          }
                          review={
                            <>
                              {(insights.customization?.excludedSegmentIds
                                ?.length ?? 0) > 0 ? (
                                <p className="text-xs text-muted-foreground">
                                  {t("{value0} passages left out by you", {
                                    value0:
                                      insights.customization?.excludedSegmentIds
                                        ?.length ?? 0,
                                  })}
                                </p>
                              ) : null}
                              <SummaryOmissionReview
                                compact
                                omissions={
                                  insights.customization?.automaticOmissions ??
                                  []
                                }
                                restoredIds={restoredSummaryIds}
                                disabled={insightsProcessing}
                                onRestore={restoreSummaryPassages}
                              />
                            </>
                          }
                        />
                      </Card>
                    </>
                  ) : null}
                </Inspector.Page>
                {processingStatus ? (
                  <Inspector.Page value="processing">
                    <div className="shrink-0 p-3">{processingStatus}</div>
                  </Inspector.Page>
                ) : null}
                {topicsPanel ? (
                  <Inspector.Page value="topics">
                    <div className="shrink-0">
                      <TranscriptTopicToolsContext.Provider value={topicTools}>
                        {topicsPanel}
                      </TranscriptTopicToolsContext.Provider>
                    </div>
                  </Inspector.Page>
                ) : null}
                <Inspector.Page value="speakers">
                  {inspectorPage === "speakers" ? (
                    <>
                      {speakerSummaries.length > 0 ? (
                        <Card
                          className={cn(
                            "shrink-0 border-0 bg-transparent shadow-none ring-0",
                            false
                          )}
                        >
                          <CardHeader className="gap-1 px-4 py-4">
                            <div className="flex items-center justify-between gap-2">
                              <CardTitle className="flex items-center gap-2 text-sm">
                                <Users className="size-4 text-primary" />{" "}
                                {t("Speakers")}
                              </CardTitle>
                              <div className="flex items-center gap-1">
                                <span
                                  className="contents"
                                  ref={setCaptionActionSlot}
                                />
                                <Button
                                  onClick={() => setIdentifyOpen(true)}
                                  size="icon-sm"
                                  title={t("Identify speaker names with AI")}
                                  variant="outline"
                                >
                                  <Sparkles />
                                </Button>
                                <Button
                                  onClick={() => {
                                    setMergeSourceId("")
                                    setMergeTargetId("")
                                    setMergeOpen(true)
                                  }}
                                  size="icon-sm"
                                  title={t("Merge speakers")}
                                  variant="outline"
                                >
                                  <GitMerge />
                                </Button>
                                {speakerSeparation ? (
                                  <Button
                                    aria-label={t("Separate speakers again")}
                                    disabled={speakerSeparation.running}
                                    onClick={speakerSeparation.onRunAgain}
                                    size="icon-sm"
                                    title={t("Separate speakers again")}
                                    variant="outline"
                                  >
                                    <RefreshCw />
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                            <CardDescription>
                              {t("{value0} voices in this recording", {
                                value0: speakerSummaries.length,
                              })}
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="flex flex-col gap-2 px-4 pb-4">
                            {speakerNotice}
                            {mediaKind === "video" || snapshot.liveFrames ? (
                              <SpeakerVideoCaptions
                                currentTimeMs={currentTimeMs}
                                actionSlot={captionActionSlot}
                                playerActionSlot={captionPlayerActionSlot}
                                captureVideoPosition={() => {
                                  // A live TV capture plays its audio recording; the
                                  // still image of that moment is read.
                                  const media =
                                    mediaKind === "audio"
                                      ? audioRef.current
                                      : videoRef.current
                                  media?.pause()
                                  return media
                                    ? Math.round(media.currentTime * 1000)
                                    : currentTimeMs
                                }}
                                key={snapshot.session.id}
                                sessionId={snapshot.session.id}
                                available={
                                  (snapshot.videoUpload?.status ===
                                    "completed" &&
                                    !!snapshot.videoUpload?.playbackUrl) ||
                                  !!snapshot.liveFrames
                                }
                                speakers={snapshot.speakers}
                                onSpeakersChange={(speakers) =>
                                  updateSnapshot((current) => ({
                                    ...current,
                                    speakers,
                                  }))
                                }
                                onSeek={(offsetMs) => seekTo(offsetMs, false)}
                                onRunChange={setCaptionRun}
                                selectedImage={selectedCaptionImage}
                                onSelectImage={setSelectedCaptionImage}
                                onResolveSuggestion={resolveSpeakerSuggestion}
                              />
                            ) : null}
                            <div className="space-y-2">
                              {speakerSummaries.map((summary) => {
                                const name = speakerName(summary.speaker)
                                const playing =
                                  speakerSample?.speakerId ===
                                  summary.speaker.id
                                const canPlay =
                                  canSeek &&
                                  summary.sampleStartMs !== null &&
                                  summary.sampleEndMs !== null
                                return (
                                  <div
                                    className="rounded-xl bg-muted/30 p-3"
                                    key={summary.speaker.id}
                                  >
                                    <div className="flex min-w-0 items-start gap-2.5">
                                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                                        {speakerInitials(name)}
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <div className="flex min-w-0 items-center gap-2">
                                          <span className="min-w-0 truncate text-xs font-medium text-foreground">
                                            {name}
                                          </span>

                                          {summary.speaker.nameSource ===
                                          "ai" ? (
                                            <Badge
                                              className="shrink-0 text-[9px]"
                                              title={
                                                summary.speaker
                                                  .suggestionEvidence ||
                                                "Named by AI"
                                              }
                                              variant="secondary"
                                            >
                                              <Sparkles className="size-2.5" />{" "}
                                              {t("Suggested")}
                                            </Badge>
                                          ) : null}
                                        </div>

                                        <p className="mt-1 text-[11px] text-muted-foreground">
                                          {t("{value0} speaking time", {
                                            value0: formatVideoDuration(
                                              summary.speakingMs
                                            ),
                                          })}
                                        </p>
                                        {summary.sampleText ? (
                                          <p className="mt-2 line-clamp-2 text-[11px] leading-4 text-muted-foreground">
                                            “{summary.sampleText}”
                                          </p>
                                        ) : null}
                                      </div>
                                      <div className="flex shrink-0 items-center gap-1">
                                        <Button
                                          aria-label={
                                            playing
                                              ? t("Stop sample for {value0}", {
                                                  value0: name,
                                                })
                                              : t("Play sample for {value0}", {
                                                  value0: name,
                                                })
                                          }
                                          disabled={!canPlay}
                                          onClick={() =>
                                            playSpeakerSample(summary)
                                          }
                                          size="icon-sm"
                                          variant={
                                            playing ? "default" : "outline"
                                          }
                                        >
                                          {playing ? <Pause /> : <Play />}
                                        </Button>
                                        <Button
                                          aria-label={t("Rename {value0}", {
                                            value0: name,
                                          })}
                                          disabled={readOnly}
                                          onClick={() =>
                                            onRenameSpeaker(summary.speaker)
                                          }
                                          size="icon-sm"
                                          variant="ghost"
                                        >
                                          <Pencil />
                                        </Button>
                                      </div>
                                    </div>
                                    {summary.speaker.suggestedName ? (
                                      <div className="mt-2 flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3">
                                        <div className="min-w-0 text-xs">
                                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                                            <p className="min-w-0 text-sm font-medium break-words">
                                              {t("Maybe")}{" "}
                                              {summary.speaker.suggestedName}
                                            </p>
                                            <Badge size="sm" variant="info">
                                              {typeof summary.speaker
                                                .suggestionConfidence ===
                                                "number" &&
                                              Number.isFinite(
                                                summary.speaker
                                                  .suggestionConfidence
                                              )
                                                ? `${t("Confidence")} · ${Math.round(Math.min(1, Math.max(0, summary.speaker.suggestionConfidence)) * 100)}%`
                                                : t("Confidence unavailable")}
                                            </Badge>
                                          </div>
                                          {summary.speaker
                                            .suggestionEvidence ? (
                                            <p className="mt-1 line-clamp-3 text-muted-foreground">
                                              {
                                                summary.speaker
                                                  .suggestionEvidence
                                              }
                                            </p>
                                          ) : null}
                                          {mediaKind === "video" &&
                                          captionRun ? (
                                            <div className="mt-2 flex flex-wrap gap-1">
                                              {captionRun.results
                                                .filter(
                                                  (result) =>
                                                    result.speakerId ===
                                                      summary.speaker.id &&
                                                    result.name ===
                                                      summary.speaker
                                                        .suggestedName
                                                )
                                                .flatMap(
                                                  (result) =>
                                                    result.frameIndices
                                                )
                                                .filter(
                                                  (index, position, indices) =>
                                                    indices.indexOf(index) ===
                                                    position
                                                )
                                                .map((index) => {
                                                  const frame =
                                                    captionRun.frames[index]
                                                  if (!frame) return null
                                                  return (
                                                    <Button
                                                      key={index}
                                                      size="sm"
                                                      variant="secondary"
                                                      aria-label={t(
                                                        "Video caption at {value0}: {value1}",
                                                        {
                                                          value0:
                                                            formatVideoDuration(
                                                              frame.offsetMs
                                                            ),
                                                          value1:
                                                            summary.speaker
                                                              .suggestedName ??
                                                            "",
                                                        }
                                                      )}
                                                      onClick={() =>
                                                        setSelectedCaptionImage(
                                                          {
                                                            runId:
                                                              captionRun.id,
                                                            index,
                                                          }
                                                        )
                                                      }
                                                    >
                                                      <ImageIcon data-icon="inline-start" />
                                                      {formatVideoDuration(
                                                        frame.offsetMs
                                                      )}
                                                    </Button>
                                                  )
                                                })}
                                            </div>
                                          ) : null}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                          <Button
                                            disabled={readOnly}
                                            onClick={() =>
                                              void resolveSpeakerSuggestion(
                                                summary.speaker,
                                                true
                                              )
                                            }
                                            size="sm"
                                          >
                                            <Check data-icon="inline-start" />
                                            {t("Accept")}
                                          </Button>
                                          <Button
                                            disabled={readOnly}
                                            onClick={() =>
                                              void resolveSpeakerSuggestion(
                                                summary.speaker,
                                                false
                                              )
                                            }
                                            size="sm"
                                            variant="ghost"
                                          >
                                            {t("Discard")}
                                          </Button>
                                        </div>
                                      </div>
                                    ) : null}
                                  </div>
                                )
                              })}
                            </div>
                          </CardContent>
                        </Card>
                      ) : workspaceView === "speakers" ? (
                        <Card className="shrink-0 border-0 bg-transparent shadow-none ring-0">
                          <CardHeader className="gap-1 px-4 py-4">
                            <CardTitle className="flex items-center gap-2 text-sm">
                              <Users className="size-4 text-primary" />{" "}
                              {t("Speakers")}
                            </CardTitle>
                            <CardDescription>
                              {speakerSeparation?.running
                                ? t("Speakers are being recognized…")
                                : t("There are no speaker names yet.")}
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="flex flex-col items-start gap-3 px-4 pb-4 text-xs text-muted-foreground">
                            {speakerSeparation?.running ? (
                              <Spinner />
                            ) : (
                              t(
                                "You can still read, edit, and download the conversation."
                              )
                            )}
                            {speakerSeparation && !speakerSeparation.running ? (
                              <Button
                                onClick={speakerSeparation.onRunAgain}
                                size="sm"
                                variant="outline"
                              >
                                <RefreshCw data-icon="inline-start" />
                                {t("Separate speakers again")}
                              </Button>
                            ) : null}
                          </CardContent>
                        </Card>
                      ) : null}
                    </>
                  ) : null}
                </Inspector.Page>
                <Inspector.Page value="notes">
                  {inspectorPage === "notes" ? (
                    <>
                      <Card className="border-0 bg-transparent shadow-none ring-0">
                        <CardHeader className="gap-1 px-4 py-4">
                          <CardTitle className="flex items-center gap-2 text-sm">
                            <Bookmark className="size-4 text-primary" />{" "}
                            {t("Notes")}
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="flex min-h-0 flex-1 flex-col px-4 pb-4">
                          {annotations.length > 0 ? (
                            <ScrollArea
                              className="min-h-0 flex-1"
                              contentClassName="space-y-2 pr-1"
                            >
                              {annotations.map((annotation) => (
                                <div
                                  className="rounded-lg bg-muted/40 p-2.5"
                                  key={annotation.id}
                                >
                                  <div className="flex items-start gap-2">
                                    <button
                                      className="font-mono text-[11px] text-primary hover:underline"
                                      disabled={!canSeek}
                                      onClick={() =>
                                        seekTo(annotation.startOffsetMs)
                                      }
                                      type="button"
                                    >
                                      {formatVideoTimestamp(
                                        annotation.startOffsetMs
                                      )}
                                    </button>
                                    <Badge variant="outline">
                                      {annotation.kind === "bookmark"
                                        ? t("Bookmark")
                                        : t("Comment")}
                                    </Badge>
                                    <Button
                                      className="ml-auto"
                                      aria-label={t("Delete note")}
                                      onClick={() =>
                                        void deleteAnnotation(annotation)
                                      }
                                      size="icon-sm"
                                      variant="ghost"
                                    >
                                      <Trash2 />
                                    </Button>
                                  </div>
                                  {annotation.note ? (
                                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                                      {annotation.note}
                                    </p>
                                  ) : null}
                                  <Button
                                    className="mt-2"
                                    onClick={() =>
                                      void copyTimestampLink(
                                        annotation.startOffsetMs
                                      )
                                    }
                                    size="sm"
                                    variant="ghost"
                                  >
                                    <Copy data-icon="inline-start" />{" "}
                                    {t("Copy link to this moment")}
                                  </Button>
                                </div>
                              ))}
                            </ScrollArea>
                          ) : (
                            <p className="text-xs text-muted-foreground">
                              {t(
                                "Bookmark a line or add a comment while reviewing."
                              )}
                            </p>
                          )}
                        </CardContent>
                      </Card>
                    </>
                  ) : null}
                </Inspector.Page>
                <Inspector.Page value="details">
                  {inspectorPage === "details" ? (
                    <>
                      <Card
                        className={cn(
                          "shrink-0 border-0 bg-transparent shadow-none ring-0",
                          false
                        )}
                      >
                        <CardHeader className="gap-1 px-4 py-4">
                          <CardTitle className="text-sm">
                            {t("At a glance")}
                          </CardTitle>
                          <CardDescription>
                            {t("Transcript settings and coverage")}
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-2 px-4 pb-4 text-xs text-muted-foreground">
                          {snapshot.videoUpload?.fileName ? (
                            <div className="flex items-center justify-between gap-3">
                              <span>{t("File")}</span>
                              <span
                                className="max-w-48 truncate font-medium text-foreground"
                                title={snapshot.videoUpload.fileName}
                              >
                                {snapshot.videoUpload.fileName}
                              </span>
                            </div>
                          ) : null}
                          <div className="flex items-center justify-between gap-3">
                            <span>{t("Language")}</span>
                            <span className="font-medium text-foreground">
                              {snapshot.session.language}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <span>{t("Messages")}</span>
                            <span className="font-medium text-foreground">
                              {transcript.length}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <span className="flex items-center gap-1.5">
                              <Users className="size-3.5" /> {t("Speakers")}
                            </span>
                            <span className="font-medium text-foreground">
                              {snapshot.speakers.length || "Not separated"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <span>{t("Grammar")}</span>
                            <span className="font-medium text-foreground">
                              {snapshot.session.polishStatus === "completed"
                                ? t("Available")
                                : snapshot.session.polishStatus === "failed"
                                  ? t("Failed")
                                  : snapshot.session.polishStatus ===
                                      "processing"
                                    ? t("Processing")
                                    : t("Not requested")}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <span className="flex items-center gap-1.5">
                              <Clock3 className="size-3.5" /> {t("Duration")}
                            </span>
                            <span className="font-medium text-foreground tabular-nums">
                              {displayDurationMs
                                ? formatVideoDuration(displayDurationMs)
                                : "—"}
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    </>
                  ) : null}
                </Inspector.Page>
              </Inspector.Panel>
            </Inspector>
          </Workbench.Inspector>
        </Workbench>
      </div>

      <Dialog open={workflowDialogOpen} onOpenChange={setWorkflowDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {t("Use transcript insights in a workflow")}
            </DialogTitle>
            <DialogDescription>
              {t(
                "Choose a saved workflow and review its inputs. The run receives this transcript, its summary, topics, chapters, and action items."
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {workflowLoading ? (
              <p className="text-sm text-muted-foreground">
                {t("Loading workflows…")}
              </p>
            ) : workflowChoices.length === 0 ? (
              workflowError ? null : (
                <p className="text-sm text-muted-foreground">
                  {t("No saved workflows are available. Create one in")}{" "}
                  <Link
                    className="text-primary underline"
                    href="/agents?tab=routines"
                  >
                    {t("Agent workflows")}
                  </Link>
                  .
                </p>
              )
            ) : (
              <div className="space-y-4">
                <Select
                  items={workflowChoices.map((item) => ({
                    value: item.id,
                    label: item.name,
                  }))}
                  onValueChange={(value) => {
                    const next = workflowChoices.find(
                      (item) => item.id === value
                    )
                    setWorkflowId(value ?? "")
                    setWorkflowFields(
                      next
                        ? transcriptionWorkflowPrefill(next, workflowSource())
                        : {}
                    )
                    setWorkflowRunId("")
                    setWorkflowError("")
                  }}
                  value={workflowId}
                >
                  <SelectTrigger aria-label={t("Workflow")} className="w-full">
                    <SelectValue placeholder={t("Choose a workflow")} />
                  </SelectTrigger>
                  <SelectContent>
                    {workflowChoices.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedWorkflow?.description ? (
                  <p className="text-xs text-muted-foreground">
                    {selectedWorkflow.description}
                  </p>
                ) : null}
                {workflowInputFields.map((name) => (
                  <label className="block space-y-1.5" key={name}>
                    <span className="text-xs font-medium">{name}</span>
                    <Textarea
                      onChange={(event) =>
                        setWorkflowFields((current) => ({
                          ...current,
                          [name]: event.target.value,
                        }))
                      }
                      rows={name.toLowerCase().includes("transcript") ? 6 : 3}
                      value={workflowFields[name] ?? ""}
                    />
                  </label>
                ))}
                {workflowInputFields.length === 0 ? (
                  <p className="rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
                    {t(
                      "This workflow has no named input fields. It receives the structured transcript context directly."
                    )}
                  </p>
                ) : null}
                {workflowTranscriptTruncated ? (
                  <p className="text-xs text-amber-600 dark:text-amber-300">
                    {t("The transcript exceeds")}{" "}
                    {TRANSCRIPTION_WORKFLOW_TRANSCRIPT_LIMIT.toLocaleString(
                      locale
                    )}{" "}
                    {t(
                      "characters. The run includes the opening excerpt and all generated insights."
                    )}
                  </p>
                ) : null}
                {selectedWorkflow?.visibility === "workspace" ? (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "Workspace members can inspect this workflow run and its input."
                    )}
                  </p>
                ) : null}
              </div>
            )}
            {workflowError ? (
              <p className="text-sm text-destructive" role="alert">
                {t(workflowError)}
              </p>
            ) : null}
            {workflowRunId ? (
              <p className="text-sm" role="status">
                {t("Workflow started.")}{" "}
                <Link
                  className="text-primary underline"
                  href={
                    "/agents?tab=tasks&run=" + encodeURIComponent(workflowRunId)
                  }
                >
                  {t("Open run")}
                </Link>
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button
              onClick={() => setWorkflowDialogOpen(false)}
              variant="outline"
            >
              {workflowRunId ? t("Done") : t("Cancel")}
            </Button>
            {!workflowRunId && workflowChoices.length > 0 ? (
              <Button
                disabled={
                  readOnly || !workflowId || workflowLoading || workflowRunning
                }
                onClick={() => void runInsightWorkflow()}
              >
                {workflowRunning ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <GitBranch data-icon="inline-start" />
                )}{" "}
                {t("Start workflow")}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {lineTopics && !readOnly ? (
        <LineCorrectionMenu
          onError={onError}
          onSpeakerFromHere={(line) =>
            setSpeakerRangeFrom({
              startOffsetMs: line.startOffsetMs,
              speakerKey: line.speakerKey,
            })
          }
          onTopics={lineTopics.onTopics}
          sessionId={lineTopics.sessionId}
          openerRef={openLineMenuRef}
          topics={lineTopics.topics}
        />
      ) : null}
      {speakerRangeFrom ? (
        <SpeakerRangeDialog
          currentSpeaker={
            speakerRangeFrom
              ? speakerById.get(speakerRangeFrom.speakerKey)
              : undefined
          }
          fromMs={speakerRangeFrom?.startOffsetMs ?? 0}
          onDone={() => void reloadSnapshot().catch(() => undefined)}
          onOpenChange={(open) => {
            if (!open) setSpeakerRangeFrom(null)
          }}
          open={speakerRangeFrom !== null}
          sessionId={snapshot.session.id}
          speakers={snapshot.speakers}
          untilMs={
            speakerRangeFrom && lineTopics
              ? topicAt(lineTopics.topics, speakerRangeFrom.startOffsetMs)
                  ?.endedOffsetMs
              : undefined
          }
        />
      ) : null}

      <Dialog
        open={Boolean(annotationTarget)}
        onOpenChange={(open) => {
          if (!open && !annotationSaving) setAnnotationTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {annotationKind === "bookmark"
                ? t("Add bookmark")
                : t("Add comment")}
            </DialogTitle>
            <DialogDescription>
              {t("This note stays linked to")}{" "}
              {annotationTarget
                ? formatVideoTimestamp(annotationTarget.startOffsetMs)
                : t("the selected moment")}{" "}
              {t("in the")} {mediaKind === "video" ? "video" : "transcript"}.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="space-y-3">
              <Select
                items={[
                  { value: "comment", label: "Comment" },
                  { value: "bookmark", label: "Bookmark" },
                ]}
                onValueChange={(value) =>
                  setAnnotationKind(
                    (value as "bookmark" | "comment") ?? "comment"
                  )
                }
                value={annotationKind}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="comment">{t("Comment")}</SelectItem>
                  <SelectItem value="bookmark">{t("Bookmark")}</SelectItem>
                </SelectContent>
              </Select>
              <Textarea
                autoFocus={annotationKind === "comment"}
                onChange={(event) => setAnnotationNote(event.target.value)}
                placeholder={
                  annotationKind === "bookmark"
                    ? t("Optional note")
                    : t("What should be reviewed here?")
                }
                value={annotationNote}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              disabled={annotationSaving}
              onClick={() => setAnnotationTarget(null)}
              variant="outline"
            >
              {t("Cancel")}
            </Button>
            <Button
              disabled={
                readOnly ||
                annotationSaving ||
                (annotationKind === "comment" && !annotationNote.trim())
              }
              onClick={() => void createAnnotation()}
            >
              {annotationSaving ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Bookmark data-icon="inline-start" />
              )}{" "}
              {t("Save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={identifyOpen}
        onOpenChange={(open) => {
          if (!open && !identifyRunning) setIdentifyOpen(false)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Identify speaker names")}</DialogTitle>
            <DialogDescription>
              {t(
                "The AI looks for introductions and direct address in the transcript. Confident names are applied, uncertain ones are shown as suggestions. Names you set yourself are never changed."
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field>
              <FieldLabel>{t("Participants (optional)")}</FieldLabel>
              <Textarea
                onChange={(event) =>
                  setIdentifyParticipants(event.target.value)
                }
                placeholder={"Anna Schmidt, Project lead\nBen Weber, Developer"}
                rows={5}
                value={identifyParticipants}
              />
              <p className="text-[11px] text-muted-foreground">
                {t(
                  "One person per line, optionally followed by a comma and a role. Without a list only names spoken in the transcript are used."
                )}
              </p>
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button
              disabled={identifyRunning}
              onClick={() => setIdentifyOpen(false)}
              variant="outline"
            >
              {t("Cancel")}
            </Button>
            <Button
              disabled={readOnly || identifyRunning}
              onClick={() => void identifySpeakers()}
            >
              {identifyRunning ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Sparkles data-icon="inline-start" />
              )}{" "}
              {t("Identify")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={mergeOpen}
        onOpenChange={(open) => {
          if (!open && !mergeSaving) setMergeOpen(false)
        }}
      >
        {mergeOpen ? (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{t("Merge speakers")}</DialogTitle>
              <DialogDescription>
                {t(
                  "All lines assigned to the source speaker will be moved to the target. Their transcript text is unchanged."
                )}
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <div className="grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-2">
                <div className="row-span-2 grid min-w-0 grid-rows-subgrid">
                  <p className="text-xs font-medium">
                    {t("Merge this speaker")}
                  </p>
                  <Select
                    items={snapshot.speakers
                      .filter((speaker) => speaker.id !== mergeTargetId)
                      .map((speaker) => ({
                        value: speaker.id,
                        label: speakerName(speaker),
                      }))}
                    onValueChange={(value) => setMergeSourceId(value ?? "")}
                    value={mergeSourceId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("Source")} />
                    </SelectTrigger>
                    <SelectContent>
                      {snapshot.speakers
                        .filter((speaker) => speaker.id !== mergeTargetId)
                        .map((speaker) => (
                          <SelectItem key={speaker.id} value={speaker.id}>
                            {speakerName(speaker)}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="row-span-2 grid min-w-0 grid-rows-subgrid">
                  <p className="text-xs font-medium">
                    {t("Keep this speaker")}
                  </p>
                  <Select
                    items={snapshot.speakers
                      .filter((speaker) => speaker.id !== mergeSourceId)
                      .map((speaker) => ({
                        value: speaker.id,
                        label: speakerName(speaker),
                      }))}
                    onValueChange={(value) => setMergeTargetId(value ?? "")}
                    value={mergeTargetId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("Target")} />
                    </SelectTrigger>
                    <SelectContent>
                      {snapshot.speakers
                        .filter((speaker) => speaker.id !== mergeSourceId)
                        .map((speaker) => (
                          <SelectItem key={speaker.id} value={speaker.id}>
                            {speakerName(speaker)}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </DialogBody>
            <DialogFooter className="grid grid-cols-[auto_minmax(0,1fr)] items-stretch *:h-auto *:min-h-11 *:py-3 *:whitespace-normal">
              <Button
                disabled={mergeSaving}
                onClick={() => setMergeOpen(false)}
                variant="outline"
              >
                {t("Cancel")}
              </Button>
              <Button
                disabled={
                  mergeSaving ||
                  !mergeSourceId ||
                  readOnly ||
                  !mergeTargetId ||
                  mergeSourceId === mergeTargetId
                }
                onClick={() => void mergeSpeakers()}
              >
                {mergeSaving ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <GitMerge data-icon="inline-start" />
                )}{" "}
                <span className="min-w-0 break-words">
                  {t("Merge speakers")}
                </span>
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  )
}

export function VideoTranscriptWorkspace(props: VideoTranscriptWorkspaceProps) {
  return <TranscriptWorkspace {...props} mediaKind="video" />
}

function LiveTranscriptPreview({
  segments,
}: {
  segments: TranscriptionVideoPreviewSegment[]
}) {
  const { t } = useTranslations()

  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
        {t("Text is appearing live. Small corrections may follow.")}
      </div>
      {segments.map((segment) => (
        <div
          className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 rounded-lg border border-border/70 px-2.5 py-3"
          key={`${segment.startOffsetMs}-${segment.endOffsetMs}-${segment.text}`}
        >
          <span className="font-mono text-[11px] text-muted-foreground">
            {formatVideoTimestamp(segment.startOffsetMs)}
          </span>
          <span className="text-sm leading-6">{segment.text}</span>
        </div>
      ))}
    </div>
  )
}
