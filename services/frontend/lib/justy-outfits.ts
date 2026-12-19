import type { Season } from "./season.ts"

export const outfits = [
  "santa",
  "party",
  "beanie",
  "flowers",
  "bunny",
  "strawhat",
  "scarf",
  "witch",
] as const
export type JustyOutfit = (typeof outfits)[number]
/** "auto" follows the calendar. */
export type OutfitChoice = JustyOutfit | "auto" | "none"

const seasonal: Record<Season, JustyOutfit> = {
  spring: "flowers",
  summer: "strawhat",
  autumn: "scarf",
  winter: "beanie",
}

/** Easter Sunday in the Gregorian calendar (Meeus, Jones and Butcher). */
export function easterSunday(year: number) {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d =
    (19 * a +
      b -
      Math.floor(b / 4) -
      Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) +
      15) %
    30
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4) + 700) % 7
  const m = Math.floor((a + 11 * d + 22 * e) / 451)
  const n = d + e - 7 * m + 114
  return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1)
}

/** What Justy wears on a day: holidays first, else something for the season. */
export function outfitFor(date: Date, season: Season): JustyOutfit {
  const month = date.getMonth() + 1
  const day = date.getDate()
  if ((month === 12 && day === 31) || (month === 1 && day === 1)) return "party"
  if (month === 12 && day <= 26) return "santa"
  if (month === 10 && day >= 24) return "witch"
  const easter = easterSunday(date.getFullYear())
  const days = Math.round(
    (Date.UTC(date.getFullYear(), month - 1, day) -
      Date.UTC(easter.getFullYear(), easter.getMonth(), easter.getDate())) /
      86_400_000
  )
  // Palm Sunday to Easter Monday.
  if (days >= -7 && days <= 1) return "bunny"
  return seasonal[season]
}
