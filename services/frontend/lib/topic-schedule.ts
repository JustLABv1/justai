import type { TranscriptionTopic } from "./types"

const MINUTE = 60_000

/** How a sitting is doing against its published plan, from the items called so far. */
export type TopicSchedule = {
  /** Planned span of the agenda (first start to last end), when the plan has times. */
  span: { start: number; end: number } | null
  /** The item running in the plenary now, as far as JustAI knows. */
  current: TranscriptionTopic | null
  /** When the current item was called up (wall clock). */
  currentSince: number | null
  /**
   * How late the sitting runs (positive) or early (negative), from the latest item
   * whose call time is known; null when none is.
   */
  delayMs: number | null
  /** Where the plan says the sitting should be now, as a share of the span (0–1). */
  planShare: number | null
  /** Where the plenary actually is, as a share of the span (0–1). */
  plenaryShare: number | null
  /** The next selected item still to come, with its start expected from the delay. */
  next: { topic: TranscriptionTopic; expectedAt: number } | null
}

const time = (value?: string) => (value ? Date.parse(value) : NaN)
const clamp01 = (value: number) => Math.max(0, Math.min(1, value))

/** Planned length in minutes, for the item's width on the track. */
export function plannedMinutes(topic: TranscriptionTopic) {
  const length =
    (time(topic.plannedEndAt) - time(topic.plannedStartAt)) / MINUTE
  return Number.isFinite(length) && length > 0 ? length : 10
}

/** How late the sitting runs, from the latest item whose call time is known. */
export function sittingDelayMs(topics: TranscriptionTopic[]): number | null {
  const called = topics
    .filter(
      (t) =>
        Number.isFinite(time(t.calledAt)) &&
        Number.isFinite(time(t.plannedStartAt))
    )
    .sort((a, b) => time(b.calledAt) - time(a.calledAt))[0]
  return called ? time(called.calledAt) - time(called.plannedStartAt) : null
}

/** A delay worth mentioning: five minutes or more either way. */
export const notableDelay = (delayMs: number | null) =>
  delayMs !== null && Math.abs(delayMs) >= 5 * MINUTE

export function topicSchedule(
  topics: TranscriptionTopic[],
  now: number
): TopicSchedule {
  const starts = topics
    .map((t) => time(t.plannedStartAt))
    .filter(Number.isFinite)
  const ends = topics.map((t) => time(t.plannedEndAt)).filter(Number.isFinite)
  const span =
    starts.length && ends.length
      ? { start: Math.min(...starts), end: Math.max(...ends) }
      : null
  const current = topics.find((t) => t.status === "active") ?? null
  const currentSince = current ? time(current.calledAt) : NaN

  const delayMs = sittingDelayMs(topics)

  let planShare: number | null = null
  let plenaryShare: number | null = null
  if (span && span.end > span.start) {
    const length = span.end - span.start
    planShare = clamp01((now - span.start) / length)
    if (current && Number.isFinite(time(current.plannedStartAt))) {
      // Inside the running item, as far as its planned length goes.
      const start = time(current.plannedStartAt)
      const end = Number.isFinite(time(current.plannedEndAt))
        ? time(current.plannedEndAt)
        : start + plannedMinutes(current) * MINUTE
      const elapsed = Number.isFinite(currentSince)
        ? Math.max(0, now - currentSince)
        : 0
      plenaryShare = clamp01(
        (Math.min(end, start + elapsed) - span.start) / length
      )
    } else if (delayMs !== null) {
      plenaryShare = clamp01((now - delayMs - span.start) / length)
    }
  }

  const reached = Math.max(
    -1,
    ...topics
      .filter((t) => t.status !== "planned" && t.detectedBy !== "missed")
      .map((t) => t.order)
  )
  const nextTopic = topics
    .filter((t) => t.starred && t.status === "planned" && t.order > reached)
    .sort((a, b) => a.order - b.order)[0]
  const next =
    nextTopic && Number.isFinite(time(nextTopic.plannedStartAt))
      ? {
          topic: nextTopic,
          expectedAt:
            time(nextTopic.plannedStartAt) + Math.max(0, delayMs ?? 0),
        }
      : null

  return {
    span,
    current,
    currentSince: Number.isFinite(currentSince) ? currentSince : null,
    delayMs,
    planShare,
    plenaryShare,
    next,
  }
}
