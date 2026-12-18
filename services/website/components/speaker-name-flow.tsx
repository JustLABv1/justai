"use client"

import { useEffect, useRef, type RefObject } from "react"

/* Port of the app's SpeakerNameFlow (services/frontend/components/speaker-name-flow.tsx):
   sources on particle rails that run into the name they led to. */

export type SourceKey = "voice" | "transcript" | "picture" | "protocol" | "person"
export type SourceState = "match" | "mismatch" | "none"
export type NameSource = { key: SourceKey; state: SourceState; name?: string; confidence?: number }

const labels: Record<SourceKey, string> = {
  voice: "Sprecherbibliothek",
  transcript: "Transkript",
  picture: "Bild",
  protocol: "Plenarprotokoll",
  person: "Von einer Person festgelegt",
}
const stateLabels: Record<SourceState, string> = {
  match: "Führte zum Namen",
  mismatch: "Nannte einen anderen Namen",
  none: "Kein Name gefunden",
}
const icons: Record<SourceKey, string> = {
  voice: "M2 10v3M6 6v11M10 3v18M14 8v7M18 5v13M22 10v3",
  transcript: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2ZM7 8h10M7 12h6",
  picture: "M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM7 15h5M15 15h2",
  protocol: "M3 21h18M5 18v-7M10 18v-7M14 18v-7M19 18v-7M3 8l9-5 9 5Z",
  person: "M11 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM3 21a8 8 0 0 1 11-7.4M14 19l2 2 5-5",
}
const marks: Record<SourceState, string> = {
  match: "M20 6 9 17l-5-5",
  mismatch: "M18 6 6 18M6 6l12 12",
  none: "M5 12h14",
}

/** Space right of the sources for their rails. */
const GUTTER = 52
const LANE = 8
const BEND = 8
const SPEED = 70

type Point = [number, number]
type Rail = { points: Point[]; state: SourceState; grains: { at: number; off: number; phase: number }[] }

/** A path as points one pixel apart, so a particle's place is a lookup. */
function walk(corners: Point[]) {
  const points: Point[] = []
  const line = (from: Point, to: Point) => {
    const steps = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1])))
    for (let i = 0; i < steps; i++)
      points.push([from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps])
  }
  let at = corners[0]
  for (let i = 1; i < corners.length - 1; i++) {
    const corner = corners[i]
    const toward = (p: Point): Point => {
      const d = Math.hypot(p[0] - corner[0], p[1] - corner[1]) || 1
      const r = Math.min(BEND, d / 2)
      return [corner[0] + ((p[0] - corner[0]) * r) / d, corner[1] + ((p[1] - corner[1]) * r) / d]
    }
    const start = toward(at)
    const end = toward(corners[i + 1])
    line(at, start)
    for (let q = 0; q < 1; q += 1 / 12)
      points.push([
        (1 - q) ** 2 * start[0] + 2 * (1 - q) * q * corner[0] + q * q * end[0],
        (1 - q) ** 2 * start[1] + 2 * (1 - q) * q * corner[1] + q * q * end[1],
      ])
    at = end
  }
  line(at, corners[corners.length - 1])
  return points
}

/**
 * Draws the rails: particles run from each source that led to the name into the
 * result and settle there, those of a source with another name scatter on the way.
 */
