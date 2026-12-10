"use client"

import { AnimatePresence, motion, useInView } from "motion/react"
import { useEffect, useRef, useState } from "react"
import { ProcessingTimeline } from "./processing-timeline"
import type { TimelineModel, TimelineSegmentState } from "./processing-timeline-model"

/*
 * A scripted live sitting, drawn like the app: while recording, the agenda is
 * the track (one segment per topic); after the recording ends, the capture
 * runs through speakers and polishing, whose lanes merge into the track.
 */

const TOPICS = [
  { key: "top4", label: "TOP 4 · Haushaltsbegleitgesetz", time: "13:10", weight: 2, from: -1, to: 0 },
  { key: "top5", label: "TOP 5 · Digitale Verwaltung", time: "13:55", weight: 3, from: 0, to: 6 },
  { key: "top6", label: "TOP 6 · Energiespeicher", time: "14:35", weight: 2, from: 6, to: 9 },
  { key: "top7", label: "TOP 7 · Fachkräfteeinwanderung", time: "15:20", weight: 2, from: 99, to: 99 },
] as const

const REC_END = 9
const POST = [
  { key: "recording", label: "Aufnehmen", weight: 1, from: REC_END, to: REC_END },
  { key: "diarization", label: "Sprecher", weight: 2, from: REC_END, to: 11.5 },
  { key: "grammar", label: "Überarbeiten", weight: 2, from: 11.5, to: 14.5 },
] as const
const LOOP = 19

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

function agendaModel(t: number): TimelineModel {
  return {
    segments: TOPICS.map((topic) => ({
      key: topic.key,
      label: topic.label,
      state: (t >= topic.to ? "completed" : t >= topic.from ? "active" : "pending") as TimelineSegmentState,
      progress: null,
      weight: topic.weight,
    })),
    lanes: null,
    laneStepKey: null,
    fusing: false,
  }
}

function postModel(t: number): TimelineModel {
  const gr = POST[2]
  const polishing = t >= gr.from && t < gr.to
  const polished = clamp01((t - gr.from) / (gr.to - gr.from - 0.3))
  return {
    segments: POST.map((s) => {
      const state: TimelineSegmentState = t >= s.to ? "completed" : t >= s.from ? "active" : "pending"
      return {
        key: s.key,
        label: s.label,
        state,
        progress: s.key === "grammar" && polishing ? polished : null,
        weight: s.weight,
      }
    }),
    lanes: polishing
      ? [
          { id: "raw", label: "Rohtext", value: 1, tone: "source" },
          { id: "polished", label: "Korrigierter Text", value: polished, tone: "work" },
        ]
      : null,
    laneStepKey: polishing ? "grammar" : null,
    fusing: false,
  }
}

const lines = [
  { at: 0.4, speaker: 0, raw: "ich rufe tagesordnungspunkt fünf auf das wort hat die abgeordnete müller", polished: "Ich rufe Tagesordnungspunkt 5 auf. Das Wort hat die Abgeordnete Müller." },
  { at: 2.0, speaker: 1, raw: "frau präsidentin meine damen und herren digitale verwaltung heißt zuerst äh dass niemand dreimal dieselben daten angeben muss", polished: "Frau Präsidentin! Meine Damen und Herren! Digitale Verwaltung heißt zuerst, dass niemand dreimal dieselben Daten angeben muss." },
  { at: 3.8, speaker: 2, raw: "gestatten sie eine zwischenfrage", polished: "Gestatten Sie eine Zwischenfrage?" },
  { at: 6.4, speaker: 0, raw: "ich rufe tagesordnungspunkt sechs auf", polished: "Ich rufe Tagesordnungspunkt 6 auf." },
]
const speakers = [
  { name: "Vizepräsidentin", color: "var(--purple)" },
  { name: "Abg. Müller", color: "var(--primary)" },
  { name: "Abg. Schmidt", color: "var(--teal)" },
]

