"use client"

import { useEffect, useState } from "react"

import { useTranslations } from "@/components/locale-provider"
import { Badge, type BadgeVariant } from "@/components/panelui/badge"
import { api } from "@/lib/api"

type SourceState = "ready" | "starting" | "running" | "unstable" | "silent"

type SourceHealth = {
  state: SourceState
  interruptions: number
  /** Audio per elapsed time: above 1 it repeats, below 1 some is missing. */
  speed?: number
  lastAudioAt?: string
}

type RelayHealth = {
  url: string
  reachable: boolean
  sources: { id: string; name: string; health?: SourceHealth }[]
}

const refreshEvery = 30_000

const states: Record<SourceState, { label: string; variant: BadgeVariant }> = {
  ready: { label: "Ready", variant: "secondary" },
  starting: { label: "Starting", variant: "info" },
  running: { label: "On air", variant: "success" },
  unstable: { label: "Unstable", variant: "warning" },
  silent: { label: "No audio", variant: "destructive" },
}

function origin(url: string) {
  try {
    return new URL(url).origin
  } catch {
    return url
  }
}

/**
 * How the sources of every relay in use are doing, refreshed while the page is
 * visible. `version` asks again at once, for example after a relay was changed.
 */
export function useStreamRelayHealth(version: unknown) {
  const [relays, setRelays] = useState<RelayHealth[]>([])

  useEffect(() => {
    if (!version) return
    let cancelled = false
    const load = () => {
      if (document.hidden) return
      void api
        .get<{ relays: RelayHealth[] }>("/api/v1/admin/stream-relays/health")
        .then((result) => {
          if (!cancelled) setRelays(result.relays)
        })
        // An outdated state would be worse than none.
        .catch(() => {
          if (!cancelled) setRelays([])
        })
    }
    load()
    const timer = window.setInterval(load, refreshEvery)
    document.addEventListener("visibilitychange", load)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", load)
    }
  }, [version])

  return (url: string) =>
    relays.find((relay) => origin(relay.url) === origin(url))
}

/** The sources of one relay, each with its state in plain words. */
export function StreamRelaySources({ relay }: { relay?: RelayHealth }) {
  const { t, locale } = useTranslations()
  if (!relay) return null
  if (!relay.reachable)
    return (
      <p className="mt-2 text-xs text-destructive">
        {t("The relay cannot be reached right now.")}
      </p>
    )
  if (relay.sources.length === 0) return null
  if (!relay.sources.some((source) => source.health))
    return (
      <p className="mt-2 text-xs text-muted-foreground">
        {t("Update this relay to see how its sources are doing.")}
      </p>
    )

  const time = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "medium",
  })
  const details = (health: SourceHealth) => {
    const parts: string[] = []
    if (health.state === "unstable" && health.speed) {
      if (health.speed > 1.25) parts.push(t("Audio repeats"))
      if (health.speed < 0.8) parts.push(t("Audio is missing"))
    }
    if (health.interruptions === 1)
      parts.push(t("1 interruption in 10 minutes"))
    if (health.interruptions > 1)
      parts.push(
        t("{value0} interruptions in 10 minutes", {
          value0: health.interruptions,
        })
      )
    if (health.lastAudioAt)
      parts.push(
        t("Last audio {value0}", {
          value0: time.format(new Date(health.lastAudioAt)),
        })
      )
    return parts.join(" · ")
  }

  return (
    <ul className="mt-3 flex flex-col gap-2 text-xs">
      {relay.sources.map(({ id, name, health }) => (
        <li key={id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {health ? (
            <Badge dot size="sm" variant={states[health.state].variant}>
              {t(states[health.state].label)}
            </Badge>
          ) : null}
          <span className="font-medium">{name}</span>
          {health ? (
            <span className="text-muted-foreground">{details(health)}</span>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
