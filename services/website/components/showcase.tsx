"use client"

import { AnimatePresence, motion, useInView, useScroll, useSpring, useTransform } from "motion/react"
import { useEffect, useRef, useState } from "react"
import { LogoMark } from "./logo"

const answer =
  "Für das Release 2.4 sind drei Merge Requests offen: !412 (Sitzungs-Zeitplan, bereit zum Merge), !415 (Sprecher-Erkennung, wartet auf Review) und !418 (Backup-Export, CI rot). Ich poste die Übersicht jetzt in ~release."

const sidebar = [
  { label: "Chat", active: true },
  { label: "Agenten" },
  { label: "Transkription" },
  { label: "Speicher" },
  { label: "Wissen" },
  { label: "Werkzeuge" },
]

// Phases of the scripted conversation; the loop restarts after the last one.
const timeline = [600, 900, 1400, 1100, 3600, 1300, 1400, 2600]

export function Showcase() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: 0.35 })
  const [phase, setPhase] = useState(0)
  const [chars, setChars] = useState(0)

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center center"] })
  const rotateX = useSpring(useTransform(scrollYProgress, [0, 1], [14, 0]), { stiffness: 80, damping: 20 })
  const scale = useSpring(useTransform(scrollYProgress, [0, 1], [0.94, 1]), { stiffness: 80, damping: 20 })
  const opacity = useTransform(scrollYProgress, [0, 0.4], [0, 1])

  useEffect(() => {
    if (!inView) return
    const id = setTimeout(() => setPhase((p) => (p + 1) % timeline.length), timeline[phase])
    return () => clearTimeout(id)
  }, [phase, inView])

  useEffect(() => {
    if (phase === 0) setChars(0)
    if (phase !== 4) return
    const id = setInterval(() => setChars((c) => Math.min(answer.length, c + 3)), 28)
    return () => clearInterval(id)
  }, [phase])

  return (
    <section id="produkt" className="relative px-4 py-24 sm:px-6 [perspective:1600px]">
      <motion.div
        ref={ref}
        style={{ rotateX, scale, opacity }}
        className="relative mx-auto max-w-6xl origin-top"
      >
        <div className="overflow-hidden rounded-2xl border border-line-strong bg-card shadow-[0_30px_80px_-30px_rgb(0_0_0/0.35)]">
          {/* Window chrome */}
          <div className="flex items-center gap-2 border-b border-line bg-paper px-4 py-3">
            <span className="size-3 rounded-full bg-line-strong" />
            <span className="size-3 rounded-full bg-line-strong" />
            <span className="size-3 rounded-full bg-line-strong" />
            <div className="mx-auto rounded-md bg-soft px-3 py-1 font-mono text-[11px] text-subtle">ai.justlab.example</div>
          </div>

          <div className="grid min-h-[480px] grid-cols-1 md:grid-cols-[200px_1fr]">
            <aside className="hidden border-r border-line bg-soft/60 p-4 md:block">
              <div className="mb-6 flex items-center gap-2 text-sm font-semibold text-fg">
                <LogoMark className="size-5 text-primary" /> JustAI
              </div>
              <ul className="space-y-1 text-sm">
                {sidebar.map((item) => (
                  <li
                    key={item.label}
                    className={`rounded-lg px-3 py-2 ${item.active ? "bg-card font-medium text-fg shadow-card" : "text-muted"}`}
                  >
                    {item.label}
                  </li>
                ))}
              </ul>
              <div className="mt-8 space-y-2">
                {[70, 55, 80, 45].map((w, i) => (
                  <div key={i} className="h-2 rounded bg-line-strong" style={{ width: `${w}%` }} />
                ))}
              </div>
            </aside>

            <div className="flex flex-col p-4 sm:p-6">
              <div className="mb-5 flex items-center justify-between text-xs text-subtle">
                <span className="rounded-md border border-line px-2.5 py-1">Workspace-Modell · vLLM</span>
                <span className="hidden sm:inline">Release-Planung</span>
              </div>

              <div className="flex-1 space-y-4 text-sm">
                <AnimatePresence>
                  {phase >= 1 && (
                    <Bubble key="user" side="right">
                      Fasse die offenen Merge Requests für Release 2.4 zusammen und poste das in ~release.
                    </Bubble>
                  )}
                  {phase >= 2 && (
                    <ToolCard
                      key="tool-git"
                      server="GitLab"
                      tool="list_merge_requests"
                      args='{ milestone: "2.4", state: "opened" }'
                      approved={phase >= 3}
                    />
                  )}
                  {phase >= 4 && (
                    <Bubble key="answer" side="left">
                      {answer.slice(0, chars)}
                      {chars < answer.length && <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-primary" />}
                    </Bubble>
                  )}
                  {phase >= 5 && (
                    <ToolCard
                      key="tool-mm"
                      server="Mattermost"
                      tool="post_message"
                      args='{ channel: "release" }'
                      approved={phase >= 6}
                    />
                  )}
                  {phase >= 7 && (
                    <motion.div
                      key="done"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="flex flex-wrap gap-2 text-xs"
                    >
                      {["!412", "!415", "!418", "~release"].map((s) => (
                        <span key={s} className="rounded-md border border-line bg-paper px-2 py-1 font-mono text-muted">
                          {s}
                        </span>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="mt-6 flex items-center gap-3 rounded-xl border border-line-strong bg-card px-4 py-3 text-sm text-subtle shadow-card">
                <span className="flex-1">Nachricht an JustAI …</span>
                <span className="grid size-8 place-items-center rounded-lg bg-primary text-white">↑</span>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  )
}

function Bubble({ side, children }: { side: "left" | "right"; children: React.ReactNode }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0 }}
      className={`flex ${side === "right" ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`max-w-[85%] rounded-2xl py-2.5 leading-relaxed ${
          side === "right" ? "bg-soft px-4 text-fg" : "text-fg"
        }`}
      >
        {children}
      </div>
    </motion.div>
  )
}

function ToolCard({ server, tool, args, approved }: { server: string; tool: string; args: string; approved: boolean }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="max-w-md rounded-xl border border-line bg-paper p-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded bg-primary-soft px-1.5 py-0.5 font-medium text-primary">MCP</span>
          <span className="text-muted">{server}</span>
          <span className="font-mono text-fg">{tool}</span>
        </div>
        <AnimatePresence mode="wait">
          {approved ? (
            <motion.span
              key="ok"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="rounded-full bg-success/10 px-2 py-0.5 text-[11px] text-success"
            >
              ✓ Freigegeben
            </motion.span>
          ) : (
            <motion.span
              key="ask"
              exit={{ scale: 0.6, opacity: 0 }}
              className="rounded-full bg-amber/15 px-2 py-0.5 text-[11px] text-amber"
            >
              Freigabe nötig
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <div className="mt-2 font-mono text-[11px] text-subtle">{args}</div>
    </motion.div>
  )
}
