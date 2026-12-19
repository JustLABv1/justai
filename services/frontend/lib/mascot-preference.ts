"use client"

import { createContext, useContext, useMemo, useSyncExternalStore } from "react"
import { readSettings, type JustySettings } from "./justy-settings"

export const JustyAccount = createContext<string | undefined>(undefined)
const legacy = "justai.mascot-disabled"
const event = "justai:mascot-preference"
const fallback = new Map<string, string>()
function snapshot(key: string) {
  const cached = fallback.get(key)
  if (cached) return cached
  try {
    return (
      window.localStorage.getItem(key) ??
      (window.localStorage.getItem(legacy) === "true"
        ? '{"enabled":false}'
        : null)
    )
  } catch {
    return null
  }
}
function subscribe(notify: () => void) {
  window.addEventListener("storage", notify)
  window.addEventListener(event, notify)
  return () => {
    window.removeEventListener("storage", notify)
    window.removeEventListener(event, notify)
  }
}

export function useJustySettings(account?: string) {
  const current = useContext(JustyAccount)
  const key = "justai.justy-settings:" + (account ?? current ?? "guest")
  const raw = useSyncExternalStore(
    subscribe,
    () => snapshot(key),
    () => null
  )
  return useMemo(() => readSettings(raw), [raw])
}
export function useUpdateJusty() {
  const user = useContext(JustyAccount)
  return (changes: Partial<JustySettings>) => {
    const key = "justai.justy-settings:" + (user ?? "guest")
    const json = JSON.stringify({ ...readSettings(snapshot(key)), ...changes })
    try {
      window.localStorage.setItem(key, json)
      fallback.delete(key)
    } catch {
      fallback.set(key, json)
    }
    window.dispatchEvent(new Event(event))
  }
}
export function useMascotDisabled() {
  return !useJustySettings().enabled
}

// Like the mascot preference, introductions are local to this browser.
// Keep them separate for people sharing a device.
export function markJustyIntroduced(userId: string) {
  try {
    localStorage.setItem(`justai.justy-intro:${userId}`, "confirmed")
  } catch {
    // Storage restrictions must never block onboarding.
  }
}

export function needsJustyIntroduction(userId: string) {
  try {
    // The old "1" was written before the introduction even rendered.
    return localStorage.getItem(`justai.justy-intro:${userId}`) !== "confirmed"
  } catch {
    return false
  }
}
