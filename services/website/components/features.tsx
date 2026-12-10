"use client"

import { motion } from "motion/react"
import { useEffect, useState } from "react"
import { LogoMark } from "./logo"
import { Reveal, SectionHeading } from "./section"

export function Features() {
  return (
    <section id="funktionen" className="relative px-4 py-28 sm:px-6">
      <SectionHeading
        eyebrow="Funktionen"
        title={
          <>
            Alles, was dein Team mit KI macht. <span className="text-muted">An einem Ort.</span>
          </>
        }
        text="Statt eines Dutzends Tools mit eigenen Konten, Schlüsseln und Datenflüssen: eine Oberfläche, ein Rechtemodell, eine Instanz unter deiner Kontrolle."
      />

      <div className="mx-auto mt-16 grid max-w-6xl gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Ein Zugang zu jedem Modell" text="OpenAI-kompatible Endpunkte, Anthropic, Gemini, Ollama, vLLM oder LiteLLM – zentral angebunden. API-Schlüssel liegen verschlüsselt im Backend und erreichen nie den Browser.">
          <ModelRouter />
        </Card>
        <Card title="Agenten, die mitarbeiten" text="Eigene Anweisungen, Modelle und Werkzeuge. Agenten erledigen mehrschrittige Aufgaben selbstständig – auf Wunsch nach Zeitplan.">
          <AgentSteps />
        </Card>
        <Card title="Live-Transkription" text="Mikrofon, Browser-Tab, HLS- oder RTMP-Stream: JustAI transkribiert live und trennt Sprecher automatisch.">
          <Waveform />
        </Card>
        <Card title="Wissen mit Quellen" text="Dateien, Notizen und URLs werden durchsuchbar. Antworten verweisen auf die Stellen, aus denen sie stammen.">
          <Knowledge />
        </Card>
        <Card title="Werkzeuge per MCP" text="Git, Mattermost, Home Assistant oder eigene Server. Jeder Werkzeugaufruf braucht standardmäßig deine Freigabe.">
          <ToolGraph />
        </Card>
        <Card title="Workspaces & Teilen" text="Teams, Rollen, Einladungen und Single Sign-on per OIDC. Transkripte und Dateien teilst du gezielt.">
          <Avatars />
        </Card>
        <Card className="lg:col-span-2" title="OpenAI-kompatible API" text="Nutze JustAI aus Skripten, IDE-Plugins oder n8n – mit den Modellen und Limits deines Workspaces.">
          <ApiSnippet />
        </Card>
      </div>
    </section>
  )
}