function useRails(
  box: RefObject<HTMLDivElement | null>,
  canvas: RefObject<HTMLCanvasElement | null>,
  states: string,
  review: boolean,
  active: boolean,
) {
  useEffect(() => {
    const root = box.current
    const target = canvas.current
    const ctx = target?.getContext("2d")
    if (!active || !root || !target || !ctx) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    const dark = window.matchMedia("(prefers-color-scheme: dark)")
    let frame = 0
    let width = 0
    let height = 0
    let rails: Rail[] = []
    let spots: { x: number; y: number; delay: number }[] = []
    const colors = { match: "", mismatch: "", none: "", result: "" }
    const started = performance.now()

    const readColors = () => {
      const css = getComputedStyle(document.documentElement)
      const read = (name: string) => css.getPropertyValue(name).trim()
      colors.match = read("--success")
      colors.mismatch = read("--red")
      colors.none = read("--subtle")
      colors.result = review ? read("--amber") : colors.match
    }

    const layout = () => {
      const dpr = window.devicePixelRatio || 1
      width = root.clientWidth
      height = root.clientHeight
      target.width = Math.round(width * dpr)
      target.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const origin = root.getBoundingClientRect()
      const place = (element: Element) => {
        const rect = element.getBoundingClientRect()
        return {
          left: rect.left - origin.left,
          top: rect.top - origin.top,
          right: rect.right - origin.left,
          bottom: rect.bottom - origin.top,
        }
      }
      const result = root.querySelector("[data-flow-result]")
      if (!result) return
      const end = place(result)
      const rows = [...root.querySelectorAll<HTMLElement>("[data-flow-source]")]
      const used = rows.filter((row) => row.dataset.flowSource !== "none")
      rails = rows.map((row) => {
        const state = row.dataset.flowSource as SourceState
        const from = place(row)
        const y = (from.top + from.bottom) / 2
        // The lowest source takes the innermost lane, so rails never cross.
        const x = from.right + 12 + (used.length - 1 - used.indexOf(row)) * LANE
        const start: Point = [from.right + 3, y]
        const points =
          state === "match"
            ? walk([start, [x, y], [x, end.top]])
            : state === "mismatch"
              ? walk([start, [x, y], [x, y + 24]])
              : walk([start, [from.right + 14, y]])
        const count = state === "match" ? points.length / 1.6 : points.length
        return {
          points,
          state,
          grains: Array.from({ length: Math.round(count) }, () => ({
            at: Math.random() * points.length,
            off: (Math.random() - 0.5) * 3.4,
            phase: Math.random() * Math.PI * 2,
          })),
        }
      })
      spots = []
      for (let x = end.left + 4; x < end.right - 3; x += 3.2)
        for (let y = end.top + 4; y < end.bottom - 3; y += 3.2) {
          const far = (end.right - x) / (end.right - end.left)
          spots.push({ x, y, delay: far * 1.1 + Math.random() * 0.5 })
        }
    }

    const draw = (now: number) => {
      const still = reduce.matches
      const elapsed = (now - started) / 1000
      ctx.clearRect(0, 0, width, height)
      let arrival = Infinity
      for (const { points, state, grains } of rails) {
        const length = points.length
        ctx.strokeStyle = ctx.fillStyle = colors[state]
        ctx.globalAlpha = state === "match" ? 0.35 : 0.28
        ctx.lineWidth = 1
        ctx.setLineDash(state === "match" ? [] : [2, 3])
        ctx.beginPath()
        points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.stroke()
        if (state === "none") continue
        if (state === "match") arrival = Math.min(arrival, length / SPEED)
        if (still) continue
        for (const grain of grains) {
          // Every particle starts at its source; from then on they keep coming.
          if (grain.at + elapsed * SPEED < length) continue
          const at = (grain.at + elapsed * SPEED) % length
          const [x, y] = points[Math.floor(at)]
          const lost = state === "mismatch" ? Math.max(0, at / length - 0.45) / 0.55 : 0
          const spread = grain.off * (1 + lost * 4)
          ctx.globalAlpha = Math.min(1, at / 8) * (0.9 - 0.9 * lost) * Math.min(1, elapsed * 2)
          ctx.fillRect(
            x + spread + Math.sin(elapsed * 2 + grain.phase) * 0.5,
            y + grain.off * (0.6 + lost * 2),
            1.5,
            1.5,
          )
        }
      }
      ctx.setLineDash([])
      ctx.fillStyle = colors.result
      const right = spots.at(-1)?.x ?? 1
      for (const spot of spots) {
        const shown = still ? 1 : Math.min(1, (elapsed - arrival - spot.delay) * 3)
        if (shown <= 0) continue
        // Denser where the rails arrive, so the name stays easy to read.
        ctx.globalAlpha = shown * (0.1 + 0.4 * (spot.x / right) ** 5)
        ctx.fillRect(spot.x, spot.y, 1.4, 1.4)
      }
      ctx.globalAlpha = 1
      if (!still) frame = requestAnimationFrame(draw)
    }

    const refresh = () => {
      readColors()
      layout()
      cancelAnimationFrame(frame)
      draw(performance.now())
    }
    refresh()
    const sizes = new ResizeObserver(refresh)
    sizes.observe(root)
    dark.addEventListener("change", refresh)
    reduce.addEventListener("change", refresh)
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      dark.removeEventListener("change", refresh)
      reduce.removeEventListener("change", refresh)
    }
  }, [box, canvas, states, review, active])
}

