"use client"

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { createPortal } from "react-dom"
import { iceCrystals, iceShards, type IceNeedle } from "@/lib/season-play"
import styles from "./composer-frost.module.css"

const CRACK_MS = 110
const FALL_MS = 750
/** Room around the card for the pieces to fly into. */
const MARGIN = 90

function outline(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  radius: number
) {
  context.beginPath()
  context.roundRect(0, 0, width, height, Math.min(radius, height / 2))
}

function drawCrystals(
  context: CanvasRenderingContext2D,
  needles: IceNeedle[],
  frost: number
) {
  context.lineCap = "round"
  for (const needle of needles) {
    if (needle.at > frost) continue
    // A fresh needle fades in instead of popping up.
    const age = Math.min(1, (frost - needle.at) * 12 + 0.15)
    context.globalAlpha = (0.22 + needle.weight * 0.55) * age
    context.lineWidth = 0.5 + needle.weight * 0.6
    context.beginPath()
    context.moveTo(needle.x1, needle.y1)
    context.lineTo(needle.x2, needle.y2)
    context.stroke()
  }
  context.globalAlpha = 1
}

type Burst = {
  id: number
  left: number
  top: number
  width: number
  height: number
  radius: number
  hitX: number
  hitY: number
  frost: number
  color: string
}

