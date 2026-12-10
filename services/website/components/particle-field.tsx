"use client"

import { useEffect, useRef, type RefObject } from "react"

// The two paths of the JustAI symbol (viewBox 0 0 256 256).
const LOGO_PATHS = [
  "M40 36H88V132C88 150.78 103.22 166 122 166H216V212H122C76.71 212 40 176.18 40 132Z",
  "M120 52H200V132H152V98H120Z",
]

type LogoParticle = {
  x: number
  y: number
  vx: number
  vy: number
  tx: number
  ty: number
  size: number
  phase: number
  alpha: number
}

type Dust = { x: number; y: number; vx: number; vy: number; r: number }

function sampleLogo(size: number) {
  const off = document.createElement("canvas")
  off.width = off.height = Math.ceil(size)
  const ctx = off.getContext("2d", { willReadFrequently: true })
  if (!ctx) return []
  ctx.scale(size / 256, size / 256)
  ctx.fillStyle = "#fff"
  for (const d of LOGO_PATHS) ctx.fill(new Path2D(d))
  const { data } = ctx.getImageData(0, 0, off.width, off.height)
  const step = Math.max(4, Math.round(size / 58))
  const points: { x: number; y: number }[] = []
  for (let y = 0; y < off.height; y += step) {
    for (let x = 0; x < off.width; x += step) {
      if (data[(y * off.width + x) * 4 + 3] > 128) points.push({ x, y })
    }
  }
  return points
}

/**
 * Full-bleed canvas: quiet ambient dust plus particles
 * that assemble into the JustAI symbol at the position of `anchorRef`.
 * Pointer pushes particles away, a click scatters the symbol.
 */
export function ParticleField({ anchorRef }: { anchorRef: RefObject<HTMLDivElement | null> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const anchor = anchorRef.current
    if (!canvas || !anchor) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let width = 0
    let height = 0
    let logo: LogoParticle[] = []
    let dust: Dust[] = []
    const pointer = { x: -9999, y: -9999, active: false }
    let frame = 0
    let running = true
    let visible = true
    let t = 0
    let primary = "#1764ef"
    let particle = "32 32 32"

    function readColors() {
      const css = getComputedStyle(document.documentElement)
      primary = css.getPropertyValue("--primary").trim() || primary
      particle = css.getPropertyValue("--particle").trim() || particle
    }

    function layout() {
      const rect = canvas!.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = rect.width
      height = rect.height
      canvas!.width = width * dpr
      canvas!.height = height * dpr
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)

      const a = anchor!.getBoundingClientRect()
      const size = Math.min(a.width, a.height)
      const ox = a.left - rect.left + (a.width - size) / 2
      const oy = a.top - rect.top + (a.height - size) / 2
      const points = sampleLogo(size)
      const previous = logo
      logo = points.map((p, i) => {
        const old = previous[i]
        return {
          x: old?.x ?? Math.random() * width,
          y: old?.y ?? Math.random() * height,
          vx: old?.vx ?? 0,
          vy: old?.vy ?? 0,
          tx: ox + p.x,
          ty: oy + p.y,
          size: Math.max(2, size / 150),
          phase: Math.random() * Math.PI * 2,
          alpha: 0.7 + Math.random() * 0.3,
        }
      })

      readColors()
      const count = Math.min(120, Math.round((width * height) / 12000))
      dust = Array.from({ length: count }, (_, i) => dust[i] ?? {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        r: 0.5 + Math.random() * 1.1,
      })

      if (reduced) {
        for (const p of logo) {
          p.x = p.tx
          p.y = p.ty
        }
        draw()
      }
    }

    function scatter(cx: number, cy: number) {
      for (const p of logo) {
        const dx = p.x - cx
        const dy = p.y - cy
        const d = Math.hypot(dx, dy) || 1
        const f = 14 + Math.random() * 18
        p.vx += (dx / d) * f + (Math.random() - 0.5) * 8
        p.vy += (dy / d) * f + (Math.random() - 0.5) * 8
      }
    }

    function step() {
      t += 0.016
      const r = 110
      for (const p of logo) {
        const tx = p.tx + Math.sin(t * 1.3 + p.phase) * 1.4
        const ty = p.ty + Math.cos(t * 1.1 + p.phase) * 1.4
        p.vx += (tx - p.x) * 0.018
        p.vy += (ty - p.y) * 0.018
        if (pointer.active) {
          const dx = p.x - pointer.x
          const dy = p.y - pointer.y
          const d2 = dx * dx + dy * dy
          if (d2 < r * r) {
            const d = Math.sqrt(d2) || 1
            const f = (1 - d / r) * 3.2
            p.vx += (dx / d) * f
            p.vy += (dy / d) * f
          }
        }
        p.vx *= 0.86
        p.vy *= 0.86
        p.x += p.vx
        p.y += p.vy
      }
      for (const d of dust) {
        d.x += d.vx
        d.y += d.vy
        if (d.x < -10) d.x = width + 10
        if (d.x > width + 10) d.x = -10
        if (d.y < -10) d.y = height + 10
        if (d.y > height + 10) d.y = -10
      }
    }

    function draw() {
      ctx!.clearRect(0, 0, width, height)

      // Quiet ambient dust; it brightens slightly near the pointer.
      for (const d of dust) {
        let alpha = 0.16
        if (pointer.active) {
          const dist = Math.hypot(d.x - pointer.x, d.y - pointer.y)
          if (dist < 160) alpha += (1 - dist / 160) * 0.3
        }
        ctx!.fillStyle = `rgb(${particle} / ${alpha})`
        ctx!.beginPath()
        ctx!.arc(d.x, d.y, d.r, 0, Math.PI * 2)
        ctx!.fill()
      }

      // Symbol particles in the brand blue.
      ctx!.fillStyle = primary
      for (const p of logo) {
        ctx!.globalAlpha = p.alpha
        ctx!.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
      }
      ctx!.globalAlpha = 1
    }

    function loop() {
      if (!running) return
      if (visible) {
        step()
        draw()
      }
      frame = requestAnimationFrame(loop)
    }

    function onMove(e: PointerEvent) {
      const rect = canvas!.getBoundingClientRect()
      pointer.x = e.clientX - rect.left
      pointer.y = e.clientY - rect.top
      pointer.active = pointer.y >= 0 && pointer.y <= rect.height
    }
    function onLeave() {
      pointer.active = false
    }
    function onDown(e: PointerEvent) {
      const rect = canvas!.getBoundingClientRect()
      const y = e.clientY - rect.top
      if (y < 0 || y > rect.height) return
      if ((e.target as HTMLElement).closest("a,button")) return
      scatter(e.clientX - rect.left, y)
    }

    layout()
    const ro = new ResizeObserver(layout)
    ro.observe(canvas)
    ro.observe(anchor)
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    })
    io.observe(canvas)
    const scheme = window.matchMedia("(prefers-color-scheme: dark)")
    const onScheme = () => {
      readColors()
      if (reduced) draw()
    }
    scheme.addEventListener("change", onScheme)

    if (!reduced) {
      window.addEventListener("pointermove", onMove, { passive: true })
      window.addEventListener("pointerdown", onDown)
      document.addEventListener("pointerleave", onLeave)
      frame = requestAnimationFrame(loop)
    }

    return () => {
      running = false
      cancelAnimationFrame(frame)
      ro.disconnect()
      io.disconnect()
      scheme.removeEventListener("change", onScheme)
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerdown", onDown)
      document.removeEventListener("pointerleave", onLeave)
    }
  }, [anchorRef])

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
}
