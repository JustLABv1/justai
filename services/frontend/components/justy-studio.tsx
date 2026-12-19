"use client"

import { useEffect, useState } from "react"
import { RotateCcw, CheckCircle2 } from "lucide-react"
import { useReducedMotion } from "motion/react"
import { useTranslations } from "./locale-provider"
import { Mascot, type MascotMood } from "./mascot"
import { Button } from "./panelui/button"
import { ColorPicker } from "./panelui/color-picker"
import { Frame } from "./panelui/frame"
import { Switch } from "./panelui/switch"
import { useJustySettings, useUpdateJusty } from "@/lib/mascot-preference"
import type { OutfitChoice } from "@/lib/justy-outfits"
import { useSeasonsDisabled } from "@/lib/season-preference"
import {
  defaults,
  palettes,
  sizes,
  type JustySettings,
} from "@/lib/justy-settings"

const colors = {
  original: "Original",
  aurora: "Aurora",
  ocean: "Ocean",
  lavender: "Lavender",
  sunset: "Sunset",
} as const
const presets = Object.keys(colors) as (keyof typeof colors)[]
const examples = [
  ["default", "Ready"],
  ["thinking", "Thinking"],
  ["listening", "Listening"],
  ["speaking", "Speaking"],
  ["celebrating", "Success"],
  ["sleeping", "Sleeping"],
] as const
const wardrobe: [OutfitChoice, string][] = [
  ["auto", "Automatic"],
  ["none", "No outfit"],
  ["beanie", "Winter"],
  ["flowers", "Spring"],
  ["bunny", "Easter"],
  ["strawhat", "Summer"],
  ["scarf", "Autumn"],
  ["witch", "Halloween"],
  ["santa", "Christmas"],
  ["party", "New Year’s Eve"],
]
const behavior = [
  ["track", "Follow the pointer"],
  ["reduced", "Reduce animations"],
  ["sleep", "Sleep after inactivity"],
  ["audio", "React to audio levels"],
  ["intro", "Interactive welcome"],
  ["surprises", "Little surprises"],
] as const
const notifications = [
  ["transcripts", "Transcriptions"],
  ["agents", "Agent tasks and approvals"],
  ["errors", "Error messages"],
] as const
type ToggleKey =
  (typeof behavior)[number][0] | (typeof notifications)[number][0]

function Options<T extends string>({
  label,
  value,
  options,
  change,
}: {
  label: string
  value: T
  options: Record<T, string>
  change: (v: T) => void
}) {
  const { t } = useTranslations()
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex flex-wrap gap-1 rounded-xl bg-muted p-1">
        {(Object.keys(options) as T[]).map((id) => (
          <button
            type="button"
            key={id}
            className="flex-1 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
            aria-pressed={id === value}
            onClick={() => change(id)}
          >
            {t(options[id])}
          </button>
        ))}
      </div>
    </div>
  )
}

