/** A saved prompt from the prompt library. */
export type SavedPrompt = {
  id: string
  title: string
  description: string
  content: string
  visibility: "private" | "workspace"
  ownerId: string
  ownerName: string
  isOwner: boolean
  canEdit: boolean
  createdAt: string
  updatedAt: string
}

export type SavedPromptInput = {
  title: string
  description: string
  content: string
  visibility: "private" | "workspace"
}

export const PROMPT_TITLE_MAX = 120
export const PROMPT_DESCRIPTION_MAX = 300
export const PROMPT_CONTENT_MAX = 20000

/** `{{ name }}`: a blank to fill in when the prompt is used. */
const VARIABLE = /\{\{\s*([^{}\n]{1,60}?)\s*\}\}/g

/** The blanks in a prompt, each once, in the order they first appear. */
export function promptVariables(content: string): string[] {
  const names: string[] = []
  for (const match of content.matchAll(VARIABLE)) {
    const name = match[1]!.trim()
    if (name && !names.includes(name)) names.push(name)
  }
  return names
}

/** Where a blank of an inserted prompt still stands in the message. */
export type BlankRange = { name: string; start: number; end: number }

/** The blanks with one of these names that are still unfilled in the text. */
export function blankRanges(
  text: string,
  names: ReadonlySet<string>
): BlankRange[] {
  const ranges: BlankRange[] = []
  if (!names.size) return ranges
  for (const match of text.matchAll(VARIABLE)) {
    const name = match[1]!.trim()
    if (names.has(name))
      ranges.push({
        name,
        start: match.index,
        end: match.index + match[0].length,
      })
  }
  return ranges
}

/**
 * The blank a click or a selection lies in, if any: the whole blank is then
 * selected, so typing replaces it instead of writing between its braces.
 */
export function blankAt(
  ranges: BlankRange[],
  selectionStart: number,
  selectionEnd: number
): BlankRange | null {
  return (
    ranges.find(
      (range) => selectionStart >= range.start && selectionEnd <= range.end
    ) ?? null
  )
}

/**
 * The blank Tab moves to from the current selection: the next one after it
 * (or the previous one before it), going round at the end.
 */
export function adjacentBlank(
  ranges: BlankRange[],
  selectionStart: number,
  selectionEnd: number,
  backwards = false
): BlankRange | null {
  if (!ranges.length) return null
  if (backwards) {
    const before = ranges.filter((range) => range.end <= selectionStart)
    return before.length
      ? before[before.length - 1]!
      : ranges[ranges.length - 1]!
  }
  return (
    ranges.find(
      (range) =>
        range.start >= selectionEnd &&
        !(range.start === selectionStart && range.end === selectionEnd)
    ) ?? ranges[0]!
  )
}

/**
 * The prompt with its blanks filled in. A blank without a value stays as it
 * was, so it can still be filled in by hand in the message.
 */
export function fillPromptVariables(
  content: string,
  values: Record<string, string>
): string {
  return content.replace(VARIABLE, (placeholder, rawName: string) => {
    const name = rawName.trim()
    const value = Object.hasOwn(values, name) ? values[name]!.trim() : ""
    return value ? value : placeholder
  })
}

/**
 * Where text from the library goes in a message. A bare "/word" is the
 * command being typed and is replaced; other text is kept, with the prompt
 * after it.
 */
export function insertPromptText(current: string, prompt: string): string {
  const kept = /^\/\S*$/.test(current) ? "" : current.trimEnd()
  return kept ? `${kept}\n\n${prompt}` : prompt
}

/** Prompts that match a search, by name, description or text. */
export function filterPrompts(
  prompts: SavedPrompt[],
  query: string
): SavedPrompt[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return prompts
  return prompts.filter((prompt) =>
    `${prompt.title}\n${prompt.description}\n${prompt.content}`
      .toLowerCase()
      .includes(needle)
  )
}

/** Text handed from the library page to the next chat that opens. */
export const PROMPT_HANDOFF_KEY = "justai.prompt-library.handoff"

export function handOffPrompt(text: string) {
  try {
    sessionStorage.setItem(PROMPT_HANDOFF_KEY, text)
  } catch {
    // Without storage the chat simply opens empty.
  }
}

export function takeHandedOffPrompt(): string | null {
  try {
    const text = sessionStorage.getItem(PROMPT_HANDOFF_KEY)
    if (text !== null) sessionStorage.removeItem(PROMPT_HANDOFF_KEY)
    return text
  } catch {
    return null
  }
}
