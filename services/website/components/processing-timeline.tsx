"use client"

// Port of services/frontend/components/processing-timeline.tsx (drawing and
// merge logic unchanged). Labels arrive already in German; colors come from
// the website tokens.
import { useEffect, useMemo, useRef, useState } from "react"
import type { TimelineLane, TimelineModel } from "./processing-timeline-model"

const t = (text: string, values?: { value0?: string | number }) =>
  text.replace("{value0}", String(values?.value0 ?? ""))

const TOP = 2
const LANE_H = 16
const LANE_GAP = 6
const LABEL_H = 24
const TRACK_H = 20
const BOTTOM = 2
const SEG_GAP = 3
const PARTICLE_FLIGHT = 0.9
const PARTICLE_STAGGER = 0.55
const MERGE_TOTAL = PARTICLE_FLIGHT + PARTICLE_STAGGER + 0.2

type Particle = {
  sx: number
  sy: number
  tx: number
  /** Distance from the bottom edge, so a height change cannot move the landing spot. */
  tb: number
  delay: number
  jx: number
  jy: number
}

type Merge = {
  key: string
  lanes: TimelineLane[]
  t0: number
  particles: Particle[]
}

type Colors = {
  foreground: string
  muted: string
  mutedForeground: string
  primary: string
  destructive: string
  font: string
}

