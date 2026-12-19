"use client"

import { useCallback, useEffect, useState, type ReactNode } from "react"
import type { OutfitChoice } from "@/lib/justy-outfits"
import { palettes } from "@/lib/justy-settings"
import { useMascotDisabled, useJustySettings } from "@/lib/mascot-preference"
import { JustyOutfitLayer, useJustyOutfit } from "./justy-outfit"
import { useJustyController, useJustySignal } from "./justy-state"
import styles from "./mascot.module.css"

export type MascotMood =
  | "default"
  | "curious"
  | "focused"
  | "listening"
  | "speaking"
  | "thinking"
  | "searching"
  | "celebrating"
  | "confused"
  | "sleeping"
  | "dizzy"
  | "loved"

type MascotProps = {
  level?: number
  headphones?: boolean
  companion?: boolean
  devPreview?: boolean
  paused?: boolean
  mood?: MascotMood
  /** Size of the (square) mascot: pixels, or any CSS length. */
  size?: number | string
  className?: string
  /** Overrides the outfit from the settings. */
  outfit?: OutfitChoice
  /** Accessible label; omit for a purely decorative mascot. */
  label?: string
  /** Rendered instead of the mascot when the user has turned it off. */
  fallback?: ReactNode
}

/** Dock the workspace helper here instead of adding a second mascot. */
export function JustySlot({
  size = 64,
  mood = "default",
}: {
  size?: number
  mood?: MascotMood
}) {
  const controller = useJustyController()
  const disabled = useMascotDisabled()
  const attach = useCallback(
    (node: HTMLSpanElement | null) => {
      if (!node || !controller) return
      controller.setSlot({ node, mood })
      return () => controller.setSlot(null)
    },
    [controller, mood]
  )
  if (disabled) return null
  if (!controller) return <Mascot size={size} mood={mood} />
  return (
    <span
      ref={attach}
      className="inline-flex shrink-0"
      style={{ width: size, height: size }}
    />
  )
}

/** Justy. */
export function Mascot({
  size = 64,
  className,
  label,
  level,
  headphones = false,
  companion = false,
  devPreview = false,
  paused = false,
  fallback = null,
  mood = "default",
  outfit: outfitChoice,
}: MascotProps) {
  const settings = useJustySettings()
  const outfit = useJustyOutfit(outfitChoice ?? settings.outfit)
  // Too small to make out, and headphones take the place of a hat.
  const dressed = !headphones && (typeof size !== "number" || size >= 32)
  const disabled = !settings.enabled
  const tint =
    settings.palette === "custom" ? settings.color : palettes[settings.palette]
  useJustySignal(!disabled && !companion ? "inline" : undefined)
  if (disabled && !(process.env.NODE_ENV === "development" && devPreview))
    return <>{fallback}</>
  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={className}
      data-metered={
        settings.audio && !settings.reduced && !paused && level !== undefined
      }
      data-palette={settings.palette}
      data-personality={settings.personality}
      data-mood={mood}
      data-paused={paused || settings.reduced}
      role={label ? "img" : undefined}
      style={{
        ...{ "--justy-color": tint, "--justy-glow": settings.glow / 70 },
        ...(level === undefined || !settings.audio
          ? {}
          : { "--justy-level": Math.max(0, Math.min(1, level || 0)) }),
        width: size,
        height: size,
        display: "inline-grid",
        flex: "none",
      }}
    >
      <span className={styles.orb}>
        <span className={styles.glass}>
          <span className={styles.core} />
        </span>
        {outfit && dressed && <JustyOutfitLayer outfit={outfit} />}
        {headphones && <span className={styles.headphones} />}
        <span className={styles.face}>
          <i />
          <i />
        </span>
      </span>
    </span>
  )
}

/** True after `timeout` ms without pointer, key or touch activity. */
export function useIdle(timeout = 5 * 60 * 1000, enabled = true) {
  const [idle, setIdle] = useState(false)

  useEffect(() => {
    if (!enabled) return
    let timer: number | undefined
    let last = 0
    const arm = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setIdle(true), timeout)
    }
    const onActivity = () => {
      const now = Date.now()
      if (now - last < 1000) return
      last = now
      setIdle(false)
      arm()
    }
    const events = ["pointerdown", "pointermove", "keydown", "touchstart"]
    for (const e of events)
      window.addEventListener(e, onActivity, { passive: true })
    arm()
    return () => {
      window.clearTimeout(timer)
      for (const e of events) window.removeEventListener(e, onActivity)
    }
  }, [timeout, enabled])

  return enabled && idle
}
