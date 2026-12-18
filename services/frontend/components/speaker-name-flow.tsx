"use client"

import {
  AudioLines,
  Check,
  CircleDashed,
  Landmark,
  MessageSquareText,
  Minus,
  ScanFace,
  UserPen,
  X,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useRef, type ReactNode, type RefObject } from "react"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import {
  speakerNameFlow,
  type NameFlow,
  type NameSource,
  type NameSourceKey,
  type NameSourceState,
} from "@/lib/speaker-names"
import type { TranscriptionSpeaker } from "@/lib/types"
import { cn } from "@/lib/utils"

const icons: Record<NameSourceKey, LucideIcon> = {
  voice: AudioLines,
  transcript: MessageSquareText,
  picture: ScanFace,
  protocol: Landmark,
  person: UserPen,
}
const marks: Record<NameSourceState, LucideIcon> = {
  match: Check,
  mismatch: X,
  open: CircleDashed,
  none: Minus,
}

/** Space right of the sources for their rails. */
const GUTTER = 52
const LANE = 8
const BEND = 8
const SPEED = 70

type Point = [number, number]

/** A path as points one pixel apart, so a particle's place is a lookup. */
function walk(corners: Point[]) {
  const points: Point[] = []
  const line = (from: Point, to: Point) => {
    const steps = Math.max(
      1,
      Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]))
    )
    for (let i = 0; i < steps; i++)
      points.push([
        from[0] + ((to[0] - from[0]) * i) / steps,
        from[1] + ((to[1] - from[1]) * i) / steps,
      ])
  }
  let at = corners[0]
  for (let i = 1; i < corners.length - 1; i++) {
    const corner = corners[i]
    const next = corners[i + 1]
    const toward = (p: Point): Point => {
      const d = Math.hypot(p[0] - corner[0], p[1] - corner[1]) || 1
      const r = Math.min(BEND, d / 2)
      return [
        corner[0] + ((p[0] - corner[0]) * r) / d,
        corner[1] + ((p[1] - corner[1]) * r) / d,
      ]
    }
    const start = toward(at)
    const end = toward(next)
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

type Rail = {
  points: Point[]
  state: NameSourceState
  grains: { at: number; off: number; phase: number }[]
}

/**
 * Draws the rails: particles run from each source that led to the name into the
 * result and settle there, those of a source with another name scatter on the way.
 */
function useRails(
  box: RefObject<HTMLDivElement | null>,
  canvas: RefObject<HTMLCanvasElement | null>,
  states: string,
  review: boolean
) {
  useEffect(() => {
    const root = box.current
    const target = canvas.current
    const ctx = target?.getContext("2d")
    if (!root || !target || !ctx) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    let frame = 0
    let width = 0
    let height = 0
    let rails: Rail[] = []
    let spots: { x: number; y: number; delay: number }[] = []
    const colors = { match: "", mismatch: "", open: "", none: "", result: "" }
    const started = performance.now()

    const readColors = () => {
      const css = getComputedStyle(document.documentElement)
      const read = (name: string) => css.getPropertyValue(name).trim()
      colors.match = read("--success")
      colors.mismatch = read("--destructive")
      colors.open = colors.none = read("--muted-foreground")
      colors.result = review ? read("--warning") : colors.match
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
        // The card opens with a scale animation; measure against its full size.
        const scale = origin.width / width || 1
        return {
          left: (rect.left - origin.left) / scale,
          top: (rect.top - origin.top) / scale,
          right: (rect.right - origin.left) / scale,
          bottom: (rect.bottom - origin.top) / scale,
        }
      }
      const result = root.querySelector("[data-flow-result]")
      if (!result) return
      const end = place(result)
      const rows = [...root.querySelectorAll<HTMLElement>("[data-flow-source]")]
      const used = rows.filter((row) =>
        ["match", "mismatch"].includes(row.dataset.flowSource!)
      )
      rails = rows.map((row) => {
        const state = row.dataset.flowSource as NameSourceState
        const from = place(row)
        const y = (from.top + from.bottom) / 2
        // The lowest source takes the innermost lane, so rails never cross.
        const lane = used.length - 1 - used.indexOf(row)
        const x = from.right + 12 + lane * LANE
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
      if (!rails.some((rail) => rail.state === "match")) return
      for (let x = end.left + 4; x < end.right - 3; x += 3.2)
        for (let y = end.top + 4; y < end.bottom - 3; y += 3.2) {
          const far = (end.right - x) / (end.right - end.left)
          spots.push({ x, y, delay: far * 1.1 + Math.random() * 0.5 })
        }
    }

    const draw = (now: number) => {
      frame = 0
      const still = reduce.matches
      const elapsed = (now - started) / 1000
      ctx.clearRect(0, 0, width, height)
      let arrival = Infinity
      for (const rail of rails) {
        const { points, state } = rail
        const length = points.length
        ctx.strokeStyle = ctx.fillStyle = colors[state]
        ctx.globalAlpha = state === "match" ? 0.35 : 0.28
        ctx.lineWidth = 1
        ctx.setLineDash(state === "match" ? [] : [2, 3])
        ctx.beginPath()
        points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.stroke()
        if (state !== "match" && state !== "mismatch") continue
        if (state === "match") arrival = Math.min(arrival, length / SPEED)
        if (still) continue
        for (const grain of rail.grains) {
          // Every particle starts at its source; from then on they keep coming.
          if (grain.at + elapsed * SPEED < length) continue
          const at = (grain.at + elapsed * SPEED) % length
          const [x, y] = points[Math.floor(at)]
          const lost =
            state === "mismatch" ? Math.max(0, at / length - 0.45) / 0.55 : 0
          const spread = grain.off * (1 + lost * 4)
          ctx.globalAlpha =
            Math.min(1, at / 8) * (0.9 - 0.9 * lost) * Math.min(1, elapsed * 2)
          ctx.fillRect(
            x + spread + Math.sin(elapsed * 2 + grain.phase) * 0.5,
            y + grain.off * (0.6 + lost * 2),
            1.5,
            1.5
          )
        }
      }
      ctx.setLineDash([])
      ctx.fillStyle = colors.result
      const right = Math.max(...spots.map((s) => s.x), 1)
      for (const spot of spots) {
        const shown = still
          ? 1
          : Math.min(1, (elapsed - arrival - spot.delay) * 3)
        if (shown <= 0) continue
        // Denser where the rails arrive, so the name stays easy to read.
        ctx.globalAlpha = shown * (0.1 + 0.4 * (spot.x / right) ** 5)
        ctx.fillRect(spot.x, spot.y, 1.4, 1.4)
      }
      ctx.globalAlpha = 1
      if (
        !still &&
        rails.some((r) => r.state === "match" || r.state === "mismatch")
      )
        frame = requestAnimationFrame(draw)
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
    const theme = new MutationObserver(refresh)
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"],
    })
    reduce.addEventListener("change", refresh)
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      theme.disconnect()
      reduce.removeEventListener("change", refresh)
    }
  }, [box, canvas, states, review])
}