type Text = {
  lanes: string[]
  active: string
  detail: string
  failed: boolean
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
const ease = (q: number) =>
  q < 0.5 ? 4 * q * q * q : 1 - (-2 * q + 2) ** 3 / 2
const laneArea = (count: number) =>
  count ? count * (LANE_H + LANE_GAP) + 4 : 0
const heightFor = (lanes: number, showActiveLabel: boolean) =>
  TOP + laneArea(lanes) + (showActiveLabel ? LABEL_H : 0) + TRACK_H + BOTTOM

/**
 * A run of processing steps as one track. While a step does several things at
 * once, its lanes are drawn above the track; when they are done they dissolve
 * into particles that settle into that step's part of the track.
 */
export function ProcessingTimeline({
  model,
  className,
  label,
  showActiveLabel = true,
}: {
  model: TimelineModel
  className?: string
  /** Accessible summary; the drawing itself is decorative. */
  label?: string
  showActiveLabel?: boolean
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const modelRef = useRef(model)
  const textRef = useRef<Text>({
    lanes: [],
    active: "",
    detail: "",
    failed: false,
  })
  const kickRef = useRef<() => void>(() => {})
  const prevRef = useRef<TimelineModel | null>(null)
  const mergeRef = useRef<Merge | null>(null)
  const mergedRef = useRef(new Set<string>())
  const shownRef = useRef(new Map<string, number>())
  // The drawing loop owns the height after mount, so React never resets it mid-merge.
  const [initialHeight] = useState(() =>
    heightFor(model.lanes?.length ?? 0, showActiveLabel)
  )

  const text = useMemo<Text>(() => {
    const active =
      model.segments.find((segment) => segment.state === "active") ??
      model.segments.find((segment) => segment.state === "failed")
    const fusingNow = model.fusing && model.fusingLabel
    return {
      lanes: (model.lanes ?? []).map((lane) =>
        t(lane.label, { value0: lane.index ?? "" })
      ),
      active:
        showActiveLabel && active
          ? fusingNow && active.key === model.laneStepKey
            ? t(model.fusingLabel!)
            : t(active.label)
          : "",
      detail:
        !showActiveLabel || !active
          ? ""
          : active.state === "failed"
            ? t("Erfordert Aufmerksamkeit")
            : active.detail
              ? active.detail
              : active.progress !== null && !model.fusing
                ? `${Math.round(active.progress * 100)} %`
                : t("In Bearbeitung"),
      failed: active?.state === "failed",
    }
  }, [model, showActiveLabel, t])

  // Start a merge when lanes report they are combining, or when the step that
  // owned them finished before a poll caught the combining phase.
  useEffect(() => {
    const prev = prevRef.current
    const merged = mergedRef.current
    const start = (key: string, lanes: TimelineLane[]) => {
      merged.add(key)
      mergeRef.current = {
        key,
        lanes: lanes.map((lane) => ({
          ...lane,
          label: t(lane.label, { value0: lane.index ?? "" }),
          value: 1,
        })),
        t0: performance.now() / 1000,
        particles: [],
      }
    }
    if (model.lanes && model.laneStepKey) {
      if (model.fusing && !merged.has(model.laneStepKey))
        start(model.laneStepKey, model.lanes)
      else if (!model.fusing && merged.has(model.laneStepKey))
        merged.delete(model.laneStepKey) // retried: draw the lanes again
    } else if (
      prev?.lanes &&
      prev.laneStepKey &&
      !merged.has(prev.laneStepKey)
    ) {
      const owner = model.segments.find((s) => s.key === prev.laneStepKey)
      if (owner?.state === "completed") start(prev.laneStepKey, prev.lanes)
    }
    prevRef.current = model
    modelRef.current = model
    textRef.current = text
    kickRef.current()
  }, [model, t, text])

  useEffect(() => {
    const box = boxRef.current
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!box || !canvas || !ctx) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    let colors: Colors | null = null
    let pattern: CanvasPattern | null = null
    let width = 0
    let height = 0
    let frame = 0
    let last = performance.now()

    const readColors = () => {
      const css = getComputedStyle(document.documentElement)
      const v = (name: string) => css.getPropertyValue(name).trim()
      colors = {
        foreground: v("--fg"),
        muted: v("--soft"),
        mutedForeground: v("--subtle"),
        primary: v("--primary"),
        destructive: v("--rose") || v("--primary"),
        font: getComputedStyle(box).fontFamily,
      }
      const dpr = window.devicePixelRatio || 1
      const tile = document.createElement("canvas")
      tile.width = tile.height = Math.round(4 * dpr)
      const g = tile.getContext("2d")
      if (g) {
        g.globalAlpha = 0.35
        g.fillStyle = colors.mutedForeground
        g.fillRect(0, 0, Math.max(1, dpr), Math.max(1, dpr))
      }
      pattern = ctx.createPattern(tile, "repeat")
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      width = rect.width
      height = rect.height
      const w = Math.round(width * dpr)
      const h = Math.round(height * dpr)
      if (canvas.width === w && canvas.height === h) return kick()
      // Resizing clears the canvas; paint again before the browser shows it
      // empty, or the track blinks while the lane area collapses.
      canvas.width = w
      canvas.height = h
      if (frame) cancelAnimationFrame(frame)
      draw(performance.now())
    }

    const rr = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath()
      ctx.roundRect(
        x,
        y,
        Math.max(0, w),
        h,
        Math.max(0, Math.min(r, w / 2, h / 2))
      )
    }

    const segmentRects = (m: TimelineModel) => {
      const total = m.segments.reduce((sum, s) => sum + s.weight, 0) || 1
      const gap = Math.min(
        SEG_GAP,
        width / (2 * Math.max(1, m.segments.length))
      )
      const avail = width - gap * Math.max(0, m.segments.length - 1)
      let x = 0
      const y = height - BOTTOM - TRACK_H
      return m.segments.map((s) => {
        const w = (avail * s.weight) / total
        const rect = { key: s.key, x, y, w, h: TRACK_H }
        x += w + gap
        return rect
      })
    }

    const laneY = (index: number) => TOP + index * (LANE_H + LANE_GAP)

    const smooth = (key: string, target: number, dt: number) => {
      const shown = shownRef.current
      const current = shown.get(key) ?? target
      const next =
        Math.abs(target - current) < 0.002
          ? target
          : current + (target - current) * Math.min(1, dt * 5)
      shown.set(key, next)
      return next
    }

    const seedParticles = (merge: Merge, m: TimelineModel) => {
      const target = segmentRects(m).find((r) => r.key === merge.key)
      if (!target || reduce.matches) return
      const spots: Array<[number, number]> = []
      for (let y = target.y + 3; y < target.y + target.h - 2; y += 2.6)
        for (let x = target.x + 3; x < target.x + target.w - 2; x += 2.6)
          spots.push([x, y])
      if (!spots.length) return
      for (let i = spots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[spots[i], spots[j]] = [spots[j], spots[i]]
      }
      const count = Math.min(1400, Math.max(spots.length, 600))
      for (let k = 0; k < count; k++) {
        const lane = k % merge.lanes.length
        const sx = Math.random() * width
        const [tx, ty] = spots[k % spots.length]
        merge.particles.push({
          sx,
          sy: laneY(lane) + Math.random() * LANE_H,
          tx,
          tb: height - ty,
          delay: (sx / Math.max(1, width)) * 0.4 + Math.random() * 0.15,
          jx: (Math.random() - 0.5) * 60,
          jy: (Math.random() - 0.5) * 30,
        })
      }
    }

    const draw = (now: number) => {
      frame = 0
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const sec = now / 1000
      const m = modelRef.current
      const text = textRef.current
      const c = colors
      if (!c || !width) return
      let animating = false

      // Keep the lane area while a merge is still dissolving its lanes.
      let merge = mergeRef.current
      const owner = merge && m.segments.find((s) => s.key === merge!.key)
      if (
        merge &&
        (!owner || owner.state !== "active") &&
        sec - merge.t0 > MERGE_TOTAL
      ) {
        mergeRef.current = merge = null
      }
      const merging = merge !== null && sec - merge.t0 <= MERGE_TOTAL
      const laneCount = merging
        ? merge!.lanes.length
        : m.lanes && !(merge && merge.key === m.laneStepKey)
          ? m.lanes.length
          : 0
      const wanted = `${heightFor(laneCount, showActiveLabel)}px`
      if (box.style.height !== wanted) box.style.height = wanted

      const dpr = window.devicePixelRatio || 1
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      ctx.textBaseline = "middle"

      // Lanes, fading in when they appear and dissolving once merged.
      const lanes = merge ? merge.lanes : laneCount ? m.lanes! : []
      const laneNames = merge ? merge.lanes.map((l) => l.label) : text.lanes
      if (merge && !merge.particles.length && !reduce.matches)
        seedParticles(merge, m)
      const laneAlpha = merge
        ? 1 - clamp01((sec - merge.t0) / (reduce.matches ? 0.6 : 0.3))
        : smooth("lanes", 1, dt)
      if (!lanes.length) shownRef.current.set("lanes", 0)
      if (laneAlpha > 0) {
        ctx.font = `500 11px ${c.font}`
        lanes.forEach((lane, index) => {
          const y = laneY(index)
          const value = merge ? 1 : smooth(`lane:${lane.id}`, lane.value, dt)
          if (value !== lane.value) animating = true
          ctx.globalAlpha = laneAlpha
          rr(0, y, width, LANE_H, 5)
          ctx.fillStyle = c.muted
          ctx.fill()
          if (pattern) {
            ctx.fillStyle = pattern
            ctx.fill()
          }
          if (value > 0) {
            rr(0, y, width * value, LANE_H, 5)
            ctx.globalAlpha = laneAlpha * (lane.tone === "source" ? 0.22 : 0.3)
            ctx.fillStyle = lane.tone === "source" ? c.foreground : c.primary
            ctx.fill()
            ctx.globalAlpha = laneAlpha
            if (value < 1) {
              ctx.fillStyle = c.primary
              ctx.fillRect(width * value - 1, y - 2, 2, LANE_H + 4)
            }
          }
          ctx.fillStyle = c.foreground
          ctx.textAlign = "left"
          ctx.fillText(laneNames[index] ?? "", 8, y + LANE_H / 2 + 0.5)
        })
        ctx.globalAlpha = 1
        if (laneAlpha < 1) animating = true
      }

      // The track.
      const rects = segmentRects(m)
      let labelX: number | null = null
      m.segments.forEach((segment, index) => {
        const r = rects[index]
        rr(r.x, r.y, r.w, r.h, 6)
        ctx.fillStyle = c.muted
        ctx.fill()
        if (segment.state === "completed") {
          ctx.globalAlpha = 0.22
          ctx.fillStyle = c.foreground
          ctx.fill()
        } else if (segment.state === "failed") {
          ctx.globalAlpha = 0.3
          ctx.fillStyle = c.destructive
          ctx.fill()
          labelX = r.x + r.w / 2
        } else if (segment.state === "active") {
          if (!reduce.matches || segment.progress !== null) animating = true
          if (pattern) {
            ctx.fillStyle = pattern
            ctx.fill()
          }
          const lanesHere = m.laneStepKey === segment.key && (m.lanes || merge)
          if (lanesHere && !(merge && merge.key === segment.key)) {
            ctx.globalAlpha = 0.1 + 0.06 * Math.sin(sec * 4)
            ctx.fillStyle = c.primary
            ctx.fill()
            // The step's own share of the work, matching the percent in its label.
            if (segment.progress !== null) {
              const p = smooth(`seg:${segment.key}`, segment.progress, dt)
              rr(r.x, r.y, r.w * p, r.h, 6)
              ctx.globalAlpha = 0.35
              ctx.fill()
              ctx.globalAlpha = 1
              ctx.fillRect(r.x + r.w * p - 1, r.y - 4, 2, r.h + 8)
              labelX = r.x + r.w * p
            } else labelX = r.x + r.w / 2
          } else if (merge && merge.key === segment.key) {
            labelX = r.x + r.w / 2
          } else if (segment.progress !== null) {
            const p = smooth(`seg:${segment.key}`, segment.progress, dt)
            rr(r.x, r.y, r.w * p, r.h, 6)
            ctx.globalAlpha = 0.35
            ctx.fillStyle = c.primary
            ctx.fill()
            ctx.globalAlpha = 1
            ctx.fillRect(r.x + r.w * p - 1, r.y - 4, 2, r.h + 8)
            labelX = r.x + r.w * p
          } else if (reduce.matches) {
            labelX = r.x + r.w / 2
          } else {
            // Unmeasured work: a soft band sweeps across the step.
            const band = Math.max(24, r.w * 0.3)
            const x = r.x - band + ((sec * 0.6) % 1) * (r.w + band)
            ctx.save()
            rr(r.x, r.y, r.w, r.h, 6)
            ctx.clip()
            const g = ctx.createLinearGradient(x, 0, x + band, 0)
            g.addColorStop(0, "transparent")
            g.addColorStop(0.5, c.primary)
            g.addColorStop(1, "transparent")
            ctx.globalAlpha = 0.35
            ctx.fillStyle = g
            ctx.fillRect(r.x, r.y, r.w, r.h)
            ctx.restore()
            labelX = r.x + r.w / 2
          }
          ctx.globalAlpha = 1
          rr(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 6)
          ctx.strokeStyle = c.primary
          ctx.lineWidth = 1
          ctx.stroke()
        } else {
          if (segment.state === "skipped") {
            // Skipped is finished too: filled, but lighter than work that ran.
            ctx.globalAlpha = 0.1
            ctx.fillStyle = c.foreground
            ctx.fill()
          } else if (pattern) {
            ctx.fillStyle = pattern
            ctx.fill()
          }
        }
        ctx.globalAlpha = 1
      })

      // Particles: drift from the lanes, arc, and settle into the step.
      if (merge) {
        const elapsed = sec - merge.t0
        if (reduce.matches) {
          const r = rects.find((rect) => rect.key === merge!.key)
          if (r) {
            rr(r.x, r.y, r.w, r.h, 6)
            ctx.globalAlpha = 0.35 * clamp01(elapsed / 0.6)
            ctx.fillStyle = c.primary
            ctx.fill()
          }
        } else {
          for (const p of merge.particles) {
            const q = clamp01((elapsed - p.delay) / PARTICLE_FLIGHT)
            const e = ease(q)
            const s = Math.sin(q * Math.PI)
            const ty = height - p.tb
            ctx.globalAlpha = q >= 1 ? 0.8 : 0.45 + 0.4 * s
            ctx.fillStyle = q >= 1 ? c.primary : c.foreground
            ctx.fillRect(
              p.sx + (p.tx - p.sx) * e + p.jx * s,
              p.sy + (ty - p.sy) * e + p.jy * s,
              1.4,
              1.4
            )
          }
        }
        ctx.globalAlpha = 1
        if (elapsed <= MERGE_TOTAL) animating = true
      }

      // What is happening now, above the step it belongs to.
      if (labelX !== null && text.active) {
        const y = height - BOTTOM - TRACK_H - LABEL_H / 2 - 1
        ctx.font = `600 12px ${c.font}`
        const w1 = ctx.measureText(text.active).width
        ctx.font = `12px ${c.font}`
        const w2 = text.detail ? ctx.measureText(text.detail).width + 8 : 0
        const x = Math.max(0, Math.min(width - w1 - w2, labelX - (w1 + w2) / 2))
        ctx.textAlign = "left"
        ctx.font = `600 12px ${c.font}`
        ctx.fillStyle = c.foreground
        ctx.fillText(text.active, x, y)
        if (text.detail) {
          ctx.font = `12px ${c.font}`
          ctx.fillStyle = text.failed ? c.destructive : c.mutedForeground
          ctx.fillText(text.detail, x + w1 + 8, y)
        }
      }

      if (animating) frame = requestAnimationFrame(draw)
    }

    const kick = () => {
      if (!frame) {
        last = performance.now()
        frame = requestAnimationFrame(draw)
      }
    }
    kickRef.current = kick

    readColors()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    const scheme = window.matchMedia("(prefers-color-scheme: dark)")
    const onScheme = () => {
      readColors()
      kick()
    }
    scheme.addEventListener("change", onScheme)
    resize()
    return () => {
      cancelAnimationFrame(frame)
      frame = 0
      kickRef.current = () => {}
      observer.disconnect()
      scheme.removeEventListener("change", onScheme)
    }
  }, [showActiveLabel])

  return (
    <div
      aria-label={label}
      className={`relative w-full transition-[height] duration-300 ease-out motion-reduce:transition-none ${className ?? ""}`}
      ref={boxRef}
      role={label ? "img" : undefined}
      style={{ height: initialHeight }}
    >
      <canvas
        aria-hidden="true"
        className="absolute inset-0 size-full"
        ref={canvasRef}
      />
    </div>
  )
}
