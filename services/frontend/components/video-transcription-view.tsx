"use client"
import { useVoiceOptions } from "@/components/voice-controls"
import { SpeakerLibrary } from "@/components/speaker-library"
import { Menu } from "@/components/panelui/menu"
import { MoreHorizontal, Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { TranscriptionDeleteButton } from "@/components/transcription-delete-button"
import { ToastFeedback } from "@/components/toast-feedback"

import { Spinner } from "@/components/panelui/spinner"
import { Frame } from "@/components/panelui/frame"
import { ScrollArea } from "@/components/panelui/scroll-area"
import { useTranslations } from "@/components/locale-provider"
import {
  VideoCaptionSettings,
  captionEndpointChoices,
  defaultCaptionOptions,
  saveCaptionOptions,
  useStoredCaptionOptions,
  type VideoCaptionOptions,
} from "@/components/video-caption-settings"

import {
  ArrowLeft,
  AudioLines,
  Check,
  ChevronDown,
  Clock3,
  CircleAlert,
  FileText,
  FileVideo,
  MessageSquarePlus,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  SkipForward,
  Upload,
  Users,
  X,
} from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { VideoTranscriptionLibrary } from "@/components/video-transcription-library"
import Link from "next/link"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/panelui/alert-dialog"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/panelui/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogBody,
} from "@/components/panelui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/panelui/input"
import { Progress } from "@/components/ui/progress"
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
import { Button } from "@/components/panelui/button"
import { Badge } from "@/components/panelui/badge"
import { ViewLinkButton } from "@/components/transcription-view-link"
import { Tabs, TabsList, TabsTrigger } from "@/components/panelui/tabs"
import { api, resolveAPIURL } from "@/lib/api"
import { groupTranscriptionSegments } from "@/lib/transcription"
import { Switch } from "@/components/panelui/switch"
import { languageItemsFor } from "@/lib/transcription-languages"
import { formatBytes, useFileUpload } from "@/hooks/use-file-upload"
import { cn } from "@/lib/utils"
import {
  uploadVideoParts as uploadVideoFileParts,
  VideoUploadError,
} from "@/lib/video-upload"
import { TranscriptionDoneButton } from "@/components/transcription-done-button"
import { VideoTranscriptWorkspace } from "@/components/video-transcript-workspace"
import { VideoProcessingOutput } from "@/components/video-processing-output"
import { VideoProcessingProgress } from "@/components/video-processing-progress"
import progressStyles from "./video-processing-progress.module.css"
import { WorkspaceDetailHeader } from "@/components/workspace-detail-header"
import type {
  Endpoint,
  TranscriptionAnnotation,
  TranscriptionInsights,
  TranscriptionSegment,
  TranscriptionSpeaker,
  TranscriptionSession,
  TranscriptionVideoPreviewSegment,
  TranscriptionVideoPipelineStep,
  TranscriptionVideoUpload,
  User,
} from "@/lib/types"

type VideoSnapshot = {
  session: TranscriptionSession
  segments: TranscriptionSegment[]
  speakers: TranscriptionSpeaker[]
  annotations?: TranscriptionAnnotation[]
  insights?: TranscriptionInsights
  videoUpload?: TranscriptionVideoUpload | null
  access?: "owner" | "edit" | "view"
  sharedBy?: string
}

type VideoSessionResponse = VideoSnapshot & {
  sources?: unknown[]
  recordings?: unknown[]
}

type VideoUploadInitialization = {
  upload: TranscriptionVideoUpload
  // Kept for compatibility while backends migrate. Part transfer uses the
  // deterministic same-origin endpoint from video-upload.ts instead.
  partUrls?: { partNumber: number; url: string }[]
  uploadedParts?: { partNumber: number; etag: string; sizeBytes?: number }[]
}

type VideoSpeakerSummary = {
  speaker: TranscriptionSpeaker
  segmentCount: number
  speakingMs: number
  sampleStartMs: number | null
  sampleEndMs: number | null
  sampleText: string
}

type VideoModelCapability = "chat" | "transcription" | "diarization"

type DiscoveredVideoModel = {
  id: string
  name?: string
  ownedBy?: string
}

type VideoModelDiscovery = {
  models: DiscoveredVideoModel[]
  configuredModel: string
}

function videoModelKey(endpointId: string, capability: VideoModelCapability) {
  return `${endpointId}:${capability}`
}

