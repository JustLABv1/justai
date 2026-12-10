"use client"

import { BotAvatar } from "bot-avatars"
import { useEffect, useState, type ComponentProps, type ReactNode } from "react"

import { useMascotDisabled } from "@/lib/mascot-preference"
import { cn } from "@/lib/utils"

type BotAvatarProps = ComponentProps<typeof BotAvatar>

/**
 * What the ghost is up to. Each mood is put together from the library's own states
 * and props, so it needs nothing beyond `bot-avatars`:
 * - `listening`: headphones on, calm (a capture waits for its topic)
 * - `thinking`: busy and slower, with glasses (JustAI is working on an answer)
 * - `searching`: glasses, looking round more (a search found nothing)
 * - `celebrating`: party hat, hops and spins (something is done)
 * - `confused`: head tilted, barely moving (an error, nothing found where expected)
 * - `sleeping`: asleep (nothing planned, paused)
 */
export type MascotMood =
  | "default"
  | "listening"
  | "thinking"
  | "searching"
  | "celebrating"
  | "confused"
  | "sleeping"

/** Accessories read on light and dark surfaces alike. */
const ACCESSORY_NEUTRAL = "#64748b"
const ACCESSORY_PARTY = "#f59e0b"

const moods: Record<MascotMood, Partial<BotAvatarProps>> = {
  default: {},
  listening: { headphones: true, accessoryColor: ACCESSORY_NEUTRAL, turn: 0.4 },
  thinking: {
    state: "working",
    speed: 0.6,
    glasses: "round",
    accessoryColor: ACCESSORY_NEUTRAL,
  },
  searching: {
    glasses: "round",
    accessoryColor: ACCESSORY_NEUTRAL,
    turn: 2,
    speed: 1.3,
  },
  celebrating: {
    state: "working",
    hat: "party",
    accessoryColor: ACCESSORY_PARTY,
    whirl: 1,
    jumpHeight: 34,
  },
  confused: { pose: { roll: -0.32, pitch: 0.12 }, turn: 0.3, speed: 0.7 },
  sleeping: { state: "sleeping" },
}

type MascotProps = Omit<BotAvatarProps, "type" | "size"> & {
  /** What the ghost is up to; explicit props (such as `state`) win over it. */
  mood?: MascotMood
  /** Size of the (square) mascot: pixels, or any CSS length. */
  size?: number | string
  className?: string
  /** Accessible label; omit for a purely decorative mascot. */
  label?: string
  /** Rendered instead of the mascot when the user has turned it off. */
  fallback?: ReactNode
}

/** JustAI's ghost mascot. */
export function Mascot({
  size = 64,
  className,
  label,
  face = "mouth",
  fallback = null,
  mood = "default",
  ...props
}: MascotProps) {
  const disabled = useMascotDisabled()
  if (disabled) return <>{fallback}</>
  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn("inline-block flex-none", className)}
      role={label ? "img" : undefined}
      style={{ width: size, height: size }}
    >
      <BotAvatar
        {...moods[mood]}
        {...props}
        face={face}
        shading="fabric"
        size="100%"
        type="ghost"
      />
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