export function LivePipelineDemo() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: 0.3 })
  const [t, setT] = useState(0)
  const [cycle, setCycle] = useState(0)

  useEffect(() => {
    if (!inView) return
    const started = performance.now() - t * 1000
    const id = setInterval(() => {
      const next = (performance.now() - started) / 1000
      if (next >= LOOP) {
        setCycle((c) => c + 1)
        setT(0)
      } else setT(next)
    }, 100)
    return () => clearInterval(id)
  }, [inView, cycle])

  const recording = t < REC_END
  const done = t >= POST[2].to
  const model = recording ? agendaModel(t) : postModel(t)
  const finishedTopics = TOPICS.filter((topic) => t >= topic.to).length
  const hasSpeakers = t >= POST[1].to
  const polishedUpTo = clamp01((t - POST[2].from) / (POST[2].to - POST[2].from - 0.3)) * lines.length
  const clock = 84 * 60 + 37 + Math.floor(Math.min(t, REC_END) * 7)
  const fmt = `${String(Math.floor(clock / 3600)).padStart(2, "0")}:${String(Math.floor((clock % 3600) / 60)).padStart(2, "0")}:${String(clock % 60).padStart(2, "0")}`

  return (
    <div ref={ref} className="card">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-soft text-primary">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg">Plenarsitzung · 52. Sitzung</p>
          <p className="text-xs text-subtle">Livestream · Bundestag-Modul</p>
        </div>
        <span
          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums ${
            recording ? "border-rose/30 text-rose" : done ? "border-success/30 text-success" : "border-primary/30 text-primary"
          }`}
        >
          <span className={`size-1.5 rounded-full ${recording ? "animate-pulse bg-rose" : done ? "bg-success" : "animate-pulse bg-primary"}`} />
          {recording ? `Live · ${fmt}` : done ? "Fertig" : "Nachbearbeitung"}
        </span>
      </div>

      <div className="border-t border-line px-5 pt-3 pb-4">
        <ProcessingTimeline
          key={`${cycle}-${recording ? "agenda" : "post"}`}
          model={model}
          showActiveLabel={!recording}
          label={recording ? "Tagesordnung der Sitzung" : "Nachbearbeitung der Aufnahme"}
        />
      </div>

      <div className="grid border-t border-line md:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="border-b border-line p-3 md:border-r md:border-b-0">
          <div className="flex items-baseline justify-between px-2 pt-1 pb-2">
            <h3 className="text-sm font-medium text-fg">Themen</h3>
            <span className="text-xs text-subtle tabular-nums">
              {finishedTopics} von {TOPICS.length} abgeschlossen
            </span>
          </div>
          <ul className="flex flex-col gap-0.5">
            {TOPICS.map((topic) => {
              const state = t >= topic.to ? "completed" : t >= topic.from ? "active" : "pending"
              return (
                <li
                  key={topic.key}
                  className={`flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm ${state === "active" ? "bg-soft" : ""}`}
                >
                  <StepIcon state={state} />
                  <span className={`min-w-0 flex-1 truncate ${state === "pending" ? "text-subtle" : "text-fg"}`}>
                    {topic.label}
                  </span>
                  <span className="shrink-0 text-xs text-subtle tabular-nums">
                    {state === "active" ? "Läuft" : state === "completed" ? "Beendet" : topic.time}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="min-h-[17rem] space-y-4 p-5">
          <div className="text-xs font-medium tracking-wide text-subtle uppercase">Transkript</div>
          <AnimatePresence initial={false}>
            {lines
              .filter((l) => t >= l.at)
              .map((l, i) => {
                const sp = speakers[l.speaker]
                const polished = polishedUpTo > i + 0.5
                return (
                  <motion.div
                    key={`${cycle}-${i}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex gap-3 text-sm"
                  >
                    <span
                      className="mt-1.5 size-2 shrink-0 rounded-full transition-colors duration-500"
                      style={{ background: hasSpeakers ? sp.color : "var(--line-strong)" }}
                    />
                    <div className="min-w-0">
                      <div
                        className="text-xs font-medium transition-colors duration-500"
                        style={{ color: hasSpeakers ? sp.color : "var(--subtle)" }}
                      >
                        {hasSpeakers ? sp.name : "Unbekannt"}
                      </div>
                      <motion.div
                        key={polished ? "p" : "r"}
                        initial={{ opacity: 0.4 }}
                        animate={{ opacity: 1 }}
                        className={`mt-0.5 leading-relaxed ${polished ? "text-fg" : "text-muted"}`}
                      >
                        {polished ? l.polished : l.raw}
                      </motion.div>
                    </div>
                  </motion.div>
                )
              })}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

function StepIcon({ state }: { state: TimelineSegmentState }) {
  if (state === "completed")
    return <span className="grid size-4 shrink-0 place-items-center rounded-full bg-success text-[9px] text-white">✓</span>
  if (state === "active")
    return <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-primary border-t-transparent" />
  return <span className="size-4 shrink-0 rounded-full border border-line-strong" />
}