/**
 * How a speaker got its name: the sources on rails that run into the result.
 * Green led to the name, red gave another one, the rest gave nothing.
 */
export function SpeakerNameFlow({
  speaker,
  sitting,
  busy,
  onConfirm,
  onDiscard,
  onUse,
  picture,
}: {
  speaker: TranscriptionSpeaker
  sitting: boolean
  busy?: boolean
  /** Keeps the name although a source disagrees; left out for readers. */
  onConfirm?: () => void
  /** Rejects the name suggested for a speaker without one. */
  onDiscard?: () => void
  /** Takes a source's name for the speaker; left out for readers. */
  onUse?: (source: NameSource) => void
  /** Shows the picture a name was read from. */
  picture?: (source: NameSource) => ReactNode
}) {
  const { t } = useTranslations()
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const flow = speakerNameFlow(speaker, sitting)
  // A person and the plenary protocol have the last word.
  const review =
    flow.mismatches > 0 &&
    flow.reason !== "person" &&
    flow.reason !== "protocol"
  useRails(
    boxRef,
    canvasRef,
    flow.sources.map((s) => `${s.key}:${s.state}`).join(),
    review
  )

  const labels: Record<NameSourceKey, string> = {
    voice: t("Speaker library"),
    transcript: t("Transcript"),
    picture: t("Picture"),
    protocol: t("Plenary protocol"),
    person: t("Set by a person"),
  }
  const stateLabels: Record<NameSourceState, string> = {
    match: t("Led to the name"),
    mismatch: t("Gave another name"),
    open: t("Not certain enough"),
    none: t("No name found"),
  }

  return (
    <section aria-label={t("How the name was found")}>
      <p className="mb-2 text-xs font-medium">{t("How the name was found")}</p>
      <div className="relative flex flex-col gap-1.5" ref={boxRef}>
        <canvas
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full"
          ref={canvasRef}
        />
        <ul
          className="relative flex flex-col gap-1.5"
          style={{ marginRight: GUTTER }}
        >
          {flow.sources.map((source) => {
            const Icon = icons[source.key]
            const Mark = marks[source.state]
            return (
              <li
                className={cn(
                  "flex min-h-10 flex-col justify-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs",
                  source.state === "match" && "border-success/40 bg-success/10",
                  source.state === "mismatch" &&
                    "border-destructive/40 bg-destructive/10",
                  source.state === "open" && "bg-muted/40",
                  source.state === "none" &&
                    "border-dashed text-muted-foreground"
                )}
                data-flow-source={source.state}
                key={source.key}
                title={source.evidence || undefined}
              >
                <div className="flex items-center gap-2.5">
                  <Icon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {labels[source.key]}
                      {source.confidence
                        ? ` · ${Math.round(source.confidence * 100)} %`
                        : ""}
                    </span>
                    <span className="block break-words">
                      {source.name ?? stateLabels.none}
                    </span>
                  </span>
                  {onUse &&
                  (source.state === "mismatch" || source.state === "open") ? (
                    <Button
                      className="h-7 px-2 text-xs"
                      disabled={busy}
                      onClick={() => onUse(source)}
                      size="sm"
                      variant={source.state === "open" ? "default" : "ghost"}
                    >
                      {t("Use")}
                    </Button>
                  ) : null}
                  <Mark
                    aria-label={stateLabels[source.state]}
                    className={cn(
                      "size-3.5 shrink-0 text-muted-foreground",
                      source.state === "match" && "text-success",
                      source.state === "mismatch" && "text-destructive"
                    )}
                    role="img"
                  />
                </div>
                {source.key === "transcript" &&
                source.evidence &&
                (source.state === "open" || source.state === "mismatch") ? (
                  <p className="line-clamp-3 text-[11px] text-muted-foreground">
                    {source.evidence}
                  </p>
                ) : null}
                {source.key === "picture" && source.name
                  ? picture?.(source)
                  : null}
              </li>
            )
          })}
        </ul>
        <div
          className={cn(
            "relative mt-3 flex flex-col gap-0.5 rounded-lg border px-3 py-2.5",
            review
              ? "border-warning/50"
              : flow.matches === 0
                ? "border-dashed"
                : "border-success/50"
          )}
          data-flow-result
        >
          <span className="truncate text-sm font-semibold">
            {speaker.displayName?.trim() || t("No name yet")}
          </span>
          <span className="text-xs text-muted-foreground">
            <FlowReason flow={flow} review={review} ask={Boolean(onConfirm)} />
          </span>
          {review && onConfirm ? (
            <Button
              className="mt-2 self-start"
              disabled={busy}
              onClick={onConfirm}
              size="sm"
              variant="secondary"
            >
              <Check data-icon="inline-start" />
              {t("Yes, the name is right")}
            </Button>
          ) : null}
          {flow.reason === "open" && onDiscard ? (
            <Button
              className="mt-2 self-start"
              disabled={busy}
              onClick={onDiscard}
              size="sm"
              variant="secondary"
            >
              <X data-icon="inline-start" />
              {t("Dismiss suggestion")}
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  )
}

function FlowReason({
  flow,
  review,
  ask,
}: {
  flow: NameFlow
  review: boolean
  ask: boolean
}) {
  const { t } = useTranslations()
  const reasons: Record<NameFlow["reason"], string> = {
    person: t("A person set this name."),
    protocol: t("The plenary protocol settles the name."),
    agree: t("{value0} sources give the same name.", {
      value0: flow.matches,
    }),
    single: t("One source gave this name."),
    unknown: t("It was not recorded where this name comes from."),
    open: flow.sources.some((source) => source.state === "open")
      ? t("No source is certain enough. Choose a name if it is right.")
      : t("No source found a name."),
  }
  return (
    <>
      {reasons[flow.reason]}
      {review ? ` ${t("Another source disagrees.")}` : null}
      {review && ask ? ` ${t("Is the name right?")}` : null}
    </>
  )
}
