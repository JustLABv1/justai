"use client"

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import {
  ArrowUpRight,
  CheckCircle2,
  TriangleAlert,
  X,
  ShieldQuestion,
} from "lucide-react"
import { useJustySettings } from "@/lib/mascot-preference"
import { useTranslations } from "./locale-provider"
import { useJustyMood, useJustySignal, useJustySlot } from "./justy-state"
import { problemKinds, type NotificationItem } from "@/lib/justy-notifications"

export function JustyNotice({
  item,
  chat,
  count,
  dismiss,
  onOpen,
}: {
  chat: boolean
  item: NotificationItem
  count: number
  dismiss: () => void
  onOpen: () => void
}) {
  const { t } = useTranslations()
  const settings = useJustySettings()
  const left = settings.side === "left"
  const [paused, setPaused] = useState(false)
  const [focused, setFocused] = useState(false)
  const [hidden, setHidden] = useState(() => document.hidden)
  const mood = useJustyMood()
  const slot = useJustySlot()
  const floating = !slot && mood !== "inline" && mood !== "transcript"
  const failed = problemKinds.has(item.kind)
  const approval = item.kind === "agent_approval"
  useJustySignal(failed ? "confused" : approval ? "curious" : "celebrating")
  useEffect(() => {
    const change = () => setHidden(document.hidden)
    document.addEventListener("visibilitychange", change)
    return () => document.removeEventListener("visibilitychange", change)
  }, [])
  useEffect(() => {
    if (paused || hidden || focused) return
    const timer = window.setTimeout(dismiss, settings.seconds * 1000)
    return () => window.clearTimeout(timer)
  }, [dismiss, paused, focused, hidden, settings.seconds])
  if (hidden) return null
  const Icon = failed ? TriangleAlert : approval ? ShieldQuestion : CheckCircle2
  return createPortal(
    <aside
      className={`fixed ${left && floating ? "left-4 md:left-24" : "right-4 sm:right-6"} z-40 w-[min(21rem,calc(100vw-2rem))] rounded-3xl border bg-popover/95 p-4 text-popover-foreground shadow-xl backdrop-blur-md ${settings.reduced ? "" : "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2"} ${floating ? (left ? "rounded-bl-md" : "rounded-br-md") : ""} ${floating ? (chat ? "bottom-56 xl:bottom-24" : "bottom-24") : mood === "transcript" ? "bottom-24" : "top-20"}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false)
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") dismiss()
      }}
    >
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon
          size={16}
          className={failed ? "text-destructive" : "text-primary"}
        />
        Justy {count > 1 && <span>· {count}</span>}
        <button
          type="button"
          className="ml-auto rounded-full p-1.5 hover:bg-muted"
          aria-label={t("Dismiss")}
          onClick={dismiss}
        >
          <X size={15} />
        </button>
      </div>
      <div
        role="status"
        aria-atomic="true"
        className="mt-1 text-sm wrap-anywhere"
      >
        <p className="line-clamp-2 font-semibold">{item.title}</p>
        {item.body && (
          <p className="mt-1 line-clamp-3 text-muted-foreground">{item.body}</p>
        )}
      </div>
      <button
        type="button"
        className="mt-3 flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        onClick={onOpen}
      >
        {t("Open")}
        <ArrowUpRight size={15} />
      </button>
    </aside>,
    document.body
  )
}
