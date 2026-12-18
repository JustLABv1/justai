"use client"
import { useVoiceOptions } from "@/components/voice-controls"
import { SpeakerLibrary } from "@/components/speaker-library"
import { ToastFeedback } from "@/components/toast-feedback"
import { usePathname, useRouter } from "next/navigation"
import { TranscriptionDeleteButton } from "@/components/transcription-delete-button"
import { TopicProtocolImportAction } from "@/components/bundestag-protocol-import"
import { TranscriptionLogButton } from "@/components/transcription-log"
import { TranscriptionDoneButton } from "@/components/transcription-done-button"

import { Spinner } from "@/components/panelui/spinner"
import { ChoiceCards } from "@/components/panelui/choice-cards"
import { Alert as PuAlert } from "@/components/panelui/alert"
import {
  useTranslations,
  useTranslatedConfig,
} from "@/components/locale-provider"

import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Bot,
  CalendarClock,
  Check,
  Copy,
  ChevronDown,
  Mic,
  MonitorUp,
  Play,
  ShieldCheck,
  Tv,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import Link from "next/link"
import { VideoTranscriptionLibrary } from "@/components/video-transcription-library"
import { LiveProcessingSettings } from "@/components/live-processing-settings"
import {
  captionEndpointChoices,
  defaultCaptionOptions,
  saveCaptionOptions,
  useStoredCaptionOptions,
  VideoCaptionSettings,
  type VideoCaptionOptions,
} from "@/components/video-caption-settings"
import { LiveTranscriptionTopics } from "@/components/live-transcription-topics"
import {
  StreamScheduleEditDialog,
  StreamSourcePicker,
  StreamWhenFields,
  chooseSitting,
  describeBundestagChannels,
  describeStreamSchedule,
  initialStreamSchedule,
  sittingNumber,
  streamScheduleProblem,
  streamSchedulePayload as buildStreamSchedulePayload,
  type StreamSchedule,
} from "@/components/livestream-setup"
import {
  TopicNotSelectedNotice,
  TopicSpeakerNotice,
  TopicSpeakerProcessingPanel,
  topicSpeakersActive,
  topicSpeakersShown,
} from "@/components/topic-speaker-notice"
import { relayChoices, type RelaySource } from "@/lib/bundestag-sources"
import { LiveTranscriptProcessingPanel } from "@/components/live-transcript-processing-panel"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import type { LiveTranscriptionSnapshot } from "@/components/live-transcription-orbit"
import { LiveTranscriptionConversationView } from "@/components/live-transcription-conversation-view"
import {
  reloadTopics,
  SupportAccessBanner,
  TopicDetectionSelect,
  TranscriptRepairMenu,
} from "@/components/transcript-owner-controls"
import type { LiveTranscriptionCaptureViewMode } from "@/components/live-transcription-source-view"
import { TranscriptionCreationFlow } from "@/components/transcription-creation-flow"
import { useReadingOffset } from "@/components/reading-position"
import {
  TranscriptWorkspace,
  useTranscriptTopicTools,
} from "@/components/transcript-workspace"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogBody,
} from "@/components/panelui/dialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/panelui/button"
import { ScrollArea } from "@/components/panelui/scroll-area"
import { Field, FieldDescription, FieldLabel } from "@/components/panelui/field"
import { Frame } from "@/components/panelui/frame"
import { Input } from "@/components/panelui/input"
import {} from "@/components/ui/page"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectGroupLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/panelui/select"
import { Switch } from "@/components/panelui/switch"
import { languageItemsFor } from "@/lib/transcription-languages"
import { cn } from "@/lib/utils"
import { APIError, api, eventStreamURL } from "@/lib/api"
import { SSETransport } from "@/lib/sse-transport"
import type { SSEConnectionState } from "@/lib/sse-transport"
import { initialRealtimeState } from "@/components/realtime-connection-status"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  mergeTranscriptionSegments,
  transcriptionJoinPath,
  upsertTranscriptionSource,
} from "@/lib/transcription"
import type {
  Endpoint,
  StreamPlanSession,
  TranscriptionJoinRequest,
  TranscriptionTopic,
  TranscriptionRecording,
  TranscriptionSegment,
  TranscriptionSession,
  TranscriptionSpeaker,
  TranscriptionSource,
  User,
} from "@/lib/types"

type Snapshot = LiveTranscriptionSnapshot

type SocketEvent = {
  type: string
  data?: Record<string, unknown>
}

type CaptureMode = "microphone" | "system-audio" | "external"
type ExternalSourceType = "stream" | "meeting-bot"
type SessionSourceChoice =
  "microphone" | "system-audio" | "stream" | "meeting-bot"
// A livestream gets its own "when & what" step; other sources go straight to options.
type WizardStepId = "source" | "setup" | "when" | "options"

const liveSessionWizardStepsMessages = {
  source: { label: "Source" },
  setup: { label: "Setup" },
  stream: { label: "Stream" },
  when: { label: "When & what" },
  options: { label: "Options" },
} as const

function isYouTubePageURL(value: string) {
  try {
    const host = new URL(value.trim()).hostname
      .toLowerCase()
      .replace(/^www\./, "")
    return [
      "youtube.com",
      "m.youtube.com",
      "youtu.be",
      "youtube-nocookie.com",
    ].includes(host)
  } catch {
    return false
  }
}

