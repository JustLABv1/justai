export type Version = { text: string; time: number }
export function editCanvas(
  history: Version[],
  text: string,
  groupTyping = false,
  time = Date.now()
) {
  const current = history.at(-1)!
  if (current.text === text) return history
  const version = { text, time }
  if (groupTyping && history.length > 1 && version.time - current.time < 1500)
    return [...history.slice(0, -1), version]
  return [history[0], ...history.slice(1).slice(-48), version]
}
export function replaceSelection(
  text: string,
  start: number,
  end: number,
  replacement: string
) {
  return text.slice(0, start) + replacement + text.slice(end)
}

/** The version an answer left behind, or null for the current one. Zero names
 * the original, which is always kept. */
export function versionAt(versions: number[], time?: number) {
  if (time === undefined) return null
  const index = time ? versions.indexOf(time) : 0
  return index < 0 || index >= versions.length - 1 ? null : index
}

// Keep fenced examples intact, including blank lines and literal separators.
export function canvasBlocks(markdown: string) {
  const blocks: string[] = []
  let lines: string[] = []
  let fence = ""
  function flush() {
    if (!lines.length) return
    const block = lines.join("\n")
    blocks.push(/^ {0,3}(?:\*{3,}|_{3,}|-{3,})\s*$/.test(block) ? "---" : block)
    lines = []
  }
  for (const line of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    if (fence) {
      lines.push(line)
      const end = line.trim()
      if (end.length >= fence.length && [...end].every((c) => c === fence[0]))
        fence = ""
      continue
    }
    if (!line.trim()) {
      flush()
      continue
    }
    fence = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1] ?? ""
    lines.push(line)
  }
  flush()
  return blocks
}
