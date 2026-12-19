"use client"

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react"
import { useVoiceVolume } from "@assistant-ui/react"
import { createSpeechMeter } from "@/lib/justy-audio"
import { Mascot } from "./mascot"
import { useJustySettings } from "@/lib/mascot-preference"

export const SpeechMeterContext = createContext<ReturnType<
  typeof createSpeechMeter
> | null>(null)

export function SpeakingJusty() {
  const meter = useContext(SpeechMeterContext)
  const settings = useJustySettings()
  if (!settings.enabled) return null
  return meter && settings.audio && !settings.reduced ? (
    <Playback meter={meter} />
  ) : (
    <Mascot mood="speaking" size={24} />
  )
}
function Playback({ meter }: { meter: ReturnType<typeof createSpeechMeter> }) {
  const level = useSyncExternalStore(meter.subscribe, meter.read, () => 0)
  return <Mascot mood="speaking" level={level} size={24} />
}
export function DictationJusty({ size }: { size: number | string }) {
  const level = useVoiceVolume()
  return <ListeningJusty size={size} level={level} />
}
export function ListeningJusty({
  size,
  level,
  headphones = false,
}: {
  size: number | string
  level: number
  headphones?: boolean
}) {
  const settings = useJustySettings()
  const quiet = settings.audio && level < 0.04
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    if (!quiet) return
    const timer = window.setTimeout(() => setWaiting(true), 8000)
    return () => window.clearTimeout(timer)
  }, [quiet])
  if (!quiet && waiting) setWaiting(false)
  return (
    <Mascot
      mood={quiet && waiting ? "curious" : "listening"}
      size={size}
      level={level}
      headphones={headphones}
    />
  )
}
