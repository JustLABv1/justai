"use client"

import { Reveal, SectionHeading } from "./section"

type Node = { id: string; x: number; y: number; w: number; label: string; sub: string; accent?: boolean; dashed?: boolean }

const H = 64
const nodes: Node[] = [
  { id: "browser", x: 20, y: 188, w: 150, label: "Browser", sub: "Web · Mobil · API" },
  { id: "ingress", x: 230, y: 188, w: 150, label: "Ingress / nginx", sub: "eine Origin" },
  { id: "frontend", x: 450, y: 90, w: 170, label: "Frontend", sub: "Next.js", accent: true },
  { id: "backend", x: 450, y: 286, w: 170, label: "Backend", sub: "Go · SSE · Worker", accent: true },
  { id: "ai", x: 720, y: 30, w: 230, label: "KI-Endpunkte", sub: "Cloud oder On-Prem" },
  { id: "mcp", x: 720, y: 130, w: 230, label: "MCP-Server", sub: "mit Freigabe" },
  { id: "db", x: 720, y: 230, w: 230, label: "PostgreSQL + pgvector", sub: "Daten · Wissen · Jobs" },
  { id: "opt", x: 720, y: 330, w: 230, label: "pyannote · Code-Runner", sub: "optional", dashed: true },
]

const byId = Object.fromEntries(nodes.map((n) => [n.id, n]))

function edge(a: string, b: string) {
  const s = byId[a]
  const t = byId[b]
  const x1 = s.x + s.w
  const y1 = s.y + H / 2
  const x2 = t.x
  const y2 = t.y + H / 2
  const mx = (x1 + x2) / 2
  return `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`
}

const edges = [
  ["browser", "ingress"],
  ["ingress", "frontend"],
  ["ingress", "backend"],
  ["backend", "ai"],
  ["backend", "mcp"],
  ["backend", "db"],
  ["backend", "opt"],
].map(([a, b]) => edge(a, b))

export function Architecture() {
  return (
    <section id="architektur" className="relative px-4 py-28 sm:px-6">
      <SectionHeading
        eyebrow="Architektur"
        title="Schlank gebaut. Offen dokumentiert."
        text="Ein Go-Backend, ein Next.js-Frontend und PostgreSQL – mehr braucht es nicht. Schlüssel und Zugangsdaten bleiben verschlüsselt auf dem Server, Streams laufen über wiederaufnehmbare Server-Sent Events."
      />
      <Reveal className="mx-auto mt-16 max-w-6xl">
        <div className="card overflow-x-auto p-4 sm:p-8">
          <svg viewBox="0 0 970 420" className="h-auto w-full min-w-[720px]" role="img" aria-label="Architekturdiagramm von JustAI">
            <defs>
            </defs>

            {edges.map((d, i) => (
              <g key={i}>
                <path d={d} fill="none" stroke="var(--line-strong)" strokeWidth="1.5" />
                <circle r="3.5" fill="var(--primary)">
                  <animateMotion dur={`${2.4 + (i % 3) * 0.5}s`} begin={`${i * 0.35}s`} repeatCount="indefinite" path={d} />
                </circle>
              </g>
            ))}

            {nodes.map((n) => (
              <g key={n.id}>
                <rect
                  x={n.x}
                  y={n.y}
                  width={n.w}
                  height={H}
                  rx="14"
                  fill="var(--card)"
                  stroke={n.accent ? "var(--primary)" : "var(--line-strong)"}
                  strokeWidth={n.accent ? 1.5 : 1}
                  strokeDasharray={n.dashed ? "5 5" : undefined}
                />
                <text x={n.x + 18} y={n.y + 28} fill="var(--fg)" fontSize="15" fontWeight="600">
                  {n.label}
                </text>
                <text x={n.x + 18} y={n.y + 47} fill="var(--subtle)" fontSize="12">
                  {n.sub}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </Reveal>
      <div className="mx-auto mt-10 grid max-w-6xl gap-4 sm:grid-cols-3">
        {[
          ["Verschlüsselt", "Provider-Schlüssel, MCP-Zugangsdaten und Stream-Adressen liegen verschlüsselt im Backend."],
          ["Skalierbar", "Zustandsloses Frontend, Backend-Replikas mit Jobs in PostgreSQL. Helm-Chart inklusive."],
          ["Nachvollziehbar", "AGPL-3.0: Jede Zeile Code ist öffentlich, prüfbar und anpassbar."],
        ].map(([title, text], i) => (
          <Reveal key={title} delay={i * 0.08}>
            <div className="card h-full p-5">
              <div className="font-medium text-fg">{title}</div>
              <div className="mt-1.5 text-sm leading-relaxed text-muted">{text}</div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}
