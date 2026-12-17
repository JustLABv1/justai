"use client"

import type { VideoCaptionOptions } from "@/components/video-caption-settings"
import { useTranslations } from "@/components/locale-provider"
import {
  Activity,
  AudioLines,
  Check,
  CircleDot,
  Gauge,
  Mic2,
  Pencil,
  Radio,
  RefreshCw,
  Share2,
  ShieldCheck,
  Square,
  Users,
  X,
} from "lucide-react"
import { useEffect, useMemo, useState, type CSSProperties } from "react"

import {
  ListenCore,
  SignalBars,
  SpeakerDetailDialog,
  SpeakerNode,
  TranscriptTray,
  type RoomSpeaker,
  type RoomTranscriptLine,
} from "@/components/live-transcription-primitives"
import { VoiceOrb } from "@/components/assistant-ui/voice"
import orbitStyles from "@/components/live-transcription.module.css"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type {
  TopicDetectionMode,
  TranscriptionJoinRequest,
  TranscriptionAnnotation,
  TranscriptionInsights,
  TranscriptionRecording,
  TranscriptionSegment,
  TranscriptionSession,
  TranscriptionSource,
  TranscriptionSpeaker,
  User,
} from "@/lib/types"
import { api, resolveAPIURL } from "@/lib/api"
import { groupTranscriptionSegments } from "@/lib/transcription"
import { cn } from "@/lib/utils"

export type LiveTranscriptProcessing = {
  status: "queued" | "processing" | "completed" | "failed"
  stage: "recording" | "diarization" | "grammar" | "completed"
  diarizationStatus:
    "queued" | "processing" | "completed" | "failed" | "skipped"
  polishStatus: "queued" | "processing" | "completed" | "failed" | "skipped"
  error?: string
}

/**
 * Where the speakers of an agenda item's own transcript come from. Absent once the
 * transcript has its speakers or none were asked for.
 */
export type TopicSpeakerState = {
  topicId: string
  /**
   * waiting: the item's own run has not started; skipped: it cannot be separated on
   * its own (error says why); edited: changed by hand, so no longer separated.
   */
  status: "waiting" | "processing" | "failed" | "skipped" | "edited"
  /** The running or failed step (audio, separation, names); "sitting" when the sitting does it. */
  stage?: string
  error?: string
  /** When the item's transcript was made; its own run starts shortly after. */
  since?: string
  /** How many speakers the owner said there were. */
  minSpeakers?: number
  maxSpeakers?: number
}

export type LiveTranscriptionSnapshot = {
  voiceOptions?: import("./voice-controls").Options
  /** How the sitting follows its agenda; absent before the server knew the setting. */
  topicDetection?: TopicDetectionMode
  /** Until when a workspace admin works on it under support access. */
  supportUntil?: string
  liveProcessing?: LiveTranscriptProcessing | null
  topicSpeakers?: TopicSpeakerState | null
  /** An agenda item's copy of an item not selected in a "selected topics only" capture. */
  topicNotSelected?: boolean
  session: TranscriptionSession
  sources: TranscriptionSource[]
  speakers: TranscriptionSpeaker[]
  segments: TranscriptionSegment[]
  recordings: TranscriptionRecording[]
  annotations?: TranscriptionAnnotation[]
  insights?: TranscriptionInsights
  /** Still images of a TV livestream were kept: speaker names can be read from them. */
  liveFrames?: boolean
  /** Read speaker names from the picture automatically after speaker separation. */
  captionOptions?: VideoCaptionOptions | null
  /** What the viewer may do: the owner runs it, others view or edit what it holds. */
  access?: "owner" | "edit" | "view"
  /** Whose it is, when it was shared with the viewer. */
  sharedBy?: string
}