function Card({
  title,
  text,
  className = "",
  children,
}: {
  title: string
  text: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <Reveal className={className}>
      <div className="card flex h-full flex-col transition duration-300 hover:-translate-y-0.5 hover:border-line-strong">
        <div className="relative h-52 overflow-hidden border-b border-line bg-paper">{children}</div>
        <div className="p-6">
          <h3 className="text-base font-semibold text-fg">{title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
        </div>
      </div>
    </Reveal>
  )
}

/* ── Illustrations ─────────────────────────────────────────────────────── */

const chip = "rounded-md border border-line bg-card px-2.5 py-1 text-xs text-muted shadow-card"
const providers = ["OpenAI", "Anthropic", "Gemini", "Ollama", "vLLM", "LiteLLM"]

function ModelRouter() {
  const [active, setActive] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setActive((a) => (a + 1) % providers.length), 1600)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="absolute inset-0">
      <svg viewBox="0 0 600 208" className="absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden>
        {providers.map((_, i) => {
          const x = i < 3 ? 60 : 540
          const y = 56 + (i % 3) * 48
          const d = `M300 104 C ${i < 3 ? 200 : 400} 104, ${i < 3 ? 180 : 420} ${y}, ${x} ${y}`
          const on = i === active
          return (
            <g key={i}>
              <path d={d} fill="none" stroke="var(--line-strong)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
              <motion.path
                d={d}
                fill="none"
                stroke="var(--primary)"
                strokeWidth="2"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                initial={false}
                animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }}
                transition={{ duration: 0.6, ease: "easeOut" }}
              />
            </g>
          )
        })}
      </svg>
      <div className="absolute inset-0 flex items-center justify-between px-[6%]">
        {[0, 1].map((col) => (
          <div key={col} className="flex flex-col gap-5">
            {providers.slice(col * 3, col * 3 + 3).map((p, i) => {
              const on = col * 3 + i === active
              return (
                <div
                  key={p}
                  className={`w-24 rounded-md border bg-card px-3 py-1 text-center text-xs shadow-card transition-colors duration-300 sm:w-28 ${
                    on ? "border-primary text-fg" : "border-line text-subtle"
                  }`}
                >
                  {p}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <div className="absolute top-1/2 left-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-2xl border border-line bg-card shadow-card">
        <LogoMark className="size-8 text-primary" />
      </div>
    </div>
  )
}

const steps = ["Quellen recherchieren", "Positionen vergleichen", "Übersicht schreiben", "PDF ablegen"]

function AgentSteps() {
  const [done, setDone] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setDone((d) => (d + 1) % (steps.length + 2)), 900)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-2.5 px-8">
      {steps.map((s, i) => {
        const state = i < done ? "done" : i === done ? "run" : "todo"
        return (
          <div key={s} className="flex items-center gap-3 text-sm">
            <span
              className={`grid size-5 place-items-center rounded-full border text-[10px] transition-all duration-300 ${
                state === "done"
                  ? "border-success bg-success text-white"
                  : state === "run"
                    ? "border-primary text-primary"
                    : "border-line-strong text-transparent"
              }`}
            >
              {state === "done" ? "✓" : state === "run" ? <span className="size-1.5 animate-pulse rounded-full bg-primary" /> : ""}
            </span>
            <span className={`transition-colors ${state === "todo" ? "text-subtle" : "text-fg"}`}>{s}</span>
          </div>
        )
      })}
      <div className="mt-2">
        <span className={chip}>Zeitplan · Mo–Fr 07:00</span>
      </div>
    </div>
  )
}

const speakers = [
  { name: "Sprecherin A", color: "var(--primary)", text: "Wir beginnen mit Tagesordnungspunkt drei …" },
  { name: "Sprecher B", color: "var(--teal)", text: "Dazu liegt ein Änderungsantrag vor." },
]

function Waveform() {
  const bars = 32
  const [speaker, setSpeaker] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setSpeaker((s) => (s + 1) % speakers.length), 2600)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-5 px-6">
      <div className="flex h-16 items-center justify-center gap-[3px]">
        {Array.from({ length: bars }, (_, i) => (
          <motion.span
            key={i}
            className="w-1 rounded-full transition-colors duration-500"
            style={{ background: speakers[speaker].color }}
            animate={{ height: ["15%", `${30 + ((i * 37) % 70)}%`, "20%", `${20 + ((i * 53) % 80)}%`, "15%"] }}
            transition={{ duration: 1.4 + (i % 5) * 0.15, repeat: Infinity, ease: "easeInOut", delay: i * 0.03 }}
          />
        ))}
      </div>
      <motion.div key={speaker} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-xs">
        <span className="font-medium" style={{ color: speakers[speaker].color }}>
          {speakers[speaker].name}
        </span>{" "}
        <span className="text-muted">{speakers[speaker].text}</span>
      </motion.div>
      <span className="absolute top-4 right-4 flex items-center gap-1.5 rounded-full border border-line bg-card px-2 py-0.5 text-[10px] font-medium text-rose">
        <span className="size-1.5 animate-pulse rounded-full bg-rose" /> Live
      </span>
    </div>
  )
}

const hits = new Set([2, 8, 13, 19])

function Knowledge() {
  return (
    <div className="absolute inset-0 flex items-center justify-center gap-8 px-6">
      <div className="relative h-24 w-20">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="absolute inset-0 rounded-lg border border-line bg-card p-2 shadow-card"
            style={{ rotate: (i - 1) * 6 }}
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 3, delay: i * 0.4, repeat: Infinity }}
          >
            {[80, 60, 70, 40, 65].map((w, j) => (
              <div key={j} className="mb-1.5 h-1 rounded bg-line-strong" style={{ width: `${w}%` }} />
            ))}
          </motion.div>
        ))}
      </div>
      <span className="text-subtle">→</span>
      <div className="grid grid-cols-5 gap-1.5">
        {Array.from({ length: 25 }, (_, i) => (
          <motion.span
            key={i}
            className="size-3 rounded-[3px]"
            animate={{ backgroundColor: hits.has(i) ? ["var(--line-strong)", "var(--primary)", "var(--line-strong)"] : "var(--line-strong)" }}
            transition={{ duration: 2.4, delay: (i % 5) * 0.12, repeat: Infinity }}
          />
        ))}
      </div>
    </div>
  )
}

