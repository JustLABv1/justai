export const VIDEO_LIBRARY_PAGE_SIZE = 12

export type VideoTranscriptionLibraryItem = {
  id: string
  thumbnailUrl?: string
  title: string
  fileName: string
  status:
    | "waiting"
    | "live"
    | "paused"
    | "uploading"
    | "uploaded"
    | "queued"
    | "processing"
    | "completed"
    | "failed"
    | "cancelled"
  stage?: string
  language: string
  durationMs: number
  hasSummary: boolean
  doneAt?: string | null
  createdAt: string
  updatedAt: string
  /** The Bundestag sitting a live session or imported protocol belongs to. */
  sittingNo?: number | null
  /** Live sessions: when the capture first started (unset until it does). */
  startedAt?: string | null
  /** Live sessions: the first source, a scheduled start and the agenda progress. */
  sourceKind?: string
  sourceName?: string
  scheduledStartAt?: string | null
  topicsTotal?: number
  topicsDone?: number
  streamStatus?: string
  streamEndReason?: string
  outageCount?: number
  /** Live sessions: what it was about, and how many voices were told apart. */
  excerpt?: string
  speakerCount?: number
  /**
   * A topic's own transcript names its sitting and agenda item. Without a search a
   * sitting carries its topics' transcripts as children.
   */
  parentId?: string
  parentTitle?: string
  /** The owner, when someone else shared this transcription with the viewer. */
  sharedBy?: string
  topicLabel?: string
  children?: VideoTranscriptionLibraryItem[]
}

export type VideoTranscriptionLibraryPage = {
  /** Live sessions also count meetings and livestreams for the source filter. */
  counts: Record<VideoLibraryFilter, number> &
    Partial<Record<LiveLibrarySource | "bundestag", number>>
  items: VideoTranscriptionLibraryItem[]
  total: number
  page: number
  pageSize: number
}

export function videoLibraryPage(value: string | null) {
  if (!value || !/^\d+$/.test(value)) return 1
  const page = Number(value)
  return Number.isSafeInteger(page) && page >= 1 ? page : 1
}

export const VIDEO_LIBRARY_FILTERS = [
  "all",
  "pending",
  "completed",
  "failed",
  "cancelled",
  "open",
  "done",
] as const
export type VideoLibraryFilter = (typeof VIDEO_LIBRARY_FILTERS)[number]
export function videoLibraryFilter(value: string | null): VideoLibraryFilter {
  return VIDEO_LIBRARY_FILTERS.includes(value as VideoLibraryFilter)
    ? (value as VideoLibraryFilter)
    : "all"
}
export const LIVE_LIBRARY_SOURCES = ["all", "meetings", "streams"] as const
export type LiveLibrarySource = (typeof LIVE_LIBRARY_SOURCES)[number]
export function liveLibrarySource(value: string | null): LiveLibrarySource {
  return LIVE_LIBRARY_SOURCES.includes(value as LiveLibrarySource)
    ? (value as LiveLibrarySource)
    : "all"
}

/** The libraries: video recordings, live sessions, and the Bundestag's sittings. */
export type LibraryKind = "video" | "live" | "bundestag"

const libraryBasePaths: Record<LibraryKind, string> = {
  video: "/video-transcription",
  live: "/live-transcription",
  bundestag: "/bundestag",
}

export function videoLibraryPath(
  page: number,
  query = "",
  status: VideoLibraryFilter = "all",
  kind: LibraryKind = "video",
  source: LiveLibrarySource = "all"
) {
  const params = new URLSearchParams()
  if (kind === "live" && source !== "all") params.set("source", source)
  if (status !== "all") params.set("status", status)
  if (page > 1) params.set("page", String(page))
  if (query.trim()) params.set("query", query.trim())
  return `${libraryBasePaths[kind]}${params.size ? `?${params}` : ""}`
}

export function videoLibraryStatus(
  status: VideoTranscriptionLibraryItem["status"]
) {
  switch (status) {
    case "waiting":
      return "Waiting to start…"
    case "live":
      return "Live"
    case "paused":
      return "Paused"
    case "completed":
      return "Ready"
    case "failed":
      return "Failed"
    case "cancelled":
      return "Cancelled"
    case "uploading":
      return "Uploading…"
    default:
      return "Transcribing…"
  }
}

export function videoLibraryPending(
  status: VideoTranscriptionLibraryItem["status"]
) {
  return [
    "waiting",
    "live",
    "paused",
    "uploading",
    "uploaded",
    "queued",
    "processing",
  ].includes(status)
}

export function videoLibraryDuration(durationMs: number) {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return ""
  const seconds = Math.floor(durationMs / 1000)
  const minutes = Math.floor(seconds / 60)
  return minutes >= 60
    ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
    : `${minutes}:${String(seconds % 60).padStart(2, "0")}`
}

export function videoLibraryStep(item: VideoTranscriptionLibraryItem) {
  if (["waiting", "live", "paused"].includes(item.status))
    return videoLibraryStatus(item.status)
  if (!videoLibraryPending(item.status)) return videoLibraryStatus(item.status)
  if (item.status === "uploading") return "Uploading…"
  switch (item.stage) {
    case "recording":
      return "Preparing your final transcript"
    case "uploaded":
    case "queued":
      return "Waiting to start…"
    case "retrying":
      return "Trying again…"
    case "starting":
    case "extracting":
      return "Preparing recording…"
    case "diarization":
    case "diarizing":
    case "skipping_diarization":
      return "Identifying speakers…"
    case "naming_speakers":
      return "Finding speaker names…"
    case "grammar":
    case "polishing":
      return "Improving transcript…"
    case "finalizing":
      return "Finishing up…"
    default:
      return item.status === "queued" || item.status === "uploaded"
        ? "Waiting to start…"
        : "Transcribing…"
  }
}

