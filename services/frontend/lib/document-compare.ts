import { diffLines, diffWords, type ChangeObject } from "diff"

export type ComparePart = {
  kind: "same" | "removed" | "added"
  text: string
  /** The change this part belongs to, for removed and added parts. */
  change?: number
}

export type DocumentChange = {
  id: number
  removed: string
  added: string
  before: string
  after: string
}

/** Line endings and runs of spaces carry no meaning in a comparison. */
export function normalizeCompareText(text: string) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\t  ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function diffParts(original: string, revised: string) {
  const options = { timeout: 4000 }
  const words: ChangeObject<string>[] | undefined = diffWords(
    original,
    revised,
    options
  )
  if (words) return words
  // Very different documents: compare whole lines instead.
  const lines: ChangeObject<string>[] | undefined = diffLines(
    original,
    revised,
    options
  )
  return (
    lines ?? [
      { value: original, removed: true, added: false, count: 1 },
      { value: revised, added: true, removed: false, count: 1 },
    ]
  )
}

const contextLength = 120

/**
 * Compares two texts word by word. Removed and added parts next to each other,
 * or separated only by spaces, form one change.
 */
export function compareTexts(original: string, revised: string) {
  const parts: ComparePart[] = []
  for (const part of diffParts(original, revised)) {
    if (!part.value) continue
    const kind = part.added ? "added" : part.removed ? "removed" : "same"
    const last = parts.at(-1)
    if (last && last.kind === kind) last.text += part.value
    else parts.push({ kind, text: part.value })
  }

  const changes: DocumentChange[] = []
  let current: DocumentChange | null = null
  for (const [index, part] of parts.entries()) {
    if (part.kind === "same") {
      const joins =
        current &&
        !part.text.trim() &&
        parts[index + 1] &&
        parts[index + 1].kind !== "same"
      if (current && !joins) {
        current.after = part.text.slice(0, contextLength)
        current = null
      }
      continue
    }
    if (!part.text.trim()) {
      // A change of spacing only.
      part.kind = "same"
      continue
    }
    if (!current) {
      const previous = parts[index - 1]
      current = {
        id: changes.length + 1,
        removed: "",
        added: "",
        before:
          previous?.kind === "same" ? previous.text.slice(-contextLength) : "",
        after: "",
      }
      changes.push(current)
    }
    part.change = current.id
    if (part.kind === "removed") current.removed += part.text
    else current.added += part.text
  }
  for (const change of changes) {
    change.removed = change.removed.trim()
    change.added = change.added.trim()
  }
  return { parts, changes }
}

export function countWords(text: string) {
  return text.split(/\s+/).filter(Boolean).length
}

function shorten(text: string, limit: number) {
  if (text.length <= limit) return text
  const half = Math.floor((limit - 3) / 2)
  return `${text.slice(0, half)} … ${text.slice(-half)}`
}

/**
 * The changes a model gets for a summary, within the size the backend takes.
 * Long passages are shortened in the middle.
 */
export function summaryChanges(
  changes: DocumentChange[],
  budget = 70_000,
  limit = 400
) {
  const picked: Omit<DocumentChange, "id">[] = []
  let used = 0
  for (const change of changes) {
    const entry = {
      before: change.before.slice(-80),
      removed: shorten(change.removed, 1500),
      added: shorten(change.added, 1500),
      after: change.after.slice(0, 80),
    }
    const size =
      Array.from(entry.before).length +
      Array.from(entry.removed).length +
      Array.from(entry.added).length +
      Array.from(entry.after).length
    if (picked.length === limit || used + size > budget) break
    picked.push(entry)
    used += size
  }
  return { changes: picked, shortened: picked.length < changes.length }
}