function FieldGroup({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex flex-col gap-5", className)} {...props} />
}

function DialogError({ message }: { message: string }) {
  const { t } = useTranslations()

  return (
    <Alert variant="destructive">
      <AlertTitle>{t("Live transcription needs attention")}</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}

const youtubeCaptureGuidance =
  "A YouTube watch page must be captured from the browser. Choose Browser tab or system, then select the YouTube tab and enable Share audio."

const liveSessionSourceOptionsMessages: Array<{
  key: SessionSourceChoice
  icon: LucideIcon
  label: string
  description: string
}> = [
  {
    key: "microphone",
    icon: Mic,
    label: "Microphone",
    description: "Capture an in-person conversation or your mic.",
  },
  {
    key: "system-audio",
    icon: MonitorUp,
    label: "Browser tab or system",
    description: "Capture YouTube, TV, a webinar, or another tab.",
  },
  {
    key: "stream",
    icon: Tv,
    label: "Livestream link",
    description: "Paste a livestream webpage or direct stream link.",
  },
  {
    key: "meeting-bot",
    icon: Bot,
    label: "Meeting bot",
    description: "Receive audio from Zoom, Meet, Teams, or a custom adapter.",
  },
]

function botPlatformLabel(
  platform: string,
  t: (key: string, values?: Record<string, string | number>) => string
) {
  switch (platform) {
    case "zoom":
      return "Zoom"
    case "google-meet":
      return "Google Meet"
    case "microsoft-teams":
      return "Microsoft Teams"
    case "cisco-meeting-server":
      return "Cisco Meeting Server"
    default:
      return t("Meeting bot")
  }
}

type BotSetup = {
  source: TranscriptionSource
  bot?: { platform?: string; status?: string }
  /** Present when the meeting-bot service was asked to join the meeting. */
  botJoin?: { status?: string; error?: string } | null
  token: string
  protocol: string
  ticketPath: string
  streamPath: string
  warning: string
}

// Browsers only allow getDisplayMedia while the click that asked for it is
// still "active". Callers must start this before their first await, then hand
// the stream to startCapture, which takes ownership of it.
function requestDisplayAudio(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getDisplayMedia)
    return Promise.reject(
      new Error(
        "This browser does not support browser tab or system audio capture."
      )
    )
  return navigator.mediaDevices
    .getDisplayMedia({ video: true, audio: true })
    .then((displayStream) => {
      if (displayStream.getAudioTracks().length === 0) {
        stopMediaStream(displayStream)
        throw new Error(
          "The selected tab or screen did not share audio. Enable Share audio and try again."
        )
      }
      return displayStream
    })
}

function stopMediaStream(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((track) => track.stop())
}

export function LiveTranscriptionView({
  sessionId,
  sessions,
  endpoints,
  user,
  onSessionCreated,
  onSessionsChanged,
  onStartChat,
  createSessionRequested = false,
  onCreateSessionRequestHandled,
}: {
  sessionId: string | null
  sessions: TranscriptionSession[]
  endpoints: Endpoint[]
  user: User
  onSessionCreated: (session: TranscriptionSession) => void
  onSessionsChanged: () => void
  onStartChat: (sessionId: string) => Promise<void>
  createSessionRequested?: boolean
  onCreateSessionRequestHandled?: () => void
}) {
  const router = useRouter()
  const liveSessionSourceOptions = useTranslatedConfig(
    liveSessionSourceOptionsMessages
  )
  const liveSessionWizardSteps = useTranslatedConfig(
    liveSessionWizardStepsMessages
  )

  const { t, locale } = useTranslations()
  const voice = useVoiceOptions()
  // A Bundestag sitting opens in the Bundestag area and leads back there.
  const inBundestag = (usePathname() ?? "").startsWith("/bundestag")
  const backHref = inBundestag ? "/bundestag" : "/live-transcription"
  const backLabel = inBundestag
    ? t("All Bundestag sittings")
    : t("All live sessions")

  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const processingSessionId = snapshot?.session.id
  const processingSessionStatus = snapshot?.session.status
  const processingStatus = snapshot?.liveProcessing?.status
  useEffect(() => {
    if (!processingSessionId || processingSessionStatus !== "completed") return
    const id = processingSessionId
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const refresh = async () => {
      try {
        const next = await api.get<Snapshot>(
          `/api/v1/transcription/sessions/${id}`
        )
        if (stopped) return
        setSnapshot((current) => (current?.session.id === id ? next : current))
        if (
          !next.liveProcessing ||
          next.liveProcessing.status === "completed" ||
          next.liveProcessing.status === "failed"
        )
          return
      } catch {
        /* Retry transient snapshot errors without hiding the transcript. */
      }
      if (!stopped) timer = setTimeout(() => void refresh(), 3000)
    }
    void refresh()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [processingSessionId, processingSessionStatus, processingStatus])

  // An agenda item's transcript gets its speakers in the background, shortly after the
  // item ends; follow the wait and the run so the voices appear without a reload.
  const topicSpeakersRunning =
    snapshot?.topicSpeakers?.status === "processing" ||
    (snapshot?.topicSpeakers?.status === "waiting" &&
      snapshot.topicSpeakers.stage !== "sitting")
  useEffect(() => {
    if (!processingSessionId || !topicSpeakersRunning) return
    const id = processingSessionId
    const timer = setInterval(async () => {
      try {
        const next = await api.get<Snapshot>(
          `/api/v1/transcription/sessions/${id}`
        )
        setSnapshot((current) => (current?.session.id === id ? next : current))
      } catch {
        /* Keep polling through transient errors. */
      }
    }, 5000)
    return () => clearInterval(timer)
  }, [processingSessionId, topicSpeakersRunning])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [transportStatus, setTransportStatus] =
    useState<SSEConnectionState>(initialRealtimeState)
  const [interruptionAt, setInterruptionAt] = useState<Date | null>(null)
  const [partial, setPartial] = useState("")
  const [partialSourceId, setPartialSourceId] = useState<string | null>(null)
  const [partialSpeakerId, setPartialSpeakerId] = useState<string | null>(null)
  const [level, setLevel] = useState(0)
  const [createOpen, setCreateOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [joinLinkCopied, setJoinLinkCopied] = useState(false)
  const [joinRequests, setJoinRequests] = useState<TranscriptionJoinRequest[]>(
    []
  )
  const [title, setTitle] = useState("Room session")
  const [titleEdited, setTitleEdited] = useState(false)
  const [language, setLanguage] = useState("auto")
  const botPlatformItems = useMemo(
    () =>
      [
        "generic",
        "zoom",
        "google-meet",
        "microsoft-teams",
        "cisco-meeting-server",
      ].map((value) => ({ value, label: botPlatformLabel(value, t) })),
    [t]
  )
  const languageItems = useMemo(
    () =>
      languageItemsFor(language).map((item) => ({
        ...item,
        label: t(item.label),
      })),
    [language, t]
  )
  const [recordAudio, setRecordAudio] = useState(false)
  // New transcriptions are shared with the workspace unless this is turned off.
  const [shareWithWorkspace, setShareWithWorkspace] = useState(true)
  const [selectedEndpoint, setSelectedEndpoint] = useState("")
  // Set once the user switches speaker separation themselves; no preset after that.
  const [speakerChoiceMade, setSpeakerChoiceMade] = useState(false)
  const [selectedDiarizationEndpoint, setSelectedDiarizationEndpoint] =
    useState("")
  const [selectedGrammarEndpoint, setSelectedGrammarEndpoint] = useState("")
  // Speaker names read from on-screen captions of a TV stream after separation.
  const [captionOptions, setCaptionOptions] =
    useState<VideoCaptionOptions | null>(null)
  useStoredCaptionOptions(setCaptionOptions)
  const [starting, setStarting] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [deviceLabel, setDeviceLabel] = useState("")
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [captureMode, setCaptureMode] = useState<CaptureMode>("microphone")
  const [externalSourceType, setExternalSourceType] =
    useState<ExternalSourceType>("stream")
  const [createStep, setCreateStep] = useState(0)
  // A sitting (and topics) chosen elsewhere, e.g. in the Bundestag calendar; applied
  // once the Bundestag stream's plan is loaded.
  const [sittingPrefill, setSittingPrefill] = useState<{
    sitting: number
    topicKeys: string[]
  } | null>(null)
  const [streamDialogOpen, setStreamDialogOpen] = useState(false)
  // Empty means "use the suggestion" (relay source or the checked stream's name).
  const [streamName, setStreamName] = useState("")
  const [streamRelayName, setStreamRelayName] = useState("")
  const [streamURL, setStreamURL] = useState("")
  const [streamSchedule, setStreamSchedule] = useState<StreamSchedule>(
    initialStreamSchedule
  )
  const [topics, setTopics] = useState<TranscriptionTopic[]>([])
  const [topicNotice, setTopicNotice] = useState<TranscriptionTopic | null>(
    null
  )
  const topicsRef = useRef<TranscriptionTopic[]>([])
  const topicsSessionId = snapshot?.session.id
  useEffect(() => {
    topicsRef.current = topics
  }, [topics])
  useEffect(() => {
    if (!topicsSessionId) return
    let cancelled = false
    void api
      .get<{ topics: TranscriptionTopic[] }>(
        `/api/v1/transcription/sessions/${topicsSessionId}/topics`
      )
      .then((result) => {
        if (!cancelled) setTopics(result.topics)
      })
      .catch(() => {
        if (!cancelled) setTopics([])
      })
    return () => {
      cancelled = true
    }
  }, [topicsSessionId])
  const [editingSchedule, setEditingSchedule] =
    useState<TranscriptionSource | null>(null)
  const [streamStarting, setStreamStarting] = useState(false)
  const [streamCheck, setStreamCheck] = useState<{
    url: string
    name?: string
    error?: string
    plan?: StreamPlanSession[]
  } | null>(null)
  const checkedStreamReady =
    streamCheck?.url === streamURL.trim() && Boolean(streamCheck.name)
  useEffect(() => {
    let cancelled = false
    const url = streamURL.trim()
    if (!url) return
    const timer = window.setTimeout(() => {
      void api
        .post<{ name: string; kind: string; plan?: StreamPlanSession[] }>(
          "/api/v1/transcription/stream-sources/resolve",
          { url }
        )
        .then((result) => {
          if (!cancelled)
            setStreamCheck({ url, name: result.name, plan: result.plan })
        })
        .catch((caught) => {
          if (!cancelled)
            setStreamCheck({
              url,
              error:
                caught instanceof Error
                  ? caught.message
                  : "This stream could not be checked.",
            })
        })
    }, 600)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [streamURL])
  const streamPlan = checkedStreamReady ? (streamCheck?.plan ?? []) : []
  const streamPlanLoading =
    Boolean(streamURL.trim()) && streamCheck?.url !== streamURL.trim()
  const streamScheduled = streamSchedule.when !== "now"
  const streamScheduleIssue = streamScheduleProblem(
    streamSchedule,
    streamPlan,
    t
  )
  const streamSetupInvalid = Boolean(streamScheduleIssue)
  const streamSchedulePayload = () => buildStreamSchedulePayload(streamSchedule)
  const resetStreamSchedule = () => setStreamSchedule(initialStreamSchedule)
  const streamNameSuggestion =
    streamRelayName ||
    (checkedStreamReady ? (streamCheck?.name ?? "") : "") ||
    t("Live stream")
  const effectiveStreamName = streamName.trim() || streamNameSuggestion
  const pickStreamURL = (url: string) => {
    setStreamURL(url)
    setStreamRelayName("")
  }
  const streamCheckFeedback = streamURL.trim() ? (
    <p
      role="status"
      aria-live="polite"
      className={cn(
        "text-xs leading-4 text-muted-foreground",
        streamCheck?.url === streamURL.trim() &&
          streamCheck.error &&
          "text-destructive"
      )}
    >
      {streamCheck?.url !== streamURL.trim()
        ? t("Checking livestream link…")
        : streamCheck.error ||
          t(
            "{value0} · Stream found. JustAI captures it on the server; your browser can be closed.",
            { value0: streamRelayName || streamCheck.name }
          )}
      {streamPlan.length > 0 ? (
        <> {describeBundestagChannels(streamPlan, t)}</>
      ) : null}
    </p>
  ) : null
  const streamSourceFields = (
    <>
      <StreamSourcePicker
        onRelayPick={(source, name) => {
          setStreamURL(source.url)
          setStreamRelayName(name)
        }}
        onURLChange={pickStreamURL}
        url={streamURL}
      />
      {streamURL.trim() ? (
        <>
          {streamCheckFeedback}
          {/* A session with one source needs no name for it; adding a second
              source to a running session does. */}
          {snapshot ? (
            <Field>
              <FieldLabel>{t("Source name")}</FieldLabel>
              <Input
                id="stream-source-name"
                onChange={(event) => setStreamName(event.target.value)}
                placeholder={streamNameSuggestion}
                value={streamName}
              />
            </Field>
          ) : null}
        </>
      ) : null}
    </>
  )

  const [botDialogOpen, setBotDialogOpen] = useState(false)
  // Empty: the source is named after its platform ("Cisco Meeting Server").
  const [botName, setBotName] = useState("")
  const [botPlatform, setBotPlatform] = useState("generic")
  const [botMeetingURL, setBotMeetingURL] = useState("")
  const [botAutoJoin, setBotAutoJoin] = useState(true)
  const [botMeetingId, setBotMeetingId] = useState("")
  const [botPasscode, setBotPasscode] = useState("")
  const [meetingBotAvailable, setMeetingBotAvailable] = useState(false)
  useEffect(() => {
    let active = true
    api
      .get<{ available?: boolean }>("/api/v1/transcription/meeting-bot")
      .then((result) => {
        if (active) setMeetingBotAvailable(Boolean(result.available))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  // The bot service joins browser meetings (Cisco Meeting Server and similar).
  const botCanJoin =
    meetingBotAvailable &&
    (botPlatform === "cisco-meeting-server" || botPlatform === "generic")
  const botJoins = botCanJoin && botAutoJoin
  const botSourcePayload = () => ({
    name: botName.trim() || botPlatformLabel(botPlatform, t),
    platform: botPlatform,
    meetingUrl: botMeetingURL.trim() || undefined,
    ...(botJoins
      ? {
          join: true,
          meetingId: botMeetingId.trim() || undefined,
          passcode: botPasscode || undefined,
        }
      : {}),
  })
  // A bot that joins needs no token handed to an adapter; a failed join is an error.
  const afterBotSourceCreated = (setup: BotSetup) => {
    setBotPasscode("")
    if (!setup.botJoin) return true
    if (setup.botJoin.status === "failed") {
      setError(
        t("The bot could not join the meeting: {value0}", {
          value0: setup.botJoin.error || t("unknown error"),
        })
      )
    }
    return false
  }
  const botJoinFields = botCanJoin ? (
    <>
      <Field>
        <div className="flex items-center justify-between gap-3">
          <FieldLabel>{t("Join the meeting automatically")}</FieldLabel>
          <Switch
            aria-label={t("Join the meeting automatically")}
            checked={botAutoJoin}
            id="bot-auto-join"
            onCheckedChange={(on) => setBotAutoJoin(Boolean(on))}
          />
        </div>
        <FieldDescription>
          {t(
            "JustAI’s bot joins as a visible guest and transcribes what the other participants say. Use it only with the organizer’s consent."
          )}
        </FieldDescription>
      </Field>
      {botJoins ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel>
              {t("Meeting ID")}{" "}
              <span className="text-muted-foreground">{t("(optional)")}</span>
            </FieldLabel>
            <Input
              autoComplete="off"
              id="bot-meeting-id"
              onChange={(event) => setBotMeetingId(event.target.value)}
              value={botMeetingId}
            />
          </Field>
          <Field>
            <FieldLabel>
              {t("Passcode")}{" "}
              <span className="text-muted-foreground">{t("(optional)")}</span>
            </FieldLabel>
            <Input
              autoComplete="off"
              id="bot-meeting-passcode"
              onChange={(event) => setBotPasscode(event.target.value)}
              type="password"
              value={botPasscode}
            />
            <FieldDescription>
              {t("Only passed to the bot for joining; not stored.")}
            </FieldDescription>
          </Field>
        </div>
      ) : null}
    </>
  ) : null
  const [botStarting, setBotStarting] = useState(false)
  const [botSetup, setBotSetup] = useState<BotSetup | null>(null)
  const [rediarizeOpen, setRediarizeOpen] = useState(false)
  const [rediarizing, setRediarizing] = useState(false)
  const [workspaceTimeMs, setWorkspaceTimeMs] = useState(0)
  const [workspaceDurationMs, setWorkspaceDurationMs] = useState(0)
  const [workspacePlaybackError, setWorkspacePlaybackError] = useState("")
  const [workspaceSpeaker, setWorkspaceSpeaker] =
    useState<TranscriptionSpeaker | null>(null)
  const [workspaceSpeakerName, setWorkspaceSpeakerName] = useState("")
  const [workspaceSpeakerSaving, setWorkspaceSpeakerSaving] = useState(false)

  const viewerSocketRef = useRef<SSETransport | null>(null)
  const captureSocketRef = useRef<SSETransport | null>(null)
  const viewerAttemptRef = useRef(0)
  const viewerReconnectTimerRef = useRef<number | null>(null)
  const captureAttemptRef = useRef(0)
  const captureSourceIdRef = useRef<string | null>(null)
  const sessionLoadRef = useRef(0)
  const pendingFinalSegmentsRef = useRef(
    new Map<string, TranscriptionSegment>()
  )
  const pendingSpeakerUpdatesRef = useRef(new Map<string, string>())
  const audioContextRef = useRef<AudioContext | null>(null)
  const audioStreamRef = useRef<MediaStream | null>(null)
  const captureDisplayStreamRef = useRef<MediaStream | null>(null)
  const workletRef = useRef<AudioWorkletNode | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const workspaceVideoRef = useRef<HTMLVideoElement | null>(null)
  const recordingIdRef = useRef<string | null>(null)
  const recordingUploadQueueRef = useRef<Promise<void>>(Promise.resolve())
  const completingRecordingsRef = useRef(new Set<string>())
  const levelTimerRef = useRef<number | null>(null)
  const transcriptionEndpoints = useMemo(
    () =>
      endpoints.filter(
        (endpoint) =>
          endpoint.enabled && endpointSupportsTranscription(endpoint)
      ),
    [endpoints]
  )
  const diarizationEndpoints = useMemo(
    () =>
      endpoints.filter(
        (endpoint) =>
          endpoint.enabled &&
          endpointSupportsCapability(endpoint, "diarization")
      ),
    [endpoints]
  )
  const grammarEndpoints = useMemo(
    () =>
      endpoints.filter(
        (endpoint) =>
          endpoint.enabled && endpointSupportsCapability(endpoint, "chat")
      ),
    [endpoints]
  )

  const effectiveSelectedEndpoint =
    selectedEndpoint ||
    transcriptionEndpoints.find((endpoint) => endpoint.isDefault)?.id ||
    transcriptionEndpoints[0]?.id ||
    ""
  const selectedDeviceName =
    devices.find((device) => device.deviceId === deviceLabel)?.label ||
    t("System default")
  const captureSourceKind =
    captureMode === "system-audio" ? "browser-system" : "browser"
  const captureSourceName =
    captureMode === "system-audio" ? t("Browser tab audio") : t("This laptop")
  const effectiveGrammarEndpoint = selectedGrammarEndpoint

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    try {
      const next = await navigator.mediaDevices.enumerateDevices()
      setDevices(next.filter((device) => device.kind === "audioinput"))
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Audio input devices could not be listed."
      )
    }
  }, [])

  const openCreateWizard = useCallback(() => {
    setError("")
    setCreateStep(0)
    setBotSetup(null)
    setCreateOpen(true)
    void refreshDevices()
  }, [refreshDevices])

  const completeRecording = useCallback(
    (recordingId: string, uploads: Promise<void>) => {
      if (completingRecordingsRef.current.has(recordingId)) return
      completingRecordingsRef.current.add(recordingId)
      void uploads
        .then(() =>
          api.post(`/api/v1/transcription/recordings/${recordingId}/complete`)
        )
        .catch((caught) =>
          setError(
            caught instanceof Error
              ? caught.message
              : "Audio upload could not be completed."
          )
        )
        .finally(() => {
          completingRecordingsRef.current.delete(recordingId)
          if (recordingIdRef.current === recordingId)
            recordingIdRef.current = null
        })
    },
    []
  )

  const closeCapture = useCallback(() => {
    captureAttemptRef.current += 1
    try {
      captureSocketRef.current?.send(
        JSON.stringify({ type: "transcription.stop" })
      )
    } catch {
      // The socket may already be closed.
    }
    captureSocketRef.current?.close()
    captureSocketRef.current = null
    captureSourceIdRef.current = null
    const recorder = mediaRecorderRef.current
    if (recorder && recorder.state !== "inactive") recorder.stop()
    else if (recordingIdRef.current)
      completeRecording(recordingIdRef.current, recordingUploadQueueRef.current)
    mediaRecorderRef.current = null
    if (levelTimerRef.current !== null) {
      window.clearInterval(levelTimerRef.current)
      levelTimerRef.current = null
    }
    workletRef.current?.disconnect()
    workletRef.current = null
    analyserRef.current?.disconnect()
    analyserRef.current = null
    audioStreamRef.current?.getTracks().forEach((track) => track.stop())
    audioStreamRef.current = null
    captureDisplayStreamRef.current
      ?.getTracks()
      .forEach((track) => track.stop())
    captureDisplayStreamRef.current = null
    void audioContextRef.current?.close()
    audioContextRef.current = null
    setCapturing(false)
    setLevel(0)
  }, [completeRecording])

  const closeViewer = useCallback(() => {
    viewerAttemptRef.current += 1
    if (viewerReconnectTimerRef.current !== null) {
      window.clearTimeout(viewerReconnectTimerRef.current)
      viewerReconnectTimerRef.current = null
    }
    viewerSocketRef.current?.close()
    viewerSocketRef.current = null
  }, [])

  const closeSockets = useCallback(() => {
    closeCapture()
    closeViewer()
  }, [closeCapture, closeViewer])

  useEffect(() => () => closeSockets(), [closeSockets])

  const applySnapshot = useCallback((next: Snapshot) => {
    setSnapshot((current) => {
      const sameSession = current?.session.id === next.session.id
      const pendingSegments = [
        ...pendingFinalSegmentsRef.current.values(),
      ].filter((segment) => segment.sessionId === next.session.id)
      const mergedSegments = mergeTranscriptionSegments(
        sameSession ? current?.segments || [] : [],
        next.segments,
        pendingSegments
      ).map((segment) => {
        const speakerId = pendingSpeakerUpdatesRef.current.get(segment.id)
        return speakerId ? { ...segment, speakerId } : segment
      })
      for (const segment of pendingSegments) {
        pendingFinalSegmentsRef.current.delete(segment.id)
      }
      for (const segment of mergedSegments) {
        if (pendingSpeakerUpdatesRef.current.has(segment.id)) {
          pendingSpeakerUpdatesRef.current.delete(segment.id)
        }
      }
      if (!sameSession) {
        return { ...next, segments: mergedSegments }
      }
      return {
        ...next,
        segments: mergedSegments,
        sources: next.sources.map((source) => {
          const existing = current.sources.find((item) => item.id === source.id)
          return existing
            ? { ...source, signalLevel: existing.signalLevel }
            : source
        }),
      }
    })
  }, [])

  const handleSocketEvent = useCallback(
    (event: SocketEvent) => {
      const data = event.data ?? {}
      if (event.type === "transcription.snapshot") {
        applySnapshot(data as unknown as Snapshot)
        return
      }
      if (event.type === "transcription.session") {
        setSnapshot((current) =>
          current
            ? {
                ...current,
                session: {
                  ...current.session,
                  ...(data as Partial<TranscriptionSession>),
                },
              }
            : current
        )
        onSessionsChanged()
        return
      }
      if (event.type === "transcription.join-request") {
        const requestId = String(data.requestId ?? "")
        const status = String(data.status ?? "pending")
        if (
          !requestId ||
          !["pending", "approved", "denied", "expired"].includes(status)
        )
          return
        setJoinRequests((current) => {
          const nextStatus = status as TranscriptionJoinRequest["status"]
          const index = current.findIndex((request) => request.id === requestId)
          if (index < 0 && nextStatus !== "pending") return current
          if (index < 0) {
            return [
              {
                id: requestId,
                sourceName: String(data.sourceName ?? "Room microphone"),
                deviceLabel: String(data.deviceLabel ?? ""),
                status: nextStatus,
                sourceId: null,
                expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
                createdAt: new Date().toISOString(),
              },
              ...current,
            ]
          }
          return current.map((request, requestIndex) =>
            requestIndex === index
              ? { ...request, status: nextStatus }
              : request
          )
        })
        return
      }
      if (event.type === "transcription.source") {
        const sourceId = String(data.sourceId ?? "")
        const sourceData =
          (data.source as Partial<TranscriptionSource> | undefined) ?? {}
        const status = String(
          data.status ?? sourceData?.status ?? "connected"
        ) as TranscriptionSource["status"]
        if (!sourceId) return
        setSnapshot((current) =>
          current
            ? {
                ...current,
                sources: upsertTranscriptionSource(
                  current.sources,
                  { ...sourceData, id: sourceId },
                  status
                ),
              }
            : current
        )
        return
      }
      if (
        event.type === "transcription.stream" ||
        event.type === "transcription.bot"
      ) {
        const sourceId = String(data.sourceId ?? "")
        const transportStatus =
          data.status === undefined ? "" : String(data.status)
        if (!sourceId) return
        setSnapshot((current) =>
          current
            ? {
                ...current,
                sources: current.sources.map((source) => {
                  if (source.id !== sourceId) return source
                  const nextStatus = [
                    "pending",
                    "connected",
                    "paused",
                    "disconnected",
                    "stopped",
                  ].includes(transportStatus)
                    ? (transportStatus as TranscriptionSource["status"])
                    : source.status
                  return {
                    ...source,
                    status: nextStatus,
                    transportStatus: transportStatus || source.transportStatus,
                    reconnectCount:
                      typeof data.reconnectCount === "number"
                        ? data.reconnectCount
                        : source.reconnectCount,
                    lastError:
                      typeof data.lastError === "string"
                        ? data.lastError
                        : transportStatus === "stopped"
                          ? ""
                          : source.lastError,
                    alert:
                      typeof data.alert === "string"
                        ? data.alert
                        : source.alert,
                    botJoinStatus:
                      typeof data.botJoinStatus === "string"
                        ? data.botJoinStatus
                        : source.botJoinStatus,
                    botJoinError:
                      typeof data.botJoinError === "string"
                        ? data.botJoinError
                        : source.botJoinError,
                    // A moved plan or a changed topic selection reschedules the capture.
                    scheduledStartAt:
                      typeof data.scheduledStartAt === "string"
                        ? data.scheduledStartAt
                        : source.scheduledStartAt,
                    scheduledEndAt:
                      typeof data.scheduledEndAt === "string"
                        ? data.scheduledEndAt
                        : source.scheduledEndAt,
                    lastSeenAt:
                      data.lastSeenAt === null
                        ? null
                        : data.lastSeenAt
                          ? String(data.lastSeenAt)
                          : source.lastSeenAt,
                    // Outages: when the stream dropped, how often, and why it ended.
                    interruptedAt:
                      "interruptedAt" in data
                        ? (data.interruptedAt as string | null)
                        : source.interruptedAt,
                    outageHistory: Array.isArray(data.outageHistory)
                      ? (data.outageHistory as TranscriptionSource["outageHistory"])
                      : source.outageHistory,
                    outageCount:
                      typeof data.outageCount === "number"
                        ? data.outageCount
                        : source.outageCount,
                    outageSeconds:
                      typeof data.outageSeconds === "number"
                        ? data.outageSeconds
                        : source.outageSeconds,
                    endReason:
                      typeof data.endReason === "string"
                        ? data.endReason
                        : source.endReason,
                  }
                }),
              }
            : current
        )
        return
      }
      if (event.type === "transcription.topic.removed") {
        // The published plan no longer lists this item (renumbered or misread before).
        const topicId = String(data.topicId ?? "")
        setTopics((current) => current.filter((item) => item.id !== topicId))
        return
      }
      if (event.type === "transcription.topic") {
        const topic = data.topic as TranscriptionTopic | undefined
        if (!topic?.id) return
        const previous = topicsRef.current.find((item) => item.id === topic.id)
        setTopics((current) =>
          current.some((item) => item.id === topic.id)
            ? current.map((item) => (item.id === topic.id ? topic : item))
            : [...current, topic].sort((a, b) => a.order - b.order)
        )
        // Tell the user as soon as a topic they marked has finished.
        if (
          topic.status === "done" &&
          previous?.status !== "done" &&
          topic.starred
        )
          setTopicNotice(topic)
        return
      }
      if (event.type === "transcription.source.level") {
        const sourceId = String(data.sourceId ?? "")
        const nextLevel = Number(data.level ?? 0)
        if (captureSourceIdRef.current === sourceId) setLevel(nextLevel)
        setSnapshot((current) =>
          current
            ? {
                ...current,
                sources: current.sources.map((source) =>
                  source.id === sourceId
                    ? { ...source, signalLevel: nextLevel }
                    : source
                ),
              }
            : current
        )
        return
      }
      if (event.type === "transcription.partial") {
        setPartial(String(data.text ?? ""))
        setPartialSourceId(data.sourceId ? String(data.sourceId) : null)
        setPartialSpeakerId(data.speakerId ? String(data.speakerId) : null)
        return
      }
      if (event.type === "transcription.final") {
        const segment = data.segment as TranscriptionSegment | undefined
        if (!segment) return
        setPartial("")
        setPartialSourceId(null)
        setPartialSpeakerId(null)
        pendingFinalSegmentsRef.current.set(segment.id, segment)
        setSnapshot((current) => {
          if (
            !current ||
            (segment.sessionId && current.session.id !== segment.sessionId)
          )
            return current
          pendingFinalSegmentsRef.current.delete(segment.id)
          return {
            ...current,
            segments: mergeTranscriptionSegments(current.segments, [segment]),
          }
        })
        if (segment.sourceId) onSessionsChanged()
        return
      }
      if (event.type === "transcription.segment.updated") {
        const segmentId = String(data.segmentId ?? "")
        const speakerId = String(data.speakerId ?? "")
        if (!segmentId || !speakerId) return
        pendingSpeakerUpdatesRef.current.set(segmentId, speakerId)
        setSnapshot((current) =>
          current
            ? {
                ...current,
                segments: current.segments.map((segment) =>
                  segment.id === segmentId ? { ...segment, speakerId } : segment
                ),
              }
            : current
        )
        return
      }
      if (event.type === "transcription.speaker") {
        // Speakers named from the Bundestag chair's announcements arrive as new rows.
        const added = data.speaker as TranscriptionSpeaker | undefined
        setSnapshot((current) =>
          current
            ? {
                ...current,
                speakers: (added &&
                !current.speakers.some((speaker) => speaker.id === added.id)
                  ? [...current.speakers, added]
                  : current.speakers
                ).map((speaker) =>
                  speaker.id === data.speakerId
                    ? {
                        ...speaker,
                        displayName: String(data.displayName ?? ""),
                      }
                    : speaker
                ),
              }
            : current
        )
        return
      }
      if (event.type === "transcription.polish") {
        const status = String(data.status ?? "") as NonNullable<
          TranscriptionSession["polishStatus"]
        >
        if (
          ![
            "not_requested",
            "queued",
            "processing",
            "completed",
            "failed",
          ].includes(status)
        ) {
          return
        }
        setSnapshot((current) =>
          current
            ? {
                ...current,
                session: { ...current.session, polishStatus: status },
              }
            : current
        )
        return
      }
      if (
        event.type === "error" ||
        event.type === "transcription.diarization-error"
      ) {
        setError(
          String(data.message ?? "The transcription service reported an error.")
        )
      }
    },
    [applySnapshot, onSessionsChanged]
  )

  const connectViewer = useCallback(
    async function connectViewer(id: string, retry = 0): Promise<void> {
      closeViewer()
      const attempt = viewerAttemptRef.current
      const isCurrent = () => viewerAttemptRef.current === attempt
      let opened = false
      if (retry === 0) {
        setTransportStatus(initialRealtimeState)
        setInterruptionAt(null)
      }

      const scheduleReconnect = () => {
        const nextRetry = opened ? 1 : retry + 1
        setTransportStatus({
          state: "reconnecting",
          audioQuality: "good",
          attempt: nextRetry,
          maxAttempts: null,
        })
        setInterruptionAt((current) => current ?? new Date())
        viewerReconnectTimerRef.current = window.setTimeout(
          () => {
            viewerReconnectTimerRef.current = null
            if (isCurrent()) {
              void connectViewer(id, nextRetry).catch((caught) => {
                setError(
                  caught instanceof Error
                    ? caught.message
                    : "The live transcription connection could not be established."
                )
              })
            }
          },
          Math.min(15_000, 1000 * 2 ** (nextRetry - 1))
        )
      }

      let ticketResponse: { ticket: string }
      try {
        ticketResponse = await api.post<{ ticket: string }>(
          "/api/v1/stream-tickets",
          { kind: "transcription-viewer", sessionId: id }
        )
      } catch (caught) {
        if (!isCurrent()) return
        if (
          retry > 0 &&
          caught instanceof APIError &&
          (caught.status === 0 ||
            caught.status === 408 ||
            caught.status === 429 ||
            caught.status >= 500)
        ) {
          scheduleReconnect()
          return
        }
        setTransportStatus({ ...initialRealtimeState, state: "disconnected" })
        if (retry === 0) throw caught
        setError(
          caught instanceof Error
            ? caught.message
            : "The live transcription connection could not be established."
        )
        return
      }
      if (!isCurrent()) return
      const socket = new SSETransport(
        eventStreamURL("/api/v1/streams/transcription", ticketResponse.ticket)
      )
      socket.onconnectionstatechange = (next) => {
        if (!isCurrent()) return
        if (next.state === "disconnected" && (opened || retry > 0)) return
        setTransportStatus(next)
        if (next.state === "reconnecting" || next.audioQuality !== "good")
          setInterruptionAt((current) => current ?? new Date())
        else if (next.state === "live") setInterruptionAt(null)
      }
      socket.ontransporterror = (transportError) => {
        if (!isCurrent()) return
        if (
          !["stream_reconnecting", "audio_backpressure"].includes(
            transportError.code
          )
        )
          setError(transportError.message)
      }
      viewerSocketRef.current = socket
      let openTimer: number | null = null
      socket.onmessage = (message) => {
        if (!isCurrent()) return
        try {
          handleSocketEvent(JSON.parse(message.data) as SocketEvent)
        } catch {
          setError("Received an invalid event from the transcription server.")
        }
      }
      await new Promise<void>((resolve) => {
        socket.onopen = () => {
          opened = true
          if (openTimer !== null) window.clearTimeout(openTimer)
          setError("")
          resolve()
        }
        socket.onclose = () => {
          if (openTimer !== null) window.clearTimeout(openTimer)
          if (viewerSocketRef.current === socket) viewerSocketRef.current = null
          if (!isCurrent()) {
            resolve()
            return
          }
          // A stream that drops, or never gets ready, is retried like any other
          // interruption; the ticket request above already rejected real errors.
          scheduleReconnect()
          resolve()
        }
        openTimer = window.setTimeout(() => socket.close(), 15_000)
      })
      if (!isCurrent() || socket.readyState !== SSETransport.OPEN) {
        socket.close()
        return
      }
      socket.send(JSON.stringify({ type: "viewer.ready" }))
    },
    [closeViewer, handleSocketEvent]
  )

  const downsample = (
    input: Float32Array,
    sourceRate: number,
    targetRate: number
  ) => {
    if (sourceRate === targetRate) return input
    const ratio = sourceRate / targetRate
    const output = new Float32Array(Math.round(input.length / ratio))
    for (let index = 0; index < output.length; index += 1) {
      const start = Math.floor(index * ratio)
      const end = Math.min(input.length, Math.ceil((index + 1) * ratio))
      let total = 0
      for (let inputIndex = start; inputIndex < end; inputIndex += 1)
        total += input[inputIndex]
      output[index] = end > start ? total / (end - start) : 0
    }
    return output
  }

  const encodePCM16 = (input: Float32Array) => {
    const buffer = new ArrayBuffer(input.length * 2)
    const view = new DataView(buffer)
    input.forEach((value, index) => {
      const sample = Math.max(-1, Math.min(1, value))
      view.setInt16(
        index * 2,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true
      )
    })
    return buffer
  }

  const beginAudio = useCallback(
    async (
      socket: SSETransport,
      session: TranscriptionSession,
      source: TranscriptionSource,
      attempt: number,
      preparedDisplayStream: MediaStream | null
    ) => {
      const systemAudio = source.kind === "browser-system"
      if (!systemAudio) stopMediaStream(preparedDisplayStream)
      if (!systemAudio && !navigator.mediaDevices?.getUserMedia) {
        throw new Error("This browser does not support microphone capture.")
      }
      const isCurrent = () =>
        captureAttemptRef.current === attempt &&
        captureSocketRef.current === socket &&
        socket.readyState === SSETransport.OPEN
      let stream: MediaStream | null = null
      let context: AudioContext | null = null
      let worklet: AudioWorkletNode | null = null
      let analyser: AnalyserNode | null = null
      let levelTimer: number | null = null
      let displayStream: MediaStream | null = null
      const cleanupLocal = () => {
        if (levelTimer !== null) {
          window.clearInterval(levelTimer)
          if (levelTimerRef.current === levelTimer) levelTimerRef.current = null
          levelTimer = null
        }
        worklet?.disconnect()
        if (workletRef.current === worklet) workletRef.current = null
        analyser?.disconnect()
        if (analyserRef.current === analyser) analyserRef.current = null
        stream?.getTracks().forEach((track) => track.stop())
        if (audioStreamRef.current === stream) audioStreamRef.current = null
        displayStream?.getTracks().forEach((track) => track.stop())
        if (captureDisplayStreamRef.current === displayStream)
          captureDisplayStreamRef.current = null
        if (audioContextRef.current === context) audioContextRef.current = null
        void context?.close()
        context = null
      }
      if (systemAudio) {
        // Without a prepared stream this only works while the triggering
        // click is still active, e.g. when no network round trip came first.
        displayStream = preparedDisplayStream ?? (await requestDisplayAudio())
        const audioTracks = displayStream.getAudioTracks()
        captureDisplayStreamRef.current = displayStream
        stream = new MediaStream(audioTracks)
        const stopWhenCaptureEnds = () => {
          if (isCurrent()) {
            setError("Browser tab or system audio capture ended.")
            closeCapture()
          }
        }
        displayStream
          .getVideoTracks()
          .forEach((track) =>
            track.addEventListener("ended", stopWhenCaptureEnds, { once: true })
          )
        audioTracks.forEach((track) =>
          track.addEventListener("ended", stopWhenCaptureEnds, { once: true })
        )
      } else {
        const constraints: MediaStreamConstraints = {
          audio: {
            ...(deviceLabel ? { deviceId: { exact: deviceLabel } } : {}),
            echoCancellation: false,
            noiseSuppression: true,
            autoGainControl: true,
          },
        }
        stream = await navigator.mediaDevices.getUserMedia(constraints)
      }
      if (!isCurrent()) {
        cleanupLocal()
        return
      }
      audioStreamRef.current = stream
      if (!systemAudio) void refreshDevices()
      try {
        context = new AudioContext()
      } catch (caught) {
        cleanupLocal()
        throw caught
      }
      if (!isCurrent()) {
        cleanupLocal()
        return
      }
      audioContextRef.current = context
      try {
        await context!.audioWorklet.addModule("/audio-worklet.js")
      } catch (caught) {
        cleanupLocal()
        throw caught
      }
      if (!isCurrent()) {
        cleanupLocal()
        return
      }
      const sourceNode = context!.createMediaStreamSource(stream)
      analyser = context!.createAnalyser()
      analyser.fftSize = 512
      worklet = new AudioWorkletNode(context!, "justai-pcm-processor")
      const silentGain = context!.createGain()
      silentGain.gain.value = 0
      sourceNode.connect(analyser)
      sourceNode.connect(worklet)
      worklet.connect(silentGain)
      silentGain.connect(context.destination)
      analyserRef.current = analyser
      workletRef.current = worklet
      let sequence = 0
      worklet.port.onmessage = (message: MessageEvent<Float32Array>) => {
        if (!isCurrent()) return
        const samples = downsample(message.data, context!.sampleRate, 16000)
        // Preserve the audio timeline, including silence. The backend chooses
        // provider-side VAD or local turn commits for the selected transport.
        const pcm = encodePCM16(samples)
        const frame = new ArrayBuffer(17 + pcm.byteLength)
        const view = new DataView(frame)
        view.setUint8(0, 1)
        view.setBigUint64(1, BigInt(Date.now()), true)
        view.setUint32(9, sequence, true)
        view.setUint32(13, 16000, true)
        new Uint8Array(frame, 17).set(new Uint8Array(pcm))
        sequence += 1
        socket.send(frame)
      }
      const levelBuffer = new Uint8Array(analyser.fftSize)
      levelTimer = window.setInterval(() => {
        if (!isCurrent()) return
        analyser.getByteTimeDomainData(levelBuffer)
        let total = 0
        levelBuffer.forEach((value) => {
          const normalized = (value - 128) / 128
          total += normalized * normalized
        })
        const nextLevel = Math.min(
          1,
          Math.sqrt(total / levelBuffer.length) * 3.2
        )
        setLevel(nextLevel)
        if (socket.readyState === SSETransport.OPEN)
          socket.send(
            JSON.stringify({ type: "source.level", level: nextLevel })
          )
      }, 100)
      levelTimerRef.current = levelTimer
      try {
        await context!.resume()
      } catch (caught) {
        cleanupLocal()
        throw caught
      }
      if (!isCurrent()) {
        cleanupLocal()
        return
      }
      if (session.recordAudio) {
        const recording = await api.post<{ recording: TranscriptionRecording }>(
          "/api/v1/transcription/recordings/start",
          {
            sessionId: session.id,
            sourceId: source.id,
            mimeType: "audio/webm;codecs=opus",
          }
        )
        if (!isCurrent()) {
          void api
            .post(
              `/api/v1/transcription/recordings/${recording.recording.id}/complete`
            )
            .catch(() => undefined)
          cleanupLocal()
          return
        }
        const recordingId = recording.recording.id
        recordingIdRef.current = recordingId
        recordingUploadQueueRef.current = Promise.resolve()
        const recorder = new MediaRecorder(stream, {
          mimeType: "audio/webm;codecs=opus",
        })
        let part = 0
        let uploads = Promise.resolve()
        recorder.ondataavailable = (event) => {
          if (!event.data.size) return
          const currentPart = part
          part += 1
          uploads = uploads.then(async () => {
            await api.binary(
              `/api/v1/transcription/recordings/${recordingId}/parts/${currentPart}`,
              event.data
            )
          })
          recordingUploadQueueRef.current = uploads
        }
        recorder.onstop = () => completeRecording(recordingId, uploads)
        recorder.start(5000)
        mediaRecorderRef.current = recorder
      }
      if (!isCurrent()) {
        cleanupLocal()
        return
      }
      setCapturing(true)
    },
    [closeCapture, completeRecording, deviceLabel, refreshDevices]
  )

  const startCapture = useCallback(
    async (
      session: TranscriptionSession,
      source: TranscriptionSource,
      displayStream: MediaStream | null = null
    ) => {
      // Owned here until beginAudio takes it; every earlier exit stops it.
      let pendingDisplay = displayStream
      try {
        closeCapture()
        const attempt = captureAttemptRef.current
        const ticketResponse = await api.post<{ ticket: string }>(
          "/api/v1/stream-tickets",
          {
            kind: "transcription-capture",
            sessionId: session.id,
            sourceId: source.id,
          }
        )
        if (captureAttemptRef.current !== attempt) return
        captureSourceIdRef.current = source.id
        const socket = new SSETransport(
          eventStreamURL("/api/v1/streams/transcription", ticketResponse.ticket)
        )
        socket.onconnectionstatechange = (next) => {
          setTransportStatus(next)
          if (next.state === "reconnecting" || next.audioQuality !== "good")
            setInterruptionAt(new Date())
        }
        socket.ontransporterror = (transportError) => {
          if (
            !["stream_reconnecting", "audio_backpressure"].includes(
              transportError.code
            )
          )
            setError(transportError.message)
        }
        captureSocketRef.current = socket
        socket.onmessage = (message) => {
          if (captureAttemptRef.current !== attempt) return
          try {
            handleSocketEvent(JSON.parse(message.data) as SocketEvent)
          } catch {
            setError(
              "Received an invalid capture event from the transcription server."
            )
          }
        }
        socket.onerror = () => {
          if (captureAttemptRef.current === attempt) {
            setError("The audio capture connection could not be established.")
          }
        }
        let socketOpened = false
        let rejectOpen: ((reason?: unknown) => void) | null = null
        let openTimer: number | null = null
        await new Promise<void>((resolve, reject) => {
          rejectOpen = reject
          socket.onopen = () => {
            socketOpened = true
            rejectOpen = null
            if (openTimer !== null) window.clearTimeout(openTimer)
            resolve()
          }
          socket.onclose = () => {
            if (openTimer !== null) window.clearTimeout(openTimer)
            if (captureSocketRef.current === socket)
              captureSocketRef.current = null
            if (captureAttemptRef.current !== attempt) {
              resolve()
              return
            }
            if (!socketOpened) {
              rejectOpen?.(
                new Error(
                  "The audio capture connection closed before connecting."
                )
              )
              return
            }
            reject(new Error("The audio capture connection closed."))
          }
          openTimer = window.setTimeout(() => {
            socket.close()
            reject(
              new Error("The audio capture socket took too long to connect.")
            )
          }, 15_000)
        })
        if (
          captureAttemptRef.current !== attempt ||
          socket.readyState !== SSETransport.OPEN
        ) {
          socket.close()
          return
        }
        socket.onclose = () => {
          if (captureAttemptRef.current !== attempt) return
          closeCapture()
          setError(
            "The audio capture connection dropped. Restart audio to reconnect."
          )
        }
        socket.send(
          JSON.stringify({
            type: "transcription.start",
            sessionId: session.id,
            sourceId: source.id,
          })
        )
        const prepared = pendingDisplay
        pendingDisplay = null
        try {
          await beginAudio(socket, session, source, attempt, prepared)
        } catch (caught) {
          if (captureAttemptRef.current === attempt) closeCapture()
          throw caught
        }
      } finally {
        stopMediaStream(pendingDisplay)
      }
    },
    [beginAudio, closeCapture, handleSocketEvent]
  )

  const loadSession = useCallback(
    async (id: string) => {
      const requestId = sessionLoadRef.current + 1
      sessionLoadRef.current = requestId
      const isCurrentRequest = () => sessionLoadRef.current === requestId
      setLoading(true)
      setError("")
      try {
        const next = await api.get<Snapshot>(
          `/api/v1/transcription/sessions/${id}`
        )
        if (!isCurrentRequest()) return
        const primarySource = next.sources[0]
        if (primarySource?.kind === "stream") {
          setCaptureMode("external")
          setExternalSourceType("stream")
        } else if (primarySource?.kind === "meeting-bot") {
          setCaptureMode("external")
          setExternalSourceType("meeting-bot")
        } else if (primarySource?.kind === "browser-system") {
          setCaptureMode("system-audio")
        } else if (primarySource?.kind === "browser") {
          setCaptureMode("microphone")
        }
        applySnapshot(next)
        setCreateOpen(false)
        await connectViewer(id)
        if (!isCurrentRequest()) return
        const requests = await api.get<{
          requests: TranscriptionJoinRequest[]
        }>(`/api/v1/transcription/sessions/${id}/join-requests`)
        if (!isCurrentRequest()) return
        setJoinRequests(requests.requests)
      } catch (caught) {
        if (!isCurrentRequest()) return
        setError(
          caught instanceof Error
            ? caught.message
            : "The transcription session could not be loaded."
        )
      } finally {
        if (isCurrentRequest()) setLoading(false)
      }
    },
    [applySnapshot, connectViewer]
  )

  useEffect(() => {
    let cancelled = false
    if (!sessionId) {
      queueMicrotask(() => {
        if (cancelled) return
        closeSockets()
        pendingFinalSegmentsRef.current.clear()
        pendingSpeakerUpdatesRef.current.clear()
        setSnapshot(null)
        setPartial("")
        setPartialSourceId(null)
        setPartialSpeakerId(null)
        setCreateOpen(false)
      })
      return () => {
        cancelled = true
      }
    }
    queueMicrotask(() => {
      if (!cancelled) void loadSession(sessionId)
    })
    return () => {
      cancelled = true
      sessionLoadRef.current += 1
      closeSockets()
    }
  }, [closeSockets, loadSession, sessionId])

  useEffect(() => {
    if (!createSessionRequested || sessionId) return
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      // Read before the request is handled: handling it drops the query.
      const params = new URLSearchParams(window.location.search)
      const sitting = Number(params.get("sitting") ?? 0)
      openCreateWizard()
      if (Number.isInteger(sitting) && sitting > 0) {
        setCaptureMode("external")
        setExternalSourceType("stream")
        setCreateStep(1)
        setSittingPrefill({
          sitting,
          topicKeys: (params.get("topics") ?? "")
            .split(",")
            .filter(Boolean)
            .slice(0, 50),
        })
      } else setSittingPrefill(null)
      onCreateSessionRequestHandled?.()
    })
    return () => {
      cancelled = true
    }
  }, [
    createSessionRequested,
    onCreateSessionRequestHandled,
    openCreateWizard,
    sessionId,
  ])

  const createSession = async () => {
    if (
      captureMode === "external" &&
      externalSourceType === "stream" &&
      isYouTubePageURL(streamURL)
    ) {
      setError(youtubeCaptureGuidance)
      setCreateStep(1)
      return
    }
    if (
      captureMode === "external" &&
      externalSourceType === "stream" &&
      !checkedStreamReady
    )
      return
    // Only TV streams carry pictures to read names from.
    const captionsForSession =
      captureMode === "external" &&
      externalSourceType === "stream" &&
      selectedDiarizationEndpoint &&
      captionOptions?.endpointId
        ? captionOptions
        : null
    if (captionsForSession) {
      const visionEndpoint = captionEndpointChoices(endpoints).find(
        (endpoint) => endpoint.id === captionsForSession.endpointId
      )
      if (
        !visionEndpoint ||
        !(
          captionsForSession.model.trim() ||
          visionEndpoint.visionModel ||
          visionEndpoint.chatModel
        )
      ) {
        setError(
          "Select an available vision endpoint and model for speaker name captions."
        )
        return
      }
    }
    setStarting(true)
    setError("")
    // Ask for the tab first, while the click still counts as a user gesture;
    // the session requests below would otherwise use it up.
    let pendingDisplay: MediaStream | null = null
    try {
      if (captureMode === "system-audio")
        pendingDisplay = await requestDisplayAudio()
      const result = await api.post<{
        session: TranscriptionSession
        joinCode: string
        expiresAt: string
      }>("/api/v1/transcription/sessions", {
        kind: "live",
        title,
        language,
        recordAudio: recordAudio || Boolean(selectedDiarizationEndpoint),
        private: !shareWithWorkspace,
        transcriptionEndpointId: effectiveSelectedEndpoint,
        voiceOptions: diarizationEndpoints.some(
          (endpoint) =>
            endpoint.id === selectedDiarizationEndpoint &&
            endpoint.providerType === "pyannote"
        )
          ? voice.options
          : undefined,
        diarizationEndpointId: selectedDiarizationEndpoint || undefined,
        grammarEndpointId: effectiveGrammarEndpoint || undefined,
        captionOptions: captionsForSession ?? undefined,
      })
      const createdSession = {
        ...result.session,
        joinCode: result.joinCode,
        joinCodeExpiresAt: result.expiresAt,
      }
      let createdSource: TranscriptionSource | null = null
      let createdBotSetup: BotSetup | null = null
      if (captureMode === "external" && externalSourceType === "stream") {
        const stream = await api.post<{
          source: TranscriptionSource
          stream?: { protocol?: string; status?: string }
        }>(
          `/api/v1/transcription/sessions/${result.session.id}/stream-sources`,
          {
            name: effectiveStreamName,
            url: streamURL.trim(),
            ...streamSchedulePayload(),
          }
        )
        createdSource = {
          ...stream.source,
          protocol: stream.stream?.protocol,
          transportStatus: stream.stream?.status,
        }
      } else if (
        captureMode === "external" &&
        externalSourceType === "meeting-bot"
      ) {
        createdBotSetup = await api.post<BotSetup>(
          `/api/v1/transcription/sessions/${result.session.id}/bot-sources`,
          botSourcePayload()
        )
        createdSource = {
          ...createdBotSetup.source,
          platform: createdBotSetup.bot?.platform,
          transportStatus: createdBotSetup.bot?.status,
        }
      } else {
        const source = await api.post<{ source: TranscriptionSource }>(
          `/api/v1/transcription/sessions/${result.session.id}/sources`,
          {
            name: captureSourceName,
            kind: captureSourceKind,
            deviceLabel:
              captureMode === "microphone" ? selectedDeviceName : undefined,
          }
        )
        createdSource = source.source
      }
      const sessionWithExternalSource =
        captureMode === "external" &&
        !(externalSourceType === "stream" && streamScheduled)
          ? { ...createdSession, status: "live" as const }
          : createdSession
      onSessionCreated(sessionWithExternalSource)
      setCreateOpen(false)
      const nextSnapshot: Snapshot = {
        session: sessionWithExternalSource,
        sources: createdSource ? [createdSource] : [],
        speakers: [],
        segments: [],
        recordings: [],
        annotations: [],
      }
      applySnapshot(nextSnapshot)
      if (createdSource && captureMode !== "external") {
        const display = pendingDisplay
        pendingDisplay = null
        await startCapture(sessionWithExternalSource, createdSource, display)
        await api.post(
          `/api/v1/transcription/sessions/${result.session.id}/resume`
        )
      }
      if (createdBotSetup && afterBotSourceCreated(createdBotSetup)) {
        setBotSetup(createdBotSetup)
        setBotDialogOpen(true)
      }
      onSessionsChanged()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The transcription session could not be started."
      )
    } finally {
      stopMediaStream(pendingDisplay)
      setStarting(false)
    }
  }

  const ensureCapture = async (preparedDisplay: MediaStream | null = null) => {
    let pendingDisplay = preparedDisplay
    if (!snapshot || capturing) {
      stopMediaStream(pendingDisplay)
      return
    }
    if (
      captureMode === "external" ||
      snapshot.sources.some(
        (source) => source.kind === "stream" || source.kind === "meeting-bot"
      )
    ) {
      stopMediaStream(pendingDisplay)
      setError("Add a stream or meeting bot source to this room first.")
      return
    }
    try {
      // Before any request, so the click still allows getDisplayMedia.
      if (captureSourceKind === "browser-system" && !pendingDisplay)
        pendingDisplay = await requestDisplayAudio()
      let source = snapshot.sources.find(
        (item) => item.kind === captureSourceKind
      )
      if (!source) {
        const result = await api.post<{ source: TranscriptionSource }>(
          `/api/v1/transcription/sessions/${snapshot.session.id}/sources`,
          {
            name: captureSourceName,
            kind: captureSourceKind,
            deviceLabel:
              captureMode === "microphone" ? selectedDeviceName : undefined,
          }
        )
        source = result.source
        setSnapshot((current) =>
          current
            ? {
                ...current,
                sources: [...current.sources, source as TranscriptionSource],
              }
            : current
        )
      }
      const display = pendingDisplay
      pendingDisplay = null
      await startCapture(snapshot.session, source, display)
      await api.post(
        `/api/v1/transcription/sessions/${snapshot.session.id}/resume`
      )
      setSnapshot((current) =>
        current
          ? { ...current, session: { ...current.session, status: "live" } }
          : current
      )
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The audio capture could not be started."
      )
    } finally {
      stopMediaStream(pendingDisplay)
    }
  }

  const pauseOrResume = async () => {
    if (!snapshot) return
    const hasExternalSource = snapshot.sources.some(
      (source) => source.kind === "stream" || source.kind === "meeting-bot"
    )
    let pendingDisplay: MediaStream | null = null
    try {
      const action = snapshot.session.status === "paused" ? "resume" : "pause"
      if (action === "pause" && !hasExternalSource) closeCapture()
      // Resuming tab audio needs the picker before the resume request.
      if (
        action === "resume" &&
        !hasExternalSource &&
        !capturing &&
        captureSourceKind === "browser-system"
      )
        pendingDisplay = await requestDisplayAudio()
      await api.post(
        `/api/v1/transcription/sessions/${snapshot.session.id}/${action}`
      )
      setSnapshot((current) =>
        current
          ? {
              ...current,
              session: {
                ...current.session,
                status: action === "pause" ? "paused" : "live",
              },
            }
          : current
      )
      if (action === "resume" && !hasExternalSource) {
        const display = pendingDisplay
        pendingDisplay = null
        await ensureCapture(display)
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The transcription session could not be updated."
      )
    } finally {
      stopMediaStream(pendingDisplay)
    }
  }

  const stopSession = async () => {
    if (!snapshot) return
    try {
      closeCapture()
      await api.post(
        `/api/v1/transcription/sessions/${snapshot.session.id}/stop`
      )
      onSessionsChanged()
      await loadSession(snapshot.session.id)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The transcription session could not be stopped."
      )
    }
  }

  const refreshJoinRequests = async () => {
    if (!snapshot) return
    try {
      const result = await api.get<{ requests: TranscriptionJoinRequest[] }>(
        `/api/v1/transcription/sessions/${snapshot.session.id}/join-requests`
      )
      setJoinRequests(result.requests)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Join requests could not be refreshed."
      )
    }
  }

  const setJoinRequest = async (
    request: TranscriptionJoinRequest,
    status: "approve" | "deny"
  ) => {
    if (!snapshot) return
    try {
      await api.post(
        `/api/v1/transcription/join-requests/${request.id}/${status}`
      )
      await refreshJoinRequests()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The join request could not be updated."
      )
    }
  }

  const renameSpeaker = async (speakerId: string, displayName: string) => {
    if (!snapshot) return false
    const trimmedName = displayName.trim()
    if (!trimmedName) return false
    try {
      await api.patch(
        `/api/v1/transcription/sessions/${snapshot.session.id}/speakers/${speakerId}`,
        { displayName: trimmedName }
      )
      setSnapshot((current) =>
        current
          ? {
              ...current,
              speakers: current.speakers.map((item) =>
                item.id === speakerId
                  ? { ...item, displayName: trimmedName }
                  : item
              ),
            }
          : current
      )
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The speaker name could not be saved."
      )
      return false
    }
    return true
  }

  const openWorkspaceSpeakerRename = (speaker: TranscriptionSpeaker) => {
    setWorkspaceSpeaker(speaker)
    setWorkspaceSpeakerName(speaker.displayName || speaker.label)
  }

  const saveWorkspaceSpeakerName = async () => {
    if (!workspaceSpeaker) return
    const trimmedName = workspaceSpeakerName.trim()
    if (!trimmedName) {
      setError("A speaker name is required.")
      return
    }
    setWorkspaceSpeakerSaving(true)
    try {
      const saved = await renameSpeaker(workspaceSpeaker.id, trimmedName)
      if (saved) {
        setWorkspaceSpeaker(null)
        setError("")
      }
    } finally {
      setWorkspaceSpeakerSaving(false)
    }
  }

  const copyJoinCode = async () => {
    if (!snapshot?.session.joinCode) return
    try {
      await navigator.clipboard.writeText(snapshot.session.joinCode)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The room code could not be copied."
      )
    }
  }

  const copyJoinLink = async () => {
    if (!snapshot?.session.joinCode) return
    try {
      const joinURL = new URL(
        transcriptionJoinPath(snapshot.session.joinCode),
        window.location.origin
      ).toString()
      await navigator.clipboard.writeText(joinURL)
      setJoinLinkCopied(true)
      window.setTimeout(() => setJoinLinkCopied(false), 1600)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The room link could not be copied."
      )
    }
  }

  const rotateJoinCode = async () => {
    if (!snapshot) return
    try {
      const result = await api.post<{ joinCode: string; expiresAt: string }>(
        `/api/v1/transcription/sessions/${snapshot.session.id}/join-code`
      )
      setSnapshot((current) =>
        current
          ? {
              ...current,
              session: {
                ...current.session,
                joinCode: result.joinCode,
                joinCodeExpiresAt: result.expiresAt,
              },
            }
          : current
      )
      setShareOpen(true)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "A room code could not be generated."
      )
    }
  }

  const addStreamSource = async () => {
    if (!snapshot || !checkedStreamReady || streamStarting) return
    if (isYouTubePageURL(streamURL)) {
      setError(youtubeCaptureGuidance)
      return
    }
    setStreamStarting(true)
    setError("")
    try {
      const result = await api.post<{
        source: TranscriptionSource
        stream: { protocol: string; status: string }
      }>(
        `/api/v1/transcription/sessions/${snapshot.session.id}/stream-sources`,
        {
          name: effectiveStreamName,
          url: streamURL.trim(),
          ...streamSchedulePayload(),
        }
      )
      setSnapshot((current) =>
        current
          ? {
              ...current,
              sources: [
                ...current.sources,
                {
                  ...result.source,
                  protocol: result.stream.protocol,
                  transportStatus: result.stream.status,
                },
              ],
              session: {
                ...current.session,
                status:
                  current.session.status === "waiting" &&
                  result.stream.status !== "scheduled" &&
                  result.stream.status !== "watching"
                    ? "live"
                    : current.session.status,
              },
            }
          : current
      )
      setStreamURL("")
      setStreamName("")
      setStreamRelayName("")
      resetStreamSchedule()
      setStreamDialogOpen(false)
      onSessionsChanged()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The live stream could not be connected."
      )
    } finally {
      setStreamStarting(false)
    }
  }

  const createBotSource = async () => {
    if (!snapshot || botStarting) return
    setBotStarting(true)
    setError("")
    try {
      const result = await api.post<BotSetup>(
        `/api/v1/transcription/sessions/${snapshot.session.id}/bot-sources`,
        botSourcePayload()
      )
      setBotMeetingURL("")
      if (afterBotSourceCreated(result)) {
        setBotSetup(result)
        setBotDialogOpen(true)
      } else {
        setBotDialogOpen(false)
      }
      const source = {
        ...result.source,
        platform: result.bot?.platform,
        transportStatus: result.bot?.status,
      }
      setSnapshot((current) =>
        current
          ? {
              ...current,
              sources: [...current.sources, source],
              session: {
                ...current.session,
                status:
                  current.session.status === "waiting"
                    ? "live"
                    : current.session.status,
              },
            }
          : current
      )
      onSessionsChanged()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The meeting bot source could not be created."
      )
    } finally {
      setBotStarting(false)
    }
  }

  const copyBotToken = async () => {
    if (!botSetup) return
    try {
      await navigator.clipboard.writeText(botSetup.token)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The bot token could not be copied."
      )
    }
  }

  useEffect(() => {
    if (!sittingPrefill) return
    const plan = checkedStreamReady ? (streamCheck?.plan ?? []) : []
    const key = `bundestag-sitzung-${sittingPrefill.sitting}`
    if (!plan.some((session) => session.key === key)) return
    const { topicKeys } = sittingPrefill
    queueMicrotask(() => {
      setStreamSchedule((current) => {
        const next = chooseSitting(current, key, plan)
        return topicKeys.length
          ? { ...next, captureScope: "topics", topicKeys }
          : next
      })
      setSittingPrefill(null)
      // Sitting and topics are set: go straight to "When & what" to confirm them.
      setCreateStep(2)
    })
  }, [sittingPrefill, checkedStreamReady, streamCheck])

  // A sitting chosen elsewhere is recorded from the Bundestag relay: pick it, so the
  // stream is checked and its plan loaded without another click.
  const prefillSitting = sittingPrefill?.sitting ?? 0
  useEffect(() => {
    if (!prefillSitting) return
    let cancelled = false
    void api
      .get<{ enabled: boolean; sources: RelaySource[] }>(
        "/api/v1/transcription/stream-relay/sources"
      )
      .then((result) => {
        if (cancelled || !result.enabled) return
        const choice = relayChoices(result.sources).find(
          (candidate) => candidate.kind === "bundestag"
        )
        if (!choice) return
        setStreamURL(choice.source.url)
        setStreamRelayName(t("Bundestag"))
      })
      // Without a relay the user picks the source as usual.
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [prefillSitting, t])

  const selectedWizardSource: SessionSourceChoice =
    captureMode === "external" ? externalSourceType : captureMode
  const selectedWizardSourceLabel =
    liveSessionSourceOptions.find(
      (option) => option.key === selectedWizardSource
    )?.label || t("Microphone")
  const selectedEndpointName =
    transcriptionEndpoints.find(
      (endpoint) => endpoint.id === effectiveSelectedEndpoint
    )?.name || "No endpoint selected"

  const sessionTopics = topics.filter(
    (topic) => topic.sessionId === snapshot?.session.id
  )
  // After a repair: the transcript and its agenda as they are now.
  const reloadOpenSnapshot = async () => {
    const id = snapshot?.session.id
    if (!id) return
    try {
      const next = await api.get<Snapshot>(
        `/api/v1/transcription/sessions/${id}`
      )
      setSnapshot((current) => (current?.session.id === id ? next : current))
      setTopics(await reloadTopics(id))
    } catch {
      /* The next update brings the changes. */
    }
  }
  const sessionSittingNumber =
    snapshot?.sources
      .map((source) => sittingNumber(source.planKey ?? ""))
      .find(Boolean) ?? 0
  // Offer the topics list for sessions that have topics, follow a Bundestag sitting, or
  // capture a Bundestag source (so the agenda items can be loaded by hand).
  const sessionTopicsVisible =
    sessionTopics.length > 0 ||
    sessionSittingNumber > 0 ||
    Boolean(
      snapshot?.sources.some(
        (source) => source.kind === "stream" && /bundestag/i.test(source.name)
      )
    )
  // While a sitting runs, its agenda is the schedule strip in the main area.
  const topicsInline =
    snapshot?.session.status === "live" &&
    sessionTopics.some((topic) => topic.plannedStartAt)
  const wizardStepIds: WizardStepId[] =
    selectedWizardSource === "stream"
      ? ["source", "setup", "when", "options"]
      : ["source", "setup", "options"]
  const wizardStep =
    wizardStepIds[Math.min(createStep, wizardStepIds.length - 1)]
  const lastWizardStep = wizardStepIds.length - 1
  const wizardSteps = wizardStepIds.map((id) =>
    id === "setup" && selectedWizardSource === "stream"
      ? liveSessionWizardSteps.stream
      : liveSessionWizardSteps[id]
  )
  const canContinueWizard =
    wizardStep === "source" ||
    (wizardStep === "setup" &&
      (captureMode !== "external" ||
        externalSourceType === "meeting-bot" ||
        checkedStreamReady)) ||
    (wizardStep === "when" && !streamSetupInvalid) ||
    (wizardStep === "options" && Boolean(effectiveSelectedEndpoint))
  const selectWizardSource = (choice: SessionSourceChoice) => {
    if (choice === "stream" || choice === "meeting-bot") {
      setCaptureMode("external")
      setExternalSourceType(choice)
      return
    }
    setCaptureMode(choice)
  }
  const goToNextWizardStep = () => {
    if (!canContinueWizard || createStep >= lastWizardStep) return
    const next = wizardStepIds[createStep + 1]
    // A bot that joins records for speaker separation; preselect it once.
    if (
      next === "options" &&
      selectedWizardSource === "meeting-bot" &&
      botJoins &&
      !speakerChoiceMade &&
      diarizationEndpoints[0]
    ) {
      setSelectedDiarizationEndpoint(diarizationEndpoints[0].id)
    }
    // Name a session after when and what it captures unless it was renamed.
    if (
      next === "options" &&
      selectedWizardSource !== "stream" &&
      !titleEdited
    ) {
      const when = new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date())
      setTitle(
        selectedWizardSource === "meeting-bot"
          ? t("Meeting {value0}", { value0: when })
          : t("Recording {value0}", { value0: when })
      )
    }
    if (
      next === "options" &&
      selectedWizardSource === "stream" &&
      !titleEdited
    ) {
      const session = streamPlan.find(
        (item) => item.key === streamSchedule.planKey
      )
      setTitle(
        streamSchedule.when === "sitting" && session
          ? `${effectiveStreamName} · ${session.title}`
          : effectiveStreamName
      )
    }
    setCreateStep(createStep + 1)
  }
  const goToPreviousWizardStep = () => {
    if (createStep === 0) return
    setCreateStep(createStep - 1)
  }
  const captureViewMode = snapshot
    ? resolveCaptureViewMode(snapshot, captureMode, externalSourceType)
    : "microphone"
  const workspaceMediaKind =
    snapshot?.session.status === "completed"
      ? snapshot.recordings.length > 0
        ? ("audio" as const)
        : ("none" as const)
      : ("none" as const)
  const dialogOpen =
    (createOpen && !sessionId) ||
    streamDialogOpen ||
    botDialogOpen ||
    shareOpen ||
    Boolean(workspaceSpeaker)

  return (
    <ScrollArea
      className="w-full min-w-0 flex-1"
      contentClassName="flex min-h-full w-full min-w-0 flex-col gap-4 p-4 sm:p-6"
    >
      {error && !dialogOpen ? (
        <ToastFeedback message={error} type="destructive" />
      ) : null}

      {!sessionId && !createOpen ? (
        <VideoTranscriptionLibrary
          kind="live"
          ownerId={user.id}
          revision={sessions
            .map((session) => `${session.id}:${session.updatedAt}`)
            .join("|")}
          onCreate={openCreateWizard}
        />
      ) : !snapshot && !createOpen ? (
        <div
          className="flex min-h-64 items-center justify-center gap-3 text-muted-foreground"
          role="status"
        >
          {error ? (
            <Link
              href={backHref}
              className="rounded-md text-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {backLabel}
            </Link>
          ) : (
            <>
              <Spinner className="size-5" aria-hidden="true" />
              {t("Opening recording…")}
            </>
          )}
        </div>
      ) : snapshot && !createOpen && snapshot.session.status === "completed" ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href={backHref}
              className="rounded-md text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {backLabel}
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <TranscriptionLogButton sessionId={snapshot.session.id} />
              {snapshot.access !== "view" ? (
                <TopicProtocolImportAction
                  key={snapshot.session.id}
                  onError={setError}
                  sessionId={snapshot.session.id}
                />
              ) : null}
              {snapshot.access !== "view" ? (
                <TranscriptRepairMenu
                  hasLines={snapshot.segments.length > 0}
                  live={false}
                  speakers={snapshot.speakers}
                  topics={sessionTopics}
                  onChanged={() => void reloadOpenSnapshot()}
                  onDelete={
                    (snapshot.access ?? "owner") === "owner"
                      ? () => setDeleteOpen(true)
                      : undefined
                  }
                  onError={setError}
                  sessionId={snapshot.session.id}
                />
              ) : null}
              {(snapshot.access ?? "owner") === "owner" ? (
                <>
                  <TranscriptionDeleteButton
                    hideTrigger
                    ids={[snapshot.session.id]}
                    onDeleted={() => {
                      setSnapshot(null)
                      onSessionsChanged()
                      router.push(backHref)
                    }}
                    onOpenChange={setDeleteOpen}
                    open={deleteOpen}
                  />
                  <TranscriptionDoneButton
                    onChange={(doneAt) =>
                      setSnapshot((current) =>
                        current
                          ? {
                              ...current,
                              session: { ...current.session, doneAt },
                            }
                          : current
                      )
                    }
                    session={snapshot.session}
                  />
                </>
              ) : null}
            </div>
          </div>
          {snapshot.supportUntil ? (
            <SupportAccessBanner
              onEnded={() => router.push(backHref)}
              sessionId={snapshot.session.id}
              until={snapshot.supportUntil}
            />
          ) : null}
          <TranscriptWorkspace
            key={snapshot.session.id}
            agendaTopics={sessionTopics}
            lineTopics={
              sessionTopics.length > 0 && snapshot.access !== "view"
                ? {
                    sessionId: snapshot.session.id,
                    topics: sessionTopics,
                    onTopics: setTopics,
                  }
                : undefined
            }
            // "Ask AI" beside the transcript offers the same chat.
            hideAskAction
            readOnly={snapshot.access === "view"}
            currentTimeMs={workspaceTimeMs}
            mediaKind={workspaceMediaKind}
            onCurrentTimeChange={setWorkspaceTimeMs}
            onError={setError}
            onRefreshPlayback={async () => undefined}
            onRenameSpeaker={openWorkspaceSpeakerRename}
            onStartChat={onStartChat}
            onSnapshotChange={(updater) =>
              setSnapshot((current) =>
                current ? { ...current, ...updater(current) } : current
              )
            }
            onVideoDurationChange={setWorkspaceDurationMs}
            onVideoPlaybackError={setWorkspacePlaybackError}
            topicsPanel={
              sessionTopics.length > 0 ? (
                <WorkspaceTopics
                  canEdit={snapshot.access !== "view"}
                  onTopics={setTopics}
                  sessionId={snapshot.session.id}
                  topics={sessionTopics}
                  topicsOnly={snapshot.sources.some(
                    (source) => source.captureScope === "topics"
                  )}
                />
              ) : undefined
            }
            processingActive={
              (snapshot.liveProcessing?.status !== undefined &&
                snapshot.liveProcessing.status !== "completed") ||
              (!snapshot.liveProcessing &&
                topicSpeakersActive(snapshot.topicSpeakers))
            }
            processingStatus={
              snapshot.liveProcessing && snapshot.session.startedAt ? (
                <LiveTranscriptProcessingPanel
                  snapshot={snapshot}
                  onChange={(next) => setSnapshot(next)}
                  onError={setError}
                  readOnly={(snapshot.access ?? "owner") !== "owner"}
                />
              ) : snapshot.topicSpeakers &&
                topicSpeakersShown(snapshot.topicSpeakers) ? (
                <TopicSpeakerProcessingPanel
                  state={snapshot.topicSpeakers}
                  onError={setError}
                  readOnly={snapshot.access === "view"}
                  onRetried={() =>
                    setSnapshot((current) =>
                      current?.topicSpeakers
                        ? {
                            ...current,
                            topicSpeakers: {
                              ...current.topicSpeakers,
                              status: "processing",
                              stage: "audio",
                              error: undefined,
                            },
                          }
                        : current
                    )
                  }
                />
              ) : undefined
            }
            transcriptNotice={
              snapshot.topicNotSelected ? <TopicNotSelectedNotice /> : undefined
            }
            speakerNotice={
              snapshot.topicSpeakers ? (
                <TopicSpeakerNotice state={snapshot.topicSpeakers} />
              ) : undefined
            }
            speakerSeparation={
              snapshot.liveProcessing &&
              snapshot.session.diarizationEndpointId &&
              (!snapshot.access || snapshot.access === "owner")
                ? {
                    running:
                      rediarizing ||
                      ["queued", "processing"].includes(
                        snapshot.liveProcessing.status
                      ),
                    onRunAgain: () => setRediarizeOpen(true),
                  }
                : undefined
            }
            snapshot={snapshot}
            videoDurationMs={workspaceDurationMs}
            videoPlaybackError={workspacePlaybackError}
            videoRef={workspaceVideoRef}
          />
          <ConfirmActionDialog
            open={rediarizeOpen}
            title={t("Separate speakers again?")}
            description={t(
              "The speakers are recognized again from the recording. The current speakers and the names given to them are removed; edited text stays."
            )}
            confirmLabel={t("Separate speakers again")}
            pending={rediarizing}
            onOpenChange={setRediarizeOpen}
            onConfirm={async () => {
              setRediarizing(true)
              try {
                await api.post(
                  `/api/v1/transcription/sessions/${snapshot.session.id}/processing?action=rediarize`
                )
                setSnapshot(
                  await api.get<Snapshot>(
                    `/api/v1/transcription/sessions/${snapshot.session.id}`
                  )
                )
                setRediarizeOpen(false)
              } catch (caught) {
                setError(
                  caught instanceof Error
                    ? caught.message
                    : t("Processing could not be updated.")
                )
              } finally {
                setRediarizing(false)
              }
            }}
          />
        </>
      ) : snapshot && !createOpen ? (
        <>
          <LiveTranscriptionConversationView
            processingSettings={
              snapshot.access && snapshot.access !== "owner" ? null : (
                <LiveProcessingSettings
                  key={snapshot.session.id}
                  snapshot={snapshot}
                  endpoints={endpoints}
                  diarizationEndpoints={diarizationEndpoints}
                  grammarEndpoints={grammarEndpoints}
                  onChange={(next) => setSnapshot(next)}
                />
              )
            }
            capturing={capturing}
            canStartCapture
            joinRequests={joinRequests}
            level={level}
            loading={loading}
            onPauseOrResume={pauseOrResume}
            onRefreshJoinRequests={refreshJoinRequests}
            onRenameSpeaker={(speakerId, name) => {
              void renameSpeaker(speakerId, name)
            }}
            onSetJoinRequest={setJoinRequest}
            onShare={() =>
              void (snapshot.session.joinCode
                ? setShareOpen(true)
                : rotateJoinCode())
            }
            onEditSchedule={
              snapshot.access && snapshot.access !== "owner"
                ? undefined
                : setEditingSchedule
            }
            topics={sessionTopics}
            topicsInline={topicsInline}
            topicsPanel={
              sessionTopicsVisible ? (
                <LiveTranscriptionTopics
                  canEdit={snapshot.access !== "view"}
                  inline={topicsInline}
                  capturing={snapshot.sources.some(
                    (source) =>
                      source.kind === "stream" && source.status === "connected"
                  )}
                  paused={snapshot.sources.some(
                    (source) =>
                      source.kind === "stream" &&
                      source.captureScope === "topics" &&
                      source.transportStatus === "scheduled"
                  )}
                  topicsOnly={snapshot.sources.some(
                    (source) => source.captureScope === "topics"
                  )}
                  defaultSittingNo={sessionSittingNumber || undefined}
                  finishedNotice={
                    topicNotice?.sessionId === snapshot.session.id
                      ? topicNotice
                      : null
                  }
                  onDismissNotice={() => setTopicNotice(null)}
                  onTopics={setTopics}
                  sessionId={snapshot.session.id}
                  topics={sessionTopics}
                  extraActions={
                    snapshot.access !== "view" ? (
                      <>
                        {sessionTopics.length > 0 ? (
                          <TopicDetectionSelect
                            mode={snapshot.topicDetection ?? "auto"}
                            onChange={(mode) =>
                              setSnapshot((current) =>
                                current
                                  ? { ...current, topicDetection: mode }
                                  : current
                              )
                            }
                            onError={setError}
                            sessionId={snapshot.session.id}
                          />
                        ) : null}
                        <TranscriptRepairMenu
                          hasLines={snapshot.segments.length > 0}
                          live
                          speakers={snapshot.speakers}
                          topics={sessionTopics}
                          onChanged={() => void reloadOpenSnapshot()}
                          onError={setError}
                          sessionId={snapshot.session.id}
                        />
                      </>
                    ) : undefined
                  }
                />
              ) : null
            }
            onStartCapture={ensureCapture}
            onStopSession={stopSession}
            partial={partial}
            partialSourceId={partialSourceId}
            partialSpeakerId={partialSpeakerId}
            snapshot={snapshot}
            user={user}
            mode={captureViewMode}
            transportStatus={transportStatus}
            interruptionAt={interruptionAt}
          />
        </>
      ) : null}

      {createOpen && !sessionId ? (
        <TranscriptionCreationFlow
          title={t("New live session")}
          description={t("Choose an audio source and how it is processed.")}
          actions={
            <HelpLink anchor="new-session" article="user/live-transcription" />
          }
          steps={wizardSteps}
          step={Math.min(createStep, lastWizardStep)}
          onStepChange={(step) => {
            if (step < createStep) setCreateStep(step)
            else if (step === createStep + 1) goToNextWizardStep()
          }}
          busy={starting}
          footer={
            <footer className="flex flex-wrap items-center justify-end gap-4 pt-4">
              <div className="flex items-center justify-end gap-2">
                {createStep > 0 ? (
                  <Button
                    disabled={starting}
                    onClick={goToPreviousWizardStep}
                    variant="outline"
                  >
                    <ArrowLeft data-icon="inline-start" /> {t("Back")}
                  </Button>
                ) : (
                  <Button
                    onClick={() => setCreateOpen(false)}
                    variant="outline"
                  >
                    {t("Cancel")}
                  </Button>
                )}
                {createStep < lastWizardStep ? (
                  <Button
                    disabled={!canContinueWizard}
                    onClick={goToNextWizardStep}
                  >
                    {t("Continue")} <ArrowRight data-icon="inline-end" />
                  </Button>
                ) : (
                  <Button
                    disabled={starting || !effectiveSelectedEndpoint}
                    onClick={() => void createSession()}
                  >
                    {starting ? (
                      <>
                        <Spinner data-icon="inline-start" />
                        {t("Starting…")}
                      </>
                    ) : (
                      <>
                        <Play data-icon="inline-start" />{" "}
                        {selectedWizardSource === "stream" && streamScheduled
                          ? t("Create and schedule")
                          : t("Start session")}
                      </>
                    )}
                  </Button>
                )}
              </div>
            </footer>
          }
        >
          {error ? (
            <div className="flex flex-col gap-3">
              <DialogError message={error} />
              {error === youtubeCaptureGuidance ? (
                <Button
                  className="w-fit"
                  onClick={() => {
                    setError("")
                    setCaptureMode("system-audio")
                    setCreateStep(1)
                  }}
                  variant="outline"
                >
                  <MonitorUp data-icon="inline-start" />{" "}
                  {t("Use browser tab audio")}
                </Button>
              ) : null}
            </div>
          ) : null}

          {wizardStep === "source" ? (
            <div className="flex flex-col gap-5" key="source-step">
              <div>
                <p className="text-sm font-medium">
                  {t("What do you want to capture?")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t(
                    "Pick the source that already has the audio. You can add more sources after the room is created."
                  )}
                </p>
              </div>
              <ChoiceCards
                aria-label={t("Audio source")}
                columns={2}
                aspect="16 / 4"
                onValueChange={(value) =>
                  selectWizardSource(value as SessionSourceChoice)
                }
                value={selectedWizardSource}
              >
                {liveSessionSourceOptions.map((option) => {
                  const OptionIcon = option.icon
                  return (
                    <ChoiceCards.Item key={option.key} value={option.key}>
                      <ChoiceCards.Media>
                        <OptionIcon aria-hidden="true" className="size-8" />
                      </ChoiceCards.Media>
                      <ChoiceCards.Label>{option.label}</ChoiceCards.Label>
                      <ChoiceCards.Description>
                        {option.description}
                      </ChoiceCards.Description>
                    </ChoiceCards.Item>
                  )
                })}
              </ChoiceCards>
              <PuAlert tone="info" variant="plain">
                <PuAlert.Icon>
                  <ShieldCheck aria-hidden="true" />
                </PuAlert.Icon>
                <PuAlert.Title>
                  {t("Audio stays under your control")}
                </PuAlert.Title>
                <PuAlert.Description>
                  {t(
                    "Browser sources ask for permission only when you start. Direct URLs are encrypted at rest, and meeting bots receive a scoped ingest credential."
                  )}
                </PuAlert.Description>
              </PuAlert>
            </div>
          ) : wizardStep === "when" ? (
            <div className="flex flex-col gap-5" key="when-step">
              <div>
                <p className="text-sm font-medium">
                  {t("When and what should JustAI capture?")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {effectiveStreamName}
                </p>
              </div>
              <StreamWhenFields
                onChange={setStreamSchedule}
                plan={streamPlan}
                planLoading={streamPlanLoading}
                schedule={streamSchedule}
              />
            </div>
          ) : wizardStep === "setup" ? (
            <div className="flex flex-col gap-5" key="setup-step">
              <div className="flex items-start gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  {selectedWizardSource === "microphone" ? (
                    <Mic aria-hidden="true" />
                  ) : selectedWizardSource === "system-audio" ? (
                    <MonitorUp aria-hidden="true" />
                  ) : selectedWizardSource === "stream" ? (
                    <Tv aria-hidden="true" />
                  ) : (
                    <Bot aria-hidden="true" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-medium">
                    {t("Set up")} {selectedWizardSourceLabel}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {selectedWizardSource === "microphone"
                      ? t("Choose the microphone this browser should stream.")
                      : selectedWizardSource === "system-audio"
                        ? t(
                            "Choose a tab, window, or screen in the browser picker."
                          )
                        : selectedWizardSource === "stream"
                          ? t(
                              "Pick a relay source or paste a livestream link. JustAI checks it right away."
                            )
                          : t(
                              "Prepare a platform adapter or desktop companion to send meeting audio."
                            )}
                  </p>
                </div>
              </div>

              {selectedWizardSource === "microphone" ? (
                <FieldGroup>
                  <Field>
                    <FieldLabel>{t("Microphone")}</FieldLabel>
                    <Select
                      onValueChange={(value) =>
                        setDeviceLabel(value === "default" ? "" : (value ?? ""))
                      }
                      value={deviceLabel || "default"}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue
                          placeholder={t("System default microphone")}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectGroupLabel>
                            {t("Audio inputs")}
                          </SelectGroupLabel>
                          <SelectItem value="default">
                            {t("System default")}
                          </SelectItem>
                          {devices.map((device, index) => (
                            <SelectItem
                              key={device.deviceId || `audio-input-${index}`}
                              value={device.deviceId}
                            >
                              {device.label ||
                                t("Microphone {value0}", { value0: index + 1 })}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <FieldDescription>
                      {t(
                        "Permission is requested only after you press Start session."
                      )}
                    </FieldDescription>
                  </Field>
                </FieldGroup>
              ) : selectedWizardSource === "system-audio" ? (
                <div className="flex flex-col gap-4">
                  <Frame>
                    <Frame.Header>
                      <Frame.Title>
                        {t("Share audio from your browser")}
                      </Frame.Title>
                    </Frame.Header>
                    <Frame.Panel>
                      {[
                        t("Keep the tab, window, or screen open."),
                        t("Choose it in the native share picker."),
                        t("Turn on Share audio before confirming."),
                      ].map((instruction, index) => (
                        <Frame.Row key={instruction}>
                          <Frame.Media>
                            <span className="text-xs font-semibold tabular-nums">
                              {index + 1}
                            </span>
                          </Frame.Media>
                          <Frame.Content>
                            <Frame.Title as="p">{instruction}</Frame.Title>
                          </Frame.Content>
                        </Frame.Row>
                      ))}
                    </Frame.Panel>
                  </Frame>
                  <PuAlert tone="info" variant="plain">
                    <PuAlert.Icon>
                      <AudioLines aria-hidden="true" />
                    </PuAlert.Icon>
                    <PuAlert.Title>{t("Great for livestreams")}</PuAlert.Title>
                    <PuAlert.Description>
                      {t(
                        "Open YouTube, a TV livestream, or a webinar in a tab, then share that tab’s audio. JustAI does not need the page URL."
                      )}
                    </PuAlert.Description>
                  </PuAlert>
                </div>
              ) : selectedWizardSource === "stream" ? (
                <FieldGroup>{streamSourceFields}</FieldGroup>
              ) : (
                <FieldGroup>
                  <Field>
                    <FieldLabel>{t("Meeting platform")}</FieldLabel>
                    <Select
                      items={botPlatformItems}
                      onValueChange={(value) =>
                        setBotPlatform(value ?? "generic")
                      }
                      value={botPlatform}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={t("Choose a platform")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectGroupLabel>
                            {t("Adapter type")}
                          </SelectGroupLabel>
                          <SelectItem value="generic">
                            {t("Custom / desktop adapter")}
                          </SelectItem>
                          <SelectItem value="zoom">Zoom</SelectItem>
                          <SelectItem value="google-meet">
                            Google Meet
                          </SelectItem>
                          <SelectItem value="microsoft-teams">
                            Microsoft Teams
                          </SelectItem>
                          <SelectItem value="cisco-meeting-server">
                            Cisco Meeting Server
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel>
                      {t("Meeting URL")}{" "}
                      {botJoins ? null : (
                        <span className="text-muted-foreground">
                          {t("(optional)")}
                        </span>
                      )}
                    </FieldLabel>
                    <Input
                      id="session-bot-url"
                      onChange={(event) => setBotMeetingURL(event.target.value)}
                      placeholder="https://…"
                      type="url"
                      value={botMeetingURL}
                    />
                    <FieldDescription>
                      {botJoins
                        ? t("The bot opens this link to join the meeting.")
                        : t(
                            "Stored encrypted for your adapter. JustAI will not sign in to a third-party meeting for you."
                          )}
                    </FieldDescription>
                  </Field>
                  {botJoinFields}
                </FieldGroup>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-5" key="options-step">
              <FieldGroup>
                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
                  <Field>
                    <FieldLabel>{t("Session name")}</FieldLabel>
                    <Input
                      id="session-title"
                      onChange={(event) => {
                        setTitle(event.target.value)
                        setTitleEdited(true)
                      }}
                      value={title}
                    />
                  </Field>
                  <Field>
                    <FieldLabel>{t("Language")}</FieldLabel>
                    <Select
                      items={languageItems}
                      onValueChange={(value) => setLanguage(value || "auto")}
                      value={language}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {languageItems.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                </div>

                <Frame>
                  <Frame.Header>
                    <Frame.Title>{t("Processing")}</Frame.Title>
                  </Frame.Header>
                  <Frame.Panel>
                    <Frame.Row>
                      <Frame.Content>
                        <Frame.Title as="p">
                          {t("Separate speakers")}
                        </Frame.Title>
                        <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                          {diarizationEndpoints.length === 0
                            ? t("No speaker separation endpoint is configured.")
                            : t(
                                "Label who is talking. Agenda topics get their speakers shortly after each one ends, everything else after capture ends. Turns on audio recording."
                              )}
                        </Frame.Description>
                      </Frame.Content>
                      <Frame.Actions>
                        <Switch
                          checked={Boolean(selectedDiarizationEndpoint)}
                          disabled={diarizationEndpoints.length === 0}
                          aria-label={t("Separate speakers")}
                          id="session-option-speakers"
                          onCheckedChange={(on) => {
                            setSpeakerChoiceMade(true)
                            setSelectedDiarizationEndpoint(
                              on ? (diarizationEndpoints[0]?.id ?? "") : ""
                            )
                          }}
                        />
                      </Frame.Actions>
                    </Frame.Row>
                    {diarizationEndpoints.some(
                      (endpoint) =>
                        endpoint.id === selectedDiarizationEndpoint &&
                        endpoint.providerType === "pyannote"
                    ) && voice.controls}

                    {selectedWizardSource === "stream" ? (
                      <Frame.Row>
                        <Frame.Content>
                          <Frame.Title as="p">
                            {t("Names from video captions")}
                          </Frame.Title>
                          <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                            {!selectedDiarizationEndpoint
                              ? t(
                                  "Enable speaker separation to match names to voices."
                                )
                              : captionEndpointChoices(endpoints).length === 0
                                ? t(
                                    "Configure an enabled vision endpoint to use this step."
                                  )
                                : t(
                                    "Read the speaker names shown on screen after speaker separation. Works for TV livestreams captured through a stream relay with images."
                                  )}
                          </Frame.Description>
                        </Frame.Content>
                        <Frame.Actions>
                          <Switch
                            checked={Boolean(
                              selectedDiarizationEndpoint && captionOptions
                            )}
                            disabled={
                              !selectedDiarizationEndpoint ||
                              captionEndpointChoices(endpoints).length === 0
                            }
                            aria-label={t("Names from video captions")}
                            id="session-option-captions"
                            onCheckedChange={(on) => {
                              const next = on
                                ? defaultCaptionOptions(endpoints)
                                : null
                              setCaptionOptions(next)
                              saveCaptionOptions(next)
                            }}
                          />
                        </Frame.Actions>
                      </Frame.Row>
                    ) : null}

                    <Frame.Row>
                      <Frame.Content>
                        <Frame.Title as="p">{t("Polish grammar")}</Frame.Title>
                        <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                          {grammarEndpoints.length === 0
                            ? t("No chat endpoint is configured.")
                            : t(
                                "Clean up wording when capture ends. The verbatim transcript stays available."
                              )}
                        </Frame.Description>
                      </Frame.Content>
                      <Frame.Actions>
                        <Switch
                          checked={Boolean(selectedGrammarEndpoint)}
                          disabled={grammarEndpoints.length === 0}
                          aria-label={t("Polish grammar")}
                          id="session-option-grammar"
                          onCheckedChange={(on) =>
                            setSelectedGrammarEndpoint(
                              on
                                ? (grammarEndpoints.find(
                                    (endpoint) => endpoint.isDefault
                                  )?.id ??
                                    grammarEndpoints[0]?.id ??
                                    "")
                                : ""
                            )
                          }
                        />
                      </Frame.Actions>
                    </Frame.Row>

                    <Frame.Row>
                      <Frame.Content>
                        <Frame.Title as="p">
                          {t("Record source audio")}
                        </Frame.Title>
                        <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                          {t(
                            "Encrypted, source-separated tracks. Default retention: 30 days."
                          )}
                        </Frame.Description>
                      </Frame.Content>
                      <Frame.Actions>
                        <Switch
                          checked={
                            recordAudio || Boolean(selectedDiarizationEndpoint)
                          }
                          disabled={Boolean(selectedDiarizationEndpoint)}
                          aria-label={t("Record source audio")}
                          id="session-option-record"
                          onCheckedChange={setRecordAudio}
                        />
                      </Frame.Actions>
                    </Frame.Row>

                    <Frame.Row>
                      <Frame.Content>
                        <Frame.Title as="p">
                          {t("Share with the workspace")}
                        </Frame.Title>
                        <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                          {shareWithWorkspace
                            ? t(
                                "Everyone in the workspace can read it. You can change this and invite others under Share."
                              )
                            : t(
                                "Only you, and the people you invite under Share."
                              )}
                        </Frame.Description>
                      </Frame.Content>
                      <Frame.Actions>
                        <Switch
                          checked={shareWithWorkspace}
                          aria-label={t("Share with the workspace")}
                          id="session-option-share"
                          onCheckedChange={setShareWithWorkspace}
                        />
                      </Frame.Actions>
                    </Frame.Row>
                  </Frame.Panel>
                </Frame>

                <Collapsible defaultOpen={!effectiveSelectedEndpoint}>
                  <CollapsibleTrigger className="group/advanced flex w-full items-center gap-2 rounded-lg py-1 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {t("Advanced settings")}
                    <span className="min-w-0 flex-1 truncate text-left text-xs font-normal text-muted-foreground">
                      {selectedEndpointName}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className="size-4 text-muted-foreground transition-transform group-data-[panel-open]/advanced:rotate-180"
                    />
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <FieldGroup className="pt-4">
                      <Field>
                        <FieldLabel>{t("Transcription endpoint")}</FieldLabel>
                        <Select
                          items={transcriptionEndpoints.map((endpoint) => ({
                            value: endpoint.id,
                            label: endpoint.name,
                          }))}
                          onValueChange={(value) =>
                            setSelectedEndpoint(value ?? "")
                          }
                          value={effectiveSelectedEndpoint}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue
                              placeholder={t("Select a transcription endpoint")}
                            />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectGroupLabel>
                                {t("Transcription providers")}
                              </SelectGroupLabel>
                              {transcriptionEndpoints.map((endpoint) => (
                                <SelectItem
                                  key={endpoint.id}
                                  value={endpoint.id}
                                >
                                  {endpoint.name} · {endpoint.providerType} ·{" "}
                                  {t(transcriptionModeLabel(endpoint))}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                      {selectedDiarizationEndpoint ? (
                        <Field>
                          <FieldLabel>
                            {t("Speaker separation after capture")}
                          </FieldLabel>
                          <Select
                            items={[
                              { value: "none", label: "No speaker separation" },
                              ...diarizationEndpoints.map((endpoint) => ({
                                value: endpoint.id,
                                label: endpoint.name,
                              })),
                            ]}
                            onValueChange={(value) =>
                              setSelectedDiarizationEndpoint(
                                value === "none" ? "" : (value ?? "")
                              )
                            }
                            value={selectedDiarizationEndpoint || "none"}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue
                                placeholder={t("Optional speaker separation")}
                              />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectGroupLabel>
                                  {t("Speaker providers")}
                                </SelectGroupLabel>
                                <SelectItem value="none">
                                  {t("No speaker separation")}
                                </SelectItem>
                                {diarizationEndpoints.map((endpoint) => (
                                  <SelectItem
                                    key={endpoint.id}
                                    value={endpoint.id}
                                  >
                                    {endpoint.name} · {endpoint.providerType}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                          <FieldDescription>
                            {t(
                              "Runs for each agenda topic shortly after it ends, otherwise after capture ends. Audio recording is required and enabled automatically."
                            )}
                          </FieldDescription>
                        </Field>
                      ) : null}
                      {selectedWizardSource === "stream" ? (
                        <VideoCaptionSettings
                          endpoints={endpoints}
                          enabled={Boolean(selectedDiarizationEndpoint)}
                          value={captionOptions}
                          onChange={setCaptionOptions}
                          showToggle={false}
                        />
                      ) : null}
                      {selectedGrammarEndpoint ? (
                        <Field>
                          <FieldLabel>{t("Grammar polish")}</FieldLabel>
                          <Select
                            items={[
                              {
                                value: "none",
                                label: "Keep verbatim transcript",
                              },
                              ...grammarEndpoints.map((endpoint) => ({
                                value: endpoint.id,
                                label: endpoint.name,
                              })),
                            ]}
                            onValueChange={(value) =>
                              setSelectedGrammarEndpoint(
                                value === "none" ? "" : (value ?? "")
                              )
                            }
                            value={selectedGrammarEndpoint || "none"}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue
                                placeholder={t("Optional grammar polish")}
                              />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectGroupLabel>
                                  {t("Writing providers")}
                                </SelectGroupLabel>
                                <SelectItem value="none">
                                  {t("Keep verbatim transcript")}
                                </SelectItem>
                                {grammarEndpoints.map((endpoint) => (
                                  <SelectItem
                                    key={endpoint.id}
                                    value={endpoint.id}
                                  >
                                    {endpoint.name} · {endpoint.providerType}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                          <FieldDescription>
                            {t(
                              "Runs automatically after speaker separation, when capture ends."
                            )}
                          </FieldDescription>
                        </Field>
                      ) : null}
                    </FieldGroup>
                  </CollapsibleContent>
                </Collapsible>
              </FieldGroup>
              {selectedWizardSource === "stream" ? (
                <Frame>
                  <Frame.Header>
                    <Frame.Title>{t("Overview")}</Frame.Title>
                  </Frame.Header>
                  <Frame.Panel>
                    <Frame.Row>
                      <Frame.Media>
                        <Tv aria-hidden="true" />
                      </Frame.Media>
                      <Frame.Content>
                        <Frame.Title as="p">{effectiveStreamName}</Frame.Title>
                        <Frame.Description>
                          {t(
                            "Captured on the server; your browser can be closed. Short drops are reconnected automatically."
                          )}
                        </Frame.Description>
                      </Frame.Content>
                      <Frame.Actions>
                        <Button
                          onClick={() => setCreateStep(1)}
                          size="sm"
                          variant="ghost"
                        >
                          {t("Change")}
                        </Button>
                      </Frame.Actions>
                    </Frame.Row>
                    <Frame.Row>
                      <Frame.Media>
                        <CalendarClock aria-hidden="true" />
                      </Frame.Media>
                      <Frame.Content>
                        <Frame.Title as="p">
                          {streamSchedule.when === "sitting"
                            ? (streamPlan.find(
                                (item) => item.key === streamSchedule.planKey
                              )?.title ?? t("Bundestag sitting"))
                            : streamScheduled
                              ? t("Own time window")
                              : t("Start now")}
                        </Frame.Title>
                        <Frame.Description>
                          {describeStreamSchedule(
                            streamSchedule,
                            streamPlan,
                            t,
                            locale
                          )}
                        </Frame.Description>
                      </Frame.Content>
                      <Frame.Actions>
                        <Button
                          onClick={() => setCreateStep(2)}
                          size="sm"
                          variant="ghost"
                        >
                          {t("Change")}
                        </Button>
                      </Frame.Actions>
                    </Frame.Row>
                  </Frame.Panel>
                </Frame>
              ) : (
                <PuAlert tone="info" variant="plain">
                  <PuAlert.Icon>
                    <ShieldCheck aria-hidden="true" />
                  </PuAlert.Icon>
                  <PuAlert.Title>{t("What happens next")}</PuAlert.Title>
                  <PuAlert.Description>
                    {selectedWizardSource === "system-audio"
                      ? t(
                          "The browser opens its native share picker. Choose the tab or window and enable Share audio."
                        )
                      : selectedWizardSource === "meeting-bot"
                        ? botJoins
                          ? t(
                              "The room starts first, then JustAI's bot joins the meeting as a visible guest and transcribes what the others say."
                            )
                          : t(
                              "The room starts first, then JustAI shows a one-time ingest token for your adapter. It does not automatically join the third-party meeting."
                            )
                        : t(
                            "The browser asks for microphone permission, then audio begins flowing into the room."
                          )}
                  </PuAlert.Description>
                </PuAlert>
              )}
            </div>
          )}
        </TranscriptionCreationFlow>
      ) : null}

      <StreamScheduleEditDialog
        onClose={() => setEditingSchedule(null)}
        onSaved={(id, patch) =>
          setSnapshot((current) =>
            current
              ? {
                  ...current,
                  sources: current.sources.map((source) =>
                    source.id === id ? { ...source, ...patch } : source
                  ),
                }
              : current
          )
        }
        source={editingSchedule}
      />

      <Dialog
        open={streamDialogOpen}
        onOpenChange={(open) => {
          setStreamDialogOpen(open)
          if (!open) setError("")
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("Capture a live stream")}</DialogTitle>
            <DialogDescription>
              {t(
                "Paste a public livestream link. JustAI finds supported streams and captures them automatically, without an open browser."
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {error ? <DialogError message={error} /> : null}
            <FieldGroup>
              {streamSourceFields}
              {checkedStreamReady ? (
                <StreamWhenFields
                  onChange={setStreamSchedule}
                  plan={streamPlan}
                  schedule={streamSchedule}
                />
              ) : null}
            </FieldGroup>
          </DialogBody>
          <DialogFooter>
            <Button
              onClick={() => {
                setError("")
                setStreamDialogOpen(false)
              }}
              variant="outline"
            >
              {t("Cancel")}
            </Button>
            <Button
              disabled={
                streamStarting || !checkedStreamReady || streamSetupInvalid
              }
              onClick={() => void addStreamSource()}
            >
              {streamStarting ? (
                <>
                  <Spinner data-icon="inline-start" />
                  {t("Connecting…")}
                </>
              ) : (
                <>
                  <Tv data-icon="inline-start" />
                  {streamScheduled ? t("Schedule stream") : t("Connect stream")}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={botDialogOpen}
        onOpenChange={(open) => {
          setBotDialogOpen(open)
          if (!open) setError("")
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("Connect a meeting bot")}</DialogTitle>
            <DialogDescription>
              {t(
                "Create a source credential for a platform adapter or desktop companion. JustAI handles transcription after the adapter sends its meeting audio."
              )}
            </DialogDescription>
          </DialogHeader>
          {error ? <DialogError message={error} /> : null}
          {botSetup ? (
            <>
              <DialogBody>
                <div className="rounded-xl bg-muted/50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">{t("Ingest token")}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t(
                          "This is shown once. Store it in the adapter’s secret manager."
                        )}
                      </p>
                    </div>
                    <Button
                      aria-label={t("Copy bot ingest token")}
                      onClick={() => void copyBotToken()}
                      size="icon-sm"
                      variant="outline"
                    >
                      <Copy />
                    </Button>
                  </div>
                  <code className="mt-3 block overflow-x-auto rounded-lg bg-background p-3 text-xs break-all">
                    {botSetup.token}
                  </code>
                </div>
                <div className="rounded-xl border bg-background p-4 text-sm">
                  <p className="font-medium">{t("Adapter setup")}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t(
                      "Give the adapter the ingest token above. It will exchange it for a short-lived connection and begin sending meeting audio."
                    )}
                  </p>
                </div>
                <Collapsible>
                  <CollapsibleTrigger
                    render={
                      <Button className="w-fit" size="sm" variant="ghost" />
                    }
                  >
                    {t("Advanced protocol details")}
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-2 flex flex-col gap-2 rounded-xl border bg-muted/30 p-4 text-xs text-muted-foreground">
                    <p>
                      1. POST to <code>{botSetup.ticketPath}</code> with
                      <code> Authorization: Bearer &lt;token&gt;</code>.
                    </p>
                    <p>
                      2. Open{" "}
                      <code>{botSetup.streamPath}?ticket=&lt;ticket&gt;</code>.
                    </p>
                    <p>
                      3. Read the <code>streamId</code> from{" "}
                      <code>transport.ready</code>. Use its{" "}
                      <code>uploadToken</code> as <code>X-Stream-Token</code>,
                      POST sequenced <code>transcription.start</code> to{" "}
                      <code>/events</code>, and batched PCM16 frames to{" "}
                      <code>/audio</code> using the{" "}
                      <code>{botSetup.protocol}</code> format.
                    </p>
                  </CollapsibleContent>
                </Collapsible>
              </DialogBody>
              <DialogFooter>
                <Button onClick={() => setBotDialogOpen(false)}>
                  {t("Done")}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogBody>
                <FieldGroup>
                  <Field>
                    <FieldLabel>{t("Source name")}</FieldLabel>
                    <Input
                      id="bot-source-name"
                      onChange={(event) => setBotName(event.target.value)}
                      placeholder={botPlatformLabel(botPlatform, t)}
                      value={botName}
                    />
                  </Field>
                  <Field>
                    <FieldLabel>{t("Meeting platform")}</FieldLabel>
                    <Select
                      items={botPlatformItems}
                      onValueChange={(value) =>
                        setBotPlatform(value ?? "generic")
                      }
                      value={botPlatform}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={t("Choose a platform")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectGroupLabel>
                            {t("Adapter type")}
                          </SelectGroupLabel>
                          <SelectItem value="generic">
                            {t("Custom / desktop adapter")}
                          </SelectItem>
                          <SelectItem value="zoom">Zoom</SelectItem>
                          <SelectItem value="google-meet">
                            Google Meet
                          </SelectItem>
                          <SelectItem value="microsoft-teams">
                            Microsoft Teams
                          </SelectItem>
                          <SelectItem value="cisco-meeting-server">
                            Cisco Meeting Server
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel>
                      {t("Meeting URL")}{" "}
                      {botJoins ? null : (
                        <span className="text-muted-foreground">
                          {t("(optional)")}
                        </span>
                      )}
                    </FieldLabel>
                    <Input
                      id="bot-meeting-url"
                      onChange={(event) => setBotMeetingURL(event.target.value)}
                      placeholder="https://…"
                      type="url"
                      value={botMeetingURL}
                    />
                    <FieldDescription>
                      {botJoins
                        ? t("The bot opens this link to join the meeting.")
                        : t(
                            "Saved encrypted for the adapter configuration; JustAI does not automatically sign in to third-party meetings."
                          )}
                    </FieldDescription>
                  </Field>
                  {botJoinFields}
                </FieldGroup>
              </DialogBody>
              <DialogFooter>
                <Button
                  onClick={() => setBotDialogOpen(false)}
                  variant="outline"
                >
                  {t("Cancel")}
                </Button>
                <Button
                  disabled={botStarting}
                  onClick={() => void createBotSource()}
                >
                  {botStarting ? (
                    <>
                      <Spinner data-icon="inline-start" />
                      {t("Creating…")}
                    </>
                  ) : (
                    <>
                      <Bot data-icon="inline-start" /> {t("Create bot source")}
                    </>
                  )}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={shareOpen}
        onOpenChange={(open) => {
          setShareOpen(open)
          if (!open) setError("")
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("Join this room")}</DialogTitle>
            <DialogDescription>
              {t(
                "Share this persistent link. The microphone connects only after you approve the request here."
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {error ? <DialogError message={error} /> : null}
            {snapshot?.session.joinCode ? (
              <div className="flex min-w-0 items-center gap-2 rounded-xl bg-muted/50 p-3">
                <code className="min-w-0 flex-1 text-xs break-all text-muted-foreground">
                  {new URL(
                    transcriptionJoinPath(snapshot.session.joinCode),
                    typeof window === "undefined"
                      ? "http://localhost"
                      : window.location.origin
                  ).toString()}
                </code>
                <Button
                  aria-label={t("Copy room link")}
                  onClick={() => void copyJoinLink()}
                  size="icon-sm"
                  variant="outline"
                >
                  {joinLinkCopied ? <Check /> : <Copy />}
                </Button>
              </div>
            ) : null}
            <div className="flex items-center justify-between rounded-xl bg-muted/50 p-4">
              <span className="font-mono text-2xl font-semibold tracking-[0.32em]">
                {snapshot?.session.joinCode ?? "--------"}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  onClick={() => void rotateJoinCode()}
                  size="sm"
                  variant="outline"
                >
                  {t("New code")}
                </Button>
                {snapshot?.session.joinCode && (
                  <Button
                    aria-label={t("Copy room code")}
                    onClick={() => void copyJoinCode()}
                    size="icon-sm"
                    variant="outline"
                  >
                    {copied ? <Check /> : <Copy />}
                  </Button>
                )}
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button onClick={() => setShareOpen(false)}>{t("Done")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(workspaceSpeaker)}
        onOpenChange={(open) => {
          if (!open && !workspaceSpeakerSaving) {
            setError("")
            setWorkspaceSpeaker(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Rename speaker")}</DialogTitle>
            <DialogDescription>
              {t(
                "This name is used throughout the finished transcript and its exports."
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {error ? <DialogError message={error} /> : null}
            <FieldGroup>
              <Field>
                <FieldLabel>{t("Name")}</FieldLabel>
                <Input
                  autoFocus
                  id="workspace-speaker-name"
                  onChange={(event) =>
                    setWorkspaceSpeakerName(event.target.value)
                  }
                  value={workspaceSpeakerName}
                />
              </Field>
              {snapshot && workspaceSpeaker && (
                <SpeakerLibrary
                  key={workspaceSpeaker.id}
                  sessionId={snapshot.session.id}
                  speakerId={workspaceSpeaker.id}
                  name={workspaceSpeakerName}
                  onSelect={setWorkspaceSpeakerName}
                />
              )}
            </FieldGroup>
          </DialogBody>
          <DialogFooter>
            <Button
              disabled={workspaceSpeakerSaving}
              onClick={() => {
                setError("")
                setWorkspaceSpeaker(null)
              }}
              variant="outline"
            >
              {t("Cancel")}
            </Button>
            <Button
              disabled={workspaceSpeakerSaving || !workspaceSpeakerName.trim()}
              onClick={() => void saveWorkspaceSpeakerName()}
            >
              {workspaceSpeakerSaving ? (
                <Spinner data-icon="inline-start" />
              ) : null}
              {t("Save name")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ScrollArea>
  )
}

function resolveCaptureViewMode(
  snapshot: Snapshot,
  fallbackMode: CaptureMode,
  fallbackExternalSourceType: ExternalSourceType
): "microphone" | LiveTranscriptionCaptureViewMode {
  const primarySource = snapshot.sources[0]
  // A sitting imported from its plenary protocol reads like a captured Bundestag stream.
  if (primarySource?.kind === "stream" || primarySource?.kind === "protocol")
    return "stream"
  if (primarySource?.kind === "meeting-bot") return "meeting-bot"
  if (primarySource?.kind === "browser-system") return "browser-system"
  if (primarySource?.kind === "browser") return "microphone"
  if (fallbackMode === "external") return fallbackExternalSourceType
  return fallbackMode === "system-audio" ? "browser-system" : "microphone"
}

function transcriptionModeLabel(endpoint: Endpoint) {
  const realtime = endpointSupportsCapability(
    endpoint,
    "realtime-transcription"
  )
  const whisperGateway =
    endpoint.providerType === "openai-compatible" &&
    /whisper/i.test(endpoint.transcriptionModel ?? "")
  const chunked = Boolean(
    endpoint.capabilities["chunked-transcription"] ||
    (endpoint.capabilities.transcription && (!realtime || whisperGateway))
  )
  if (chunked) return "HTTP chunks"
  return "Realtime"
}

function endpointSupportsTranscription(endpoint: Endpoint) {
  const capabilities = endpoint.capabilities ?? {}
  if (Object.prototype.hasOwnProperty.call(capabilities, "transcription")) {
    return Boolean(capabilities.transcription)
  }
  if (capabilities["chunked-transcription"]) return true
  if (capabilities["realtime-transcription"]) return true
  if (
    Object.prototype.hasOwnProperty.call(capabilities, "chunked-transcription")
  ) {
    return false
  }
  if (
    Object.prototype.hasOwnProperty.call(capabilities, "realtime-transcription")
  ) {
    return false
  }
  return (
    endpoint.providerType === "openai" || endpoint.providerType === "gemini"
  )
}

function endpointSupportsCapability(endpoint: Endpoint, capability: string) {
  const capabilities = endpoint.capabilities ?? {}
  if (Object.prototype.hasOwnProperty.call(capabilities, capability)) {
    return Boolean(capabilities[capability])
  }
  return (
    (capability === "realtime-transcription" || capability === "diarization") &&
    (endpoint.providerType === "openai" || endpoint.providerType === "gemini")
  )
}

/** The agenda items beside a finished transcript, each one a jump into it. */
function WorkspaceTopics({
  sessionId,
  topics,
  onTopics,
  topicsOnly,
  canEdit,
}: {
  sessionId: string
  topics: TranscriptionTopic[]
  onTopics: (topics: TranscriptionTopic[]) => void
  topicsOnly: boolean
  canEdit: boolean
}) {
  const tools = useTranscriptTopicTools()
  const reading = useReadingOffset(tools?.readingPosition)
  return (
    <LiveTranscriptionTopics
      canEdit={canEdit}
      capturing={false}
      ended
      // Without media to play, the line being read is where the transcript is.
      currentOffsetMs={
        tools && !tools.canSeek
          ? (reading ?? tools.currentTimeMs)
          : tools?.currentTimeMs
      }
      finishedNotice={null}
      onDismissNotice={() => undefined}
      onJump={tools?.jumpTo}
      onTopics={onTopics}
      sessionId={sessionId}
      topics={topics}
      topicsOnly={topicsOnly}
    />
  )
}
import { HelpLink } from "@/components/help-link"