function Preview() {
  const { t } = useTranslations()
  const p = useJustySettings()
  const [mood, setMood] = useState<MascotMood>("default")
  const reduced = useReducedMotion() || p.reduced
  const [level, setLevel] = useState(0)
  const metered = p.audio && (mood === "listening" || mood === "speaking")
  const bubble = mood === "celebrating" && p.notices && p.transcripts
  useEffect(() => {
    if (!bubble) return
    const timer = setTimeout(() => setMood("default"), p.seconds * 1000)
    return () => clearTimeout(timer)
  }, [bubble, p.seconds])
  const [settledSide, setSettledSide] = useState(p.side)
  const inCorner = bubble || settledSide !== p.side
  useEffect(() => {
    if (settledSide === p.side) return
    const timer = setTimeout(() => setSettledSide(p.side), 1800)
    return () => clearTimeout(timer)
  }, [settledSide, p.side])
  const color = p.palette === "custom" ? p.color : palettes[p.palette]
  useEffect(() => {
    if (!metered || reduced) return
    const timer = setInterval(
      () =>
        setLevel(
          Math.abs(
            Math.sin(performance.now() / 196) *
              Math.cos(performance.now() / 130)
          )
        ),
      90
    )
    return () => clearInterval(timer)
  }, [metered, reduced])
  return (
    <div className="flex flex-col gap-3">
      <div
        className="relative isolate overflow-hidden rounded-3xl bg-[#090d1b] p-5 text-white"
        onPointerMove={(event) => {
          if (!p.track || reduced || event.pointerType === "touch") return
          const el = event.currentTarget,
            box = el.getBoundingClientRect()
          el.style.setProperty(
            "--look-x",
            ((event.clientX - box.left) / box.width - 0.5) * 14 + "%"
          )
          el.style.setProperty(
            "--look-y",
            ((event.clientY - box.top) / box.height - 0.5) * 52 + "%"
          )
        }}
        onPointerLeave={(event) => {
          event.currentTarget.style.removeProperty("--look-x")
          event.currentTarget.style.removeProperty("--look-y")
        }}
      >
        <div
          aria-hidden
          className="absolute inset-0 -z-10"
          style={{
            background: `radial-gradient(ellipse at 50% 46%,${color}65,transparent 65%),radial-gradient(ellipse at 15% 92%,#26b9df25,transparent 55%)`,
          }}
        />
        <div className="flex items-center justify-between text-xs font-medium text-white/75">
          <span>{t("Live preview")}</span>
          <span>
            {t(p.palette === "custom" ? "Custom color" : colors[p.palette])}
          </span>
        </div>
        <div className="relative flex h-56 items-center justify-center">
          {bubble && (
            <div
              className={`absolute top-5 flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3 text-sm ring-1 ring-white/15 ${p.side === "left" ? "left-0 rounded-bl-sm" : "right-0 rounded-br-sm"}`}
            >
              <CheckCircle2 size={16} />
              {t("Your transcript is ready.")}
            </div>
          )}
          <button
            type="button"
            aria-label={t("Next animation")}
            className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full ${reduced ? "" : "transition-[left,top,width,height] duration-300"}`}
            style={{
              left: inCorner ? (p.side === "left" ? "26%" : "74%") : "50%",
              top: inCorner ? "74%" : "50%",
              width: sizes[p.size] * (inCorner ? 1.35 : 1.85),
              height: sizes[p.size] * (inCorner ? 1.35 : 1.85),
            }}
            onClick={() =>
              setMood(
                examples[
                  (examples.findIndex(([id]) => id === mood) + 1) %
                    examples.length
                ][0]
              )
            }
          >
            <Mascot
              size="100%"
              mood={mood}
              headphones={mood === "listening"}
              level={metered ? level : undefined}
            />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {examples.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMood(id)}
              aria-pressed={mood === id}
              className="rounded-full border border-white/15 px-1 py-1.5 text-xs text-white/80 hover:bg-white/10 aria-pressed:bg-white aria-pressed:text-slate-950"
            >
              {t(label)}
            </button>
          ))}
        </div>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        {t("Enlarged preview with simulated audio.")}
      </p>
    </div>
  )
}

export function JustyStudio() {
  const { t } = useTranslations()
  const seasonsDisabled = useSeasonsDisabled()
  const p = useJustySettings()
  const save = useUpdateJusty()
  function toggle(key: ToggleKey, label: string, disabled = false) {
    return (
      <Frame.Row key={key}>
        <Frame.Content>
          <Frame.Title as="p">{t(label)}</Frame.Title>
        </Frame.Content>
        <Frame.Actions>
          <Switch
            disabled={disabled}
            checked={p[key]}
            label={t(label)}
            onCheckedChange={(v) => save({ [key]: v })}
          />
        </Frame.Actions>
      </Frame.Row>
    )
  }
  function range(
    key: "glow" | "seconds",
    label: string,
    min: number,
    max: number,
    suffix: string
  ) {
    return (
      <label className="flex flex-col gap-2 text-sm">
        <span className="flex justify-between gap-2 font-medium">
          {label}
          <span className="text-muted-foreground tabular-nums">
            {p[key]}
            {suffix}
          </span>
        </span>
        <input
          aria-label={label}
          className="w-full cursor-pointer accent-primary"
          type="range"
          min={min}
          max={max}
          value={p[key]}
          aria-valuetext={p[key] + suffix}
          onChange={(event) => save({ [key]: event.target.valueAsNumber })}
        />
      </label>
    )
  }
  return (
    <Frame className="@container">
      <Frame.Panel>
        <Frame.Row className="flex-wrap gap-3">
          <Frame.Content>
            <Frame.Title as="p">{t("Justy Studio")}</Frame.Title>
            <Frame.Description>
              {t("Saved automatically for your account in this browser.")}
            </Frame.Description>
          </Frame.Content>
          <Frame.Actions>
            <Switch
              label={t("Show Justy")}
              checked={p.enabled}
              onCheckedChange={(enabled) => save({ enabled })}
            />
          </Frame.Actions>
        </Frame.Row>
        {p.enabled && (
          <>
            <div className="grid items-start gap-6 p-4 @2xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <Preview />
              <div className="flex min-w-0 flex-col gap-5">
                <fieldset className="min-w-0">
                  <legend className="mb-3 text-sm font-medium">
                    {t("Color")}
                  </legend>
                  <ColorPicker
                    value={
                      p.palette === "custom" ? p.color : palettes[p.palette]
                    }
                    alpha={false}
                    getName={(hex) => {
                      const preset = presets.find((id) => palettes[id] === hex)
                      return t(preset ? colors[preset] : "Custom color")
                    }}
                    onValueChange={(color) => {
                      const preset = presets.find(
                        (id) => palettes[id] === color
                      )
                      save(
                        preset
                          ? { palette: preset }
                          : { palette: "custom", color }
                      )
                    }}
                  >
                    <ColorPicker.Swatches
                      aria-label={t("Color")}
                      colors={[...presets.map((id) => palettes[id]), p.color]}
                    >
                      <ColorPicker.More
                        aria-label={t("Choose custom color")}
                        title={t("Choose custom color")}
                      />
                    </ColorPicker.Swatches>
                    <ColorPicker.Content>
                      <ColorPicker.Panel showSwatches={false} />
                    </ColorPicker.Content>
                  </ColorPicker>
                </fieldset>
                {range("glow", t("Glow intensity"), 0, 100, " %")}
                <Options<JustySettings["size"]>
                  label={t("Floating size")}
                  value={p.size}
                  options={{
                    small: "Small",
                    standard: "Standard",
                    large: "Large",
                  }}
                  change={(size) => save({ size })}
                />
                <Options<JustySettings["side"]>
                  label={t("Position")}
                  value={p.side}
                  options={{ left: "Bottom left", right: "Bottom right" }}
                  change={(side) => save({ side })}
                />
                <div className="border-t pt-5">
                  <Options<JustySettings["personality"]>
                    label={t("Personality")}
                    value={p.personality}
                    options={{
                      quiet: "Reserved",
                      balanced: "Balanced",
                      lively: "Lively",
                    }}
                    change={(personality) => save({ personality })}
                  />
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {p.personality === "quiet"
                      ? t(
                          "Justy hides when idle and appears for activities and notices."
                        )
                      : p.personality === "lively"
                        ? t("More movement and a smile when you hover.")
                        : t(
                            "Gentle motion and a curious glance when you hover."
                          )}
                  </p>
                </div>
              </div>
            </div>
            <Frame.Section title={t("Outfit")}>
              <div className="flex flex-col gap-3 p-4">
                <div
                  aria-label={t("Outfit")}
                  className="grid grid-cols-2 gap-2 @sm:grid-cols-3 @lg:grid-cols-5"
                  role="group"
                >
                  {wardrobe.map(([id, label]) => (
                    <button
                      aria-pressed={p.outfit === id}
                      className="flex flex-col items-center gap-3 rounded-2xl border px-2 pt-8 pb-3 text-sm text-muted-foreground hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-foreground"
                      key={id}
                      onClick={() => save({ outfit: id })}
                      type="button"
                    >
                      <Mascot outfit={id} paused size={48} />
                      {t(label)}
                    </button>
                  ))}
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {p.outfit === "auto" && seasonsDisabled
                    ? t(
                        "Seasonal effects are off, so Justy wears no outfit automatically."
                      )
                    : t(
                        "Automatic follows the seasons and holidays. While listening, Justy wears headphones instead."
                      )}
                </p>
              </div>
            </Frame.Section>
            <Frame.Section title={t("Behavior")}>
              {behavior.map(([key, label]) =>
                toggle(key, label, key === "track" && p.reduced)
              )}
            </Frame.Section>
            <Frame.Section title={t("Speech bubbles")}>
              <Frame.Row>
                <Frame.Content>
                  <Frame.Title as="p">{t("Show proactive hints")}</Frame.Title>
                  <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                    {t(
                      "These settings only affect Justy. Your notification inbox stays unchanged."
                    )}
                  </Frame.Description>
                </Frame.Content>
                <Frame.Actions>
                  <Switch
                    checked={p.notices}
                    label={t("Show proactive hints")}
                    onCheckedChange={(notices) => save({ notices })}
                  />
                </Frame.Actions>
              </Frame.Row>
              {p.notices &&
                notifications.map(([key, label]) => toggle(key, label))}
              {p.notices && (
                <div className="px-4 py-3">
                  {range("seconds", t("Display duration"), 3, 30, " s")}
                </div>
              )}
            </Frame.Section>
            <Frame.Row className="justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => save(defaults)}
              >
                <RotateCcw />
                {t("Reset Justy to defaults")}
              </Button>
            </Frame.Row>
          </>
        )}
      </Frame.Panel>
    </Frame>
  )
}
