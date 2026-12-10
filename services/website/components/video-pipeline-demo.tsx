"use client"

import { AnimatePresence, motion, useInView } from "motion/react"
import { useEffect, useRef, useState } from "react"
import { ProcessingTimeline } from "./processing-timeline"
import type { TimelineLane, TimelineModel, TimelineSegment, TimelineSegmentState } from "./processing-timeline-model"

/* A scripted run of the video pipeline, driven through the app's own timeline. */

const STEPS = [
  { key: "upload", label: "Hochladen", weight: 1, from: 0, to: 1.4 },
  { key: "transcription", label: "Transkribieren", weight: 4, from: 1.4, to: 7.2 },
  { key: "diarization", label: "Sprecher", weight: 2, from: 7.2, to: 9.4 },
  { key: "speaker_names", label: "Namen", weight: 1.5, from: 9.4, to: 10.8 },
  { key: "grammar", label: "Überarbeiten", weight: 2, from: 10.8, to: 13.8 },
  { key: "finalization", label: "Transkript speichern", weight: 0.6, from: 13.8, to: 14.6 },
] as const

const TRANSCRIBE_END = 5.4 // lanes finish here, then they fuse until the step ends
const LOOP = 20
const LANES = 4

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

function modelAt(t: number): TimelineModel {
  const segments: TimelineSegment[] = STEPS.map((s) => {
    const state: TimelineSegmentState = t >= s.to ? "completed" : t >= s.from ? "active" : "pending"
    let progress: number | null = null
    if (state === "active" && s.key !== "diarization") progress = clamp01((t - s.from) / (s.to - s.from))
    return { key: s.key, label: s.label, state, progress, weight: s.weight }
  })
  const model: TimelineModel = { segments, lanes: null, laneStepKey: null, fusing: false }
  const tr = STEPS[1]
  if (t >= tr.from && t < tr.to) {
    // Slices finish one at a time per lane, like the backend's parallel workers.
    const lanes: TimelineLane[] = Array.from({ length: LANES }, (_, i) => {
      const raw = clamp01((t - tr.from - i * 0.15) / (TRANSCRIBE_END - tr.from - 0.5))
      return { id: `slice-${i}`, label: "Spur {value0}", index: i + 1, value: Math.floor(raw * 5) / 5, tone: "work" }
    })
    model.lanes = lanes
    model.laneStepKey = "transcription"
    model.fusing = t >= TRANSCRIBE_END
    model.fusingLabel = "Transkriptblöcke werden zusammengeführt"
    segments[1].progress = model.fusing ? null : lanes.reduce((sum, l) => sum + l.value, 0) / LANES
  }
  const gr = STEPS[4]
  if (t >= gr.from && t < gr.to) {
    const polished = clamp01((t - gr.from) / (gr.to - gr.from - 0.3))
    model.lanes = [
      { id: "raw", label: "Rohtext", value: 1, tone: "source" },
      { id: "polished", label: "Korrigierter Text", value: polished, tone: "work" },
    ]
    model.laneStepKey = "grammar"
    segments[4].progress = polished
  }
  return model
}

const lines = [
  {
    at: 0.3,
    speaker: 0,
    raw: "ich eröffne die sitzung und äh rufe punkt drei der tagesordnung auf",
    polished: "Ich eröffne die Sitzung und rufe Punkt 3 der Tagesordnung auf.",
  },
  {
    at: 0.6,
    speaker: 1,
    raw: "danke frau vorsitzende ähm wir haben den entwurf ja intensiv beraten",
    polished: "Danke, Frau Vorsitzende. Wir haben den Entwurf intensiv beraten.",
  },
  {
    at: 0.9,
    speaker: 0,
    raw: "gibt es dazu wortmeldungen",
    polished: "Gibt es dazu Wortmeldungen?",
  },
]
const speakers = [
  { generic: "Sprecher 1", name: "Vorsitzende Weber", color: "var(--purple)" },
  { generic: "Sprecher 2", name: "Abg. Müller", color: "var(--teal)" },
]

export function VideoPipelineDemo() {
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
    // Restart the clock only when visibility or the loop changes.
  }, [inView, cycle])

  const model = modelAt(t)
  const done = t >= STEPS[5].to
  const finished = model.segments.filter((s) => s.state === "completed").length
  const transcribed = clamp01((t - STEPS[1].from) / (TRANSCRIBE_END - STEPS[1].from))
  const hasSpeakers = t >= STEPS[2].to
  const hasNames = t >= STEPS[3].to
  const polishedUpTo = clamp01((t - STEPS[4].from) / (STEPS[4].to - STEPS[4].from - 0.3)) * lines.length

  return (
    <div ref={ref} className="card">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-soft text-primary">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
            <path d="M14 3v5h5M10 12.5v5l4-2.5-4-2.5Z" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg">Ausschusssitzung_2026-11-14.mp4</p>
          <p className="text-xs text-subtle">1,2 GB · Video-Transkription</p>
        </div>
        <span
          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
            done ? "border-success/30 text-success" : "border-primary/30 text-primary"
          }`}
        >
          <span className={`size-1.5 rounded-full ${done ? "bg-success" : "animate-pulse bg-primary"}`} />
          {done ? "Fertig" : "In Bearbeitung"}
        </span>
      </div>

      <div className="border-t border-line px-5 pt-3 pb-4">
        <ProcessingTimeline key={cycle} model={model} label="Fortschritt der Video-Transkription" />
      </div>

      <div className="grid border-t border-line md:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="border-b border-line p-3 md:border-r md:border-b-0">
          <div className="flex items-baseline justify-between px-2 pt-1 pb-2">
            <h3 className="text-sm font-medium text-fg">Schritte</h3>
            <span className="text-xs text-subtle tabular-nums">
              {finished} von {STEPS.length} abgeschlossen
            </span>
          </div>
          <ul className="flex flex-col gap-0.5">
            {model.segments.map((s) => (
              <li
                key={s.key}
                className={`flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm ${s.state === "active" ? "bg-soft" : ""}`}
              >
                <StepIcon state={s.state} />
                <span className={s.state === "pending" ? "text-subtle" : "text-fg"}>{s.label}</span>
                <span className="ml-auto text-xs text-subtle tabular-nums">
                  {s.state === "completed" ? "✓" : s.state === "active" && s.progress !== null ? `${Math.round(s.progress * 100)} %` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-h-[15rem] space-y-4 p-5">
          <div className="text-xs font-medium tracking-wide text-subtle uppercase">Vorschau</div>
          <AnimatePresence initial={false}>
            {lines
              .filter((l) => t >= STEPS[1].from && transcribed >= l.at)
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
                        {hasNames ? sp.name : hasSpeakers ? sp.generic : "Unbekannt"}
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
    return <span className="grid size-4 place-items-center rounded-full bg-success text-[9px] text-white">✓</span>
  if (state === "active")
    return <span className="size-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
  return <span className="size-4 rounded-full border border-line-strong" />
}