const tools = [
  { label: "Git", x: 20, y: 24 },
  { label: "Mattermost", x: 78, y: 24 },
  { label: "Home Assistant", x: 24, y: 78 },
  { label: "Eigener Server", x: 76, y: 78 },
]

function ToolGraph() {
  return (
    <div className="absolute inset-0">
      <svg className="absolute inset-0 h-full w-full" aria-hidden>
        {tools.map((t, i) => (
          <g key={t.label}>
            <line x1="50%" y1="50%" x2={`${t.x}%`} y2={`${t.y}%`} stroke="var(--line-strong)" strokeDasharray="3 4" />
            <motion.circle
              r="3"
              fill="var(--primary)"
              animate={{ cx: ["50%", `${t.x}%`], cy: ["50%", `${t.y}%`], opacity: [0, 1, 0] }}
              transition={{ duration: 1.8, delay: i * 0.45, repeat: Infinity, repeatDelay: 0.6 }}
            />
          </g>
        ))}
      </svg>
      {tools.map((t) => (
        <span key={t.label} className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap ${chip}`} style={{ left: `${t.x}%`, top: `${t.y}%` }}>
          {t.label}
        </span>
      ))}
      <div className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full border border-amber/40 bg-card px-3 py-1 text-xs font-medium text-amber shadow-card">
        <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z" />
        </svg>
        Freigabe
      </div>
    </div>
  )
}

function Avatars() {
  const people = ["var(--primary)", "var(--teal)", "var(--purple)", "var(--amber)", "var(--rose)"]
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-5">
      <div className="flex -space-x-2.5">
        {people.map((c, i) => (
          <motion.span
            key={c}
            initial={{ x: -16, opacity: 0 }}
            whileInView={{ x: 0, opacity: 1 }}
            transition={{ delay: i * 0.08 }}
            viewport={{ once: true }}
            className="grid size-11 place-items-center rounded-full border-2 border-paper text-sm font-semibold text-white"
            style={{ background: c }}
          >
            {"JAMKL"[i]}
          </motion.span>
        ))}
        <span className="grid size-11 place-items-center rounded-full border-2 border-dashed border-line-strong bg-card text-subtle">+</span>
      </div>
      <div className="flex gap-2">
        {["Owner", "Mitglied", "Gast", "OIDC"].map((r) => (
          <span key={r} className={chip}>
            {r}
          </span>
        ))}
      </div>
    </div>
  )
}

const code = [
  ["curl", " https://ai.example.org/v1/chat/completions \\"],
  ["", '  -H "Authorization: Bearer $JUSTAI_TOKEN" \\'],
  ["", `  -d '{"model": "workspace-default",`],
  ["", `       "messages": [{"role": "user", "content": "Hallo"}]}'`],
]

function ApiSnippet() {
  return (
    <div className="absolute inset-0 flex items-center px-6">
      <pre className="w-full overflow-hidden rounded-xl border border-line bg-card p-4 font-mono text-[11px] leading-relaxed text-muted shadow-card sm:text-xs">
        {code.map(([cmd, rest], i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -6 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 + i * 0.12 }}
          >
            {cmd && <span className="text-primary">{cmd}</span>}
            {rest}
          </motion.div>
        ))}
      </pre>
    </div>
  )
}
