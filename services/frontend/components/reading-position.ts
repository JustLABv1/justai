"use client"

import { useSyncExternalStore } from "react"

/**
 * Where in the transcript the reader is, as a recording offset. It changes with
 * every scrolled line, so it lives outside React state: only the few parts that
 * show it render again, not the whole transcript.
 */
export type ReadingPosition = {
  get: () => number | undefined
  set: (offsetMs: number | undefined) => void
  subscribe: (listener: () => void) => () => void
}

export function createReadingPosition(): ReadingPosition {
  let value: number | undefined
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set: (next) => {
      if (next === value) return
      value = next
      for (const listener of listeners) listener()
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

const nothing = () => () => undefined
const none = () => undefined

export function useReadingOffset(position: ReadingPosition | null | undefined) {
  return useSyncExternalStore(
    position?.subscribe ?? nothing,
    position?.get ?? none,
    none
  )
}