export function VideoTranscriptionView({
  sessionId,
  endpoints,
  user,
  onSessionCreated,
  onSessionsChanged,
  onStartChat,
  createSessionRequested = false,
  libraryRevision = "",
  onCreateSessionRequestHandled,
}: {
  sessionId: string | null
  endpoints: Endpoint[]
  user: User
  onSessionCreated: (session: TranscriptionSession) => void
  onSessionsChanged: () => void
  onStartChat: (sessionId: string) => Promise<void>
  libraryRevision?: string
  createSessionRequested?: boolean
  onCreateSessionRequestHandled?: () => void
}) {
  const { t } = useTranslations()
  const voice = useVoiceOptions()

  const [snapshotState, setSnapshot] = useState<VideoSnapshot | null>(null)
  // The rendered workspace is guarded below; this non-null view keeps the
  // legacy branch type-safe while it is retained as a migration reference.
  const snapshot = (
    snapshotState?.session.id === sessionId ? snapshotState : null
  ) as VideoSnapshot & {
    videoUpload: TranscriptionVideoUpload
  }
  const [partialTranscriptSession, setPartialTranscriptSession] = useState<
    string | null
  >(null)
  const [error, setError] = useState("")
  const [chatStarting, setChatStarting] = useState(false)
  const router = useRouter()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [skipPolishBusy, setSkipPolishBusy] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [, setCreateStep] = useState(0)
  const [title, setTitle] = useState("Video transcript")
  const [language, setLanguage] = useState("auto")
  const [selectedEndpoint, setSelectedEndpoint] = useState("")
  const [selectedDiarizationEndpoint, setSelectedDiarizationEndpoint] =
    useState("none")
  const [captionOptions, setCaptionOptions] =
    useState<VideoCaptionOptions | null>(null)
  useStoredCaptionOptions(setCaptionOptions)
  const [grammarChoice, setGrammarChoice] = useState("auto")
  const [shareWithWorkspace, setShareWithWorkspace] = useState(true)
  const [modelSelections, setModelSelections] = useState<
    Record<string, string>
  >({})
  const [modelDiscovery, setModelDiscovery] = useState<
    Record<string, VideoModelDiscovery>
  >({})
  const [transcriptMode, setTranscriptMode] = useState<"verbatim" | "polished">(
    "verbatim"
  )
  const [transcriptQuery, setTranscriptQuery] = useState("")
  const [currentTimeMs, setCurrentTimeMs] = useState(0)
  const [videoDurationMs, setVideoDurationMs] = useState(0)
  const [videoPlaybackError, setVideoPlaybackError] = useState("")
  const [videoFile, setVideoFile] = useState<File | null>(null)
  const [videoStarting, setVideoStarting] = useState(false)
  const [videoCancelInFlight, setVideoCancelInFlight] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [skipSpeakerOpen, setSkipSpeakerOpen] = useState(false)
  const [skipSpeakerInFlight, setSkipSpeakerInFlight] = useState(false)
  const [retryingVideoStep, setRetryingVideoStep] = useState<string | null>(
    null
  )
  const [speakerToRename, setSpeakerToRename] =
    useState<TranscriptionSpeaker | null>(null)
  const [speakerName, setSpeakerName] = useState("")
  const [speakerRenameSaving, setSpeakerRenameSaving] = useState(false)
  const [speakerSample, setSpeakerSample] = useState<{
    speakerId: string
    endOffsetMs: number
  } | null>(null)
  const [transcriptRailHeight, setTranscriptRailHeight] = useState<
    number | null
  >(null)
  const [
    { isDragging },
    {
      handleDragEnter,
      handleDragLeave,
      handleDragOver,
      handleDrop,
      openFileDialog,
      getInputProps,
    },
  ] = useFileUpload({
    accept: "video/*,.mkv,.avi,.mpeg,.mpg,.wmv",
    multiple: false,
    onFilesAdded: (added) => {
      const file = added[0]?.file
      if (file instanceof File) pickVideoFile(file)
    },
  })
  const languageItems = useMemo(
    () =>
      languageItemsFor(language).map((item) => ({
        ...item,
        label: t(item.label),
      })),
    [language, t]
  )
  const requestRef = useRef(0)
  const videoUploadAbortRef = useRef<AbortController | null>(null)
  const videoCancelRequestedRef = useRef(false)
  const videoUploadInFlightRef = useRef(false)
  const videoUploadRef = useRef<TranscriptionVideoUpload | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const transcriptRailRef = useRef<HTMLElement | null>(null)
  const modelDiscoveryInFlightRef = useRef(new Set<string>())

  const transcriptionEndpoints = useMemo(
    () =>
      endpoints.filter(
        (endpoint) =>
          endpoint.enabled && endpointSupportsTranscription(endpoint)
      ),
    [endpoints]
  )
  const effectiveSelectedEndpoint =
    selectedEndpoint ||
    transcriptionEndpoints.find((endpoint) => endpoint.isDefault)?.id ||
    transcriptionEndpoints[0]?.id ||
    ""
  const diarizationEndpoints = useMemo(
    () =>
      endpoints.filter(
        (endpoint) =>
          endpoint.enabled &&
          endpointSupportsCapability(endpoint, "diarization")
      ),
    [endpoints]
  )
  const effectiveDiarizationEndpoint =
    selectedDiarizationEndpoint === "none" ? "" : selectedDiarizationEndpoint
  const grammarEndpoints = useMemo(
    () =>
      endpoints.filter(
        (endpoint) =>
          endpoint.enabled && endpointSupportsCapability(endpoint, "chat")
      ),
    [endpoints]
  )
  const effectiveGrammarEndpoint =
    grammarChoice === "none"
      ? ""
      : grammarChoice === "auto"
        ? grammarEndpoints.find((endpoint) => endpoint.isDefault)?.id ||
          grammarEndpoints[0]?.id ||
          ""
        : grammarChoice

  const selectedTranscriptionEndpoint = transcriptionEndpoints.find(
    (endpoint) => endpoint.id === effectiveSelectedEndpoint
  )
  const selectedDiarizationEndpointItem = diarizationEndpoints.find(
    (endpoint) => endpoint.id === effectiveDiarizationEndpoint
  )
  const selectedGrammarEndpoint = grammarEndpoints.find(
    (endpoint) => endpoint.id === effectiveGrammarEndpoint
  )
  const modelRequests = useMemo(
    () =>
      [
        {
          endpoint: selectedTranscriptionEndpoint,
          capability: "transcription" as const,
          fallback: selectedTranscriptionEndpoint?.transcriptionModel ?? "",
        },
        {
          endpoint: selectedDiarizationEndpointItem,
          capability: "diarization" as const,
          fallback: selectedDiarizationEndpointItem?.diarizationModel ?? "",
        },
        {
          endpoint: selectedGrammarEndpoint,
          capability: "chat" as const,
          fallback: selectedGrammarEndpoint?.chatModel ?? "",
        },
      ].filter((request) => Boolean(request.endpoint)),
    [
      selectedDiarizationEndpointItem,
      selectedGrammarEndpoint,
      selectedTranscriptionEndpoint,
    ]
  )

  useEffect(() => {
    if (!createOpen) return
    let cancelled = false
    for (const request of modelRequests) {
      const endpoint = request.endpoint
      if (!endpoint) continue
      const key = videoModelKey(endpoint.id, request.capability)
      if (modelDiscovery[key] || modelDiscoveryInFlightRef.current.has(key)) {
        continue
      }
      modelDiscoveryInFlightRef.current.add(key)
      void api
        .get<{
          models?: DiscoveredVideoModel[]
          configuredModel?: string
        }>(
          `/api/v1/endpoints/${endpoint.id}/models?capability=${request.capability}`
        )
        .then((result) => {
          if (cancelled) return
          const models = (result.models ?? []).filter((model) =>
            Boolean(model.id?.trim())
          )
          setModelDiscovery((current) => ({
            ...current,
            [key]: {
              models,
              configuredModel: result.configuredModel?.trim() ?? "",
            },
          }))
        })
        .catch(() => {
          if (cancelled) return
          setModelDiscovery((current) => ({
            ...current,
            [key]: {
              models: request.fallback ? [{ id: request.fallback }] : [],
              configuredModel: request.fallback,
            },
          }))
        })
        .finally(() => {
          modelDiscoveryInFlightRef.current.delete(key)
        })
    }
    return () => {
      cancelled = true
    }
  }, [createOpen, modelDiscovery, modelRequests])

  const modelValueFor = useCallback(
    (endpoint: Endpoint | undefined, capability: VideoModelCapability) => {
      if (!endpoint) return ""
      const key = videoModelKey(endpoint.id, capability)
      const discovered = modelDiscovery[key]
      return (
        modelSelections[key]?.trim() ||
        discovered?.configuredModel?.trim() ||
        (capability === "transcription"
          ? endpoint.transcriptionModel
          : capability === "diarization"
            ? endpoint.diarizationModel
            : endpoint.chatModel) ||
        discovered?.models[0]?.id ||
        ""
      )
    },
    [modelDiscovery, modelSelections]
  )

  const modelOptionsFor = useCallback(
    (endpoint: Endpoint | undefined, capability: VideoModelCapability) => {
      if (!endpoint) return []
      const key = videoModelKey(endpoint.id, capability)
      const discovered = modelDiscovery[key]
      const selected = modelValueFor(endpoint, capability)
      const values = new Map<string, DiscoveredVideoModel>()
      for (const model of discovered?.models ?? []) {
        if (model.id?.trim()) values.set(model.id, model)
      }
      if (selected && !values.has(selected))
        values.set(selected, { id: selected })
      return [...values.values()]
    },
    [modelDiscovery, modelValueFor]
  )

  const setModelValue = useCallback(
    (
      endpoint: Endpoint | undefined,
      capability: VideoModelCapability,
      value: string
    ) => {
      if (!endpoint) return
      setModelSelections((current) => ({
        ...current,
        [videoModelKey(endpoint.id, capability)]: value,
      }))
    },
    []
  )

  const transcriptionModel = modelValueFor(
    selectedTranscriptionEndpoint,
    "transcription"
  )
  const diarizationModel = modelValueFor(
    selectedDiarizationEndpointItem,
    "diarization"
  )
  const grammarModel = modelValueFor(selectedGrammarEndpoint, "chat")

  const loadSession = useCallback(async (id: string) => {
    const requestId = ++requestRef.current
    try {
      const result = await api.get<VideoSessionResponse>(
        `/api/v1/transcription/sessions/${id}`
      )
      if (requestRef.current !== requestId) return
      setSnapshot({
        session: { ...result.session, kind: "video" },
        segments: result.segments ?? [],
        speakers: result.speakers ?? [],
        annotations: result.annotations ?? [],
        insights: result.insights,
        videoUpload: result.videoUpload ?? null,
        access: result.access,
        sharedBy: result.sharedBy,
      })
      setError("")
    } catch (caught) {
      if (requestRef.current !== requestId) return
      setError(
        caught instanceof Error
          ? caught.message
          : "The video transcription could not be loaded."
      )
    }
  }, [])

  useEffect(() => {
    if (!sessionId) {
      queueMicrotask(() => {
        setSnapshot(null)
        setError("")
        setCreateOpen(false)
      })
      return
    }
    queueMicrotask(() => void loadSession(sessionId))
    return () => {
      requestRef.current += 1
    }
  }, [loadSession, sessionId])

  useEffect(() => {
    videoUploadRef.current = snapshot?.videoUpload ?? null
  }, [snapshot?.videoUpload])

  useEffect(() => {
    const upload = videoUploadRef.current
    if (
      !upload ||
      !["uploading", "queued", "processing"].includes(upload.status)
    )
      return
    let cancelled = false
    const poll = async () => {
      try {
        const result = await api.get<VideoSessionResponse>(
          `/api/v1/transcription/sessions/${upload.sessionId}`
        )
        if (cancelled) return
        setSnapshot((current) => ({
          ...(current ?? {
            session: { ...result.session, kind: "video" },
            segments: [],
            speakers: [],
          }),
          session: { ...result.session, kind: "video" },
          segments: result.segments ?? [],
          speakers: result.speakers ?? [],
          annotations: result.annotations ?? current?.annotations ?? [],
          insights: result.insights ?? current?.insights,
          access: result.access ?? current?.access,
          sharedBy: result.sharedBy ?? current?.sharedBy,
          videoUpload: mergeVideoUploadSnapshot(
            current?.videoUpload ?? upload,
            result.videoUpload
          ),
        }))
        const nextStatus = result.videoUpload?.status
        if (
          nextStatus &&
          ["completed", "failed", "cancelled"].includes(nextStatus)
        ) {
          onSessionsChanged()
        }
      } catch {
        // Polling is a recovery path; keep the last useful progress state.
      }
    }
    const timer = window.setInterval(() => void poll(), 2000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [
    onSessionsChanged,
    snapshot?.videoUpload?.id,
    snapshot?.videoUpload?.status,
  ])

  useEffect(() => {
    if (!createSessionRequested || sessionId) return
    queueMicrotask(() => {
      setCreateStep(0)
      setCreateOpen(true)
      onCreateSessionRequestHandled?.()
    })
  }, [createSessionRequested, onCreateSessionRequestHandled, sessionId])

  useEffect(() => {
    queueMicrotask(() => {
      setTranscriptQuery("")
      setCurrentTimeMs(0)
      setVideoDurationMs(0)
      setVideoPlaybackError("")
      setSpeakerToRename(null)
      setSpeakerName("")
      setSpeakerSample(null)
    })
  }, [sessionId])

  const uploadVideoParts = async (
    file: File,
    upload: TranscriptionVideoUpload,
    uploadedParts?: { partNumber: number; etag: string; sizeBytes?: number }[]
  ) => {
    const abortController = new AbortController()
    videoUploadAbortRef.current = abortController
    try {
      return await uploadVideoFileParts({
        uploadId: upload.id,
        file,
        partSize: upload.partSize,
        partCount: upload.partCount,
        contentType: upload.mimeType,
        signal: abortController.signal,
        organizationId: api.getOrganizationId() ?? undefined,
        uploadedParts,
        resolvePartURL: resolveAPIURL,
        onProgress: ({ loadedBytes, totalBytes }) =>
          setSnapshot((current) =>
            current?.videoUpload?.id === upload.id
              ? {
                  ...current,
                  videoUpload: {
                    ...current.videoUpload,
                    bytes: loadedBytes,
                    expectedBytes: totalBytes,
                    progress: Math.floor((loadedBytes / totalBytes) * 100),
                    stage: "uploading",
                  },
                }
              : current
          ),
      })
    } finally {
      if (videoUploadAbortRef.current === abortController) {
        videoUploadAbortRef.current = null
      }
    }
  }

  function pickVideoFile(file: File) {
    setVideoFile(file)
    // Pre-fill the name from the file unless the user already typed one.
    setTitle((current) =>
      current === "Video transcript"
        ? file.name.replace(/\.[^.]+$/, "") || current
        : current
    )
  }

  const createVideoSession = async () => {
    const file = videoFile
    if (!file) {
      setError("Choose a video file first.")
      return
    }
    if (effectiveDiarizationEndpoint && captionOptions) {
      const visionEndpoint = endpoints.find(
        (endpoint) =>
          endpoint.id === captionOptions.endpointId &&
          endpoint.enabled &&
          (endpoint.capabilities.vision || endpoint.capabilities.multimodal)
      )
      if (
        !visionEndpoint ||
        !(
          captionOptions.model.trim() ||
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
    videoUploadInFlightRef.current = true
    setVideoStarting(true)
    setError("")
    try {
      const result = await api.post<{
        session: TranscriptionSession
        joinCode: string
        expiresAt: string
      }>("/api/v1/transcription/sessions", {
        kind: "video",
        title: title.trim() || "Video transcript",
        language,
        recordAudio: false,
        private: !shareWithWorkspace,
        transcriptionEndpointId: effectiveSelectedEndpoint,
        transcriptionModel: transcriptionModel || undefined,
        voiceOptions:
          selectedDiarizationEndpointItem?.providerType === "pyannote"
            ? voice.options
            : undefined,
        diarizationEndpointId: effectiveDiarizationEndpoint || undefined,
        diarizationModel:
          effectiveDiarizationEndpoint && diarizationModel
            ? diarizationModel
            : undefined,
        grammarEndpointId: effectiveGrammarEndpoint || undefined,
        grammarModel:
          effectiveGrammarEndpoint && grammarModel ? grammarModel : undefined,
      })
      const createdSession: TranscriptionSession = {
        ...result.session,
        kind: "video",
      }
      const initialized = await api.post<VideoUploadInitialization>(
        `/api/v1/transcription/sessions/${createdSession.id}/video-uploads`,
        {
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          fileBytes: file.size,
          captionOptions: effectiveDiarizationEndpoint
            ? captionOptions
            : undefined,
        }
      )
      setSnapshot({
        session: createdSession,
        segments: [],
        speakers: [],
        videoUpload: initialized.upload,
      })
      setCreateOpen(false)
      onSessionCreated(createdSession)
      const parts = await uploadVideoParts(
        file,
        initialized.upload,
        initialized.uploadedParts
      )
      const completed = await api.post<{
        upload: TranscriptionVideoUpload
        jobId?: string
      }>(
        `/api/v1/transcription/video-uploads/${initialized.upload.id}/complete`,
        {
          parts,
        }
      )
      setSnapshot((current) =>
        current?.session.id === createdSession.id
          ? {
              ...current,
              session: { ...current.session, status: "processing" },
              videoUpload: completed.upload,
            }
          : current
      )
      setVideoFile(null)
      onSessionsChanged()
    } catch (caught) {
      if (!videoUploadWasCancelled(caught, videoCancelRequestedRef.current)) {
        setError(
          caught instanceof Error ? caught.message : "The video upload failed."
        )
      }
    } finally {
      videoUploadInFlightRef.current = false
      setVideoStarting(false)
    }
  }

  const retryVideoUpload = async () => {
    if (!snapshot?.videoUpload) return
    const currentUpload = snapshot.videoUpload
    const file = videoFile
    const cancelledUploadHasVideo =
      currentUpload.status === "cancelled" &&
      currentUpload.bytes >= currentUpload.expectedBytes
    if (
      currentUpload.status !== "failed" &&
      currentUpload.status !== "uploaded" &&
      !cancelledUploadHasVideo &&
      !file
    ) {
      return
    }
    videoUploadInFlightRef.current = true
    setVideoStarting(true)
    setError("")
    try {
      if (currentUpload.status === "failed" || cancelledUploadHasVideo) {
        const retried = await api.post<{
          upload: TranscriptionVideoUpload
          jobId?: string
        }>(`/api/v1/transcription/video-uploads/${currentUpload.id}/retry`)
        setSnapshot((current) =>
          current
            ? {
                ...current,
                session: { ...current.session, status: "processing" },
                videoUpload: retried.upload,
              }
            : current
        )
        setVideoFile(null)
        onSessionsChanged()
        return
      }
      const initialized = await api.get<VideoUploadInitialization>(
        `/api/v1/transcription/video-uploads/${currentUpload.id}`
      )
      if (initialized.upload.status === "uploaded") {
        const completed = await api.post<{
          upload: TranscriptionVideoUpload
          jobId?: string
        }>(`/api/v1/transcription/video-uploads/${currentUpload.id}/complete`, {
          parts: [],
        })
        setSnapshot((current) =>
          current
            ? {
                ...current,
                session: { ...current.session, status: "processing" },
                videoUpload: completed.upload,
              }
            : current
        )
        setVideoFile(null)
        onSessionsChanged()
        return
      }
      if (!file) throw new Error("Choose the original video file to resume.")
      if (file.size !== initialized.upload.expectedBytes) {
        throw new Error(
          "Choose the same video file that was used to start this upload."
        )
      }
      const parts = await uploadVideoParts(
        file,
        initialized.upload,
        initialized.uploadedParts
      )
      const completed = await api.post<{
        upload: TranscriptionVideoUpload
        jobId?: string
      }>(`/api/v1/transcription/video-uploads/${currentUpload.id}/complete`, {
        parts,
      })
      setSnapshot((current) =>
        current
          ? {
              ...current,
              session: { ...current.session, status: "processing" },
              videoUpload: completed.upload,
            }
          : current
      )
      setVideoFile(null)
      onSessionsChanged()
    } catch (caught) {
      if (!videoUploadWasCancelled(caught, videoCancelRequestedRef.current)) {
        setError(
          caught instanceof Error ? caught.message : "The video upload failed."
        )
      }
    } finally {
      videoUploadInFlightRef.current = false
      setVideoStarting(false)
    }
  }

  const cancelVideoUpload = async () => {
    if (!snapshot?.videoUpload || videoCancelInFlight) return
    videoCancelRequestedRef.current = true
    setVideoCancelInFlight(true)
    videoUploadAbortRef.current?.abort()
    try {
      const result = await api.post<{ upload: TranscriptionVideoUpload }>(
        `/api/v1/transcription/video-uploads/${snapshot.videoUpload.id}/cancel`
      )
      setSnapshot((current) =>
        current
          ? {
              ...current,
              videoUpload: result.upload,
            }
          : current
      )
      setError("")
      onSessionsChanged()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The video upload could not be cancelled."
      )
    } finally {
      videoCancelRequestedRef.current = false
      setVideoCancelInFlight(false)
    }
  }

  const retryVideoPipelineStep = async (step: string) => {
    const uploadID = snapshot?.videoUpload?.id
    if (!uploadID) return
    setPartialTranscriptSession(null)
    setRetryingVideoStep(step)
    setError("")
    try {
      const result = await api.post<{
        upload: TranscriptionVideoUpload
        jobId?: string
      }>(
        `/api/v1/transcription/video-uploads/${uploadID}/retry?step=${encodeURIComponent(step)}`
      )
      setSnapshot((current) =>
        current
          ? {
              ...current,
              session: { ...current.session, status: "processing" },
              videoUpload: result.upload,
            }
          : current
      )
      onSessionsChanged()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "This processing step could not be retried."
      )
    } finally {
      setRetryingVideoStep(null)
    }
  }

  const skipSpeakerSeparation = async () => {
    const uploadID = snapshot?.videoUpload?.id
    if (!uploadID) return
    setPartialTranscriptSession(null)
    setSkipSpeakerInFlight(true)
    setError("")
    try {
      const result = await api.post<{ upload: TranscriptionVideoUpload }>(
        `/api/v1/transcription/video-uploads/${uploadID}/skip?step=diarization`
      )
      setSnapshot((current) =>
        current
          ? {
              ...current,
              session: { ...current.session, status: "processing" },
              videoUpload: result.upload,
            }
          : current
      )
      onSessionsChanged()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Speaker separation could not be skipped."
      )
    } finally {
      setSkipSpeakerInFlight(false)
    }
  }

  const refreshVideoPlayback = useCallback(async () => {
    const uploadID = snapshot?.videoUpload?.id
    if (!uploadID) return
    try {
      const result = await api.get<{ url: string }>(
        `/api/v1/transcription/video-uploads/${uploadID}/playback`
      )
      setSnapshot((current) =>
        current?.videoUpload
          ? {
              ...current,
              videoUpload: {
                ...current.videoUpload,
                playbackUrl: result.url,
              },
            }
          : current
      )
      setVideoPlaybackError("")
    } catch (caught) {
      setVideoPlaybackError(
        caught instanceof Error
          ? caught.message
          : "The video playback link could not be refreshed."
      )
    }
  }, [snapshot?.videoUpload?.id])

  const polishedAvailable = Boolean(
    snapshot?.session.polishStatus === "completed" &&
    snapshot.segments.some((segment) => segment.polishedText?.trim())
  )
  const displaySegments = useMemo(
    () =>
      (snapshot?.segments ?? []).map((segment) => {
        const verbatim = segment.text.trim() || segment.rawText?.trim() || ""
        return {
          ...segment,
          text:
            transcriptMode === "polished"
              ? segment.polishedText?.trim() || verbatim
              : verbatim,
        }
      }),
    [snapshot?.segments, transcriptMode]
  )
  const transcript = useMemo(
    () => groupTranscriptionSegments(displaySegments),
    [displaySegments]
  )
  const isVideoProcessing = ["uploading", "queued", "processing"].includes(
    snapshot?.videoUpload?.status ?? ""
  )
  const interrupted = ["failed", "cancelled"].includes(
    snapshot?.videoUpload?.status ?? ""
  )
  const startChatFromHeader = async () => {
    if (!snapshot || chatStarting) return
    setChatStarting(true)
    try {
      await onStartChat(snapshot.session.id)
      setError("")
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : t("A chat could not be started from this transcript.")
      )
    } finally {
      setChatStarting(false)
    }
  }
  const showProcessingView =
    isVideoProcessing ||
    (interrupted && partialTranscriptSession !== snapshot?.session.id)
  const showProcessingDetails =
    snapshot?.videoUpload &&
    (snapshot.videoUpload.status !== "completed" ||
      snapshot.session.polishStatus === "failed" ||
      snapshot.videoUpload.pipeline?.some((step) => step.status === "failed"))
  const livePreviewSegments = useMemo<
    TranscriptionVideoPreviewSegment[]
  >(() => {
    const parallelProgress = snapshot?.videoUpload?.pipeline?.find(
      (step) => step.key === "transcription"
    )?.parallel
    const isPreviewActive =
      isVideoProcessing &&
      ["preparing", "transcribing", "fusing"].includes(
        parallelProgress?.phase ?? ""
      )
    if (!isPreviewActive) {
      return []
    }
    const preview = parallelProgress?.previewSegments ?? []
    return [...preview]
      .filter((segment) => segment.text.trim())
      .sort((left, right) => {
        if (left.startOffsetMs !== right.startOffsetMs) {
          return left.startOffsetMs - right.startOffsetMs
        }
        return left.endOffsetMs - right.endOffsetMs
      })
  }, [isVideoProcessing, snapshot?.videoUpload?.pipeline])
  const speakerById = useMemo(
    () =>
      new Map(
        (snapshot?.speakers ?? []).map((speaker) => [speaker.id, speaker])
      ),
    [snapshot?.speakers]
  )
  const filteredTranscript = useMemo(() => {
    const query = transcriptQuery.trim().toLocaleLowerCase()
    if (!query) return transcript
    return transcript.filter((message) => {
      const speaker = speakerById.get(message.speakerKey)
      const speakerLabel = speaker?.displayName || speaker?.label || ""
      return `${speakerLabel} ${message.text}`
        .toLocaleLowerCase()
        .includes(query)
    })
  }, [speakerById, transcript, transcriptQuery])
  const activeMessageId = useMemo(
    () =>
      transcript.find((message) => {
        if (currentTimeMs < message.startOffsetMs) return false
        const endOffset =
          message.endOffsetMs > message.startOffsetMs
            ? message.endOffsetMs
            : message.startOffsetMs + 4000
        return currentTimeMs <= endOffset
      })?.id ?? null,
    [currentTimeMs, transcript]
  )
  const displayDurationMs =
    videoDurationMs || snapshot?.videoUpload?.durationMs || 0
  const speakerSummaries = useMemo<VideoSpeakerSummary[]>(() => {
    const segmentsBySpeaker = new Map<string, TranscriptionSegment[]>()
    for (const segment of displaySegments) {
      if (!segment.speakerId) continue
      const segments = segmentsBySpeaker.get(segment.speakerId) ?? []
      segments.push(segment)
      segmentsBySpeaker.set(segment.speakerId, segments)
    }

    return (snapshot?.speakers ?? []).map((speaker) => {
      const segments = segmentsBySpeaker.get(speaker.id) ?? []
      const firstSegment = segments[0]
      const sampleStartMs = firstSegment
        ? Math.max(0, firstSegment.startOffsetMs)
        : null
      const observedEndMs = firstSegment
        ? Math.max(
            sampleStartMs ?? 0,
            firstSegment.endOffsetMs || (sampleStartMs ?? 0) + 2500
          )
        : null
      const sampleEndMs =
        sampleStartMs === null || observedEndMs === null
          ? null
          : Math.min(
              displayDurationMs > sampleStartMs
                ? displayDurationMs
                : sampleStartMs + 8000,
              Math.max(
                sampleStartMs + 1500,
                Math.min(sampleStartMs + 8000, observedEndMs + 4000)
              )
            )

      return {
        speaker,
        segmentCount: segments.length,
        speakingMs: segments.reduce((total, segment) => {
          const duration = segment.endOffsetMs - segment.startOffsetMs
          return total + (duration > 0 ? duration : 0)
        }, 0),
        sampleStartMs,
        sampleEndMs,
        sampleText: firstSegment?.text.trim() ?? "",
      }
    })
  }, [displayDurationMs, displaySegments, snapshot?.speakers])

  useEffect(() => {
    const rail = transcriptRailRef.current
    if (!rail) return

    const updateHeight = () => {
      if (!window.matchMedia("(min-width: 1024px)").matches) {
        setTranscriptRailHeight(null)
        return
      }
      const height = Math.ceil(rail.scrollHeight)
      setTranscriptRailHeight(height > 0 ? height : null)
    }

    updateHeight()
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(updateHeight)
    observer?.observe(rail)
    window.addEventListener("resize", updateHeight)
    return () => {
      observer?.disconnect()
      window.removeEventListener("resize", updateHeight)
    }
  }, [
    snapshot?.session.polishStatus,
    snapshot?.videoUpload?.playbackUrl,
    snapshot?.videoUpload?.status,
    speakerSummaries.length,
  ])

  const playSpeakerSample = useCallback(
    (summary: VideoSpeakerSummary) => {
      const video = videoRef.current
      if (!video || !snapshot?.videoUpload?.playbackUrl) return
      if (speakerSample?.speakerId === summary.speaker.id) {
        video.pause()
        setSpeakerSample(null)
        return
      }
      if (summary.sampleStartMs === null || summary.sampleEndMs === null) {
        return
      }
      const startOffsetMs = summary.sampleStartMs
      const endOffsetMs = summary.sampleEndMs
      video.currentTime = startOffsetMs / 1000
      setCurrentTimeMs(startOffsetMs)
      setSpeakerSample({
        speakerId: summary.speaker.id,
        endOffsetMs,
      })
      void video.play().catch(() => setSpeakerSample(null))
    },
    [snapshot?.videoUpload?.playbackUrl, speakerSample?.speakerId]
  )

  const seekToMessage = useCallback((startOffsetMs: number) => {
    const video = videoRef.current
    if (!video) return
    setSpeakerSample(null)
    video.currentTime = Math.max(0, startOffsetMs / 1000)
    setCurrentTimeMs(Math.max(0, startOffsetMs))
    void video.play().catch(() => undefined)
  }, [])

  const openSpeakerRename = (speaker: TranscriptionSpeaker) => {
    setSpeakerToRename(speaker)
    setSpeakerName(speaker.displayName || speaker.label)
  }

  const saveSpeakerName = async () => {
    if (!speakerToRename || !snapshot) return
    const trimmedName = speakerName.trim()
    if (!trimmedName) {
      setError("A speaker name is required.")
      return
    }

    setSpeakerRenameSaving(true)
    try {
      await api.patch(
        `/api/v1/transcription/sessions/${snapshot.session.id}/speakers/${speakerToRename.id}`,
        { displayName: trimmedName }
      )
      setSnapshot((current) =>
        current
          ? {
              ...current,
              speakers: current.speakers.map((speaker) =>
                speaker.id === speakerToRename.id
                  ? { ...speaker, displayName: trimmedName }
                  : speaker
              ),
            }
          : current
      )
      setSpeakerToRename(null)
      setError("")
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The speaker name could not be saved."
      )
    } finally {
      setSpeakerRenameSaving(false)
    }
  }

  // Shared recordings open read-only or editable; the pipeline stays the owner's.
  const access = snapshot?.access ?? "owner"
  const isOwner = access === "owner"
  const canCancelVideo = Boolean(
    isOwner &&
    snapshot?.videoUpload &&
    ["uploading", "queued", "processing"].includes(snapshot.videoUpload.status)
  )
  const cancelLabel =
    snapshot?.videoUpload?.status === "uploading"
      ? t("Cancel upload")
      : t("Cancel transcription")

  return (
    <ScrollArea
      className="w-full min-w-0 flex-1"
      contentClassName="flex min-h-full w-full min-w-0 flex-col gap-4 p-4 sm:p-6"
    >
      {error && <ToastFeedback message={error} type={"destructive"} />}

      {!sessionId && !snapshot && !createOpen ? (
        <VideoTranscriptionLibrary
          ownerId={user.id}
          revision={libraryRevision}
          onCreate={() => {
            setCreateStep(0)
            setCreateOpen(true)
          }}
        />
      ) : sessionId && !snapshot && !createOpen ? (
        <div className="flex min-h-64 flex-col items-center justify-center gap-4">
          {error ? (
            <Button
              render={<Link href="/video-transcription" />}
              variant="secondary"
            >
              {t("Back to recordings")}
            </Button>
          ) : (
            <>
              <Spinner className="size-5 text-muted-foreground" />
              <p role="status" className="text-sm text-muted-foreground">
                {t("Opening recording…")}
              </p>
            </>
          )}
        </div>
      ) : !createOpen ? (
        <>
          <WorkspaceDetailHeader
            actions={
              <>
                {canCancelVideo ? (
                  <Button
                    aria-label={cancelLabel}
                    className="flex-1 text-destructive hover:text-destructive sm:flex-none"
                    disabled={videoCancelInFlight}
                    onClick={() => setCancelOpen(true)}
                    size="sm"
                    variant="outline"
                  >
                    <X data-icon="inline-start" />
                    <span>{cancelLabel}</span>
                  </Button>
                ) : null}
                {isOwner ? (
                  <ViewLinkButton
                    key={snapshot.session.id}
                    sessionId={snapshot.session.id}
                    owner={user}
                  />
                ) : (
                  <Badge variant="secondary">
                    <Users data-icon="inline-start" />
                    {access === "edit"
                      ? t("Shared by {value0} · can edit", {
                          value0: snapshot.sharedBy ?? "",
                        })
                      : t("Shared by {value0} · read only", {
                          value0: snapshot.sharedBy ?? "",
                        })}
                  </Badge>
                )}
                {isOwner && snapshot && !showProcessingView ? (
                  <TranscriptionDoneButton
                    className="flex-1 sm:flex-none"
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
                ) : null}
                <Menu>
                  <Menu.Trigger
                    render={
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={t("More actions")}
                      />
                    }
                  >
                    <MoreHorizontal />
                  </Menu.Trigger>
                  <Menu.Content align="end">
                    {snapshot && !showProcessingView ? (
                      <Menu.Item
                        disabled={chatStarting || !snapshot.segments.length}
                        onClick={() => void startChatFromHeader()}
                      >
                        <MessageSquarePlus />
                        {chatStarting
                          ? t("Starting chat…")
                          : t("Ask about this")}
                      </Menu.Item>
                    ) : null}
                    <Menu.Item
                      onClick={() => {
                        setCreateStep(0)
                        setCreateOpen(true)
                      }}
                    >
                      <Plus />
                      {t("New transcription")}
                    </Menu.Item>
                    {isOwner ? (
                      <>
                        <Menu.Separator />
                        <Menu.Item
                          variant="destructive"
                          onClick={() => setDeleteOpen(true)}
                        >
                          <Trash2 />
                          {t("Delete")}
                        </Menu.Item>
                      </>
                    ) : null}
                  </Menu.Content>
                </Menu>
                <TranscriptionDeleteButton
                  hideTrigger
                  open={deleteOpen}
                  onOpenChange={setDeleteOpen}
                  ids={[snapshot.session.id]}
                  onDeleted={() => {
                    setSnapshot(null)
                    onSessionsChanged()
                    router.push("/video-transcription")
                  }}
                />
              </>
            }
            eyebrow={
              <Link
                href="/video-transcription"
                className="inline-flex items-center gap-1 hover:underline"
              >
                <ArrowLeft className="size-3.5" />
                {t("All recordings")}
              </Link>
            }
            meta={
              <>
                {displayDurationMs > 0 ? (
                  <span>{formatVideoDuration(displayDurationMs)}</span>
                ) : null}
                {snapshot.session.language !== "auto" ? (
                  <span>
                    {t(
                      languageItemsFor(snapshot.session.language).find(
                        (item) => item.value === snapshot.session.language
                      )?.label ?? snapshot.session.language
                    )}
                  </span>
                ) : null}
                <span>
                  {t("Uploaded by {value0}", {
                    value0: isOwner
                      ? user.displayName
                      : (snapshot.sharedBy ?? ""),
                  })}
                </span>
              </>
            }
            title={
              <span className="inline-flex flex-wrap items-center gap-2">
                {snapshot.session.title}
                {snapshot.session.doneAt ? (
                  <Badge size="sm" variant="success">
                    <Check aria-hidden="true" className="size-3" />
                    {t("Done")}
                  </Badge>
                ) : null}
              </span>
            }
          />

          {isOwner &&
          snapshot.videoUpload?.status === "processing" &&
          snapshot.videoUpload.stage === "polishing" ? (
            <Button
              className="self-start"
              variant="secondary"
              size="sm"
              loading={skipPolishBusy}
              onClick={async () => {
                setSkipPolishBusy(true)
                try {
                  await api.post(
                    `/api/v1/transcription/video-uploads/${snapshot.videoUpload!.id}/skip?step=grammar`
                  )
                  onSessionsChanged()
                } catch (caught) {
                  setError(
                    caught instanceof Error
                      ? caught.message
                      : t("Grammar polish could not be skipped.")
                  )
                } finally {
                  setSkipPolishBusy(false)
                }
              }}
            >
              {t("Skip grammar polish")}
            </Button>
          ) : null}
          {showProcessingDetails ? (
            <VideoPipeline
              prominent={showProcessingView}
              onViewPartialTranscript={
                showProcessingView &&
                interrupted &&
                snapshot.segments.length > 0
                  ? () => setPartialTranscriptSession(snapshot.session.id)
                  : undefined
              }
              segments={snapshot.segments}
              speakers={snapshot.speakers}
              hasDiarizedSpeakers={snapshot.speakers.some((speaker) =>
                /^speaker[_ -]?\d+$/i.test(speaker.label)
              )}
              onRetryFailedStep={isOwner ? retryVideoPipelineStep : undefined}
              onRequestSkipSpeakerSeparation={
                isOwner ? () => setSkipSpeakerOpen(true) : undefined
              }
              retryingStep={retryingVideoStep}
              skipSpeakerInFlight={skipSpeakerInFlight}
              session={snapshot.session}
              upload={snapshot.videoUpload}
            />
          ) : null}

          {false ? (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(19rem,0.7fr)] lg:items-start">
              <Card
                className="flex max-h-[min(70vh,42rem)] min-h-[28rem] min-w-0 flex-col overflow-hidden shadow-none"
                style={
                  transcriptRailHeight
                    ? {
                        height: transcriptRailHeight ?? undefined,
                        maxHeight: transcriptRailHeight ?? undefined,
                      }
                    : undefined
                }
              >
                <CardHeader className="shrink-0 gap-3 border-b border-border px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <FileText
                          aria-hidden="true"
                          className="size-4 shrink-0"
                        />
                        {t("Transcript")}
                      </CardTitle>
                      <CardDescription>
                        {transcript.length} {t("messages ·")}{" "}
                        {snapshot.segments.length} {t("segments")}
                        {livePreviewSegments.length > 0
                          ? t(" · {value0} live preview lines", {
                              value0: livePreviewSegments.length,
                            })
                          : ""}
                        {transcriptQuery
                          ? t(" · {value0} matches", {
                              value0: filteredTranscript.length,
                            })
                          : ""}
                      </CardDescription>
                    </div>
                    <Tabs
                      aria-label={t("Transcript display mode")}
                      onValueChange={(value) => {
                        if (value === "verbatim" || value === "polished") {
                          setTranscriptMode(value)
                        }
                      }}
                      value={transcriptMode}
                    >
                      <TabsList>
                        <TabsTrigger value="verbatim">
                          {t("Verbatim")}
                        </TabsTrigger>
                        <TabsTrigger
                          disabled={!polishedAvailable}
                          value="polished"
                        >
                          {t("Polished")}
                        </TabsTrigger>
                      </TabsList>
                    </Tabs>
                  </div>
                  <div className="relative max-w-md">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                      aria-label={t("Search transcript")}
                      className="h-9 pl-9"
                      onChange={(event) =>
                        setTranscriptQuery(event.target.value)
                      }
                      placeholder={t("Search transcript")}
                      value={transcriptQuery}
                    />
                  </div>
                </CardHeader>
                <CardContent className="flex min-h-0 flex-1 flex-col p-0">
                  <ScrollArea
                    className="min-h-0 flex-1"
                    contentClassName="px-3 py-3 sm:px-4"
                  >
                    {filteredTranscript.length > 0 ? (
                      <div className="flex flex-col gap-1">
                        {filteredTranscript.map((message) => {
                          const active = message.id === activeMessageId
                          const speaker = speakerById.get(message.speakerKey)
                          return (
                            <div
                              className={cn(
                                "grid w-full grid-cols-[4.5rem_minmax(0,1fr)] gap-3 rounded-lg px-2.5 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
                                active
                                  ? "bg-primary/10 ring-1 ring-primary/30"
                                  : "hover:bg-muted/50"
                              )}
                              key={message.id}
                              onClick={(event) => {
                                if (
                                  event.target instanceof Element &&
                                  event.target.closest("button")
                                ) {
                                  return
                                }
                                seekToMessage(message.startOffsetMs)
                              }}
                              role="group"
                            >
                              <button
                                aria-current={active ? "true" : undefined}
                                aria-label={t("Jump to {value0}", {
                                  value0: formatVideoTimestamp(
                                    message.startOffsetMs
                                  ),
                                })}
                                className={cn(
                                  "flex h-fit items-start gap-1 rounded-sm pt-0.5 text-left font-mono text-[11px] tabular-nums focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
                                  active
                                    ? "text-primary"
                                    : "text-muted-foreground"
                                )}
                                onClick={() =>
                                  seekToMessage(message.startOffsetMs)
                                }
                                type="button"
                              >
                                {active ? (
                                  <Play
                                    aria-hidden="true"
                                    className="mt-0.5 size-3 fill-current"
                                  />
                                ) : null}
                                {formatVideoTimestamp(message.startOffsetMs)}
                              </button>
                              <span className="min-w-0">
                                {speaker ? (
                                  <Button
                                    aria-label={t("Rename {value0}", {
                                      value0:
                                        speaker.displayName || speaker.label,
                                    })}
                                    className="group/speaker-name mb-1 h-auto max-w-full justify-start p-0 hover:bg-transparent"
                                    onClick={() => openSpeakerRename(speaker)}
                                    size="sm"
                                    title={t("Rename speaker")}
                                    variant="ghost"
                                  >
                                    <Badge
                                      className="max-w-full truncate"
                                      variant="outline"
                                    >
                                      {speaker.displayName || speaker.label}
                                    </Badge>
                                    <Pencil
                                      aria-hidden="true"
                                      className="text-muted-foreground transition-colors group-hover/speaker-name:text-foreground group-focus-visible/speaker-name:text-foreground"
                                      data-icon="inline-end"
                                    />
                                  </Button>
                                ) : null}
                                <span className="block min-w-0 text-sm leading-6 text-foreground">
                                  {message.text}
                                </span>
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    ) : transcript.length > 0 && transcriptQuery ? (
                      <Empty className="min-h-48 border-0 p-4">
                        <EmptyHeader>
                          <EmptyTitle>{t("No matching lines")}</EmptyTitle>
                          <EmptyDescription>
                            {t(
                              "Try another word or clear the transcript search."
                            )}
                          </EmptyDescription>
                        </EmptyHeader>
                        <Button
                          onClick={() => setTranscriptQuery("")}
                          size="sm"
                          variant="outline"
                        >
                          {t("Clear search")}
                        </Button>
                      </Empty>
                    ) : livePreviewSegments.length > 0 ? (
                      <LiveTranscriptPreview segments={livePreviewSegments} />
                    ) : isVideoProcessing ? (
                      <Empty className="min-h-48 border-0 p-4">
                        <EmptyHeader>
                          <EmptyTitle>
                            {t("Waiting for the first slice")}
                          </EmptyTitle>
                          <EmptyDescription>
                            {t(
                              "Workers are transcribing in parallel. Preview lines will appear as output arrives."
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

              <aside
                className="flex min-h-0 flex-col gap-4"
                ref={transcriptRailRef}
              >
                {speakerSummaries.length > 0 ? (
                  <Card
                    aria-label={t("Speaker summary")}
                    className="shrink-0 shadow-none"
                  >
                    <CardHeader className="gap-1 px-4 py-4">
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <Users
                          aria-hidden="true"
                          className="size-4 shrink-0 text-primary"
                        />
                        {t("Speaker summary")}
                      </CardTitle>
                      <CardDescription>
                        {speakerSummaries.length === 1
                          ? t("1 speaker")
                          : t("{value0} speakers", {
                              value0: speakerSummaries.length,
                            })}{" "}
                        {t(
                          "detected. Rename speakers and play a short sample from their first detected line."
                        )}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-2 px-4 pb-4">
                      <div className="space-y-2">
                        {speakerSummaries.map((summary) => {
                          const speakerName =
                            summary.speaker.displayName || summary.speaker.label
                          const isPlaying =
                            speakerSample?.speakerId === summary.speaker.id
                          const canPlaySample =
                            Boolean(snapshot.videoUpload?.playbackUrl) &&
                            summary.sampleStartMs !== null &&
                            summary.sampleEndMs !== null
                          return (
                            <div
                              className="rounded-xl border border-border/80 bg-muted/20 p-3"
                              key={summary.speaker.id}
                            >
                              <div className="flex min-w-0 items-start gap-2.5">
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                                  {speakerInitials(speakerName)}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex min-w-0 items-center gap-2">
                                    <span className="min-w-0 truncate text-xs font-medium text-foreground">
                                      {speakerName}
                                    </span>
                                    <Badge
                                      className="shrink-0 text-[9px]"
                                      variant="outline"
                                    >
                                      {summary.speaker.label}
                                    </Badge>
                                  </div>
                                  <p className="mt-1 text-[11px] text-muted-foreground">
                                    {summary.segmentCount}{" "}
                                    {summary.segmentCount === 1
                                      ? t("segment")
                                      : t("segments")}{" "}
                                    ·{" "}
                                    {formatSpeakerSummaryDuration(
                                      summary.speakingMs
                                    )}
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
                                      isPlaying
                                        ? t("Stop sample for {value0}", {
                                            value0: speakerName,
                                          })
                                        : t("Play sample for {value0}", {
                                            value0: speakerName,
                                          })
                                    }
                                    className="shrink-0"
                                    disabled={!canPlaySample}
                                    onClick={() => playSpeakerSample(summary)}
                                    size="icon-sm"
                                    title={
                                      isPlaying
                                        ? t("Stop sample")
                                        : t("Play speaker sample")
                                    }
                                    variant={isPlaying ? "default" : "outline"}
                                  >
                                    {isPlaying ? <Pause /> : <Play />}
                                  </Button>
                                  <Button
                                    aria-label={t("Rename {value0}", {
                                      value0: speakerName,
                                    })}
                                    className="shrink-0"
                                    onClick={() =>
                                      openSpeakerRename(summary.speaker)
                                    }
                                    size="icon-sm"
                                    title={t("Rename {value0}", {
                                      value0: speakerName,
                                    })}
                                    variant="ghost"
                                  >
                                    <Pencil />
                                  </Button>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                      <p
                        aria-live="polite"
                        className="text-[11px] text-muted-foreground"
                      >
                        {snapshot.videoUpload?.playbackUrl
                          ? t(
                              "Samples play for up to 8 seconds in the source video."
                            )
                          : t(
                              "Samples become available when source video playback is ready."
                            )}
                      </p>
                    </CardContent>
                  </Card>
                ) : null}
                <Card className="shrink-0 shadow-none">
                  <CardHeader className="gap-2 px-4 py-4">
                    <div className="flex items-center justify-between gap-3">
                      <CardTitle className="flex min-w-0 items-center gap-2 text-sm">
                        <FileVideo
                          aria-hidden="true"
                          className="size-4 shrink-0"
                        />
                        <span className="truncate">{t("Source video")}</span>
                      </CardTitle>
                    </div>
                    <CardDescription className="truncate">
                      {snapshot.videoUpload?.fileName ?? "Video upload"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3 px-4 pb-4">
                    <div className="overflow-hidden rounded-xl border border-border bg-muted">
                      {snapshot.videoUpload?.playbackUrl ? (
                        <video
                          className="block aspect-video w-full bg-muted object-contain"
                          controls
                          key={snapshot.videoUpload.playbackUrl}
                          onError={() => {
                            setSpeakerSample(null)
                            setVideoPlaybackError(
                              "The video link expired or the stored video is unavailable."
                            )
                          }}
                          onLoadedMetadata={(event) => {
                            if (Number.isFinite(event.currentTarget.duration)) {
                              setVideoDurationMs(
                                Math.round(event.currentTarget.duration * 1000)
                              )
                            }
                          }}
                          onEnded={() => setSpeakerSample(null)}
                          onTimeUpdate={(event) => {
                            const currentTime = Math.round(
                              event.currentTarget.currentTime * 1000
                            )
                            setCurrentTimeMs(currentTime)
                            if (
                              speakerSample &&
                              currentTime >= speakerSample.endOffsetMs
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
                    {snapshot.videoUpload?.playbackUrl ? (
                      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <Clock3
                            aria-hidden="true"
                            className="size-3.5 shrink-0"
                          />
                          {formatVideoTimestamp(currentTimeMs)}
                          {displayDurationMs
                            ? ` / ${formatVideoTimestamp(displayDurationMs)}`
                            : ""}
                        </span>
                        <span>{t("Click a transcript line to seek")}</span>
                      </div>
                    ) : null}
                    {videoPlaybackError ? (
                      <Alert variant="destructive">
                        <AlertTitle>{t("Playback unavailable")}</AlertTitle>
                        <AlertDescription>
                          {t(videoPlaybackError)}
                        </AlertDescription>
                        <div className="mt-2">
                          <Button
                            onClick={() => void refreshVideoPlayback()}
                            size="sm"
                            variant="outline"
                          >
                            <RefreshCw data-icon="inline-start" />
                            {t("Refresh link")}
                          </Button>
                        </div>
                      </Alert>
                    ) : null}
                  </CardContent>
                </Card>
                {snapshot.videoUpload &&
                snapshot.videoUpload.status !== "completed" ? (
                  <div className="flex flex-col gap-2 px-1 text-xs">
                    {snapshot.videoUpload.status === "failed" ||
                    snapshot.videoUpload.status === "uploaded" ||
                    (snapshot.videoUpload.status === "cancelled" &&
                      snapshot.videoUpload.bytes >=
                        snapshot.videoUpload.expectedBytes) ||
                    (snapshot.videoUpload.status === "uploading" &&
                      Boolean(videoFile) &&
                      !videoStarting) ? (
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 text-muted-foreground">
                          {snapshot.videoUpload.status === "failed"
                            ? t("Processing failed")
                            : snapshot.videoUpload.status === "uploaded"
                              ? t("Upload complete")
                              : snapshot.videoUpload.status === "cancelled"
                                ? t("Processing cancelled")
                                : t("Upload paused")}
                        </span>
                        <Button
                          disabled={videoStarting}
                          onClick={() => void retryVideoUpload()}
                          size="sm"
                          variant="outline"
                        >
                          <RefreshCw data-icon="inline-start" />
                          {snapshot.videoUpload.status === "failed"
                            ? t("Retry")
                            : snapshot.videoUpload.status === "uploaded"
                              ? t("Queue processing")
                              : snapshot.videoUpload.status === "cancelled"
                                ? t("Retry processing")
                                : t("Resume upload")}
                        </Button>
                      </div>
                    ) : null}
                    {snapshot.videoUpload.status === "uploading" &&
                    !videoFile &&
                    !videoStarting ? (
                      <div className="flex flex-col gap-1.5">
                        <p className="text-muted-foreground">
                          {t(
                            "This upload is paused. Select the original video file to resume it."
                          )}
                        </p>
                        <Input
                          accept="video/*,.mkv,.avi,.mpeg,.mpg,.wmv"
                          aria-label={t("Select original video file")}
                          className="h-8 text-xs"
                          onChange={(event) => {
                            const file = event.target.files?.[0]
                            if (file) {
                              setVideoFile(file)
                              setError("")
                            }
                          }}
                          type="file"
                        />
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <Card className="shrink-0 shadow-none">
                  <CardHeader className="gap-1 px-4 py-4">
                    <CardTitle className="text-sm">
                      {t("At a glance")}
                    </CardTitle>
                    <CardDescription>
                      {t("Transcript settings and coverage")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-2 px-4 pb-4 text-xs text-muted-foreground">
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
                        <Users
                          aria-hidden="true"
                          className="size-3.5 shrink-0"
                        />
                        {t("Speakers")}
                      </span>
                      <span className="font-medium text-foreground">
                        {snapshot.speakers.length || "Not separated"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span>{t("Grammar")}</span>
                      <span className="font-medium text-foreground">
                        {t(polishStatusLabel(snapshot.session.polishStatus))}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5">
                        <Clock3
                          aria-hidden="true"
                          className="size-3.5 shrink-0"
                        />
                        {t("Duration")}
                      </span>
                      <span className="font-medium text-foreground tabular-nums">
                        {displayDurationMs
                          ? formatVideoDuration(displayDurationMs)
                          : "—"}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </aside>
            </div>
          ) : null}
          {!showProcessingView ? (
            <div className={progressStyles.result}>
              <VideoTranscriptWorkspace
                key={snapshot.session.id}
                currentTimeMs={currentTimeMs}
                onCurrentTimeChange={setCurrentTimeMs}
                onError={setError}
                onRefreshPlayback={refreshVideoPlayback}
                onRenameSpeaker={openSpeakerRename}
                readOnly={access === "view"}
                hideAskAction
                onStartChat={onStartChat}
                onSnapshotChange={(updater) =>
                  setSnapshot((current) =>
                    current ? updater(current) : current
                  )
                }
                onVideoDurationChange={setVideoDurationMs}
                onVideoPlaybackError={setVideoPlaybackError}
                snapshot={snapshot}
                videoDurationMs={videoDurationMs}
                videoPlaybackError={videoPlaybackError}
                videoRef={videoRef}
              />
            </div>
          ) : null}
        </>
      ) : null}

      {createOpen ? (
        <section
          aria-label={t("New video transcription")}
          className="mx-auto flex w-full max-w-6xl flex-col gap-5 py-2 sm:py-4"
        >
          <header className="flex flex-col gap-1">
            <button
              className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
              disabled={videoStarting}
              onClick={() => {
                setCreateOpen(false)
                if (!videoUploadInFlightRef.current) setVideoFile(null)
              }}
              type="button"
            >
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              {t("All recordings")}
            </button>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
              {t("New video transcription")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t("Upload a recording and choose how it is processed.")}
            </p>
          </header>

          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-4">
              <input
                {...getInputProps()}
                aria-label={t("Video file")}
                className="sr-only"
              />
              {videoFile ? (
                <Card>
                  <Card.Content className="flex flex-wrap items-center gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
                      <FileVideo aria-hidden="true" className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {videoFile.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatBytes(videoFile.size, 1)}
                      </p>
                    </div>
                    <Button
                      disabled={videoStarting}
                      onClick={openFileDialog}
                      size="sm"
                      variant="outline"
                    >
                      {t("Replace")}
                    </Button>
                    <Button
                      aria-label={t("Remove video")}
                      disabled={videoStarting}
                      onClick={() => setVideoFile(null)}
                      size="icon-sm"
                      variant="ghost"
                    >
                      <X />
                    </Button>
                  </Card.Content>
                </Card>
              ) : (
                <div
                  className={cn(
                    "flex min-h-56 cursor-pointer flex-col items-center justify-center gap-3 rounded-[22px] border border-dashed border-muted-foreground/30 bg-muted/30 p-6 text-center transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring",
                    isDragging && "border-primary bg-primary/5"
                  )}
                  onClick={openFileDialog}
                  onDragEnter={handleDragEnter}
                  onDragLeave={handleDragLeave}
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault()
                      openFileDialog()
                    }
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-background text-primary shadow-xs">
                    <Upload aria-hidden="true" className="size-5" />
                  </span>
                  <span className="text-sm font-medium">
                    {t("Drop your video here or click to browse")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t("MP4, MOV, MKV, WebM and more")}
                  </span>
                </div>
              )}

              <Card>
                <Card.Content className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
                  <Field>
                    <FieldLabel>{t("Name")}</FieldLabel>
                    <Input
                      onChange={(event) => setTitle(event.target.value)}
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
                </Card.Content>
              </Card>

              <Frame>
                <Frame.Header>
                  <Frame.Title>{t("Processing")}</Frame.Title>
                  <Frame.Description>
                    {t("The defaults work for most recordings.")}
                  </Frame.Description>
                </Frame.Header>
                <Frame.Panel>
                  <Frame.Row render={<label />}>
                    <Frame.Content>
                      <Frame.Title as="p">{t("Separate speakers")}</Frame.Title>
                      <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                        {diarizationEndpoints.length === 0
                          ? t("No speaker separation endpoint is configured.")
                          : t("Label who is talking in the transcript.")}
                      </Frame.Description>
                    </Frame.Content>
                    <Frame.Actions>
                      <Switch
                        aria-label={t("Separate speakers")}
                        checked={Boolean(effectiveDiarizationEndpoint)}
                        disabled={diarizationEndpoints.length === 0}
                        onCheckedChange={(on) =>
                          setSelectedDiarizationEndpoint(
                            on
                              ? (diarizationEndpoints[0]?.id ?? "none")
                              : "none"
                          )
                        }
                      />
                    </Frame.Actions>
                  </Frame.Row>
                  {selectedDiarizationEndpointItem?.providerType ===
                    "pyannote" && voice.controls}
                  <Frame.Row render={<label />}>
                    <Frame.Content>
                      <Frame.Title as="p">
                        {t("Names from video captions")}
                      </Frame.Title>
                      <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                        {!effectiveDiarizationEndpoint
                          ? t(
                              "Enable speaker separation to match names to voices."
                            )
                          : captionEndpointChoices(endpoints).length === 0
                            ? t(
                                "Configure an enabled vision endpoint to use this step."
                              )
                            : t(
                                "Read printed names after speaker separation. This selection is remembered for future uploads."
                              )}
                      </Frame.Description>
                    </Frame.Content>
                    <Frame.Actions>
                      <Switch
                        aria-label={t("Names from video captions")}
                        checked={Boolean(
                          effectiveDiarizationEndpoint && captionOptions
                        )}
                        disabled={
                          !effectiveDiarizationEndpoint ||
                          captionEndpointChoices(endpoints).length === 0
                        }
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
                  <Frame.Row render={<label />}>
                    <Frame.Content>
                      <Frame.Title as="p">
                        {t("Polish grammar (optional)")}
                      </Frame.Title>
                      <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                        {grammarEndpoints.length === 0
                          ? t("No chat endpoint is configured.")
                          : t(
                              "Clean up punctuation and wording. The original stays available as Verbatim."
                            )}
                      </Frame.Description>
                    </Frame.Content>
                    <Frame.Actions>
                      <Switch
                        aria-label={t("Polish grammar")}
                        checked={Boolean(effectiveGrammarEndpoint)}
                        disabled={grammarEndpoints.length === 0}
                        onCheckedChange={(on) =>
                          setGrammarChoice(on ? "auto" : "none")
                        }
                      />
                    </Frame.Actions>
                  </Frame.Row>
                  <Frame.Row render={<label />}>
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
                        aria-label={t("Share with the workspace")}
                        checked={shareWithWorkspace}
                        onCheckedChange={setShareWithWorkspace}
                      />
                    </Frame.Actions>
                  </Frame.Row>
                </Frame.Panel>
              </Frame>

              <Card>
                <Card.Content>
                  <Collapsible defaultOpen={!effectiveSelectedEndpoint}>
                    <CollapsibleTrigger className="group/advanced flex w-full items-center gap-2 rounded-lg py-1 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {t("Advanced settings")}
                      <span className="min-w-0 flex-1 truncate text-left text-xs font-normal text-muted-foreground">
                        {selectedTranscriptionEndpoint?.name ??
                          "No endpoint selected"}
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
                              label: `${endpoint.name} · ${endpoint.providerType} · ${t(transcriptionModeLabel(endpoint))}`,
                            }))}
                            onValueChange={(value) =>
                              setSelectedEndpoint(value ?? "")
                            }
                            value={effectiveSelectedEndpoint}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue
                                placeholder={t(
                                  "Select a transcription endpoint"
                                )}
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
                        <VideoModelField
                          description={t(
                            "Choose the ASR model used for the timestamped transcript."
                          )}
                          endpoint={selectedTranscriptionEndpoint}
                          label={t("Transcription model")}
                          loading={
                            Boolean(selectedTranscriptionEndpoint) &&
                            !modelDiscovery[
                              videoModelKey(
                                selectedTranscriptionEndpoint?.id ?? "",
                                "transcription"
                              )
                            ]
                          }
                          models={modelOptionsFor(
                            selectedTranscriptionEndpoint,
                            "transcription"
                          )}
                          onValueChange={(value) =>
                            setModelValue(
                              selectedTranscriptionEndpoint,
                              "transcription",
                              value
                            )
                          }
                          value={transcriptionModel}
                        />
                        <Field>
                          <FieldLabel>{t("Speaker separation")}</FieldLabel>
                          <Select
                            disabled={diarizationEndpoints.length === 0}
                            items={[
                              {
                                value: "none",
                                label: "Keep one transcript stream",
                              },
                              ...diarizationEndpoints.map((endpoint) => ({
                                value: endpoint.id,
                                label: `${endpoint.name} · ${endpoint.providerType}`,
                              })),
                            ]}
                            onValueChange={(value) =>
                              setSelectedDiarizationEndpoint(value ?? "none")
                            }
                            value={selectedDiarizationEndpoint}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue
                                placeholder={t("Keep one transcript stream")}
                              />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectGroupLabel>
                                  {t("Diarization providers")}
                                </SelectGroupLabel>
                                <SelectItem value="none">
                                  {t("Keep one transcript stream")}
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
                              "Separate speakers in the transcript when a diarization endpoint is available."
                            )}
                          </FieldDescription>
                        </Field>
                        {effectiveDiarizationEndpoint ? (
                          <VideoModelField
                            description={t(
                              "Choose the diarization model used to identify speakers."
                            )}
                            endpoint={selectedDiarizationEndpointItem}
                            label={t("Speaker separation model")}
                            loading={
                              Boolean(selectedDiarizationEndpointItem) &&
                              !modelDiscovery[
                                videoModelKey(
                                  selectedDiarizationEndpointItem?.id ?? "",
                                  "diarization"
                                )
                              ]
                            }
                            models={modelOptionsFor(
                              selectedDiarizationEndpointItem,
                              "diarization"
                            )}
                            onValueChange={(value) =>
                              setModelValue(
                                selectedDiarizationEndpointItem,
                                "diarization",
                                value
                              )
                            }
                            value={diarizationModel}
                          />
                        ) : null}
                        <VideoCaptionSettings
                          endpoints={endpoints}
                          enabled={Boolean(effectiveDiarizationEndpoint)}
                          value={captionOptions}
                          onChange={setCaptionOptions}
                          showToggle={false}
                        />
                        <Field>
                          <FieldLabel>{t("Grammar polishing")}</FieldLabel>
                          <Select
                            items={[
                              {
                                value: "none",
                                label: "Keep verbatim transcript",
                              },
                              ...grammarEndpoints.map((endpoint) => ({
                                value: endpoint.id,
                                label: `${endpoint.name} · ${endpoint.providerType}`,
                              })),
                            ]}
                            onValueChange={(value) =>
                              setGrammarChoice(value ?? "none")
                            }
                            value={effectiveGrammarEndpoint || "none"}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue
                                placeholder={t("Keep verbatim transcript")}
                              />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectGroupLabel>
                                  {t("Chat providers")}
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
                              "The original ASR output stays available under Verbatim."
                            )}
                          </FieldDescription>
                        </Field>
                        {effectiveGrammarEndpoint ? (
                          <VideoModelField
                            description={t(
                              "Choose the chat model used to polish the transcript."
                            )}
                            endpoint={selectedGrammarEndpoint}
                            label={t("Grammar model")}
                            loading={
                              Boolean(selectedGrammarEndpoint) &&
                              !modelDiscovery[
                                videoModelKey(
                                  selectedGrammarEndpoint?.id ?? "",
                                  "chat"
                                )
                              ]
                            }
                            models={modelOptionsFor(
                              selectedGrammarEndpoint,
                              "chat"
                            )}
                            onValueChange={(value) =>
                              setModelValue(
                                selectedGrammarEndpoint,
                                "chat",
                                value
                              )
                            }
                            value={grammarModel}
                          />
                        ) : null}
                      </FieldGroup>
                    </CollapsibleContent>
                  </Collapsible>
                </Card.Content>
              </Card>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button
                  disabled={videoStarting}
                  onClick={() => {
                    setCreateOpen(false)
                    if (!videoUploadInFlightRef.current) setVideoFile(null)
                  }}
                  variant="outline"
                >
                  {t("Cancel")}
                </Button>
                <div className="flex items-center gap-3">
                  {!videoFile ? (
                    <span className="text-xs text-muted-foreground">
                      {t("Choose a video to continue.")}
                    </span>
                  ) : !effectiveSelectedEndpoint ? (
                    <span className="text-xs text-muted-foreground">
                      {t("Select a transcription endpoint.")}
                    </span>
                  ) : null}
                  <Button
                    disabled={
                      videoStarting || !videoFile || !effectiveSelectedEndpoint
                    }
                    onClick={() => void createVideoSession()}
                  >
                    {videoStarting ? (
                      <>
                        <Spinner data-icon="inline-start" />{" "}
                        {t("Preparing upload…")}
                      </>
                    ) : (
                      <>
                        <Upload data-icon="inline-start" />{" "}
                        {t("Start transcription")}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>

            <aside className="lg:sticky lg:top-4">
              <Frame>
                <Frame.Header>
                  <Frame.Title>{t("What happens next")}</Frame.Title>
                  <Frame.Description>
                    {t("You can follow the progress on the next page.")}
                  </Frame.Description>
                </Frame.Header>
                <Frame.Panel>
                  {[
                    {
                      key: "upload",
                      title: t("Upload"),
                      detail: videoFile
                        ? `${videoFile.name} · ${formatBytes(videoFile.size, 1)}`
                        : t("Your video is sent securely."),
                      on: true,
                    },
                    {
                      key: "transcribe",
                      title: t("Transcription"),
                      detail:
                        selectedTranscriptionEndpoint?.name ??
                        t("No endpoint selected"),
                      on: true,
                    },
                    {
                      key: "speakers",
                      title: t("Speaker separation"),
                      detail: t("Who is talking is labelled in the text."),
                      on: Boolean(effectiveDiarizationEndpoint),
                    },
                    {
                      key: "names",
                      title: t("Speaker names"),
                      detail: t(
                        "Printed names in the video are matched to the voices."
                      ),
                      on: Boolean(
                        effectiveDiarizationEndpoint && captionOptions
                      ),
                    },
                    {
                      key: "grammar",
                      title: t("Grammar polishing"),
                      detail: t("Wording is cleaned up; the original stays."),
                      on: Boolean(effectiveGrammarEndpoint),
                    },
                    {
                      key: "summary",
                      title: t("Summary"),
                      detail: t("Create one once the transcript is ready."),
                      on: true,
                    },
                  ]
                    .filter((step) => step.on)
                    .map((step, index) => (
                      <Frame.Row key={step.key}>
                        <Frame.Media>
                          <span className="text-xs font-semibold tabular-nums">
                            {index + 1}
                          </span>
                        </Frame.Media>
                        <Frame.Content>
                          <Frame.Title as="p">{step.title}</Frame.Title>
                          <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                            {step.detail}
                          </Frame.Description>
                        </Frame.Content>
                      </Frame.Row>
                    ))}
                </Frame.Panel>
              </Frame>
            </aside>
          </div>
        </section>
      ) : null}

      <Dialog
        open={Boolean(speakerToRename)}
        onOpenChange={(open) => {
          if (!open && !speakerRenameSaving) setSpeakerToRename(null)
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("Rename speaker")}</DialogTitle>
            <DialogDescription>
              {t(
                "This name is shown for every transcript line attributed to this speaker."
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="video-speaker-name">
                  {t("Speaker name")}
                </FieldLabel>
                <Input
                  autoFocus
                  id="video-speaker-name"
                  onChange={(event) => setSpeakerName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault()
                      void saveSpeakerName()
                    }
                  }}
                  value={speakerName}
                />
              </Field>
              {snapshot && speakerToRename && (
                <SpeakerLibrary
                  key={speakerToRename.id}
                  sessionId={snapshot.session.id}
                  speakerId={speakerToRename.id}
                  name={speakerName}
                  onSelect={setSpeakerName}
                />
              )}
            </FieldGroup>
          </DialogBody>
          <DialogFooter>
            <Button
              disabled={speakerRenameSaving}
              onClick={() => setSpeakerToRename(null)}
              variant="outline"
            >
              {t("Cancel")}
            </Button>
            <Button
              disabled={speakerRenameSaving || !speakerName.trim()}
              onClick={() => void saveSpeakerName()}
            >
              {speakerRenameSaving ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Pencil data-icon="inline-start" />
              )}
              {t("Save speaker")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogTitle>{t("Cancel this video?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              "This stops the upload and cancels transcription. A completed upload is retained so you can still view the source or retry it."
            )}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Keep processing")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={videoCancelInFlight}
              onClick={() => {
                setCancelOpen(false)
                void cancelVideoUpload()
              }}
            >
              {cancelLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        onOpenChange={(open) => {
          if (!skipSpeakerInFlight) setSkipSpeakerOpen(open)
        }}
        open={skipSpeakerOpen}
      >
        <AlertDialogContent>
          <AlertDialogTitle>{t("Skip speaker separation?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              "The transcript and timestamps will be kept, but this video will not receive automatic speaker labels."
            )}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={skipSpeakerInFlight}>
              {t("Keep speaker separation")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={skipSpeakerInFlight}
              onClick={() => {
                setSkipSpeakerOpen(false)
                void skipSpeakerSeparation()
              }}
            >
              {skipSpeakerInFlight ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <SkipForward data-icon="inline-start" />
              )}
              {t("Skip separation")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ScrollArea>
  )
}

function LiveTranscriptPreview({
  segments,
}: {
  segments: TranscriptionVideoPreviewSegment[]
}) {
  const { t } = useTranslations()

  return (
    <div
      aria-label={t("Live transcript preview")}
      aria-live="polite"
      className="space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium">
            <AudioLines aria-hidden="true" className="size-4 text-primary" />
            {t("Live transcript preview")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t(
              "Recent output from active workers. The final fused transcript will replace this preview."
            )}
          </p>
        </div>
        <Badge className="shrink-0" variant="outline">
          <Spinner aria-hidden="true" className="size-3" />
          {t("Live")}
        </Badge>
      </div>
      <div className="divide-y rounded-xl border border-border/70 bg-muted/10">
        {segments.map((segment, index) => (
          <div
            className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 px-3 py-2.5 text-sm"
            key={`${segment.startOffsetMs}-${segment.endOffsetMs}-${index}`}
          >
            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
              {formatVideoTimestamp(segment.startOffsetMs)}
            </span>
            <span className="min-w-0 leading-6 text-foreground">
              {segment.text}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function VideoModelField({
  description,
  endpoint,
  label,
  loading,
  models,
  onValueChange,
  value,
}: {
  description: string
  endpoint?: Endpoint
  label?: string
  loading: boolean
  models: DiscoveredVideoModel[]
  onValueChange: (value: string) => void
  value: string
}) {
  const { t } = useTranslations()

  const fieldLabel = label ?? t("Model")
  return (
    <Field>
      <FieldLabel>{fieldLabel}</FieldLabel>
      <Select
        disabled={!endpoint || loading || models.length === 0}
        items={models.map((model) => ({
          value: model.id,
          label: videoModelLabel(model),
        }))}
        onValueChange={(nextValue) => onValueChange(nextValue ?? "")}
        value={value}
      >
        <SelectTrigger className="w-full">
          <SelectValue
            placeholder={
              loading ? t("Loading available models…") : t("Endpoint default")
            }
          />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectGroupLabel>{fieldLabel}</SelectGroupLabel>
            {models.map((model) => (
              <SelectItem key={model.id} value={model.id}>
                {videoModelLabel(model)}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <FieldDescription>{description}</FieldDescription>
    </Field>
  )
}

function videoModelLabel(model: DiscoveredVideoModel) {
  const name = model.name?.trim()
  const id = model.id.trim()
  return name && name !== id ? `${name} · ${id}` : id
}

function VideoPipeline({
  prominent,
  onViewPartialTranscript,
  segments,
  speakers,
  hasDiarizedSpeakers,
  onRetryFailedStep,
  onRequestSkipSpeakerSeparation,
  retryingStep,
  skipSpeakerInFlight,
  upload,
  session,
}: {
  prominent: boolean
  onViewPartialTranscript?: () => void
  segments: TranscriptionSegment[]
  speakers: TranscriptionSpeaker[]
  hasDiarizedSpeakers: boolean
  onRetryFailedStep?: (step: string) => void
  onRequestSkipSpeakerSeparation?: () => void
  retryingStep: string | null
  skipSpeakerInFlight: boolean
  upload: TranscriptionVideoUpload
  session: TranscriptionSession
}) {
  const { t } = useTranslations()

  const [now, setNow] = useState(() => Date.now())
  const pipelineStorageKey = `justai.video-transcription.pipeline.details-collapsed:${upload.sessionId}`
  const [open, setOpen] = useState(false)
  const isActive = ["uploading", "queued", "processing"].includes(upload.status)

  useEffect(() => {
    if (!isActive) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [isActive])

  useEffect(() => {
    let expanded = false
    try {
      expanded = window.localStorage.getItem(pipelineStorageKey) === "false"
    } catch {
      // Local storage can be unavailable in private browsing contexts.
    }
    queueMicrotask(() => setOpen(expanded))
  }, [pipelineStorageKey])

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    try {
      window.localStorage.setItem(pipelineStorageKey, String(!nextOpen))
    } catch {
      // The pipeline remains usable when local storage is unavailable.
    }
  }

  const steps = getVideoPipelineSteps(upload, session, hasDiarizedSpeakers)
  const parallelProgress = steps.find(
    (step) => step.key === "transcription"
  )?.parallel
  const activeStep = steps.find(
    (step) => step.status === "active" || step.status === "retrying"
  )
  const failedStep = steps.find((step) => step.status === "failed")
  const hasFailedStep = Boolean(failedStep)
  const workerStatus = upload.workerStatus
  const skipSpeakerRequested = upload.stage === "skipping_diarization"
  const showSpeakerSkipAction =
    (upload.status === "processing" &&
      (upload.stage === "diarizing" || skipSpeakerRequested)) ||
    (upload.status === "failed" && failedStep?.key === "diarization")
  const workersSaturated = Boolean(
    workerStatus && workerStatus.active >= workerStatus.capacity
  )
  const overallLabel =
    upload.status === "completed"
      ? hasFailedStep
        ? t("Processing completed with warnings")
        : t("Processing complete")
      : upload.status === "failed"
        ? t("Processing stopped")
        : upload.status === "cancelled"
          ? t("Processing cancelled")
          : activeStep
            ? skipSpeakerRequested
              ? t("Skipping speaker separation")
              : parallelProgress?.phase === "preparing"
                ? t("Preparing audio")
                : parallelProgress?.phase === "fusing"
                  ? t("Combining transcript blocks")
                  : parallelProgress?.phase === "transcribing"
                    ? t("Transcribing your recording")
                    : t("{value0} in progress", {
                        value0: t(videoPipelineStepLabel(activeStep.key)),
                      })
            : upload.status === "queued"
              ? workersSaturated
                ? t("Waiting to start")
                : t("Queued for transcription")
              : t("Preparing video")

  const statusHeader =
    !prominent ||
    (failedStep && failedStep.key !== "upload") ||
    showSpeakerSkipAction ||
    onViewPartialTranscript ? (
      <CardHeader
        className={cn(
          "gap-2 px-4 py-3 sm:px-5",
          !prominent && "order-first",
          prominent && "p-0 sm:px-0"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle
            className={cn(
              "flex items-center gap-2 text-sm",
              prominent && "sr-only"
            )}
          >
            {hasFailedStep || upload.status === "failed" ? (
              <CircleAlert
                aria-hidden="true"
                className="size-4 text-destructive"
              />
            ) : isActive ? (
              <Spinner aria-hidden="true" className="size-4 text-primary" />
            ) : upload.status === "cancelled" ? (
              <X aria-hidden="true" className="size-4 text-muted-foreground" />
            ) : (
              <Check aria-hidden="true" className="size-4 text-primary" />
            )}
            {failedStep
              ? t("{value0} needs attention", {
                  value0: t(videoPipelineStepLabel(failedStep.key)),
                })
              : overallLabel}
          </CardTitle>
          <div
            className={cn(
              "flex flex-wrap items-center gap-2",
              prominent && "w-full"
            )}
          >
            {onRetryFailedStep && failedStep && failedStep.key !== "upload" ? (
              <Button
                disabled={Boolean(retryingStep)}
                onClick={() => onRetryFailedStep(failedStep.key)}
                size="sm"
                variant="outline"
              >
                <RefreshCw data-icon="inline-start" />{" "}
                {retryingStep ? t("Retrying…") : t("Retry step")}
              </Button>
            ) : null}
            {onRequestSkipSpeakerSeparation && showSpeakerSkipAction ? (
              <Button
                disabled={skipSpeakerInFlight || skipSpeakerRequested}
                onClick={onRequestSkipSpeakerSeparation}
                size="sm"
                variant="outline"
              >
                <SkipForward data-icon="inline-start" />{" "}
                {skipSpeakerRequested
                  ? t("Skipping…")
                  : t("Skip speaker separation")}
              </Button>
            ) : null}
            {onViewPartialTranscript ? (
              <Button
                onClick={onViewPartialTranscript}
                size="sm"
                variant="outline"
              >
                <FileText data-icon="inline-start" />{" "}
                {t("View partial transcript")}
              </Button>
            ) : null}
            {!prominent ? (
              <CollapsibleTrigger
                render={<Button size="sm" variant="ghost" />}
                aria-label={
                  open
                    ? t("Collapse video processing pipeline")
                    : t("Expand video processing pipeline")
                }
              >
                {open ? t("Hide output") : t("Step output")}
                <ChevronDown
                  data-icon="inline-end"
                  className={cn(
                    "transition-transform motion-reduce:transition-none",
                    open && "rotate-180"
                  )}
                />
              </CollapsibleTrigger>
            ) : null}
          </div>
        </div>
        {upload.status === "uploading" && !prominent ? (
          <Progress
            aria-label={t("Video upload progress")}
            className="h-1"
            value={
              upload.expectedBytes > 0
                ? Math.max(
                    0,
                    Math.min(100, (upload.bytes / upload.expectedBytes) * 100)
                  )
                : null
            }
          />
        ) : null}
      </CardHeader>
    ) : null

  const output = (
    <VideoProcessingOutput
      step={
        failedStep?.key ??
        activeStep?.key ??
        (upload.status === "uploading"
          ? "upload"
          : upload.status === "queued"
            ? "transcription"
            : "finalization")
      }
      upload={upload}
      segments={segments}
      speakers={speakers}
      error={failedStep?.error || upload.error}
    />
  )

  return (
    <Collapsible
      className={cn("shrink-0", prominent && "w-full py-2 sm:py-4")}
      onOpenChange={handleOpenChange}
      open={prominent || open}
    >
      <Card
        aria-label={t("Video processing pipeline")}
        className={cn(
          "flex min-h-0 flex-col gap-0 overflow-hidden py-0 shadow-none",
          prominent &&
            "overflow-visible border-0 bg-transparent shadow-none ring-0"
        )}
      >
        {prominent ? (
          <VideoProcessingProgress
            steps={steps}
            upload={upload}
            segments={segments}
            actions={statusHeader}
            statusLabel={
              failedStep
                ? t("{value0} failed", {
                    value0: t(videoPipelineStepLabel(failedStep.key)),
                  })
                : overallLabel
            }
            elapsedMs={
              isActive && activeStep
                ? getVideoPipelineStepDuration(
                    activeStep,
                    now,
                    steps,
                    steps.indexOf(activeStep)
                  )
                : undefined
            }
            elapsed={
              isActive && activeStep
                ? formatPipelineStepDuration(
                    getVideoPipelineStepDuration(
                      activeStep,
                      now,
                      steps,
                      steps.indexOf(activeStep)
                    )
                  )
                : undefined
            }
          >
            {/* While uploading, the progress above already says everything. */}
            {upload.status === "uploading" && !failedStep ? null : output}
          </VideoProcessingProgress>
        ) : null}
        {!prominent ? (
          <>
            {statusHeader}
            <CollapsibleContent>
              <CardContent className="px-4 pb-4 sm:px-5">
                <div className="max-w-3xl">{output}</div>
              </CardContent>
            </CollapsibleContent>
          </>
        ) : null}
      </Card>
    </Collapsible>
  )
}

const videoPipelineKeys = [
  "upload",
  "transcription",
  "diarization",
  "speaker_names",
  "grammar",
  "finalization",
] as const

function getVideoPipelineSteps(
  upload: TranscriptionVideoUpload,
  session: TranscriptionSession,
  hasDiarizedSpeakers = false
): TranscriptionVideoPipelineStep[] {
  const pipelineLooksUninitialized = Boolean(
    upload.pipeline?.length &&
    [
      "uploaded",
      "queued",
      "processing",
      "completed",
      "failed",
      "cancelled",
    ].includes(upload.status) &&
    upload.pipeline.every(
      (step, index) =>
        (index === 0 && step.status === "active") ||
        (index > 0 && step.status === "pending")
    )
  )
  const pipelineConflictsWithUpload = Boolean(
    upload.pipeline?.length &&
    storedVideoPipelineConflictsWithUpload(upload, upload.pipeline)
  )
  if (
    upload.pipeline &&
    upload.pipeline.length > 0 &&
    !pipelineLooksUninitialized &&
    !pipelineConflictsWithUpload
  ) {
    const byKey = new Map(upload.pipeline.map((step) => [step.key, step]))
    const steps = videoPipelineKeys.map((key) => ({
      ...(byKey.get(key) ?? {
        key,
        status:
          key === "speaker_names" ? ("skipped" as const) : ("pending" as const),
      }),
    }))
    repairCancelledVideoPipeline(steps, upload)
    const diarizationStep = steps.find((step) => step.key === "diarization")
    if (hasDiarizedSpeakers && diarizationStep?.status === "skipped") {
      diarizationStep.status = "completed"
      diarizationStep.error = undefined
    }
    return hydrateVideoPipelineTiming(steps, upload, session)
  }

  const fallbackSteps = fallbackVideoPipeline(
    upload,
    session,
    hasDiarizedSpeakers
  )
  const parallelProgress = upload.pipeline?.find(
    (step) => step.key === "transcription"
  )?.parallel
  if (parallelProgress) {
    const transcriptionStep = fallbackSteps.find(
      (step) => step.key === "transcription"
    )
    if (transcriptionStep) transcriptionStep.parallel = parallelProgress
  }
  const storedDiarization = upload.pipeline?.find(
    (step) => step.key === "diarization"
  )
  const fallbackDiarization = fallbackSteps.find(
    (step) => step.key === "diarization"
  )
  if (storedDiarization?.status === "skipped" && fallbackDiarization) {
    fallbackDiarization.status = "skipped"
    fallbackDiarization.startedAt = undefined
    fallbackDiarization.completedAt = undefined
    fallbackDiarization.durationMs = 0
    fallbackDiarization.error = undefined
  }
  return hydrateVideoPipelineTiming(fallbackSteps, upload, session)
}

function storedVideoPipelineConflictsWithUpload(
  upload: TranscriptionVideoUpload,
  pipeline: TranscriptionVideoPipelineStep[]
) {
  const stage = upload.stage || ""
  let authoritativeIndex: number | null = null
  if (upload.status === "completed" || stage === "completed") {
    authoritativeIndex = videoPipelineKeys.length
  } else if (stage === "uploading") {
    authoritativeIndex = 0
  } else if (stage === "uploaded" || stage === "queued") {
    authoritativeIndex = 1
  } else if (
    ["starting", "extracting", "transcribing", "fusing", "processing"].includes(
      stage
    )
  ) {
    authoritativeIndex = 1
  } else if (stage === "diarizing" || stage === "skipping_diarization") {
    authoritativeIndex = 2
  } else if (stage === "polishing") {
    authoritativeIndex = 4
  } else if (stage === "naming_speakers") {
    authoritativeIndex = 3
  } else if (stage === "finalizing") {
    authoritativeIndex = 5
  }
  if (authoritativeIndex === null) return false

  const byKey = new Map(pipeline.map((step) => [step.key, step]))
  for (let index = 0; index < authoritativeIndex; index += 1) {
    const key = videoPipelineKeys[index]
    const status = byKey.get(key)?.status ?? "pending"
    if (key === "upload" || key === "transcription" || key === "finalization") {
      if (status !== "completed") return true
      continue
    }
    if (!["completed", "skipped", "failed"].includes(status)) return true
  }

  if (
    authoritativeIndex < videoPipelineKeys.length &&
    upload.status === "processing"
  ) {
    const currentStatus = byKey.get(
      videoPipelineKeys[authoritativeIndex]
    )?.status
    if (stage === "skipping_diarization") {
      return currentStatus !== "active" && currentStatus !== "skipped"
    }
    return currentStatus !== "active" && currentStatus !== "retrying"
  }
  return false
}

function repairCancelledVideoPipeline(
  steps: TranscriptionVideoPipelineStep[],
  upload: TranscriptionVideoUpload
) {
  if (
    upload.status !== "cancelled" ||
    upload.expectedBytes <= 0 ||
    upload.bytes < upload.expectedBytes
  ) {
    return
  }

  const uploadStep = steps.find((step) => step.key === "upload")
  const transcriptionStep = steps.find((step) => step.key === "transcription")
  if (
    !uploadStep ||
    !transcriptionStep ||
    uploadStep.status !== "cancelled" ||
    (transcriptionStep.status !== "pending" &&
      transcriptionStep.status !== "cancelled")
  ) {
    return
  }

  // A complete source object means the user cancelled processing after the
  // upload had finished. Repair a stale pipeline snapshot from an in-flight
  // cancel race so the UI does not claim that the source upload was lost.
  uploadStep.status = "completed"
  transcriptionStep.status = "cancelled"
  const completedAt =
    transcriptionStep.completedAt ||
    upload.updatedAt ||
    upload.completedAt ||
    upload.createdAt
  transcriptionStep.startedAt =
    transcriptionStep.startedAt || uploadStep.completedAt || completedAt
  transcriptionStep.completedAt = completedAt
  if (transcriptionStep.startedAt) {
    const start = Date.parse(transcriptionStep.startedAt)
    const end = Date.parse(completedAt)
    if (Number.isFinite(start) && Number.isFinite(end)) {
      transcriptionStep.durationMs = Math.max(0, end - start)
    }
  }
}

function hydrateVideoPipelineTiming(
  steps: TranscriptionVideoPipelineStep[],
  upload: TranscriptionVideoUpload,
  session: TranscriptionSession
) {
  const firstTimestamp =
    parseVideoTimestamp(upload.createdAt) ??
    parseVideoTimestamp(session.createdAt)
  const sessionProcessingStart = parseVideoTimestamp(session.startedAt)
  const terminalEnd =
    parseVideoTimestamp(session.endedAt) ??
    parseVideoTimestamp(upload.completedAt) ??
    parseVideoTimestamp(upload.updatedAt) ??
    sessionProcessingStart ??
    firstTimestamp
  const result = steps.map((step) => ({ ...step }))
  let cursor = firstTimestamp

  const nextKnownStart = (index: number) => {
    for (let nextIndex = index + 1; nextIndex < result.length; nextIndex += 1) {
      const startedAt = parseVideoTimestamp(result[nextIndex].startedAt)
      if (startedAt !== null) return startedAt
    }
    return null
  }

  // The upload record's completedAt is the end of the whole transcription
  // job. For legacy pipeline records, the first downstream step (or the
  // session start) is the only reliable upload-phase boundary.
  const processingStart =
    sessionProcessingStart ?? nextKnownStart(0) ?? firstTimestamp
  const uploadProcessingBoundary = sessionProcessingStart ?? nextKnownStart(0)

  const hydrated = result.map((step, index) => {
    if (step.status === "pending" || step.status === "skipped") return step

    let startedAt = parseVideoTimestamp(step.startedAt)
    if (startedAt === null) {
      startedAt =
        step.key === "upload"
          ? firstTimestamp
          : step.key === "transcription"
            ? processingStart
            : cursor
      if (startedAt !== null) step.startedAt = new Date(startedAt).toISOString()
    }
    if (
      startedAt !== null &&
      cursor !== null &&
      (step.status === "active" || step.status === "retrying") &&
      startedAt < cursor
    ) {
      // Some legacy snapshots recorded the active step from the session start.
      // Pipeline steps are sequential, so never let an active step include
      // time that belongs to the preceding completed step.
      startedAt = cursor
      step.startedAt = new Date(startedAt).toISOString()
    }

    if (
      step.status === "completed" ||
      step.status === "failed" ||
      step.status === "cancelled"
    ) {
      let completedAt = parseVideoTimestamp(step.completedAt)
      if (
        step.key === "upload" &&
        uploadProcessingBoundary !== null &&
        (completedAt === null || completedAt > uploadProcessingBoundary)
      ) {
        completedAt = Math.max(
          startedAt ?? uploadProcessingBoundary,
          uploadProcessingBoundary
        )
        step.completedAt = new Date(completedAt).toISOString()
        step.durationMs =
          startedAt === null ? 0 : Math.max(0, completedAt - startedAt)
        step.durationEstimated = true
      } else if (completedAt === null) {
        completedAt =
          step.durationMs && step.durationMs > 0 && startedAt !== null
            ? startedAt + step.durationMs
            : step.key === "upload"
              ? uploadProcessingBoundary
              : (nextKnownStart(index) ?? terminalEnd)
        if (completedAt !== null && startedAt !== null) {
          completedAt = Math.max(startedAt, completedAt)
        }
        if (completedAt !== null) {
          step.completedAt = new Date(completedAt).toISOString()
        }
      }
      if (
        (step.durationMs ?? 0) <= 0 &&
        startedAt !== null &&
        completedAt !== null
      ) {
        step.durationMs = Math.max(0, completedAt - startedAt)
      }
      if (completedAt !== null) cursor = completedAt
    } else if (startedAt !== null) {
      cursor = startedAt
    }

    return step
  })

  const estimatedSteps = hydrated.filter(
    (step) =>
      step.key !== "upload" &&
      ["completed", "failed", "cancelled"].includes(step.status) &&
      !hasPositiveVideoStepDuration(step)
  )
  const processingWindowMs =
    processingStart !== null && terminalEnd !== null
      ? Math.max(0, terminalEnd - processingStart)
      : 0
  const recordedProcessingMs = hydrated.reduce((total, step) => {
    if (
      step.key === "upload" ||
      step.status === "skipped" ||
      estimatedSteps.includes(step)
    ) {
      return total
    }
    return total + Math.max(0, step.durationMs ?? 0)
  }, 0)
  let remainingProcessingMs = Math.max(
    0,
    processingWindowMs - recordedProcessingMs
  )
  if (estimatedSteps.length > 0 && processingWindowMs > 0) {
    let estimatedStart = processingStart ?? terminalEnd ?? 0
    estimatedSteps.forEach((step, index) => {
      const remainingSteps = estimatedSteps.length - index
      const durationMs =
        index === estimatedSteps.length - 1
          ? Math.max(1, remainingProcessingMs)
          : Math.max(1, Math.floor(remainingProcessingMs / remainingSteps))
      const completedAt = estimatedStart + durationMs
      step.startedAt = new Date(estimatedStart).toISOString()
      step.completedAt = new Date(completedAt).toISOString()
      step.durationMs = durationMs
      step.durationEstimated = true
      estimatedStart = completedAt
      remainingProcessingMs = Math.max(0, remainingProcessingMs - durationMs)
    })
  }

  return hydrated
}

function hasPositiveVideoStepDuration(step: TranscriptionVideoPipelineStep) {
  if ((step.durationMs ?? 0) > 0) return true
  if (!step.startedAt || !step.completedAt) return false
  const startedAt = parseVideoTimestamp(step.startedAt)
  const completedAt = parseVideoTimestamp(step.completedAt)
  return startedAt !== null && completedAt !== null && completedAt > startedAt
}

function parseVideoTimestamp(value?: string | null) {
  if (!value) return null
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) ? timestamp : null
}

function fallbackVideoPipeline(
  upload: TranscriptionVideoUpload,
  session: TranscriptionSession,
  hasDiarizedSpeakers = false
): TranscriptionVideoPipelineStep[] {
  const timestamp = upload.updatedAt || upload.createdAt
  const steps = videoPipelineKeys.map<TranscriptionVideoPipelineStep>(
    (key) => ({
      key,
      status: "pending",
    })
  )
  const stepByKey = new Map(steps.map((step) => [step.key, step]))
  const names = steps.find((step) => step.key === "speaker_names")
  if (names) names.status = "skipped"
  const startAt = session.startedAt || upload.createdAt

  const setStatus = (
    key: string,
    status: TranscriptionVideoPipelineStep["status"],
    completedAt?: string | null
  ) => {
    const step = stepByKey.get(key)
    if (!step) return
    step.status = status
    if (status === "active" || status === "retrying") {
      step.startedAt = step.startedAt || startAt
      return
    }
    if (
      status === "completed" ||
      status === "failed" ||
      status === "cancelled"
    ) {
      if (completedAt) {
        step.completedAt = completedAt
        if (step.startedAt) {
          const start = Date.parse(step.startedAt)
          const end = Date.parse(completedAt)
          step.durationMs =
            Number.isFinite(start) && Number.isFinite(end)
              ? Math.max(0, end - start)
              : 0
        }
      }
    }
  }

  const optionalStatus = (
    key: "diarization" | "grammar",
    completedAt = timestamp,
    assumeCompleted = false
  ) => {
    if (key === "diarization") {
      setStatus(
        key,
        session.diarizationEndpointId || hasDiarizedSpeakers
          ? "completed"
          : "skipped",
        completedAt
      )
      return
    }
    if (
      !session.grammarEndpointId ||
      session.polishStatus === "not_requested"
    ) {
      setStatus(key, "skipped", completedAt)
    } else if (assumeCompleted && session.polishStatus !== "failed") {
      setStatus(key, "completed", completedAt)
    } else if (session.polishStatus === "failed") {
      setStatus(key, "failed", completedAt)
    } else if (session.polishStatus === "completed") {
      setStatus(key, "completed", completedAt)
    } else {
      setStatus(key, "active", completedAt)
    }
  }

  const stage = upload.stage || ""
  if (upload.status === "uploading" || stage === "uploading") {
    setStatus("upload", "active")
    return steps
  }
  const uploadCompletedAt =
    session.startedAt ||
    (upload.status === "uploaded" ? upload.updatedAt : undefined)
  setStatus("upload", "completed", uploadCompletedAt)

  if (upload.status === "queued" && stage === "retrying") {
    setStatus("transcription", "retrying")
    return steps
  }
  if (["starting", "extracting", "transcribing", "fusing"].includes(stage)) {
    setStatus("transcription", "active")
    return steps
  }
  if (stage === "diarizing") {
    setStatus("transcription", "completed")
    setStatus("diarization", "active")
    return steps
  }
  if (stage === "skipping_diarization") {
    setStatus("transcription", "completed")
    setStatus("diarization", "active")
    return steps
  }
  if (stage === "naming_speakers") {
    setStatus("transcription", "completed")
    optionalStatus("diarization")
    setStatus("speaker_names", "active")
    return steps
  }
  if (stage === "polishing") {
    setStatus("transcription", "completed")
    optionalStatus("diarization")
    setStatus("grammar", "active")
    return steps
  }
  if (stage === "finalizing") {
    setStatus("transcription", "completed")
    optionalStatus("diarization")
    optionalStatus("grammar")
    setStatus("finalization", "active")
    return steps
  }
  if (upload.status === "completed") {
    setStatus("transcription", "completed")
    optionalStatus("diarization", upload.completedAt || timestamp, true)
    optionalStatus("grammar", upload.completedAt || timestamp, true)
    setStatus("finalization", "completed", upload.completedAt || timestamp)
    return steps
  }
  if (upload.status === "cancelled") {
    setStatus("transcription", "cancelled")
    return steps
  }
  if (upload.status === "failed") {
    setStatus("transcription", "failed")
  }
  return steps
}

function videoPipelineStepLabel(key: string) {
  switch (key) {
    case "upload":
      return "Upload"
    case "transcription":
      return "Transcription"
    case "diarization":
      return "Speaker separation"
    case "speaker_names":
      return "Speaker names"
    case "grammar":
      return "Grammar polish"
    case "finalization":
      return "Finalization"
    default:
      return key
  }
}

function getVideoPipelineStepDuration(
  step: TranscriptionVideoPipelineStep,
  now: number,
  steps: TranscriptionVideoPipelineStep[] = [],
  index = -1
) {
  const storedDuration = step.durationMs ?? 0
  if (step.status === "active" || step.status === "retrying") {
    let startedAt = step.startedAt ? Date.parse(step.startedAt) : NaN
    const previousBoundary = getVideoPipelinePreviousBoundary(steps, index)
    if (
      previousBoundary !== null &&
      Number.isFinite(previousBoundary) &&
      (!Number.isFinite(startedAt) || startedAt < previousBoundary)
    ) {
      startedAt = previousBoundary
    }
    if (Number.isFinite(startedAt)) return Math.max(0, now - startedAt)
  }
  if (storedDuration > 0) return storedDuration
  if (step.startedAt && step.completedAt) {
    const start = Date.parse(step.startedAt)
    const end = Date.parse(step.completedAt)
    if (Number.isFinite(start) && Number.isFinite(end)) {
      return Math.max(0, end - start)
    }
  }
  return 0
}

function getVideoPipelinePreviousBoundary(
  steps: TranscriptionVideoPipelineStep[],
  index: number
) {
  for (let current = index - 1; current >= 0; current -= 1) {
    const step = steps[current]
    if (step.status === "pending" || step.status === "skipped") continue
    const completedAt = step.completedAt ? Date.parse(step.completedAt) : NaN
    if (Number.isFinite(completedAt)) return completedAt
    const startedAt = step.startedAt ? Date.parse(step.startedAt) : NaN
    const duration = step.durationMs ?? 0
    if (Number.isFinite(startedAt) && duration > 0) {
      return startedAt + duration
    }
  }
  return null
}

function formatPipelineStepDuration(durationMs: number) {
  if (durationMs <= 0) return "—"
  if (durationMs < 1000) return "<1s"
  if (durationMs < 60_000) return `${Math.floor(durationMs / 1000)}s`
  return formatVideoDuration(durationMs)
}

function polishStatusLabel(status: TranscriptionSession["polishStatus"]) {
  switch (status) {
    case "queued":
      return "Queued"
    case "processing":
      return "Processing"
    case "completed":
      return "Available"
    case "failed":
      return "Unavailable"
    default:
      return "Verbatim only"
  }
}

function speakerInitials(value: string) {
  const initials = value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
  return initials || "?"
}

function formatSpeakerSummaryDuration(durationMs: number) {
  if (durationMs <= 0) return "timing unavailable"
  if (durationMs < 1000) return "<1s speaking"
  return formatVideoDuration(durationMs) + " speaking"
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

function mergeVideoUploadSnapshot(
  current: TranscriptionVideoUpload | null | undefined,
  next: TranscriptionVideoUpload | null | undefined
) {
  if (!next) return current ?? null
  if (!current || current.id !== next.id) return next

  const sourceStillExists =
    next.status !== "cancelled" || next.bytes >= next.expectedBytes
  const pipeline =
    next.pipeline && next.pipeline.length > 0 ? next.pipeline : current.pipeline
  return {
    ...current,
    ...next,
    pipeline,
    bytes:
      current.status === "uploading" && next.status === "uploading"
        ? Math.max(current.bytes, next.bytes)
        : next.bytes,
    progress:
      current.status === "uploading" && next.status === "uploading"
        ? Math.floor(
            (Math.max(current.bytes, next.bytes) /
              Math.max(1, next.expectedBytes)) *
              100
          )
        : next.progress,
    // Session snapshots generate a fresh signed URL on every request. Keep
    // the existing URL during polling so React does not reload the video;
    // the explicit "Refresh link" action replaces it when it actually expires.
    playbackUrl: sourceStillExists
      ? current.playbackUrl || next.playbackUrl
      : undefined,
  }
}

function videoUploadWasCancelled(caught: unknown, cancelRequested: boolean) {
  return (
    cancelRequested ||
    (caught instanceof VideoUploadError &&
      caught.code === "video_upload_cancelled")
  )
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
  return chunked ? "HTTP chunks" : "Realtime"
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
  )
    return false
  if (
    Object.prototype.hasOwnProperty.call(capabilities, "realtime-transcription")
  )
    return false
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
    (capability === "realtime-transcription" &&
      (endpoint.providerType === "openai" ||
        endpoint.providerType === "gemini")) ||
    ((capability === "diarization" || capability === "chat") &&
      ["openai", "openai-compatible", "ollama", "gemini", "anthropic"].includes(
        endpoint.providerType
      ))
  )
}
