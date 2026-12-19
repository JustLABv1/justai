"use client"

import { useTranslations } from "@/components/locale-provider"
import { useEffect, useRef, useState } from "react"
import { useAuiState, useVoiceState } from "@assistant-ui/react"

import { DictationJusty } from "./justy-audio"
import { BrandMark } from "@/components/brand-mark"
import { Mascot, useIdle } from "@/components/mascot"
import { useJustySettings } from "@/lib/mascot-preference"
import { cn } from "@/lib/utils"

type ChatBrandMarkProps = {
  className?: string
  isActive?: boolean
  /** Render the animated mascot instead of the signet. */
  mascot?: boolean
}

/** The JustAI mark doubles as a quiet, contextual chat-status indicator. */
export function ChatBrandMark({
  className,
  isActive,
  mascot: wantsMascot = false,
}: ChatBrandMarkProps) {
  const settings = useJustySettings()
  const mascotDisabled = !settings.enabled
  const mascot = wantsMascot && !mascotDisabled
  const { t } = useTranslations()

  const voice = useVoiceState()
  const threadIsRunning = useAuiState((state) => state.thread.isRunning)
  const active = isActive ?? threadIsRunning
  const wasRunning = useRef(false)
  const timer = useRef<number | null>(null)
  const [celebrating, setCelebrating] = useState(false)
  const idle = useIdle(5 * 60 * 1000, settings.sleep && mascot && !active)

  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current)
    const completed = wasRunning.current && !active
    wasRunning.current = active

    if (completed) {
      timer.current = window.setTimeout(() => {
        setCelebrating(true)
        timer.current = window.setTimeout(() => setCelebrating(false), 850)
      }, 0)
    }

    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [active])

  const state = active ? "thinking" : celebrating ? "complete" : "idle"
  const label =
    state === "thinking"
      ? t("JustAI is working")
      : state === "complete"
        ? t("JustAI response complete")
        : "JustAI"

  if (mascot) {
    return (
      <span
        aria-label={label}
        className={cn("inline-block flex-none", className)}
        role="img"
      >
        {voice?.status.type === "running" ? (
          <DictationJusty size="100%" />
        ) : (
          <Mascot
            size="100%"
            mood={active ? "thinking" : idle ? "sleeping" : "default"}
          />
        )}
      </span>
    )
  }

  return (
    <span
      aria-label={label}
      className={cn("justai-chat-mark", className)}
      data-state={state}
    >
      <BrandMark className="size-full text-inherit" />
    </span>
  )
}
