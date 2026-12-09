import { headingAnchor } from "./help-articles.ts"

/** One article as the search sees it, already in the reader's language. */
export type HelpSearchDocument = {
  id: string
  title: string
  summary: string
  /** The article's Markdown, once loaded. Without it only title and summary count. */
  markdown?: string
}

export type HelpSearchSection = {
  /** The heading's anchor; undefined for the text above the first subheading. */
  anchor?: string
  heading: string
  snippet: string
}

export type HelpSearchHit = {
  id: string
  title: string
  summary: string
  sections: HelpSearchSection[]
  score: number
}

const maxSections = 3
const snippetLength = 160

/** Lowercase and without accents, so "Repositorys" finds "repositorys" and "Übersicht" "ubersicht". */
export function normalizeHelpText(text: string) {
  return text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
}

/** Markdown reduced to the text a reader sees. */
function plainText(line: string) {
  return line
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`>]/g, "")
    .replace(/^\s*(?:[-+]|\d+\.)\s+/, "")
    .replace(/\s+/g, " ")
    .trim()
}

type Section = { anchor?: string; heading: string; lines: string[] }

function splitSections(markdown: string, title: string): Section[] {
  const sections: Section[] = [{ heading: title, lines: [] }]
  for (const line of markdown.split("\n")) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      if (heading[1].length === 1) continue
      const { id, text } = headingAnchor(heading[2])
      sections.push({ anchor: id, heading: text, lines: [] })
      continue
    }
    const text = plainText(line)
    if (text) sections[sections.length - 1].lines.push(text)
  }
  return sections
}

/** A piece of `text` around the first term it contains. */
function snippet(text: string, terms: string[]) {
  const normalized = normalizeHelpText(text)
  let at = -1
  for (const term of terms) {
    const index = normalized.indexOf(term)
    if (index >= 0 && (at < 0 || index < at)) at = index
  }
  if (text.length <= snippetLength) return text
  const start = Math.max(0, at - 40)
  const end = Math.min(text.length, start + snippetLength)
  return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`
}

/**
 * The articles that contain every word of `query`, best first. Matches in the
 * title count most, then the summary, headings and text. Each hit lists up to
 * three sections where a word occurs, with a snippet.
 */
export function searchHelp(
  documents: HelpSearchDocument[],
  query: string
): HelpSearchHit[] {
  const terms = normalizeHelpText(query).split(/\s+/).filter(Boolean)
  if (terms.length === 0) return []

  const hits: HelpSearchHit[] = []
  for (const document of documents) {
    const title = normalizeHelpText(document.title)
    const summary = normalizeHelpText(document.summary)
    const sections = document.markdown
      ? splitSections(document.markdown, document.title)
      : []
    const normalizedSections = sections.map((section) => ({
      heading: normalizeHelpText(section.heading),
      lines: section.lines.map(normalizeHelpText),
    }))

    let score = 0
    let all = true
    for (const term of terms) {
      let termScore = 0
      if (title.includes(term)) termScore += 10
      if (summary.includes(term)) termScore += 4
      for (const section of normalizedSections) {
        if (section.heading.includes(term)) termScore += 3
        termScore += section.lines.filter((line) => line.includes(term)).length
      }
      if (termScore === 0) {
        all = false
        break
      }
      score += termScore
    }
    if (!all) continue

    const matched: HelpSearchSection[] = []
    sections.forEach((section, index) => {
      if (matched.length >= maxSections) return
      const normalized = normalizedSections[index]
      const lineIndex = normalized.lines.findIndex((line) =>
        terms.some((term) => line.includes(term))
      )
      const inHeading =
        section.anchor !== undefined &&
        terms.some((term) => normalized.heading.includes(term))
      if (lineIndex < 0 && !inHeading) return
      matched.push({
        anchor: section.anchor,
        heading: section.heading,
        snippet: snippet(section.lines[Math.max(0, lineIndex)] ?? "", terms),
      })
    })

    hits.push({
      id: document.id,
      title: document.title,
      summary: document.summary,
      sections: matched,
      score,
    })
  }
  return hits.sort((a, b) => b.score - a.score)
}