/**
 * The date a list shows for a session: when its capture started. A sitting scheduled
 * days ahead is created long before it runs; until it starts, its creation date stands.
 */
export function libraryItemDate(item: VideoTranscriptionLibraryItem) {
  return item.startedAt ?? item.createdAt
}

export type LiveLibraryGroupKey =
  "now" | "scheduled" | "today" | "yesterday" | "week" | `month:${string}`

export type LiveLibraryGroup = {
  key: LiveLibraryGroupKey
  items: VideoTranscriptionLibraryItem[]
}

/**
 * Orders live sessions the way people look for them: what is running now, what is
 * coming up, then by day (today, yesterday, the last seven days) and by month. The
 * order within a group is kept.
 */
export function liveLibraryGroups(
  items: VideoTranscriptionLibraryItem[],
  now = new Date()
): LiveLibraryGroup[] {
  const startOfDay = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
  const today = startOfDay(now)
  const day = 24 * 60 * 60 * 1000
  const keyOf = (item: VideoTranscriptionLibraryItem): LiveLibraryGroupKey => {
    if (item.status === "live" || item.status === "paused") return "now"
    if (item.status === "waiting") return "scheduled"
    const date = new Date(libraryItemDate(item))
    const started = startOfDay(date)
    if (started >= today) return "today"
    if (started >= today - day) return "yesterday"
    if (started >= today - 6 * day) return "week"
    return `month:${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
  }
  const groups: LiveLibraryGroup[] = []
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.find((candidate) => candidate.key === key)
    if (group) group.items.push(item)
    else groups.push({ key, items: [item] })
  }
  const rank = (key: LiveLibraryGroupKey) =>
    ["now", "scheduled", "today", "yesterday", "week"].indexOf(key)
  return groups.sort((a, b) => {
    const ra = rank(a.key)
    const rb = rank(b.key)
    if (ra >= 0 || rb >= 0) return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb)
    return a.key < b.key ? 1 : a.key > b.key ? -1 : 0
  })
}

/**
 * A topic transcript's title below its sitting: without the sitting's name, the item
 * label (shown on its own) and the agenda's "hier:" lead.
 */
export function nestedTopicTitle(item: VideoTranscriptionLibraryItem) {
  let title = item.title.trim()
  const parent = item.parentTitle?.trim()
  if (parent && title.endsWith(` · ${parent}`))
    title = title.slice(0, -(parent.length + 3)).trim()
  const label = item.topicLabel?.trim()
  if (label && title.endsWith(`(${label})`))
    title = title.slice(0, -(label.length + 2)).trim()
  title = title.replace(/^hier:\s*/i, "")
  return title || item.title
}

export type LibrarySitting = {
  key: string
  number: number | null
  /** The version a click opens: the protocol once it is there, else the capture. */
  primary: VideoTranscriptionLibraryItem
  versions: VideoTranscriptionLibraryItem[]
  /** Stands for the sitting when grouping by time. */
  representative: VideoTranscriptionLibraryItem
}

const running = ["live", "paused"]

export function isProtocolSession(item: VideoTranscriptionLibraryItem) {
  return item.sourceKind === "protocol"
}

/**
 * One entry per sitting: its live capture and its imported plenary protocol are
 * versions of the same sitting, not two sittings. Sessions without a known sitting
 * stay entries of their own.
 */
export function sittingsOf(
  items: VideoTranscriptionLibraryItem[]
): LibrarySitting[] {
  const byNumber = new Map<number, VideoTranscriptionLibraryItem[]>()
  const out: LibrarySitting[] = []
  for (const item of items) {
    if (!item.sittingNo) {
      out.push({
        key: item.id,
        number: null,
        primary: item,
        versions: [item],
        representative: item,
      })
      continue
    }
    const versions = byNumber.get(item.sittingNo)
    if (versions) versions.push(item)
    else {
      const list = [item]
      byNumber.set(item.sittingNo, list)
      // Placeholder in list order; filled once all versions are known.
      out.push({
        key: `sitting-${item.sittingNo}`,
        number: item.sittingNo,
        primary: item,
        versions: list,
        representative: item,
      })
    }
  }
  for (const sitting of out) {
    if (sitting.number === null) continue
    const versions = sitting.versions
    const live = versions.find((item) => running.includes(item.status))
    const protocol = versions.find(
      (item) => isProtocolSession(item) && item.status === "completed"
    )
    const primary = live ?? protocol ?? versions[0]
    const started = versions
      .filter((item) => item.status !== "waiting")
      .map((item) => Date.parse(libraryItemDate(item)))
    const date = started.length
      ? new Date(Math.min(...started)).toISOString()
      : (primary.scheduledStartAt ?? libraryItemDate(primary))
    sitting.primary = primary
    sitting.representative = {
      ...primary,
      id: sitting.key,
      status: live
        ? live.status
        : versions.every((item) => item.status === "waiting")
          ? "waiting"
          : primary.status,
      startedAt: date,
    }
  }
  return out
}
