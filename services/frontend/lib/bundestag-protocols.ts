/** A published plenary protocol in the list of an electoral term. */
export type ProtocolSitting = {
  wahlperiode: number
  number: number
  /** YYYY-MM-DD, empty when the list gave no date. */
  date: string
  /** Set when the user imported this sitting before. */
  sessionId?: string
}

export type ProtocolList = {
  wahlperiode: number
  wahlperioden: number[]
  sittings: ProtocolSitting[]
}

export type ProtocolItem = {
  key: string
  kind: string
  label: string
  numbers: number[]
  title: string
  speeches: number
}

export type ProtocolPreview = {
  wahlperiode: number
  number: number
  title: string
  startAt: string
  endAt: string
  speakerCount: number
  items: ProtocolItem[]
  sourceUrl: string
  sessionId?: string
}

export type ProtocolImportResult = {
  sessionId: string
  created: boolean
  topics: { id: string; key: string }[]
}

const searchableDate = (date: string, locale: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return ""
  const [year, month, day] = date.split("-")
  const value = new Date(Number(year), Number(month) - 1, Number(day), 12)
  // German month names match too, since the sittings are German.
  const names = [locale, "de"].map((language) =>
    new Intl.DateTimeFormat(language, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(value)
  )
  return [date, `${day}.${month}.${year}`, ...names].join(" ")
}

/**
 * Narrows the sittings to a search: a sitting number ("113"), a date ("27.11.2026",
 * "2026-11") or words of the date ("März 2024", "Donnerstag"). Every word must match.
 */
export function filterProtocolSittings(
  sittings: ProtocolSitting[],
  query: string,
  locale: string
) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return sittings
  return sittings.filter((sitting) => {
    const haystack =
      `${sitting.number}. ${searchableDate(sitting.date, locale)}`.toLowerCase()
    return words.every((word) =>
      /^\d+\.?$/.test(word)
        ? haystack.startsWith(`${word.replace(".", "")}.`) ||
          haystack.includes(` ${word}`)
        : haystack.includes(word)
    )
  })
}

/** An agenda item of a past sitting found by the topic search. */
export type ProtocolSearchHit = {
  wahlperiode: number
  number: number
  date: string
  key: string
  kind: string
  label: string
  title: string
  speeches: number
  speakers: string[]
  sessionId?: string
}

export type ProtocolSearchResult = {
  items: ProtocolSearchHit[]
  indexedSittings: number
  listedSittings: number
}

/** A search for topics or speakers rather than a sitting number or a date. */
export function isTopicSearch(query: string) {
  const value = query.trim()
  return value.length >= 3 && /\p{L}{3,}/u.test(value)
}

/** The search path for a query, or for any of a subscription's keywords. */
export function protocolSearchPath(query: string, keywords: string[] = []) {
  const params = new URLSearchParams()
  if (query.trim()) params.set("q", query.trim())
  for (const keyword of keywords) params.append("keyword", keyword)
  return `/api/v1/transcription/bundestag/protocols/search?${params}`
}

/** "Nancy Faeser, Dr. Götz Frömming +3" */
export function speakerSummary(speakers: string[], shown = 2) {
  const names = speakers
    .slice(0, shown)
    .map((name) => name.replace(/\s*\([^)]*\)$/, ""))
  const rest = speakers.length - names.length
  return rest > 0 ? `${names.join(", ")} +${rest}` : names.join(", ")
}
