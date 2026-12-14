import {
  mergeRedactions,
  redactedWords,
  redactionBars,
  type PlacedPage,
  type RedactionRange,
} from "./redaction.ts"

/** One person or detail and the placeholder that stands for it. */
export type Pseudonym = { placeholder: string; text: string; kind: string }

/** The file that turns placeholders back into names. It never leaves the browser. */
export type PseudonymKey = {
  format: "justai-pseudonyms"
  version: 1
  document: string
  created: string
  entries: Pseudonym[]
}

export type PlacedPseudonym = RedactionRange & { placeholder: string }

const space = /\s+/g

/** Wording that differs only in spacing or line breaks is the same detail. */
export function pseudonymWording(text: string) {
  return text.replace(space, " ").trim()
}

/** "Kontakt" → "KONTAKT"; letters other than A–Z are spelled out or dropped. */
export function placeholderWord(label: string) {
  const word = label
    .toUpperCase()
    .replace(/Ä/g, "AE")
    .replace(/Ö/g, "OE")
    .replace(/Ü/g, "UE")
    .replace(/ß/g, "SS")
    .normalize("NFD")
    .replace(/[^A-Z]/g, "")
  return word || "ANGABE"
}

/**
 * Gives every passage to replace its placeholder. Overlapping passages become
 * one. The same wording always gets the same placeholder, and placeholders are
 * numbered per kind in the order they first appear.
 */
export function assignPseudonyms(
  text: string,
  marks: (RedactionRange & { kind: string })[],
  labels: Record<string, string>,
  fallback = "ANGABE"
) {
  const entries = new Map<string, Pseudonym>()
  const counters = new Map<string, number>()
  const ranges: PlacedPseudonym[] = []
  for (const range of mergeRedactions(marks)) {
    const wording = pseudonymWording(text.slice(range.start, range.end))
    if (!wording) continue
    let entry = entries.get(wording)
    if (!entry) {
      // The kind of the longest passage that starts the range.
      const kind =
        marks
          .filter((mark) => mark.start === range.start)
          .sort((a, b) => b.end - a.end)[0]?.kind ??
        marks.find((mark) => mark.start < range.end && mark.end > range.start)
          ?.kind ??
        "personal"
      const word = placeholderWord(labels[kind] ?? fallback)
      const number = (counters.get(word) ?? 0) + 1
      counters.set(word, number)
      entry = { placeholder: `[${word}_${number}]`, text: wording, kind }
      entries.set(wording, entry)
    }
    ranges.push({ ...range, placeholder: entry.placeholder })
  }
  return { ranges, entries: [...entries.values()] }
}

export type PseudonymBar = {
  x0: number
  y0: number
  x1: number
  y1: number
  /** Only on the first bar of a passage; a passage can wrap to more lines. */
  label?: string
}

/** The bars of every page, each passage carrying its placeholder once. */
export function pseudonymBars(pages: PlacedPage[], ranges: PlacedPseudonym[]) {
  const labelled = new Set<number>()
  return pages.map((page) =>
    ranges.flatMap((range, index) =>
      redactionBars(page, redactedWords(page, [range])).map(
        ({ x0, y0, x1, y1 }): PseudonymBar => {
          if (labelled.has(index)) return { x0, y0, x1, y1 }
          labelled.add(index)
          return { x0, y0, x1, y1, label: range.placeholder }
        }
      )
    )
  )
}

/** A wording with what replaces it in a Word document. */
export type TextReplacement = { text: string; replacement: string }

/** The passages to replace in a Word document, each wording once. */
export function textReplacements(
  text: string,
  ranges: RedactionRange[],
  replacement: (wording: string) => string
) {
  const seen = new Map<string, TextReplacement>()
  for (const range of mergeRedactions(ranges)) {
    const wording = pseudonymWording(text.slice(range.start, range.end))
    if (wording && !seen.has(wording))
      seen.set(wording, { text: wording, replacement: replacement(wording) })
  }
  return [...seen.values()]
}

export function pseudonymizeText(text: string, ranges: PlacedPseudonym[]) {
  let result = ""
  let cursor = 0
  for (const range of ranges) {
    result += text.slice(cursor, range.start) + range.placeholder
    cursor = range.end
  }
  return result + text.slice(cursor)
}

function placeholderKey(word: string, number: string) {
  return `${word.toUpperCase()}_${Number(number)}`
}

/**
 * Puts the original wording back where a text names a placeholder. Models
 * rewrite placeholders now and then, so "[Person 1]", "[PERSON-1]" and a bare
 * "PERSON_1" are recognized too. Unknown placeholders stay as they are.
 */
export function restorePseudonyms(text: string, entries: Pseudonym[]) {
  const byKey = new Map<string, string>()
  for (const entry of entries) {
    const match = /^\[([A-Z]+)_(\d+)\]$/.exec(entry.placeholder)
    if (match) byKey.set(placeholderKey(match[1], match[2]), entry.text)
  }
  let count = 0
  const restored = text.replace(
    /\[\s*([A-Za-z]+)[\s_-]*(\d+)\s*\]|(?<![\p{L}\p{N}_])([A-Z]{2,})_(\d+)(?![\p{L}\p{N}])/gu,
    (whole, word, number, bareWord, bareNumber) => {
      const original = byKey.get(
        placeholderKey(word ?? bareWord, number ?? bareNumber)
      )
      if (original === undefined) return whole
      count++
      return original
    }
  )
  return { text: restored, count }
}

export function pseudonymKey(
  document: string,
  entries: Pseudonym[],
  created = new Date()
): PseudonymKey {
  return {
    format: "justai-pseudonyms",
    version: 1,
    document,
    created: created.toISOString(),
    entries,
  }
}

/** Reads a key file. Throws when the file is not one. */
export function parsePseudonymKey(content: string): PseudonymKey {
  const value = JSON.parse(content) as Partial<PseudonymKey>
  if (
    value?.format !== "justai-pseudonyms" ||
    value.version !== 1 ||
    !Array.isArray(value.entries) ||
    !value.entries.every(
      (entry) =>
        typeof entry?.placeholder === "string" &&
        typeof entry.text === "string" &&
        typeof entry.kind === "string"
    )
  ) {
    throw new Error("This is not a pseudonymization key.")
  }
  return {
    format: "justai-pseudonyms",
    version: 1,
    document: typeof value.document === "string" ? value.document : "",
    created: typeof value.created === "string" ? value.created : "",
    entries: value.entries,
  }
}
