"use client"

import { useEffect, useRef, useState } from "react"
import { useTranslations } from "@/components/locale-provider"
import { ThinkingOrbs } from "@/components/panelui/thinking-orbs"
import type { TranscriptionInsightProgress } from "@/lib/types"
import { cn } from "@/lib/utils"

// While a summary is written: the transcript's words stream as particles into
// the orb, which takes the shape of what the AI is doing, and the chapters it
// has found so far are typed out below as they come in.

function clock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const pad = (value: number) => String(value).padStart(2, "0")
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [])
  return reduced
}

/** Words of the transcript, drifting from the left into the orb in the middle. */
function ParticleStream({ intensity }: { intensity: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const strength = useRef(intensity)
  useEffect(() => {
    strength.current = intensity
  }, [intensity])
  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")
    if (!canvas || !context) return
    const color = getComputedStyle(canvas).color
    type Particle = {
      x: number
      y: number
      speed: number
      phase: number
      size: number
      width: number
    }
    let particles: Particle[] = []
    let width = 0
    let height = 0
    let frame = 0
    const spawn = (anywhere: boolean): Particle => ({
      x: anywhere ? Math.random() * width * 0.5 : -20,
      y: Math.random() * height,
      speed: 0.4 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      size: 0.8 + Math.random() * 1.6,
      // Some are short dashes, like words on a line.
      width: Math.random() < 0.45 ? 4 + Math.random() * 10 : 0,
    })
    const resize = () => {
      const ratio = window.devicePixelRatio || 1
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = width * ratio
      canvas.height = height * ratio
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      particles = Array.from({ length: 70 }, () => spawn(true))
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    let last = performance.now()
    const draw = (now: number) => {
      const step = Math.min(3, (now - last) / 16.7)
      last = now
      context.clearRect(0, 0, width, height)
      const cx = width / 2
      const cy = height / 2
      context.fillStyle = color
      context.strokeStyle = color
      for (const particle of particles) {
        const dx = cx - particle.x
        const dy = cy - particle.y
        const distance = Math.hypot(dx, dy)
        // Drawn towards the orb the nearer it comes.
        const pull = Math.max(0, 1 - particle.x / cx)
        const speed = particle.speed * (0.6 + strength.current * 0.8) * step
        particle.x += speed * 1.6
        particle.y +=
          (dy / Math.max(distance, 1)) * speed * (1.4 - pull) +
          Math.sin(now / 600 + particle.phase) * 0.25 * step
        const alpha = Math.min(1, particle.x / 60) * Math.min(1, distance / 90)
        if (distance < 26 || particle.x > cx) {
          Object.assign(particle, spawn(false))
          continue
        }
        context.globalAlpha = alpha * 0.55
        if (particle.width) {
          context.lineWidth = particle.size
          context.lineCap = "round"
          context.beginPath()
          context.moveTo(particle.x - particle.width, particle.y)
          context.lineTo(particle.x, particle.y)
          context.stroke()
        } else {
          context.beginPath()
          context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2)
          context.fill()
        }
      }
      // A faint glow where the words go in.
      const glow = context.createRadialGradient(cx, cy, 0, cx, cy, 90)
      glow.addColorStop(0, color)
      glow.addColorStop(1, "transparent")
      context.globalAlpha = 0.08 + strength.current * 0.06
      context.fillStyle = glow
      context.fillRect(cx - 90, cy - 90, 180, 180)
      context.globalAlpha = 1
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [])
  return (
    <canvas
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full text-primary"
      ref={canvasRef}
    />
  )
}

/** A line typed out a character at a time, with a caret while it is typed. */
function TypedLine({ text, reduced }: { text: string; reduced: boolean }) {
  const [shown, setShown] = useState(reduced ? text.length : 0)
  useEffect(() => {
    if (reduced) return
    const timer = window.setInterval(() => {
      setShown((count) => {
        if (count >= text.length) {
          window.clearInterval(timer)
          return count
        }
        return count + 1
      })
    }, 22)
    return () => window.clearInterval(timer)
  }, [text, reduced])
  const done = reduced || shown >= text.length
  return (
    <span>
      {text.slice(0, reduced ? text.length : shown)}
      {done ? null : (
        <span
          aria-hidden="true"
          className="ms-px inline-block h-[1.1em] w-[2px] translate-y-[0.2em] animate-pulse bg-primary"
        />
      )}
    </span>
  )
}

export function SummaryProgress({
  progress,
}: {
  progress: TranscriptionInsightProgress | undefined
}) {
  const { t } = useTranslations()
  const reduced = useReducedMotion()
  const stage = progress?.stage ?? "preparing"
  const total = Math.max(1, progress?.total ?? 1)
  const done = Math.min(progress?.done ?? 0, total)
  const share =
    stage === "preparing"
      ? 0.04
      : stage === "selecting"
        ? 0.1
        : stage === "reading"
          ? 0.14 + 0.76 * (done / total)
          : 0.94
  const [startedAt] = useState(() => Date.now())
  const [now, setNow] = useState(startedAt)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const elapsed = Math.max(0, now - startedAt)

  const orbState =
    stage === "reading"
      ? "reading"
      : stage === "writing"
        ? "writing"
        : stage === "selecting"
          ? "searching"
          : "thinking"
  const label =
    stage === "reading"
      ? total > 1
        ? t("Reading part {value0} of {value1}", {
            value0: done + 1,
            value1: total,
          })
        : t("Reading the conversation")
      : stage === "writing"
        ? t("Writing your summary")
        : stage === "selecting"
          ? t("Applying your rules on what to leave out")
          : t("Getting ready")
  const detail =
    stage === "reading" && progress?.toMs
      ? `${clock(progress.fromMs ?? 0)} – ${clock(progress.toMs)}`
      : stage === "writing"
        ? t("Bringing all parts together")
        : null
  const found = progress?.found ?? []

  return (
    <div
      aria-live="polite"
      className="relative mb-6 overflow-hidden rounded-2xl border border-primary/15 bg-gradient-to-b from-primary/[0.06] to-transparent"
      role="status"
    >
      <div className="relative h-44">
        {reduced ? null : <ParticleStream intensity={share} />}
        <div className="absolute inset-0 flex items-center justify-center">
          <ThinkingOrbs
            className="text-primary"
            finish="links"
            size={88}
            state={orbState}
            tone="current"
          />
        </div>
      </div>
      <div className="flex flex-col gap-3 px-5 pb-5">
        <div className="flex flex-col items-center gap-1 text-center">
          <p className="text-sm font-medium">{label}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {[detail, clock(elapsed)].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-muted">
          <div
            className="relative h-full rounded-full bg-primary transition-[width] duration-700 ease-out"
            style={{ width: `${Math.round(share * 100)}%` }}
          >
            {reduced ? null : (
              <span className="absolute inset-0 animate-[summary-sheen_1.6s_linear_infinite] bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.45),transparent)] bg-[length:50%_100%] bg-no-repeat" />
            )}
          </div>
        </div>
        {found.length ? (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {t("Found so far")}
            </p>
            <ol className="flex flex-col gap-1 text-sm">
              {found.map((title, index) => (
                <li
                  className={cn(
                    "flex items-baseline gap-2",
                    !reduced &&
                      "animate-in duration-300 fade-in slide-in-from-bottom-1"
                  )}
                  key={`${index}-${title}`}
                >
                  <span className="w-4 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                  <TypedLine reduced={reduced} text={title} />
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <div aria-hidden="true" className="flex flex-col gap-2 pt-1">
            {[92, 78, 85].map((width, index) => (
              <span
                className={cn(
                  "h-2.5 rounded-full bg-muted",
                  !reduced && "animate-pulse"
                )}
                key={width}
                style={{
                  width: `${width}%`,
                  animationDelay: `${index * 180}ms`,
                }}
              />
            ))}
          </div>
        )}
        {progress?.omitted ? (
          <p className="text-xs text-muted-foreground">
            {t("{value0} lines left out by your rules.", {
              value0: progress.omitted,
            })}
          </p>
        ) : null}
      </div>
    </div>
  )
}
