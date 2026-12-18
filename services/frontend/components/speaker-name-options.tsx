"use client"

import { useTranslations } from "@/components/locale-provider"
import { Frame } from "@/components/panelui/frame"
import { Switch } from "@/components/panelui/switch"
import {
  captionEndpointChoices,
  defaultCaptionOptions,
  saveCaptionOptions,
  type VideoCaptionOptions,
} from "@/components/video-caption-settings"
import { OptionRow, type useVoiceOptions } from "@/components/voice-controls"
import type { Endpoint } from "@/lib/types"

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

/** One switch for every way JustAI can name the separated voices. */
export function SpeakerNamesRow({ voice, captions, endpoints }: Props) {
  const { t } = useTranslations()
  const library = voice?.recognition
  const pictures =
    captions && captionEndpointChoices(endpoints).length > 0
      ? captions
      : undefined
  if (!library && !pictures) return null
  const on = Boolean(library?.on || pictures?.value)
  // Once on, name only the sources in use; one may be off in the advanced settings.
  const voices = on ? library?.on : library
  const screen = on ? pictures?.value : pictures
  return (
    <OptionRow
      label={t("Recognize names")}
      description={
        voices && screen
          ? t(
              "From known voices and names shown on screen. Uncertain matches stay suggestions."
            )
          : voices
            ? t("From known voices. Uncertain matches stay suggestions.")
            : t(
                "From names shown on screen. Uncertain matches stay suggestions."
              )
      }
    >
      {(id) => (
        <Switch
          id={id}
          checked={on}
          onCheckedChange={(on) => {
            library?.set(on)
            if (pictures) changeCaptions(pictures, endpoints, on)
          }}
        />
      )}
    </OptionRow>
  )
}

/** The single sources behind SpeakerNamesRow, for the advanced settings. */
export function SpeakerNameDetails({ voice, captions, endpoints }: Props) {
  const { t } = useTranslations()
  if (!voice?.controls && !captions) return null
  const available = captionEndpointChoices(endpoints).length > 0
  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>{t("Speaker names")}</Frame.Title>
      </Frame.Header>
      <Frame.Panel>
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
                onCheckedChange={(on) =>
                  changeCaptions(captions, endpoints, on)
                }
              />
            )}
          </OptionRow>
        ) : null}
      </Frame.Panel>
    </Frame>
  )
}
