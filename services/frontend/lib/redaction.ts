export type RedactionRange = {
  start: number
  end: number
}

export type Finding = { text: string; kind: string }

export function splitRedactionText(text: string) {
  const characters = Array.from(text)
  const chunks: { offset: number; text: string }[] = []
  let offset = 0
  for (let start = 0; start < characters.length;) {
    const end = Math.min(start + 1200, characters.length)
    chunks.push({ offset, text: characters.slice(start, end).join("") })
    if (end === characters.length) break
    const next = end - 180
    offset += characters.slice(start, next).join("").length
    start = next
  }
  return chunks
}

export function locateFinding(text: string, value: string, offset = 0) {
  const positions: RedactionRange[] = []
  if (!value) return positions
  for (let start = text.indexOf(value); start >= 0;) {
    positions.push({
      start: offset + start,
      end: offset + start + value.length,
    })
    start = text.indexOf(value, start + 1)
  }
  return positions
}

export function mergeRedactions(ranges: RedactionRange[]) {
  const merged: RedactionRange[] = []
  const sorted = [...ranges].sort((a, b) => a.start - b.start)
  for (const range of sorted) {
    const last = merged.at(-1)
    if (last && last.end >= range.start) {
      last.end = Math.max(last.end, range.end)
    } else {
      merged.push({ ...range })
    }
  }
  return merged
}

export function redactText(text: string, ranges: RedactionRange[]) {
  let result = ""
  let cursor = 0
  for (const range of mergeRedactions(ranges)) {
    result += text.slice(cursor, range.start) + "████"
    cursor = range.end
  }
  return result + text.slice(cursor)
}

/**
 * Findings with the same wording become one entry, so that a name mentioned
 * ten times is decided once. An entry keeps the kind it was first found as.
 */
export function groupFindings<T extends RedactionRange & { kind: string }>(
  text: string,
  marks: T[]
) {
  const groups = new Map<string, { text: string; kind: string; marks: T[] }>()
  for (const mark of marks) {
    const wording = text.slice(mark.start, mark.end)
    const group = groups.get(wording)
    if (group) group.marks.push(mark)
    else groups.set(wording, { text: wording, kind: mark.kind, marks: [mark] })
  }
  return [...groups.values()]
}

/** A word of a PDF page, in points from the top left corner. */
export type PdfWord = {
  text: string
  x0: number
  y0: number
  x1: number
  y1: number
  line: number
  block: number
}

export type PdfPage = {
  width: number
  height: number
  image: string
  words: PdfWord[]
  /** The words come from text recognition. */
  ocr?: boolean
}

/** The words of a page, with their place in the text of the whole document. */
export type PlacedPage = Omit<PdfPage, "words"> & {
  words: (PdfWord & RedactionRange)[]
}

/**
 * Joins the words of a PDF into one text. Lines of a paragraph run on, so a
 * name that wraps to the next line is still found as one name.
 */
export function placePdfWords(pages: PdfPage[]) {
  let text = ""
  const placed = pages.map((page): PlacedPage => {
    let block: number | undefined
    const words = page.words.map((word) => {
      if (block !== undefined) text += block === word.block ? " " : "\n"
      else if (text) text += "\n\n"
      block = word.block
      const start = text.length
      text += word.text
      return { ...word, start, end: text.length }
    })
    return { ...page, words }
  })
  return { text, pages: placed }
}

/** The words of a page that a redaction touches. A word is never split. */
export function redactedWords(page: PlacedPage, ranges: RedactionRange[]) {
  return page.words.flatMap((word, index) =>
    ranges.some((range) => range.start < word.end && range.end > word.start)
      ? [index]
      : []
  )
}

/**
 * The bars that cover the given words. Neighbours on a line share one bar,
 * exactly as the backend draws them in the exported PDF.
 */
export function redactionBars(page: PlacedPage, indexes: number[]) {
  const bars: {
    index: number
    line: number
    x0: number
    y0: number
    x1: number
    y1: number
  }[] = []
  let previous = -2
  for (const index of indexes) {
    const word = page.words[index]
    const bar = {
      index,
      line: word.line,
      x0: word.x0 - 1,
      y0: word.y0,
      x1: word.x1 + 1,
      y1: word.y1,
    }
    const last = bars.at(-1)
    if (last && previous === index - 1 && last.line === word.line) {
      last.x0 = Math.min(last.x0, bar.x0)
      last.y0 = Math.min(last.y0, bar.y0)
      last.x1 = Math.max(last.x1, bar.x1)
      last.y1 = Math.max(last.y1, bar.y1)
    } else {
      bars.push(bar)
    }
    previous = index
  }
  return bars
}
