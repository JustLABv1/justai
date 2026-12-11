import type {
  TranscriptionSegment,
  TranscriptionVideoPipelineStep,
  TranscriptionVideoUpload,
} from "./types"
import { videoStepProgress } from "./video-processing.ts"

export type TimelineSegmentState =
  "pending" | "active" | "completed" | "skipped" | "failed" | "cancelled"

export type TimelineSegment = {
  key: string
  /** English source message; the component translates it. */
  label: string
  state: TimelineSegmentState
  /** Measured progress within the step (0–1), or null when it cannot be measured. */
  progress: number | null
  /** Relative width on the track. */
  weight: number
  /** Shown beside the active label instead of its progress (already translated). */
  detail?: string
}

export type TimelineLane = {
  id: string
  /** English source message; `{value0}` is replaced with `index`. */
  label: string
  index?: number
  /** Share of the lane's work that is done (0–1). */
  value: number
  /** `source` lanes are already complete input; `work` lanes fill as the step runs. */
  tone: "source" | "work"
}

/**
 * What the processing timeline draws: one track of sequential steps and,
 * while a step does several things at once, lanes above it that merge into
 * that step's part of the track when it finishes.
 */
export type TimelineModel = {
  segments: TimelineSegment[]
  lanes: TimelineLane[] | null
  /** The segment the lanes belong to and merge into. */
  laneStepKey: string | null
  /** The lanes' work is done and they are being combined right now. */
  fusing: boolean
  /** Label of the active segment while it is fusing, instead of its own. */
  fusingLabel?: string
}

const VIDEO_STEP_LABELS: Record<string, string> = {
  upload: "Upload",
  transcription: "Transcribe",
  diarization: "Speakers",
  speaker_names: "Names",
  grammar: "Polish",
  finalization: "Save transcript",
}

/** Typical share of the run each step takes; durations are unknown in advance. */
const VIDEO_STEP_WEIGHTS: Record<string, number> = {
  upload: 1,
  transcription: 4,
  diarization: 2,
  speaker_names: 1.5,
  grammar: 2,
  finalization: 0.6,
}

const MAX_LANES = 6

const clamp01 = (value: number) => Math.max(0, Math.min(1, value))

function videoSegmentState(
  status: TranscriptionVideoPipelineStep["status"]
): TimelineSegmentState {
  return status === "retrying" ? "active" : status
}

/**
 * Parallel transcription reports only how many slices are done, not which.
 * Slices are handed to workers in order, so slice `i` is drawn on lane
 * `i % lanes` and the first `completedSlices` count as done: every lane fills
 * at the pace the workers actually report.
 */
export function parallelLanes(
  sliceCount: number,
  completedSlices: number,
  workerCount?: number
): TimelineLane[] {
  const lanes = Math.max(
    1,
    Math.min(sliceCount, MAX_LANES, Math.max(2, workerCount ?? 4))
  )
  const completed = Math.max(0, Math.min(completedSlices, sliceCount))
  return Array.from({ length: lanes }, (_, lane) => {
    const total = Math.floor((sliceCount - lane - 1) / lanes) + 1
    const done = Math.floor((completed - lane - 1) / lanes) + 1
    return {
      id: `slice-${lane}`,
      label: "Track {value0}",
      index: lane + 1,
      value: total > 0 ? clamp01(Math.max(0, done) / total) : 0,
      tone: "work" as const,
    }
  })
}

function textProgress(segments: TranscriptionSegment[]) {
  const text = segments.filter((segment) => segment.text.trim())
  if (!text.length) return null
  return (
    text.filter((segment) => segment.polishedText?.trim()).length / text.length
  )
}

/** How far into the recording text has arrived, from segment end times. */
export function audioCoverage(
  upload: TranscriptionVideoUpload,
  step: TranscriptionVideoPipelineStep,
  segments: TranscriptionSegment[]
): number | null {
  if (!upload.durationMs || upload.durationMs <= 0) return null
  const ends = [
    ...(step.parallel?.previewSegments ?? []),
    ...segments.filter((segment) => segment.text.trim()),
  ].map((segment) => segment.endOffsetMs ?? 0)
  return clamp01(Math.max(0, ...ends) / upload.durationMs)
}

