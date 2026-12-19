export type NotificationItem = {
  id: string
  kind: string
  title: string
  body: string
  link: string
  createdAt: string
  readAt?: string
}

export const problemKinds = new Set([
  "capture_aborted",
  "stream_unreachable",
  "watch_missed",
  "topic_missed",
  "topic_unrecognised",
  "topic_uncalled",
  "plan_missing",
  "stream_outage",
  "transcription_failed",
  "processing_failed",
  "agent_failed",
])
const successes = new Set([
  "topic_done",
  "transcript_done",
  "agent_completed",
  "stream_recovered",
])

// The first successful poll establishes a baseline. The server returns the
// newest 50 entries; deleting one must not surface an older entry as new.
export function createNoticeFeed() {
  let previous: Set<string> | undefined
  let latest = -Infinity
  return (items: NotificationItem[]) => {
    const fresh = items.filter(
      (item) =>
        previous &&
        !previous.has(item.id) &&
        !item.readAt &&
        Date.parse(item.createdAt) >= latest &&
        (successes.has(item.kind) ||
          problemKinds.has(item.kind) ||
          item.kind === "agent_approval")
    )
    previous = new Set(items.map((item) => item.id))
    for (const item of items) {
      const at = Date.parse(item.createdAt)
      if (Number.isFinite(at)) latest = Math.max(latest, at)
    }
    return fresh.reverse()
  }
}

export function noticePath(link: string) {
  return /^\/(?![\\/])/.test(link) && !/[\r\n\t]/.test(link) ? link : null
}
