"use client"
import { useVoiceOptions } from "./voice-controls"
import { useTranslations } from "@/components/locale-provider"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Frame } from "@/components/panelui/frame"
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldDescription,
} from "@/components/ui/field"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectLabel,
  SelectItem,
} from "@/components/ui/select"
import type { Endpoint } from "@/lib/types"
import {
  VideoCaptionSettings,
  type VideoCaptionOptions,
} from "@/components/video-caption-settings"
import type { LiveTranscriptionSnapshot } from "./live-transcription-orbit"
import { api } from "@/lib/api"

export function LiveProcessingSettings({
  snapshot,
  endpoints,
  diarizationEndpoints,
  grammarEndpoints,
  onChange,
}: {
  snapshot: LiveTranscriptionSnapshot
  /** All endpoints, for choosing a vision endpoint. */
  endpoints: Endpoint[]
  diarizationEndpoints: Endpoint[]
  grammarEndpoints: Endpoint[]
  onChange: (next: LiveTranscriptionSnapshot) => void
}) {
  const { t } = useTranslations()

  const [open, setOpen] = useState(false)
  const [diarization, setDiarization] = useState(
    snapshot.session.diarizationEndpointId || "none"
  )
  const voice = useVoiceOptions(snapshot.voiceOptions)
  const pyannote = diarizationEndpoints.some(
    (endpoint) =>
      endpoint.id === diarization && endpoint.providerType === "pyannote"
  )
  const [grammar, setGrammar] = useState(
    snapshot.session.grammarEndpointId || "none"
  )
  const [captions, setCaptions] = useState<VideoCaptionOptions | null>(
    snapshot.captionOptions ?? null
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const save = async () => {
    setBusy(true)
    setError("")
    try {
      const next = await api.put<LiveTranscriptionSnapshot>(
        `/api/v1/transcription/sessions/${snapshot.session.id}/processing`,
        {
          voiceOptions: voice.ready
            ? pyannote
              ? (voice.options ?? {})
              : {}
            : undefined,
          diarizationEndpointId: diarization === "none" ? "" : diarization,
          grammarEndpointId: grammar === "none" ? "" : grammar,
          // Names are read from the voices that speaker separation finds.
          captionOptions:
            diarization !== "none" && captions?.endpointId ? captions : null,
        }
      )
      onChange(next)
      setOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Settings could not be saved.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!busy) {
          setOpen(value)
          voice.reset()
          setDiarization(snapshot.session.diarizationEndpointId || "none")
          setGrammar(snapshot.session.grammarEndpointId || "none")
          setCaptions(snapshot.captionOptions ?? null)
          setError("")
        }
      }}
    >
      <DialogTrigger render={<Button size="sm" variant="outline" />}>
        {t("Processing settings")}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("After capture ends")}</DialogTitle>
          <DialogDescription>
            {t(
              "Recognize speakers first, then polish the transcript automatically."
            )}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          {[
            {
              label: t("Speaker separation"),
              capability: "diarization" as const,
              value: diarization,
              set: setDiarization,
            },
            {
              label: t("Grammar polish"),
              capability: "chat" as const,
              value: grammar,
              set: setGrammar,
            },
          ].map((field) => {
            const choices =
              field.capability === "diarization"
                ? diarizationEndpoints
                : grammarEndpoints
            return (
              <Field key={field.label}>
                <FieldLabel>{field.label}</FieldLabel>
                <Select
                  value={field.value}
                  onValueChange={(v) => field.set(v || "none")}
                  items={[
                    { value: "none", label: "Off" },
                    ...choices.map((e) => ({ value: e.id, label: e.name })),
                  ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>{field.label}</SelectLabel>
                      <SelectItem value="none">{t("Off")}</SelectItem>
                      {choices.map((e) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {field.capability === "diarization" ? (
                  <FieldDescription>
                    {t(
                      "Audio recording is automatically enabled for speaker separation."
                    )}
                  </FieldDescription>
                ) : null}
              </Field>
            )
          })}
          {pyannote && voice.controls ? (
            <Frame>
              <Frame.Panel>{voice.controls}</Frame.Panel>
            </Frame>
          ) : null}
          {diarization !== "none" ? (
            <VideoCaptionSettings
              description={t(
                "Read the speaker names shown on screen after speaker separation. Works for TV livestreams captured through a stream relay with images."
              )}
              enabled
              endpoints={endpoints}
              onChange={setCaptions}
              value={captions}
            />
          ) : null}
        </FieldGroup>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {t(error)}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => setOpen(false)}
          >
            {t("Cancel")}
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? t("Saving…") : t("Save settings")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
