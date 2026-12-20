export type Version = { text: string; time: number }
export function editCanvas(
  history: Version[],
  text: string,
  groupTyping = false
) {
  const current = history.at(-1)!
  if (current.text === text) return history
  const version = { text, time: Date.now() }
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
