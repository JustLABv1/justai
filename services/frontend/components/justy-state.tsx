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
import type { JustyTour } from "@/lib/justy-tours"

import { JustyAccount } from "@/lib/mascot-preference"
import {
  finishTour,
  readMilestones,
  writeMilestones,
  type Milestone,
} from "@/lib/justy-play"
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
type TourState = {
  tour: JustyTour | null
  /** Counts starts, so starting the same tour again begins at its first step. */
  run: number
  start: (tour: JustyTour) => void
  stop: () => void
}
const TourContext = createContext<TourState>({
  tour: null,
  run: 0,
  start: () => {},
  stop: () => {},
})
export function useJustyTour() {
  return useContext(TourContext)
}

/** The latest chat question, so Justy can offer a matching tour. */
type Question = {
  text: string
  /** Just answered: worth speaking up. Old chats only sort Justy's list. */
  fresh: boolean
}
const QuestionContext = createContext<{
  question: Question | null
  setQuestion: (question: Question | null) => void
}>({ question: null, setQuestion: () => {} })
export function useJustyQuestion() {
  return useContext(QuestionContext)
}

const MilestoneContext = createContext<{
  milestone: Milestone | null
  setMilestone: (milestone: Milestone | null) => void
}>({ milestone: null, setMilestone: () => {} })
/** What Justy celebrates, once each per person and browser. */
export function useJustyMilestones() {
  const { milestone, setMilestone } = useContext(MilestoneContext)
  const account = useContext(JustyAccount) ?? "guest"
  return useMemo(
    () => ({
      milestone,
      clear: () => setMilestone(null),
      agentCreated() {
        const seen = readMilestones(account)
        if (seen.includes("agent")) return
        if (writeMilestones(account, [...seen, "agent"])) setMilestone("agent")
      },
      tourFinished(id: string, available: { id: string }[]) {
        const { seen, all } = finishTour(readMilestones(account), id, available)
        if (writeMilestones(account, seen) && all) setMilestone("tours")
      },
    }),
    [account, milestone, setMilestone]
  )
}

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
  const [active, setActive] = useState<{ tour: JustyTour | null; run: number }>(
    { tour: null, run: 0 }
  )
  const tour = useMemo(
    () => ({
      ...active,
      start: (next: JustyTour) =>
        setActive(({ run }) => ({ tour: next, run: run + 1 })),
      stop: () => setActive(({ run }) => ({ tour: null, run })),
    }),
    [active]
  )
  const [question, setQuestion] = useState<Question | null>(null)
  const asked = useMemo(() => ({ question, setQuestion }), [question])
  const [milestone, setMilestone] = useState<Milestone | null>(null)
  const milestones = useMemo(() => ({ milestone, setMilestone }), [milestone])
  const mood = resolveJustySignal(signals.values())
  return (
    <ControllerContext.Provider value={controller}>
      <SlotContext.Provider value={slot}>
        <MoodContext.Provider value={mood}>
          <TourContext.Provider value={tour}>
            <QuestionContext.Provider value={asked}>
              <MilestoneContext.Provider value={milestones}>
                {children}
              </MilestoneContext.Provider>
            </QuestionContext.Provider>
          </TourContext.Provider>
        </MoodContext.Provider>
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