function polishLanes(polished: number): TimelineLane[] {
  return [
    { id: "raw", label: "Raw transcript", value: 1, tone: "source" },
    { id: "polished", label: "Polished text", value: polished, tone: "work" },
  ]
}

export function videoTimeline(
  steps: TranscriptionVideoPipelineStep[],
  upload: TranscriptionVideoUpload,
  segments: TranscriptionSegment[]
): TimelineModel {
  const timelineSegments = steps.map((step): TimelineSegment => {
    const state = videoSegmentState(step.status)
    const measured =
      state === "active"
        ? videoStepProgress(upload, step, segments).percent
        : null
    return {
      key: step.key,
      label: VIDEO_STEP_LABELS[step.key] ?? step.key,
      state,
      progress: measured === null ? null : clamp01(measured / 100),
      weight: VIDEO_STEP_WEIGHTS[step.key] ?? 1,
    }
  })
  const model: TimelineModel = {
    segments: timelineSegments,
    lanes: null,
    laneStepKey: null,
    fusing: false,
  }
  const active = steps.find(
    (step) => videoSegmentState(step.status) === "active"
  )
  const parallel = active?.parallel
  if (
    active?.key === "transcription" &&
    parallel?.sliceCount &&
    parallel.sliceCount > 1 &&
    (parallel.phase === "transcribing" || parallel.phase === "fusing")
  ) {
    const fusing = parallel.phase === "fusing"
    model.lanes = parallelLanes(
      parallel.sliceCount,
      fusing ? parallel.sliceCount : (parallel.completedSlices ?? 0),
      parallel.workerCount
    )
    model.laneStepKey = "transcription"
    model.fusing = fusing
    model.fusingLabel = "Combining transcript blocks"
  } else if (
    active?.key === "transcription" &&
    parallel?.phase !== "preparing"
  ) {
    // A single stream: the audio is the source, the transcribed text catches up with it.
    const covered = audioCoverage(upload, active, segments)
    if (covered !== null) {
      model.lanes = [
        { id: "audio", label: "Audio", value: 1, tone: "source" },
        { id: "text", label: "Transcribed text", value: covered, tone: "work" },
      ]
      model.laneStepKey = "transcription"
      const segment = timelineSegments.find((s) => s.key === "transcription")
      if (segment && segment.progress === null) segment.progress = covered
    }
  } else if (active?.key === "grammar") {
    const polished = textProgress(segments)
    if (polished !== null) {
      model.lanes = polishLanes(polished)
      model.laneStepKey = "grammar"
    }
  }
  return model
}

export type LiveProcessingState = {
  status: "queued" | "processing" | "completed" | "failed"
  stage: "recording" | "diarization" | "grammar" | "completed"
  diarizationStatus:
    "queued" | "processing" | "completed" | "failed" | "skipped"
  polishStatus: "queued" | "processing" | "completed" | "failed" | "skipped"
}

function liveStepState(
  status: LiveProcessingState["polishStatus"],
  isStage: boolean
): TimelineSegmentState {
  if (status === "processing") return "active"
  if (status === "queued") return isStage ? "active" : "pending"
  return status
}

