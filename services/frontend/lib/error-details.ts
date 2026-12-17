/**
 * What a notification knows about the error behind it. Requests that fail
 * remember their status, code and request id here, so a toast that only shows
 * the message can still open the whole story.
 */
export type ErrorDetails = {
  /** What the toast was: an error, a warning, or a long notice. */
  tone?: "destructive" | "warning" | "neutral"
  title: string
  message?: string
  status?: number
  code?: string
  requestId?: string
  path?: string
  details?: unknown
  at: number
}

type RequestError = Omit<ErrorDetails, "title" | "message" | "tone"> & {
  message: string
}

const recent: RequestError[] = []

export function rememberRequestError(error: RequestError) {
  recent.push(error)
  while (recent.length > 20) recent.shift()
}

/**
 * The failed request a notification is about: the latest one with its text,
 * or, for an error toast worded by the page itself, the one just before it.
 */
export function requestErrorFor(
  texts: string[],
  now: number,
  isError: boolean
): RequestError | undefined {
  for (let index = recent.length - 1; index >= 0; index--) {
    const entry = recent[index]
    if (now - entry.at > 10000) break
    if (texts.some((text) => text && text.includes(entry.message))) return entry
  }
  const last = recent.at(-1)
  return isError && last && now - last.at <= 2000 ? last : undefined
}

/** Long messages are shortened in the toast; the details show all of it. */
export const TOAST_TEXT_LIMIT = 160

export function shortened(text: string, limit = TOAST_TEXT_LIMIT) {
  if (text.length <= limit) return text
  const cut = text.slice(0, limit)
  const space = cut.lastIndexOf(" ")
  return `${(space > limit * 0.6 ? cut.slice(0, space) : cut).trimEnd()} …`
}

/** The details as plain text, for pasting into a ticket or a chat. */
export function errorReport(
  error: ErrorDetails,
  label: (text: string) => string = (text) => text
) {
  const lines = [error.title]
  if (error.message && error.message !== error.title) lines.push(error.message)
  lines.push("")
  const fields: Array<[string, unknown]> = [
    ["Status", error.status || undefined],
    ["Code", error.code],
    ["Request ID", error.requestId],
    ["Request", error.path],
    ["Time", new Date(error.at).toISOString()],
  ]
  for (const [name, value] of fields) {
    if (value !== undefined && value !== "")
      lines.push(`${label(name)}: ${value}`)
  }
  if (error.details !== undefined && error.details !== null) {
    lines.push("", JSON.stringify(error.details, null, 2))
  }
  return lines.join("\n").trim()
}

type Listener = () => void
let open: ErrorDetails | null = null
const listeners = new Set<Listener>()

/** Opens the details dialog; it stays until it is closed. */
export function showErrorDetails(error: ErrorDetails | null) {
  open = error
  for (const listener of listeners) listener()
}

export function subscribeErrorDetails(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function openErrorDetails() {
  return open
}