export function SpeakerNameFlow({
  name,
  sources,
  reason,
  review = false,
  active,
  pressed,
  onConfirm,
}: {
  name: string
  sources: NameSource[]
  reason: string
  /** A source disagrees and nobody has decided yet. */
  review?: boolean
  /** Particles only run while the card is on screen. */
  active: boolean
  pressed?: boolean
  onConfirm?: () => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useRails(boxRef, canvasRef, sources.map((s) => `${s.key}:${s.state}`).join(), review, active)

  return (
    <div ref={boxRef} className="relative">
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
      <ul className="relative flex flex-col gap-1.5" style={{ marginRight: GUTTER }}>
        {sources.map((source) => (
          <li
            key={source.key}
            data-flow-source={source.state}
            className={`rounded-lg border px-3 py-2 text-sm ${
              source.state === "match"
                ? "border-success/40 bg-success/10"
                : source.state === "mismatch"
                  ? "border-red/40 bg-red/10"
                  : "border-dashed border-line-strong text-muted"
            }`}
          >
            <div className="flex items-center gap-3">
              <Icon path={icons[source.key]} className="size-4 text-muted" />
              <div className="min-w-0 flex-1">
                <div className="text-xs text-muted">
                  {labels[source.key]}
                  {source.confidence ? ` · ${source.confidence} %` : ""}
                </div>
                <div>{source.name ?? stateLabels.none}</div>
              </div>
              <span role="img" aria-label={stateLabels[source.state]}>
                <Icon
                  path={marks[source.state]}
                  className={`size-3.5 ${
                    source.state === "match" ? "text-success" : source.state === "mismatch" ? "text-red" : "text-subtle"
                  }`}
                />
              </span>
            </div>
            {source.key === "picture" && source.name && <Frame name={source.name} />}
          </li>
        ))}
      </ul>
      <div
        data-flow-result
        className={`relative mt-3 rounded-lg border px-4 py-3 ${review ? "border-amber/50" : "border-success/50"}`}
      >
        <div className="font-semibold text-fg">{name}</div>
        <div className="mt-0.5 max-w-[22rem] text-sm text-muted">{reason}</div>
        {onConfirm && (
          <button
            type="button"
            onClick={onConfirm}
            className={`mt-3 flex items-center gap-2 rounded-lg border border-line-strong px-3 py-1.5 text-sm font-medium text-fg transition duration-200 hover:bg-soft ${
              pressed ? "scale-95 bg-soft ring-2 ring-primary/40" : "bg-card"
            }`}
          >
            <Icon path={marks.match} className="size-3.5" />
            Ja, der Name stimmt
          </button>
        )}
      </div>
    </div>
  )
}

/** A drawn video frame with a name printed into it; no real recording. */
function Frame({ name }: { name: string }) {
  return (
    <div aria-hidden className="relative mt-2 h-20 overflow-hidden rounded-md bg-[#26313f]">
      <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,#2c3a4b_0_28px,#384a5f_28px_40px)]" />
      <svg viewBox="0 0 64 80" className="absolute inset-x-0 bottom-0 mx-auto h-full" fill="#8fa3b8">
        <circle cx="32" cy="27" r="13" />
        <path d="M0 80c0-24 12-36 32-36s32 12 32 36Z" />
      </svg>
      <span className="absolute bottom-2 left-2 rounded-sm bg-white px-2 py-0.5 text-xs font-semibold text-[#202020]">
        {name}
      </span>
    </div>
  )
}

function Icon({ path, className }: { path: string; className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={path} />
    </svg>
  )
}
