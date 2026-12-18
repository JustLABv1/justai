"use client"

import { motion, useInView, useReducedMotion } from "motion/react"
import { useEffect, useRef, useState } from "react"
import { Reveal } from "./section"
import { SpeakerNameFlow, type NameSource } from "./speaker-name-flow"

const points = [
  {
    title: "Stimmen wiedererkennen",
    text: "Lege eine Stimme einmal in der Sprecherbibliothek an. In neuen Aufnahmen erkennt JustAI sie wieder.",
  },
  {
    title: "Mehrere Quellen vergleichen",
    text: "Stimme, Gesagtes, eingeblendete Namen im Video und – bei Bundestagssitzungen – das Plenarprotokoll.",
  },
  {
    title: "Im Zweifel entscheidest du",
    text: "Nennt eine Quelle einen anderen Namen, siehst du, welche es ist, und bestätigst oder änderst den Namen.",
  },
]

type Case = {
  label: string
  name: string
  recording: string
  status: string
  color: string
  reason: string
  review?: boolean
  sources: NameSource[]
}

const disputed: NameSource[] = [
  { key: "voice", state: "match", name: "Vorsitzende Weber", confidence: 92 },
  { key: "transcript", state: "match", name: "Vorsitzende Weber" },
  { key: "picture", state: "mismatch", name: "Abg. Müller" },
]
const weber = { name: "Vorsitzende Weber", recording: "Ausschusssitzung", color: "var(--purple)" }

const cases: Case[] = [
  {
    label: "Alle einig",
    name: "Abg. Müller",
    recording: "Plenarsitzung",
    status: "Name steht fest",
    color: "var(--teal)",
    reason: "Das Plenarprotokoll entscheidet über den Namen.",
    sources: [
      { key: "voice", state: "match", name: "Abg. Müller", confidence: 94 },
      { key: "transcript", state: "match", name: "Abg. Müller" },
      { key: "picture", state: "match", name: "Abg. Müller" },
      { key: "protocol", state: "match", name: "Abg. Müller" },
    ],
  },
  {
    ...weber,
    label: "Widerspruch",
    status: "Bitte prüfen",
    review: true,
    reason: "2 Quellen nennen denselben Namen. Eine andere Quelle widerspricht. Stimmt der Name?",
    sources: disputed,
  },
  {
    ...weber,
    label: "Bestätigt",
    status: "Name steht fest",
    reason: "Eine Person hat diesen Namen festgelegt.",
    sources: [...disputed, { key: "person", state: "match", name: "Vorsitzende Weber" }],
  },
]

const SHOW = 7000

export function Speakers() {
  return (
    <section id="sprecher" className="relative px-4 py-28 sm:px-6">
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div>
          <Reveal>
            <div className="text-sm font-medium tracking-wider text-primary uppercase">Sprecher</div>
            <h2 className="mt-4 text-4xl font-semibold tracking-tight text-fg sm:text-5xl">
              Wer spricht? <span className="text-muted">Und woher wir das wissen.</span>
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-muted">
              Aus „Sprecher 1“ wird ein Name. Zu jedem Namen zeigt JustAI, welche Quellen dafür sprechen und welche
              dagegen.
            </p>
          </Reveal>
          <ul className="mt-10 grid gap-6">
            {points.map((p, i) => (
              <li key={p.title} className="border-l border-line-strong pl-4">
                <Reveal delay={i * 0.06}>
                  <div className="font-medium text-fg">{p.title}</div>
                  <div className="mt-1 text-sm leading-relaxed text-muted">{p.text}</div>
                </Reveal>
              </li>
            ))}
          </ul>
          <Reveal className="mt-10">
            <div className="rounded-2xl border border-line bg-soft/50 p-5 text-sm leading-relaxed text-muted">
              <div className="font-medium text-fg">Stimmen sind sensible Daten</div>
              <p className="mt-1">
                Die Sprecherbibliothek ist ab Werk ausgeschaltet. Stimmprofile liegen verschlüsselt in deiner
                Installation, verglichen wird über den pyannote-Dienst, den du festlegst. Gesichter erkennt JustAI nicht:
                Aus dem Bild werden nur eingeblendete Namen gelesen.
              </p>
            </div>
          </Reveal>
        </div>
        <Reveal>
          <SpeakerDemo />
          <p className="mt-3 text-center text-xs text-subtle">Nachgestellt mit der Sprecherkarte aus der App. Namen erfunden.</p>
        </Reveal>
      </div>
    </section>
  )
}

function SpeakerDemo() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: 0.3 })
  const still = useReducedMotion()
  const [index, setIndex] = useState(0)
  const [pressed, setPressed] = useState(false)
  // The demo plays by itself until somebody picks a case.
  const [auto, setAuto] = useState(true)
  const shown = cases[index]

  useEffect(() => {
    setPressed(false)
    if (!inView || !auto || still) return
    const press = setTimeout(() => setPressed(true), SHOW - 450)
    const next = setTimeout(() => setIndex((index + 1) % cases.length), SHOW)
    return () => {
      clearTimeout(press)
      clearTimeout(next)
    }
  }, [index, inView, auto, still])

  const pick = (i: number) => {
    setAuto(false)
    setIndex(i)
  }

  return (
    <div ref={ref}>
      <div role="tablist" aria-label="Beispiele" className="mb-4 flex w-fit rounded-lg border border-line bg-soft p-1">
        {cases.map((c, i) => (
          <button
            key={c.label}
            role="tab"
            aria-selected={i === index}
            onClick={() => pick(i)}
            className={`relative rounded-md px-3 py-1.5 text-sm font-medium transition-colors sm:px-4 ${
              i === index ? "text-fg" : "text-muted hover:text-fg"
            }`}
          >
            {i === index && <motion.span layoutId="speaker-tab" className="absolute inset-0 rounded-md bg-card shadow-card" />}
            <span className="relative">{c.label}</span>
          </button>
        ))}
      </div>
      {/* Tall enough for every case, so the page never jumps. */}
      <div role="tabpanel" className="card flex min-h-[36rem] flex-col">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: shown.color }} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-fg">{shown.name}</div>
            <div className="text-xs text-subtle">{shown.recording}</div>
          </div>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
              shown.review ? "border-amber/40 text-amber" : "border-success/30 text-success"
            }`}
          >
            {shown.status}
          </span>
        </div>
        <div className="p-5">
          <div className="mb-3 text-sm font-medium text-fg">So kam der Name zustande</div>
          <SpeakerNameFlow
            key={index}
            name={shown.name}
            sources={shown.sources}
            reason={shown.reason}
            review={shown.review}
            active={inView}
            pressed={pressed}
            onConfirm={shown.review ? () => pick(2) : undefined}
          />
        </div>
      </div>
    </div>
  )
}