/** Live recordings: saving the capture, separating speakers, then the raw and polished text are combined. */
export function liveTimeline(
  processing: LiveProcessingState,
  segments: TranscriptionSegment[]
): TimelineModel {
  const done = processing.status === "completed"
  const polished = textProgress(segments)
  const recording: TimelineSegmentState = done
    ? "completed"
    : processing.stage === "recording"
      ? processing.status === "failed"
        ? "failed"
        : "active"
      : "completed"
  const diarization = done
    ? processing.diarizationStatus === "skipped"
      ? "skipped"
      : "completed"
    : liveStepState(
        processing.diarizationStatus,
        processing.stage === "diarization"
      )
  const grammar = done
    ? processing.polishStatus === "skipped"
      ? "skipped"
      : "completed"
    : liveStepState(processing.polishStatus, processing.stage === "grammar")
  const polishing = grammar === "active" && polished !== null
  return {
    segments: [
      {
        key: "recording",
        label: "Capture",
        state: recording,
        progress: null,
        weight: 1,
      },
      {
        key: "diarization",
        label: "Speakers",
        state: diarization,
        progress: null,
        weight: 2,
      },
      {
        key: "grammar",
        label: "Polish",
        state: grammar,
        progress: polishing ? polished : null,
        weight: 2,
      },
    ],
    lanes: polishing ? polishLanes(polished) : null,
    laneStepKey: polishing ? "grammar" : null,
    fusing: false,
  }
}

/** Where an agenda item's own speaker separation is, as the backend reports it. */
export type TopicSpeakerProgress = {
  status: "waiting" | "processing" | "failed" | "skipped" | "edited"
  /** The running or failed step; while waiting, "sitting" means it waits for the sitting. */
  stage?: string
}

const TOPIC_SPEAKER_STEPS = [
  { key: "wait", label: "Topic finished", weight: 0.6 },
  { key: "audio", label: "Cut audio", weight: 1 },
  { key: "separation", label: "Separate speakers", weight: 3 },
  { key: "names", label: "Name speakers", weight: 1 },
] as const

export type TopicSpeakerStep = {
  key: (typeof TOPIC_SPEAKER_STEPS)[number]["key"]
  /** English source message; the component translates it. */
  label: string
  state: TimelineSegmentState
}

/**
 * The steps of an item's own speaker separation: the item ends and its last lines
 * arrive, its audio is cut from the sitting's recording, the voices are told apart,
 * and they are placed on the lines and named from the chair's announcements.
 */
export function topicSpeakerSteps(
  progress: TopicSpeakerProgress
): TopicSpeakerStep[] {
  const keys = TOPIC_SPEAKER_STEPS.map((step) => step.key) as string[]
  const { status, stage = "" } = progress
  // The sitting separates the item: its own cut is not needed.
  const sitting = stage === "sitting"
  const current =
    status === "waiting"
      ? sitting
        ? -1
        : 0
      : sitting
        ? keys.indexOf("separation")
        : keys.indexOf(stage)
  return TOPIC_SPEAKER_STEPS.map((step, index): TopicSpeakerStep => {
    let state: TimelineSegmentState = "pending"
    if (status === "skipped" || status === "edited") {
      state = index === 0 ? "completed" : "skipped"
    } else if (status === "waiting" && sitting) {
      state = index === 0 ? "completed" : "pending"
    } else if (status === "failed") {
      const failedAt = current >= 0 ? current : keys.indexOf("separation")
      state =
        index < failedAt
          ? "completed"
          : index === failedAt
            ? "failed"
            : "pending"
    } else if (current >= 0) {
      state =
        index < current ? "completed" : index === current ? "active" : "pending"
    }
    if (sitting && step.key === "audio" && state === "completed")
      state = "skipped"
    return { key: step.key, label: step.label, state }
  })
}

/** How long an item's own run waits after the item ends for its last lines. */
export const TOPIC_SPEAKER_WAIT_MS = 30_000

export function topicSpeakerTimeline(
  progress: TopicSpeakerProgress,
  waitedMs?: number
): TimelineModel {
  return {
    segments: topicSpeakerSteps(progress).map((step, index) => ({
      key: step.key,
      label: step.label,
      state: step.state,
      progress:
        step.key === "wait" && step.state === "active" && waitedMs !== undefined
          ? clamp01(waitedMs / TOPIC_SPEAKER_WAIT_MS)
          : null,
      weight: TOPIC_SPEAKER_STEPS[index].weight,
    })),
    lanes: null,
    laneStepKey: null,
    fusing: false,
  }
}
