"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import type { MascotMood } from "./mascot"

import { resolveJustySignal, createJustyDraft, type Signal } from "@/lib/justy"
type Slot = { node: HTMLSpanElement; mood: MascotMood }
const SlotContext = createContext<Slot | null>(null)
export function useJustySlot() {
  return useContext(SlotContext)
}
type Controller = {
  setSlot: (slot: Slot | null) => void
  register: (signal: Signal) => () => void
  prepare: (text: string, scope: string) => void
  take: (scope: string) => string | undefined
}
const ControllerContext = createContext<Controller | null>(null)
const MoodContext = createContext<Signal>("default")

export function JustyProvider({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<Slot | null>(null)
  const [signals, setSignals] = useState<Map<symbol, Signal>>(() => new Map())
  const [draft] = useState(createJustyDraft)
  const register = useCallback((signal: Signal) => {
    const key = Symbol()
    setSignals((prev) => new Map(prev).set(key, signal))
    return () =>
      setSignals((prev) => {
        const next = new Map(prev)
        next.delete(key)
        return next
      })
  }, [])
  const controller = useMemo(
    () => ({ register, setSlot, ...draft }),
    [register, draft]
  )
  const mood = resolveJustySignal(signals.values())
  return (
    <ControllerContext.Provider value={controller}>
      <SlotContext.Provider value={slot}>
        <MoodContext.Provider value={mood}>{children}</MoodContext.Provider>
      </SlotContext.Provider>
    </ControllerContext.Provider>
  )
}
export function useJustyController() {
  return useContext(ControllerContext)
}
export function useJustyMood() {
  return useContext(MoodContext)
}
export function useJustySignal(signal?: Signal) {
  const controller = useJustyController()
  useEffect(() => {
    if (controller && signal) return controller.register(signal)
  }, [controller, signal])
}
