import { useSyncExternalStore } from "react"

/** What the chat shows of a canvas document without opening it. */
export type CanvasPreviewState = {
  text: string
  /** The answer being written, or null when nothing is running. */
  stream: string | null
  failed: boolean
}

const previews = new Map<string, CanvasPreviewState>()
const listeners = new Set<() => void>()

export function canvasPreview(id: string) {
  return previews.get(id)
}

export function publishCanvas(id: string, next: Partial<CanvasPreviewState>) {
  const current = previews.get(id)
  previews.set(id, {
    ...(current ?? { text: "", stream: null, failed: false }),
    ...next,
  })
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useCanvasPreview(id: string) {
  return useSyncExternalStore(
    subscribe,
    () => previews.get(id),
    () => undefined
  )
}
