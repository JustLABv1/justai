import { outfits, type OutfitChoice } from "./justy-outfits.ts"
import { problemKinds } from "./justy-notifications.ts"

export const palettes = {
  original: "#5159ff",
  aurora: "#20d4ad",
  ocean: "#119bf5",
  lavender: "#b075ff",
  sunset: "#ff784d",
}
export const sizes = { small: 36, standard: 46, large: 58 }
export type JustySettings = {
  enabled: boolean
  palette: keyof typeof palettes | "custom"
  color: string
  outfit: OutfitChoice
  size: keyof typeof sizes
  side: "left" | "right"
  glow: number
  personality: "quiet" | "balanced" | "lively"
  track: boolean
  reduced: boolean
  sleep: boolean
  audio: boolean
  intro: boolean
  surprises: boolean
  notices: boolean
  transcripts: boolean
  agents: boolean
  errors: boolean
  seconds: number
}
export const defaults: JustySettings = {
  enabled: true,
  palette: "original",
  color: "#ec4899",
  outfit: "auto",
  size: "standard",
  side: "right",
  glow: 70,
  personality: "balanced",
  track: true,
  reduced: false,
  sleep: true,
  audio: true,
  intro: true,
  surprises: true,
  notices: true,
  transcripts: true,
  agents: true,
  errors: true,
  seconds: 10,
}
export function readSettings(raw: string | null): JustySettings {
  if (!raw) return defaults
  try {
    const value = JSON.parse(raw)
    if (!value || typeof value !== "object") return defaults
    const result = { ...defaults }
    for (const key of Object.keys(defaults) as (keyof JustySettings)[]) {
      if (typeof defaults[key] === "boolean" && typeof value[key] === "boolean")
        Object.assign(result, { [key]: value[key] })
    }
    if (
      typeof value.palette === "string" &&
      (value.palette === "custom" || Object.hasOwn(palettes, value.palette))
    )
      result.palette = value.palette
    if (typeof value.color === "string" && /^#[a-f\d]{6}$/i.test(value.color))
      result.color = value.color
    if (typeof value.size === "string" && Object.hasOwn(sizes, value.size))
      result.size = value.size
    if (["auto", "none", ...outfits].includes(value.outfit))
      result.outfit = value.outfit
    if (value.side === "left") result.side = "left"
    if (["quiet", "balanced", "lively"].includes(value.personality))
      result.personality = value.personality
    if (Number.isFinite(value.glow))
      result.glow = Math.round(Math.max(0, Math.min(100, value.glow)))
    if (Number.isFinite(value.seconds))
      result.seconds = Math.round(Math.max(3, Math.min(30, value.seconds)))
    return result
  } catch {
    return defaults
  }
}

export function wantsNotice(
  settings: Pick<
    JustySettings,
    "enabled" | "notices" | "errors" | "agents" | "transcripts"
  >,
  kind: string
) {
  if (!settings.enabled || !settings.notices) return false
  if (problemKinds.has(kind)) return settings.errors
  return kind.startsWith("agent_") ? settings.agents : settings.transcripts
}
