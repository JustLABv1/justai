import type { MascotMood } from "../components/mascot"
export type Signal = MascotMood | "inline" | "transcript"
// Components own their signals only while mounted. A temporary activity can
// end without erasing a lower-priority state underneath it.
const priority: Signal[] = [
  "inline",
  "transcript",
  "confused",
  "speaking",
  "listening",
  "thinking",
  "searching",
  "focused",
  "curious",
  "celebrating",
  "sleeping",
  "default",
]

export function resolveJustySignal(signals: Iterable<Signal>): Signal {
  const active = new Set(signals)
  return priority.find((signal) => active.has(signal)) ?? "default"
}

// Keep drafts in memory and only hand them to the intended workspace once.
export function createJustyDraft() {
  let draft: { text: string; scope: string; expires: number } | undefined
  return {
    prepare(text: string, scope: string) {
      draft = { text, scope, expires: Date.now() + 60000 }
    },
    take(scope: string) {
      const pending = draft
      draft = undefined
      if (pending?.scope === scope && pending.expires > Date.now())
        return pending.text
    },
  }
}
