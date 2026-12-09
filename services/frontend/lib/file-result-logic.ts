export interface GeneratedFileResult {
  id?: string
  url: string
  filename: string
  title: string
  mimeType: string
  size?: number
  createdAt?: string
}

type RecordValue = Record<string, unknown>
const generatedPDFURLPattern =
  /^\/api\/v1\/pdfs\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const generatedFileURLPattern =
  /^\/api\/v1\/files\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isGeneratedPDFURL(value: string): boolean {
  return generatedPDFURLPattern.test(value)
}

export function isGeneratedFileURL(value: string): boolean {
  return (
    generatedPDFURLPattern.test(value) || generatedFileURLPattern.test(value)
  )
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function parseToolResult(value: unknown): unknown {
  if (typeof value !== "string") return value
  try {
    return JSON.parse(value) as unknown
  } catch {
    return value
  }
}

export function hasFileResultShape(value: unknown): boolean {
  const parsed = parseToolResult(value)
  return (
    isRecord(parsed) && Object.prototype.hasOwnProperty.call(parsed, "file")
  )
}

export function parseGeneratedFileResult(
  value: unknown
): GeneratedFileResult | null {
  const parsed = parseToolResult(value)
  if (!isRecord(parsed) || !isRecord(parsed.file)) return null

  const file = parsed.file
  const url = typeof file.url === "string" ? file.url.trim() : ""
  if (!isGeneratedFileURL(url)) return null

  const isPDF = isGeneratedPDFURL(url)

  const filename =
    typeof file.filename === "string" && file.filename.trim()
      ? file.filename.trim()
      : isPDF
        ? "document.pdf"
        : "document"
  const title =
    typeof file.title === "string" && file.title.trim()
      ? file.title.trim()
      : isPDF
        ? "Generated PDF"
        : "Generated file"
  const mimeType =
    typeof file.mimeType === "string" && file.mimeType.trim()
      ? file.mimeType.trim()
      : isPDF
        ? "application/pdf"
        : "application/octet-stream"
  const size =
    typeof file.size === "number" &&
    Number.isFinite(file.size) &&
    file.size >= 0
      ? file.size
      : undefined

  const result: GeneratedFileResult = {
    filename,
    mimeType,
    title,
    url,
  }
  if (typeof file.createdAt === "string") result.createdAt = file.createdAt
  if (typeof file.id === "string") result.id = file.id
  if (size !== undefined) result.size = size
  return result
}

export function formatFileSize(size: number | undefined): string | undefined {
  if (size === undefined || !Number.isFinite(size) || size < 0) return undefined
  if (size < 1024) return `${Math.round(size)} B`

  const units = ["B", "KB", "MB", "GB", "TB"]
  const unitIndex = Math.min(
    Math.floor(Math.log(size) / Math.log(1024)),
    units.length - 1
  )
  const value = size / 1024 ** unitIndex
  const formatted = value.toFixed(1).replace(/\.0$/, "")
  return `${formatted} ${units[unitIndex]}`
}

/** Stored image references that the backend swaps in for MCP base64 images. */
export function parseMCPResultImages(value: unknown): { url: string }[] {
  const parsed = parseToolResult(value)
  if (!isRecord(parsed) || !Array.isArray(parsed.content)) return []
  return parsed.content.flatMap((block: unknown) =>
    isRecord(block) &&
    block.type === "image" &&
    typeof block.url === "string" &&
    block.url.startsWith("/api/v1/images/")
      ? [{ url: block.url }]
      : []
  )
}

export interface CodeRunResult {
  language: string
  /** null when the run was stopped (for example by the time limit). */
  exitCode: number | null
  timedOut: boolean
  durationMs: number
  stdout: string
  stderr: string
  truncated: boolean
  files: GeneratedFileResult[]
}

/** Parses the result of the `run_code` tool: `{ codeRun: { … } }`. */
export function parseCodeRunResult(value: unknown): CodeRunResult | null {
  const parsed = parseToolResult(value)
  if (!isRecord(parsed) || !isRecord(parsed.codeRun)) return null
  const run = parsed.codeRun
  const files = Array.isArray(run.files)
    ? run.files.flatMap((file: unknown) => {
        const item = parseGeneratedFileResult({ file })
        return item ? [item] : []
      })
    : []
  return {
    language: typeof run.language === "string" ? run.language : "python",
    exitCode: typeof run.exitCode === "number" ? run.exitCode : null,
    timedOut: run.timedOut === true,
    durationMs:
      typeof run.durationMs === "number" && Number.isFinite(run.durationMs)
        ? Math.max(0, run.durationMs)
        : 0,
    stdout: typeof run.stdout === "string" ? run.stdout : "",
    stderr: typeof run.stderr === "string" ? run.stderr : "",
    truncated: run.truncated === true,
    files,
  }
}

/** Run succeeded when it exited with 0 and did not time out. */
export function codeRunSucceeded(run: CodeRunResult): boolean {
  return !run.timedOut && run.exitCode === 0
}

export function isImageFile(file: GeneratedFileResult): boolean {
  return /^image\/(?:png|jpeg|gif)$/i.test(file.mimeType)
}
