"use client"

import { useSyncExternalStore } from "react"

const key = "justai.mascot-disabled"
const changeEvent = "justai:mascot-preference"
let fallbackDisabled = false

function getSnapshot() {
  try {
    return window.localStorage.getItem(key) === "true"
  } catch {
    return fallbackDisabled
  }
}

function subscribe(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === key || event.key === null) onChange()
  }
  window.addEventListener("storage", onStorage)
  window.addEventListener(changeEvent, onChange)
  return () => {
    window.removeEventListener("storage", onStorage)
    window.removeEventListener(changeEvent, onChange)
  }
}

export function setMascotDisabled(disabled: boolean) {
  fallbackDisabled = disabled
  try {
    window.localStorage.setItem(key, String(disabled))
  } catch {
    // Keep the preference for this page when browser storage is unavailable.
  }
  window.dispatchEvent(new Event(changeEvent))
}

export function useMascotDisabled() {
  return useSyncExternalStore(subscribe, getSnapshot, () => false)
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
