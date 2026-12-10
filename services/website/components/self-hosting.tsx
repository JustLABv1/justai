"use client"

import { motion, useInView } from "motion/react"
import { useEffect, useRef, useState } from "react"
import { Reveal } from "./section"
import { INSTALL_URL } from "./links"

const variants = {
  compose: {
    label: "Docker Compose",
    lines: [
      { cmd: "git clone https://github.com/JustLABv1/justai && cd justai/deploy/compose" },
      { cmd: "cp .env.example .env   # Secrets, Origin, OIDC eintragen" },
      { cmd: "docker compose up -d" },
      { out: "✔ justai-postgres   Started" },
      { out: "✔ justai-backend    Started" },
      { out: "✔ justai-frontend   Started" },
      { ok: "JustAI läuft – öffne /setup für die Ersteinrichtung." },
    ],
  },
  helm: {
    label: "Kubernetes (Helm)",
    lines: [
      { cmd: "helm upgrade --install justai ./charts/justai \\" },
      { cmd: "    --set secrets.existingSecret=justai-secrets \\" },
      { cmd: "    --set ingress.hosts[0].host=ai.example.org" },
      { out: "Release \"justai\" has been upgraded. Happy Helming!" },
      { out: "STATUS: deployed" },
      { ok: "Frontend zustandslos · Backend skaliert horizontal" },
    ],
  },
} as const

type Key = keyof typeof variants

export function SelfHosting() {
  const [tab, setTab] = useState<Key>("compose")
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.4 })
  const [shown, setShown] = useState(0)
  const [typed, setTyped] = useState(0)
  const lines = variants[tab].lines

  useEffect(() => {
    setShown(0)
    setTyped(0)
  }, [tab])

  useEffect(() => {
    if (!inView || shown >= lines.length) return
    const line = lines[shown]
    const text = "cmd" in line ? line.cmd : ""
    if ("cmd" in line && typed < text.length) {
      const id = setTimeout(() => setTyped((t) => t + 2), 14)
      return () => clearTimeout(id)
    }
    const id = setTimeout(() => {
      setShown((s) => s + 1)
      setTyped(0)
    }, "cmd" in line ? 250 : 380)
    return () => clearTimeout(id)
  }, [inView, shown, typed, lines])

  return (
    <section id="self-hosting" className="relative px-4 py-28 sm:px-6">
      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1fr_1.15fr]">
        <Reveal>
          <div className="text-sm font-medium tracking-wider text-primary uppercase">Self-Hosting</div>
          <h2 className="mt-4 text-4xl font-semibold tracking-tight text-fg sm:text-5xl">
            In Minuten installiert. <span className="text-subtle">Für immer deins.</span>
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-muted">
            Container-Images auf GHCR, Docker Compose für den schnellen Start und ein Helm-Chart für Kubernetes. Eine
            Einrichtungsseite führt durch Workspace, Anmeldung per OIDC und den ersten KI-Endpunkt.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-muted">
            {[
              "Lokales Admin-Konto, OIDC-Anbieter optional",
              "Komplettes Backup & Restore aus der Oberfläche",
              "Läuft auch vollständig ohne Cloud – mit Ollama oder vLLM",
            ].map((item) => (
              <li key={item} className="flex gap-3">
                <span className="text-success">✓</span>
                {item}
              </li>
            ))}
          </ul>
          <a href={INSTALL_URL} className="mt-8 inline-flex items-center gap-2 font-medium text-primary hover:underline">
            Installationsanleitung lesen →
          </a>
        </Reveal>

        <Reveal>
          <div ref={ref} className="overflow-hidden rounded-2xl border border-line-strong bg-[#141414] shadow-[0_30px_80px_-30px_rgb(0_0_0/0.45)]">
            <div className="flex items-center gap-1 border-b border-white/10 px-3 pt-3">
              {(Object.keys(variants) as Key[]).map((key) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={`relative rounded-t-lg px-4 py-2 text-xs transition-colors ${
                    tab === key ? "text-[#f5f5f5]" : "text-[#8a8a8a] hover:text-[#d0d0d0]"
                  }`}
                >
                  {variants[key].label}
                  {tab === key && (
                    <motion.span layoutId="tab" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-[#2675ff]" />
                  )}
                </button>
              ))}
            </div>
            <div className="min-h-[280px] overflow-x-auto p-5 font-mono text-[12px] leading-7 sm:text-[13px]">
              {lines.slice(0, shown + 1).map((line, i) => {
                const current = i === shown
                if ("cmd" in line) {
                  const text = current ? line.cmd.slice(0, typed) : line.cmd
                  return (
                    <div key={`${tab}-${i}`} className="whitespace-pre text-[#f5f5f5]">
                      <span className="text-[#5ec9b7]">❯ </span>
                      {text}
                      {current && <span className="ml-px inline-block h-4 w-2 translate-y-0.5 animate-pulse bg-white/70" />}
                    </div>
                  )
                }
                if (current) return null
                return (
                  <motion.div
                    key={`${tab}-${i}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className={"ok" in line ? "text-[#669eff]" : "text-[#8a8a8a]"}
                  >
                    {"ok" in line ? `→ ${line.ok}` : line.out}
                  </motion.div>
                )
              })}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
