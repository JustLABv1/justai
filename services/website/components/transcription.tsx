"use client"

import { motion } from "motion/react"
import { useState } from "react"
import { LivePipelineDemo } from "./live-pipeline-demo"
import { Reveal } from "./section"
import { VideoPipelineDemo } from "./video-pipeline-demo"

const points = [
  { title: "Jede Quelle", text: "Mikrofon, Browser-Tab, HLS/RTMP-Livestreams, Video-Uploads oder ein Meeting-Bot, der Web-Konferenzen beitritt." },
  { title: "Sprecher erkennen", text: "Sprechertrennung mit pyannote; Namen kommen aus Stimme, Transkript, Video-Einblendungen oder Plenarprotokoll." },
  { title: "Bundestag-Modul", text: "Plenarsitzungen live mitschneiden, Tagesordnungspunkte abonnieren und Debatten aus den amtlichen Protokollen öffnen." },
  { title: "Weiterarbeiten", text: "Transkripte durchsuchen, zusammenfassen und mit dem Chat befragen – oder gezielt mit dem Team teilen." },
]

const modes = {
  live: {
    label: "Live",
    text: "Während der Aufnahme folgt JustAI der Tagesordnung: Jeder TOP ist ein Abschnitt der Spur. Nach dem Ende werden Sprecher getrennt und der Text überarbeitet.",
  },
  video: {
    label: "Video",
    text: "Lange Aufnahmen werden in Blöcke geteilt und parallel transkribiert. Sobald alle Spuren fertig sind, fließen sie zu einem Transkript zusammen; danach folgen Sprecher, Namen und Überarbeitung.",
  },
} as const

type Mode = keyof typeof modes

export function Transcription() {
  const [mode, setMode] = useState<Mode>("live")

  return (
    <section id="transkription" className="relative px-4 py-28 sm:px-6">
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-2 lg:items-end">
        <Reveal>
          <div className="text-sm font-medium tracking-wider text-primary uppercase">Transkription</div>
          <h2 className="mt-4 text-4xl font-semibold tracking-tight text-fg sm:text-5xl">
            Jedes gesprochene Wort. <span className="text-muted">Live und durchsuchbar.</span>
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-muted">
            Von der Teamsitzung bis zur Plenardebatte: JustAI schreibt mit, erkennt, wer spricht, und macht daraus
            Wissen, mit dem du weiterarbeiten kannst.
          </p>
        </Reveal>
        <ul className="grid gap-6 sm:grid-cols-2">
          {points.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.06}>
              <li className="border-l border-line-strong pl-4">
                <div className="font-medium text-fg">{p.title}</div>
                <div className="mt-1 text-sm leading-relaxed text-muted">{p.text}</div>
              </li>
            </Reveal>
          ))}
        </ul>
      </div>

      <Reveal className="mx-auto mt-16 max-w-6xl">
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div role="tablist" aria-label="Art der Transkription" className="inline-flex w-fit rounded-lg border border-line bg-soft p-1">
            {(Object.keys(modes) as Mode[]).map((key) => (
              <button
                key={key}
                role="tab"
                aria-selected={mode === key}
                onClick={() => setMode(key)}
                className={`relative rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                  mode === key ? "text-fg" : "text-muted hover:text-fg"
                }`}
              >
                {mode === key && (
                  <motion.span layoutId="transcription-tab" className="absolute inset-0 rounded-md bg-card shadow-card" />
                )}
                <span className="relative">{modes[key].label}</span>
              </button>
            ))}
          </div>
          <p className="max-w-2xl text-sm leading-relaxed text-muted md:text-right">{modes[mode].text}</p>
        </div>
        <div role="tabpanel">{mode === "live" ? <LivePipelineDemo /> : <VideoPipelineDemo />}</div>
        <p className="mt-3 text-center text-xs text-subtle">Nachgestellt mit der Fortschrittsanzeige aus der App.</p>
      </Reveal>
    </section>
  )
}