export type LiveTranscriptionOrbitProps = {
  snapshot: LiveTranscriptionSnapshot
  user: User
  loading: boolean
  partial: string
  partialSourceId: string | null
  partialSpeakerId: string | null
  level: number
  capturing: boolean
  canStartCapture?: boolean
  joinRequests: TranscriptionJoinRequest[]
  onShare: () => void
  onStartCapture: () => void | Promise<void>
  onPauseOrResume: () => void | Promise<void>
  onStopSession: () => void | Promise<void>
  onRefreshJoinRequests: () => void | Promise<void>
  onSetJoinRequest: (
    request: TranscriptionJoinRequest,
    status: "approve" | "deny"
  ) => void | Promise<void>
  onRenameSpeaker: (speakerId: string, name: string) => void | Promise<void>
}

const speakerAccents = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
]

export function LiveTranscriptionOrbit({
  snapshot,
  user,
  loading,
  partial,
  partialSourceId,
  partialSpeakerId,
  level,
  capturing,
  canStartCapture = true,
  joinRequests,
  onShare,
  onStartCapture,
  onPauseOrResume,
  onStopSession,
  onRefreshJoinRequests,
  onSetJoinRequest,
  onRenameSpeaker,
}: LiveTranscriptionOrbitProps) {
  const { t } = useTranslations()

  const [transcriptOpen, setTranscriptOpen] = useState(false)
  const [focusedSourceId, setFocusedSourceId] = useState<string | null>(null)
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string | null>(
    null
  )
  const [detailOpen, setDetailOpen] = useState(false)
  const sourceById = useMemo(
    () => new Map(snapshot.sources.map((source) => [source.id, source])),
    [snapshot.sources]
  )
  const latestSegmentBySpeaker = useMemo(() => {
    const segments = [...snapshot.segments].sort(
      (left, right) => right.startOffsetMs - left.startOffsetMs
    )
    return new Map(
      segments
        .filter((segment) => segment.speakerId)
        .map((segment) => [segment.speakerId as string, segment])
    )
  }, [snapshot.segments])
  const dominantSourceId = useMemo(() => {
    const browserSource = snapshot.sources.find(
      (source) => source.kind === "browser" || source.kind === "browser-system"
    )
    if (capturing && level > 0.12 && browserSource) {
      return browserSource.id
    }
    const activeSources = snapshot.sources.filter(
      (source) => source.status === "connected" || source.signalLevel > 0.02
    )
    return activeSources.reduce<string | null>((dominant, source) => {
      if (!dominant) return source.id
      return source.signalLevel > (sourceById.get(dominant)?.signalLevel ?? 0)
        ? source.id
        : dominant
    }, null)
  }, [capturing, level, snapshot.sources, sourceById])

  const mappedSpeakers = useMemo(() => {
    if (snapshot.speakers.length > 0) {
      return snapshot.speakers.map((speaker, index) => {
        const segment = latestSegmentBySpeaker.get(speaker.id)
        const source = segment?.sourceId
          ? sourceById.get(segment.sourceId)
          : snapshot.sources[index % Math.max(snapshot.sources.length, 1)]
        const signal = source ? Math.round(clamp(source.signalLevel) * 100) : 0
        const name =
          speaker.displayName || speaker.label || `Speaker ${index + 1}`
        return {
          id: speaker.id,
          name,
          initials: initials(name),
          role: t("Speaker"),
          sourceId: source?.id || "",
          source: source?.name || "Room source",
          device: source?.deviceLabel || "Unknown capture device",
          location: source?.kind || "room",
          lastSpoke: segment ? formatOffset(segment.startOffsetMs) : "—",
          words: segment ? wordCount(segment.text) : 0,
          confidence:
            segment?.confidence == null
              ? "—"
              : `${Math.round(segment.confidence * 100)}%`,
          signal,
          accent:
            speaker.color || speakerAccents[index % speakerAccents.length],
          status:
            source?.id === dominantSourceId &&
            snapshot.session.status === "live"
              ? "speaking"
              : source?.status === "connected"
                ? "listening"
                : "quiet",
        } satisfies RoomSpeaker
      })
    }

    return snapshot.sources.map((source, index) => {
      const name = source.name || `Source ${index + 1}`
      return {
        id: `source:${source.id}`,
        name,
        initials: initials(name),
        role: "Capture source",
        sourceId: source.id,
        source: source.name,
        device: source.deviceLabel || "Unknown capture device",
        location: source.kind || "room",
        lastSpoke: "—",
        words: 0,
        confidence: "—",
        signal: Math.round(clamp(source.signalLevel) * 100),
        accent: speakerAccents[index % speakerAccents.length],
        status:
          source.id === dominantSourceId && snapshot.session.status === "live"
            ? "speaking"
            : source.status === "connected"
              ? "listening"
              : "quiet",
      } satisfies RoomSpeaker
    })
  }, [
    dominantSourceId,
    latestSegmentBySpeaker,
    snapshot.session.status,
    snapshot.sources,
    snapshot.speakers,
    sourceById,
    t,
  ])

  const transcriptSpeakers = useMemo(() => {
    const unassigned: RoomSpeaker = {
      id: "unassigned",
      name: "Unassigned speaker",
      initials: "·",
      role: "Unassigned",
      sourceId: "",
      source: t("Room audio"),
      device: "",
      location: "",
      lastSpoke: "—",
      words: 0,
      confidence: "—",
      signal: 0,
      accent: "var(--muted-foreground)",
      status: "quiet",
    }
    return [...mappedSpeakers, unassigned]
  }, [mappedSpeakers, t])

  const activeSpeaker = dominantSourceId
    ? mappedSpeakers.find((speaker) => speaker.sourceId === dominantSourceId) ||
      null
    : null
  const selectedSpeaker =
    mappedSpeakers.find((speaker) => speaker.id === selectedSpeakerId) || null
  const selectedIsRealSpeaker = Boolean(
    selectedSpeaker &&
    snapshot.speakers.some((speaker) => speaker.id === selectedSpeaker.id)
  )
  const focusedSource = sourceById.get(
    focusedSourceId || activeSpeaker?.sourceId || snapshot.sources[0]?.id || ""
  )

  const transcript = useMemo(() => {
    const lines: RoomTranscriptLine[] = groupTranscriptionSegments(
      snapshot.segments
    ).map((message) => ({
      id: message.id,
      timestamp: formatOffset(message.startOffsetMs),
      startOffsetMs: message.startOffsetMs,
      speakerId: message.speakerKey,
      text: message.text,
    }))
    if (partial) {
      lines.push({
        id: "partial",
        timestamp: formatOffset(snapshot.segments.at(-1)?.endOffsetMs ?? 0),
        startOffsetMs: snapshot.segments.at(-1)?.endOffsetMs ?? 0,
        speakerId:
          partialSpeakerId ||
          (partialSourceId
            ? `source:${partialSourceId}`
            : activeSpeaker?.id || "unassigned"),
        text: partial,
        provisional: true,
      })
    }
    return lines
  }, [
    activeSpeaker?.id,
    partial,
    partialSourceId,
    partialSpeakerId,
    snapshot.segments,
  ])

  const selectSpeaker = (speaker: RoomSpeaker) => {
    setSelectedSpeakerId(speaker.id)
    if (speaker.sourceId) setFocusedSourceId(speaker.sourceId)
    if (snapshot.speakers.some((item) => item.id === speaker.id))
      setDetailOpen(true)
  }

  const isLive = capturing
    ? snapshot.session.status !== "paused" &&
      snapshot.session.status !== "completed"
    : snapshot.session.status === "live"
  const pendingRequests = joinRequests.filter(
    (request) => request.status === "pending"
  )
  const selectedAccent = selectedSpeaker?.accent || "var(--primary)"

  return (
    <div className={orbitStyles.productionVariant}>
      <header className={orbitStyles.sessionHeader}>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span>{t("Live transcription")}</span>
            <span>/</span>
            <span className="truncate">
              {snapshot.session.language === "auto"
                ? t("Automatic language")
                : snapshot.session.language}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <h1 className="truncate text-base font-semibold tracking-tight">
              {snapshot.session.title}
            </h1>
            <Badge variant={isLive ? "default" : "secondary"}>
              {loading ? t("Syncing") : snapshot.session.status}
            </Badge>
            <span className="hidden truncate text-[10px] text-muted-foreground sm:inline">
              {t("Hosted by")} {user.displayName}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <VoiceOrb
            className="shrink-0 shadow-[0_0_30px_rgba(99,102,241,0.18)]"
            compact
            state={
              !capturing || snapshot.session.status === "paused"
                ? "idle"
                : level >= 0.08
                  ? "speaking"
                  : "listening"
            }
            volume={capturing ? level : 0}
          />
          <Badge className="hidden sm:inline-flex" variant="secondary">
            <Users data-icon="inline-start" /> {snapshot.sources.length}{" "}
            {t("sources")}
          </Badge>
          {snapshot.session.status !== "completed" ? (
            <Button
              aria-label={t("Share transcription room")}
              onClick={onShare}
              size="sm"
              variant="outline"
            >
              <Share2 data-icon="inline-start" />
              <span className="hidden sm:inline">{t("Share")}</span>
            </Button>
          ) : null}
          {!capturing &&
          canStartCapture &&
          snapshot.session.status !== "completed" ? (
            <Button
              aria-label={t("Start audio capture")}
              onClick={() => void onStartCapture()}
              size="sm"
            >
              <Mic2 data-icon="inline-start" />
              <span className="hidden sm:inline">{t("Start audio")}</span>
            </Button>
          ) : null}
          {capturing && snapshot.session.status !== "completed" ? (
            <Button
              aria-label={
                snapshot.session.status === "paused"
                  ? t("Resume listening")
                  : t("Pause listening")
              }
              onClick={() => void onPauseOrResume()}
              size="sm"
              variant="outline"
            >
              {snapshot.session.status === "paused" ? (
                <AudioLines data-icon="inline-start" />
              ) : (
                <X data-icon="inline-start" />
              )}
              <span className="hidden sm:inline">
                {snapshot.session.status === "paused"
                  ? t("Resume")
                  : t("Pause")}
              </span>
            </Button>
          ) : null}
          {snapshot.session.status !== "completed" ? (
            <Button
              aria-label={t("Stop transcription session")}
              onClick={() => void onStopSession()}
              size="sm"
              variant="destructive"
            >
              <Square data-icon="inline-start" />
              <span className="hidden sm:inline">{t("Stop")}</span>
            </Button>
          ) : null}
        </div>
      </header>

      <div className={orbitStyles.productionContent}>
        <div className="flex shrink-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold">{t("Room orbit")}</p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {t(
                "Click a speaker to inspect its source, audio level, and label."
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Badge variant="outline">
              <ShieldCheck data-icon="inline-start" />{" "}
              {snapshot.session.recordAudio
                ? t("Recording on")
                : t("Recording off")}
            </Badge>
            <Badge className="hidden sm:inline-flex" variant="secondary">
              <Activity data-icon="inline-start" /> {snapshot.segments.length}{" "}
              {t("segments")}
            </Badge>
          </div>
        </div>

        <div className={orbitStyles.orbitWorkspace}>
          <section
            aria-label={t("Speaker orbit")}
            className={orbitStyles.orbitCanvas}
          >
            <div className={orbitStyles.orbitHint}>
              <Badge variant="secondary">
                <CircleDot data-icon="inline-start" /> {t("Room view")}
              </Badge>
              <span className={orbitStyles.orbitHintText}>
                {snapshot.speakers.length > 0
                  ? t("Anonymous speaker labels are editable")
                  : t("Sources are ready; labels arrive after diarization")}
              </span>
            </div>
            <div aria-hidden="true" className={orbitStyles.orbitTrack} />
            {mappedSpeakers.map((speaker, index) => (
              <SpeakerNode
                active={speaker.sourceId === dominantSourceId}
                angle={(360 / Math.max(mappedSpeakers.length, 1)) * index}
                key={speaker.id}
                onClick={() => selectSpeaker(speaker)}
                speaker={speaker}
              />
            ))}
            <ListenCore activeSpeaker={activeSpeaker} isLive={isLive} />
            <div className="absolute bottom-5 left-1/2 z-[2] -translate-x-1/2 text-center">
              <p className="text-xs font-medium">
                {activeSpeaker
                  ? t("{value0} is dominant", { value0: activeSpeaker.source })
                  : t("Waiting for audio")}
              </p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                {capturing
                  ? t("{value0}% local audio level · source-separated audio", {
                      value0: Math.round(level * 100),
                    })
                  : t("Viewer mode · live room feed")}
              </p>
            </div>
          </section>

          <aside className={orbitStyles.orbitInspector}>
            <Card
              className={orbitStyles.selectedSpeakerCard}
              style={{ "--speaker-accent": selectedAccent } as CSSProperties}
            >
              <CardHeader className="gap-2 px-4 py-4">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm">
                    {selectedSpeaker ? t("Selected source") : t("Room audio")}
                  </CardTitle>
                  <Badge
                    variant={
                      selectedSpeaker?.status === "speaking"
                        ? "default"
                        : "secondary"
                    }
                  >
                    {selectedSpeaker?.status === "speaking"
                      ? t("Speaking")
                      : isLive
                        ? t("Listening")
                        : t("Paused")}
                  </Badge>
                </div>
                <CardDescription className="text-[11px]">
                  {selectedSpeaker
                    ? t("The selected circle follows this capture source.")
                    : t("The orb follows the loudest connected audio source.")}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 px-4 pb-4">
                {selectedSpeaker ? (
                  <div className="flex items-center gap-3">
                    <Avatar size="lg">
                      <AvatarFallback
                        style={
                          {
                            background: selectedSpeaker.accent,
                            color: "var(--background)",
                          } as CSSProperties
                        }
                      >
                        {selectedSpeaker.initials}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {selectedSpeaker.name}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {selectedSpeaker.source} · {selectedSpeaker.device}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Radio data-icon="inline-start" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {focusedSource?.name ||
                          activeSpeaker?.source ||
                          "No source yet"}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {focusedSource?.deviceLabel ||
                          "Waiting for an audio source"}
                      </p>
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/55 px-3 py-2">
                  <span className="text-[11px] text-muted-foreground">
                    {t("Audio level")}
                  </span>
                  <span className="flex items-center gap-2 text-xs font-medium">
                    <SignalBars
                      accent={selectedSpeaker?.accent}
                      value={
                        selectedSpeaker?.signal ??
                        Math.round(clamp(focusedSource?.signalLevel ?? 0) * 100)
                      }
                    />{" "}
                    {selectedSpeaker?.signal ??
                      Math.round(clamp(focusedSource?.signalLevel ?? 0) * 100)}
                    %
                  </span>
                </div>
                {selectedIsRealSpeaker ? (
                  <Button
                    onClick={() => setDetailOpen(true)}
                    size="sm"
                    variant="outline"
                  >
                    <Pencil data-icon="inline-start" />{" "}
                    {t("Edit speaker details")}
                  </Button>
                ) : null}
              </CardContent>
            </Card>

            <ProductionSourceSummary
              activeSourceId={focusedSourceId || dominantSourceId}
              onSourceChange={setFocusedSourceId}
              sources={snapshot.sources}
              speakers={mappedSpeakers}
            />

            {pendingRequests.length > 0 ? (
              <Card>
                <CardHeader className="flex-row items-center justify-between gap-3 px-4 py-4">
                  <div>
                    <CardTitle className="text-sm">
                      {t("Join requests")}
                    </CardTitle>
                    <CardDescription className="text-[11px]">
                      {t("Approve another audio source.")}
                    </CardDescription>
                  </div>
                  <Button
                    aria-label={t("Refresh join requests")}
                    onClick={() => void onRefreshJoinRequests()}
                    size="icon-sm"
                    variant="ghost"
                  >
                    <RefreshCw data-icon="inline-start" />
                  </Button>
                </CardHeader>
                <CardContent className="flex flex-col gap-2 px-4 pb-4">
                  {pendingRequests.map((request) => (
                    <div className="flex items-center gap-2" key={request.id}>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium">
                          {request.sourceName}
                        </p>
                        <p className="truncate text-[10px] text-muted-foreground">
                          {request.deviceLabel || t("Unknown device")}
                        </p>
                      </div>
                      <Button
                        aria-label={t("Approve {value0}", {
                          value0: request.sourceName,
                        })}
                        onClick={() =>
                          void onSetJoinRequest(request, "approve")
                        }
                        size="icon-sm"
                        variant="outline"
                      >
                        <Check data-icon="inline-start" />
                      </Button>
                      <Button
                        aria-label={t("Deny {value0}", {
                          value0: request.sourceName,
                        })}
                        onClick={() => void onSetJoinRequest(request, "deny")}
                        size="icon-sm"
                        variant="ghost"
                      >
                        <X data-icon="inline-start" />
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}

            {snapshot.recordings.length > 0 ? (
              <RecordingCard
                recordings={snapshot.recordings}
                sources={snapshot.sources}
              />
            ) : null}

            <Card className="shadow-none">
              <CardHeader className="gap-1 px-4 py-4">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Gauge /> {t("Room health")}
                </CardTitle>
                <CardDescription className="text-[11px]">
                  {t("Live pipeline diagnostics.")}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-2 px-4 pb-4">
                <HealthMetric
                  label={t("Sources")}
                  value={String(snapshot.sources.length)}
                />
                <HealthMetric
                  label={t("Confidence")}
                  value={averageConfidence(snapshot.segments)}
                />
              </CardContent>
            </Card>
          </aside>
        </div>

        <TranscriptTray
          key={snapshot.session.id}
          onOpenChange={setTranscriptOpen}
          open={transcriptOpen}
          speakers={transcriptSpeakers}
          segmentCount={snapshot.segments.length}
          label={t("Live transcription")}
          transcript={transcript}
        />
      </div>

      <SpeakerDetailDialog
        onOpenChange={setDetailOpen}
        onSave={(speakerId, name) => void onRenameSpeaker(speakerId, name)}
        open={detailOpen}
        speaker={selectedIsRealSpeaker ? selectedSpeaker : null}
      />
    </div>
  )
}

function ProductionSourceSummary({
  sources,
  speakers,
  activeSourceId,
  onSourceChange,
}: {
  sources: TranscriptionSource[]
  speakers: RoomSpeaker[]
  activeSourceId: string | null
  onSourceChange: (sourceId: string) => void
}) {
  const { t } = useTranslations()

  return (
    <Card className="shadow-none">
      <CardHeader className="gap-1 px-4 py-4">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Mic2 /> {t("Capture sources")}
        </CardTitle>
        <CardDescription className="text-[11px]">
          {t("Each audio source stays source-separated.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 px-3 pb-3">
        {sources.length === 0 ? (
          <p className="px-2 py-2 text-xs text-muted-foreground">
            {t("No audio sources have joined yet.")}
          </p>
        ) : (
          sources.map((source) => {
            const sourceSpeaker = speakers.find(
              (speaker) => speaker.sourceId === source.id
            )
            const active = activeSourceId === source.id
            const value = Math.round(clamp(source.signalLevel) * 100)
            return (
              <Button
                aria-pressed={active}
                className={cn(
                  "h-auto justify-start gap-2 rounded-xl px-2 py-2 text-left",
                  active && "bg-muted"
                )}
                key={source.id}
                onClick={() => onSourceChange(source.id)}
                variant="ghost"
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                  <Mic2 data-icon="inline-start" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">
                    {source.name}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                    {source.deviceLabel || source.kind} · {source.status}
                  </span>
                </span>
                <SignalBars accent={sourceSpeaker?.accent} value={value} />
              </Button>
            )
          })
        )}
      </CardContent>
    </Card>
  )
}

function RecordingCard({
  recordings,
  sources,
}: {
  recordings: TranscriptionRecording[]
  sources: TranscriptionSource[]
}) {
  const { t, locale } = useTranslations()

  return (
    <Card>
      <CardHeader className="gap-1 px-4 py-4">
        <CardTitle className="text-sm">{t("Audio tracks")}</CardTitle>
        <CardDescription className="text-[11px]">
          {t("Source recordings remain available until retention expires.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-4 pb-4">
        {recordings.map((recording) => (
          <div
            className="flex flex-col gap-2"
            key={`${recording.id}-${recording.completedAt ?? "active"}`}
          >
            <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
              <span className="truncate">
                {sources.find((source) => source.id === recording.sourceId)
                  ?.name || t("Source")}
              </span>
              <span className="shrink-0">
                {recording.expiresAt
                  ? t("Until {value0}", {
                      value0: new Date(recording.expiresAt).toLocaleDateString(
                        locale
                      ),
                    })
                  : ""}
              </span>
            </div>
            <RecordingAudio recording={recording} />
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function RecordingAudio({ recording }: { recording: TranscriptionRecording }) {
  const { t } = useTranslations()

  const [sourceURL, setSourceURL] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false
    let objectURL = ""
    if (recording.playbackUrl) return
    void api
      .getBlob(`/api/v1/transcription/recordings/${recording.id}`)
      .then((blob) => {
        if (cancelled) return
        objectURL = URL.createObjectURL(blob)
        setSourceURL(objectURL)
      })
      .catch((caught) => {
        if (!cancelled)
          setError(
            caught instanceof Error
              ? caught.message
              : "Audio could not be loaded."
          )
      })
    return () => {
      cancelled = true
      if (objectURL) URL.revokeObjectURL(objectURL)
    }
  }, [recording.id, recording.completedAt, recording.playbackUrl])

  if (recording.playbackUrl)
    return (
      <audio
        controls
        crossOrigin="use-credentials"
        preload="none"
        src={resolveAPIURL(recording.playbackUrl)}
      />
    )

  if (error) return <p className="text-xs text-destructive">{t(error)}</p>
  if (!sourceURL)
    return (
      <p className="text-xs text-muted-foreground">{t("Loading audio…")}</p>
    )
  return <audio controls preload="none" src={sourceURL} />
}

function HealthMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted/55 p-3">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-semibold">{value}</p>
    </div>
  )
}

function clamp(value: number) {
  return Math.max(0, Math.min(1, value))
}

function wordCount(value: string) {
  return value.trim() ? value.trim().split(/\s+/).length : 0
}

function initials(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  return parts
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

function formatOffset(value: number) {
  const seconds = Math.max(0, Math.floor(value / 1000))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const formattedMinutes = String(minutes).padStart(2, "0")
  const formattedSeconds = String(seconds % 60).padStart(2, "0")
  return hours > 0
    ? `${hours}:${formattedMinutes}:${formattedSeconds}`
    : `${formattedMinutes}:${formattedSeconds}`
}

function averageConfidence(segments: TranscriptionSegment[]) {
  const values = segments
    .map((segment) => segment.confidence)
    .filter((value): value is number => typeof value === "number")
  if (values.length === 0) return "—"
  return `${Math.round((values.reduce((total, value) => total + value, 0) / values.length) * 100)}%`
}
