// Types copied from services/frontend/lib/processing-timeline.ts.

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