/** The ice cracks where it was hit, then its pieces drop off the card. */
function Shatter({ burst, onDone }: { burst: Burst; onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")
    if (!canvas || !context) return
    const { width, height, hitX, hitY, color } = burst
    const scale = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round((width + MARGIN * 2) * scale)
    canvas.height = Math.round((height + MARGIN * 2) * scale)

    const shards = iceShards(width, height, hitX, hitY)
    // The ice as one picture; every piece shows its own part of it.
    const ice = document.createElement("canvas")
    ice.width = Math.round(width * scale)
    ice.height = Math.round(height * scale)
    const paint = ice.getContext("2d")
    if (!paint) return
    paint.scale(scale, scale)
    outline(paint, width, height, burst.radius)
    paint.clip()
    paint.fillStyle = paint.strokeStyle = color
    paint.globalAlpha = 0.1 * burst.frost
    paint.fillRect(0, 0, width, height)
    drawCrystals(paint, iceCrystals(width, height), burst.frost)

    const trace = (
      target: CanvasRenderingContext2D,
      points: [number, number][]
    ) => {
      target.beginPath()
      points.forEach(([x, y], i) =>
        i ? target.lineTo(x, y) : target.moveTo(x, y)
      )
      target.closePath()
    }
    const pieces = shards.map((shard) => {
      const dx = shard.x - hitX
      const dy = shard.y - hitY
      const distance = Math.hypot(dx, dy) || 1
      const push = 130 * Math.exp(-distance / 180) + 20
      return {
        ...shard,
        vx: (dx / distance) * push + (Math.random() - 0.5) * 30,
        vy: (dy / distance) * push * 0.6 - 30 - Math.random() * 40,
        spin: (Math.random() - 0.5) * 2.4,
        wait: Math.min(160, distance * 0.35),
      }
    })

    let frame = 0
    const started = performance.now()
    const draw = (now: number) => {
      const elapsed = now - started
      if (elapsed > CRACK_MS + FALL_MS + 160) {
        onDone()
        return
      }
      context.setTransform(scale, 0, 0, scale, 0, 0)
      context.clearRect(0, 0, width + MARGIN * 2, height + MARGIN * 2)
      context.translate(MARGIN, MARGIN)
      context.strokeStyle = color
      if (elapsed < CRACK_MS) {
        context.drawImage(ice, 0, 0, width, height)
        context.save()
        outline(context, width, height, burst.radius)
        context.clip()
        // The cracks run outward from the point that was hit.
        const front = (elapsed / CRACK_MS) ** 0.7 * Math.hypot(width, height)
        context.beginPath()
        context.arc(hitX, hitY, front, 0, Math.PI * 2)
        context.clip()
        context.lineWidth = 1
        for (const piece of pieces) {
          trace(context, piece.points)
          context.stroke()
        }
        context.restore()
      } else
        for (const piece of pieces) {
          const time = Math.max(0, elapsed - CRACK_MS - piece.wait)
          const seconds = time / 1000
          const alpha = 1 - (time / FALL_MS) ** 1.6
          if (alpha <= 0) continue
          context.save()
          context.globalAlpha = alpha
          context.translate(
            piece.x + piece.vx * seconds,
            piece.y + piece.vy * seconds + 330 * seconds ** 2
          )
          context.rotate(piece.spin * seconds)
          context.translate(-piece.x, -piece.y)
          outline(context, width, height, burst.radius)
          context.clip()
          trace(context, piece.points)
          context.clip()
          context.drawImage(ice, 0, 0, width, height)
          context.lineWidth = 1.2
          context.stroke()
          context.restore()
        }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [burst, onDone])

  return createPortal(
    <canvas
      aria-hidden="true"
      className={styles.shatter}
      ref={canvasRef}
      style={{
        left: burst.left - MARGIN,
        top: burst.top - MARGIN,
        width: burst.width + MARGIN * 2,
        height: burst.height + MARGIN * 2,
      }}
    />,
    document.body
  )
}

/**
 * Ice crystals grow over an idle, empty prompt. They are only decoration: every
 * click still reaches what lies below and breaks the ice on its way.
 */
export function ComposerFrost({
  composer,
  frost,
  onThaw,
}: {
  composer: HTMLElement
  frost: number
  onThaw: () => void
}) {
  const layerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [dark, setDark] = useState(false)
  const [burst, setBurst] = useState<Burst | null>(null)
  const [finish] = useState(() => () => setBurst(null))
  // The card's rounded corners live on the nearest styled ancestor, not always the composer itself.
  const radius = useMemo(() => {
    for (
      let node: HTMLElement | null = composer;
      node && node !== document.body;
      node = node.parentElement
    ) {
      const value = getComputedStyle(node).borderTopLeftRadius
      if (parseFloat(value) > 0) return value
    }
    return "22px"
  }, [composer])
  const crystals = useMemo(
    () => iceCrystals(size.width, size.height),
    [size.width, size.height]
  )

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    const sizes = new ResizeObserver(() =>
      setSize({ width: layer.clientWidth, height: layer.clientHeight })
    )
    sizes.observe(layer)
    const root = document.documentElement
    const readTheme = () => setDark(root.classList.contains("dark"))
    readTheme()
    const theme = new MutationObserver(readTheme)
    theme.observe(root, { attributes: true, attributeFilter: ["class"] })
    return () => {
      sizes.disconnect()
      theme.disconnect()
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")
    // Thawed ice keeps its last picture while it fades away.
    if (!canvas || !context || frost <= 0) return
    const scale = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(size.width * scale)
    canvas.height = Math.round(size.height * scale)
    context.scale(scale, scale)
    context.strokeStyle = getComputedStyle(canvas).color
    drawCrystals(context, crystals, frost)
  }, [crystals, dark, frost, size])

  useEffect(() => {
    if (frost <= 0) return
    const hit = (event: PointerEvent) => {
      const layer = layerRef.current
      if (layer && frost > 0.25) {
        const bounds = layer.getBoundingClientRect()
        setBurst({
          id: event.timeStamp,
          left: bounds.left,
          top: bounds.top,
          width: bounds.width,
          height: bounds.height,
          radius: parseFloat(radius),
          hitX: event.clientX - bounds.left,
          hitY: event.clientY - bounds.top,
          frost,
          color: getComputedStyle(layer).color,
        })
      }
      onThaw()
    }
    composer.addEventListener("pointerdown", hit, true)
    composer.addEventListener("focusin", onThaw)
    return () => {
      composer.removeEventListener("pointerdown", hit, true)
      composer.removeEventListener("focusin", onThaw)
    }
  }, [composer, frost, onThaw, radius])

  return (
    <>
      <div
        aria-hidden="true"
        className={styles.ice}
        data-broken={burst ? "true" : undefined}
        data-frozen={frost >= 1 ? "true" : undefined}
        ref={layerRef}
        style={
          {
            "--frost": frost,
            opacity: frost > 0 ? 1 : 0,
            borderRadius: radius,
          } as CSSProperties
        }
      >
        <div className={styles.glass} />
        <canvas className={styles.crystals} ref={canvasRef} />
      </div>
      {burst ? <Shatter burst={burst} key={burst.id} onDone={finish} /> : null}
    </>
  )
}
