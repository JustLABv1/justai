"use client"

import { useId, useState } from "react"
import { ChevronDown } from "lucide-react"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Switch } from "@/components/panelui/switch"
import {
  captionEndpointChoices,
  defaultCaptionOptions,
  saveCaptionOptions,
  type VideoCaptionOptions,
} from "@/components/video-caption-settings"
import { OptionRow, type useVoiceOptions } from "@/components/voice-controls"
import type { Endpoint } from "@/lib/types"
import { cn } from "@/lib/utils"

type Props = {
  /** Off when the speaker separation in use cannot compare voices. */
  voice?: ReturnType<typeof useVoiceOptions>
  /** Left out for sources without pictures. */
  captions?: {
    value: VideoCaptionOptions | null
    onChange: (value: VideoCaptionOptions | null) => void
    description: string
  }
  endpoints: Endpoint[]
}

function changeCaptions(
  captions: NonNullable<Props["captions"]>,
  endpoints: Endpoint[],
  on: boolean
) {
  const next = on ? (captions.value ?? defaultCaptionOptions(endpoints)) : null
  captions.onChange(next)
  saveCaptionOptions(next)
}

/**
 * One switch for every way JustAI can name the separated voices. The single
 * sources open below it, so they stay next to the choice they belong to.
 */
export function SpeakerNamesRow({ voice, captions, endpoints }: Props) {
  const { t } = useTranslations()
  const [open, setOpen] = useState(false)
  const detailsId = useId()
  const library = voice?.recognition
  const available = captionEndpointChoices(endpoints).length > 0
  const pictures = available ? captions : undefined
  // Nothing to recognize names with; storing voiceprints may still be allowed.
  if (!library && !pictures) return voice?.controls || null
  const on = Boolean(voice?.options || pictures?.value)
  // Once on, name only the sources in use.
  const voices = on ? library?.on : library
  const screen = on ? pictures?.value : pictures
  return (
    <>
      <OptionRow
        label={t("Recognize names")}
        description={
          voices && screen
            ? t(
                "From known voices, names shown on screen and what is said. Uncertain matches stay suggestions."
              )
            : voices
              ? t(
                  "From known voices and what is said. Uncertain matches stay suggestions."
                )
              : screen
                ? t(
                    "From names shown on screen and what is said. Uncertain matches stay suggestions."
                  )
                : t("Only stores new voiceprints.")
        }
      >
        {(id) => (
          <>
            {on ? (
              <Button
                aria-controls={detailsId}
                aria-expanded={open}
                onClick={() => setOpen(!open)}
                size="sm"
                type="button"
                variant="ghost"
              >
                {t("Adjust")}
                <ChevronDown
                  aria-hidden="true"
                  className={cn("transition-transform", open && "rotate-180")}
                />
              </Button>
            ) : null}
            <Switch
              id={id}
              checked={on}
              onCheckedChange={(next) => {
                voice?.toggle(next)
                if (pictures) changeCaptions(pictures, endpoints, next)
                if (!next) setOpen(false)
              }}
            />
          </>
        )}
      </OptionRow>
      {on && open ? (
        <div className="flex flex-col divide-y bg-muted/40 ps-4" id={detailsId}>
          {voice?.controls}
          {captions ? (
            <OptionRow
              label={t("Names from video captions")}
              description={
                available
                  ? captions.description
                  : t("Configure an enabled vision endpoint to use this step.")
              }
            >
              {(id) => (
                <Switch
                  id={id}
                  checked={Boolean(available && captions.value)}
                  disabled={!available}
                  onCheckedChange={(next) =>
                    changeCaptions(captions, endpoints, next)
                  }
                />
              )}
            </OptionRow>
          ) : null}
        </div>
      ) : null}
    </>
  )
}
