"use client"

import { VoiceSelect } from "./voice-select"
import { scopeLabel } from "@/components/voice-controls"
import { useEffect, useState } from "react"
import { api } from "@/lib/api"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"

type Library = {
  names?: string[]
  available: boolean
  suggestion: string
  enrolled: boolean
  scope: string
}

export function SpeakerLibrary({
  sessionId,
  speakerId,
  name,
  onSelect,
}: {
  sessionId: string
  speakerId: string
  name: string
  onSelect: (name: string) => void
}) {
  const { t } = useTranslations()
  const path = `/api/v1/transcription/sessions/${sessionId}/speakers/${speakerId}/library`
  const [data, setData] = useState<Library>()
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    api
      .get<Library>(path)
      .then((value) => {
        if (active) setData(value)
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [path])
  async function change() {
    setBusy(true)
    setError(false)
    try {
      await api.post(path, { name: name.trim() })
      setData(await api.get<Library>(path))
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  if (!data && !error) return null
  const enrolled = data?.enrolled && !data.available
  return (
    <section className="space-y-2 rounded-xl bg-muted p-3 text-sm">
      <h3 className="font-medium">{t("Speaker library")}</h3>
      {error && (
        <p role="alert" className="text-destructive">
          {t("Speaker library unavailable.")}
        </p>
      )}
      {data?.suggestion && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => onSelect(data.suggestion)}
        >
          {t("Voice match")} · {data.suggestion}
        </Button>
      )}
      {data && (
        <p className="text-xs text-muted-foreground">
          {t(scopeLabel(data.scope))} ·{" "}
          {enrolled
            ? t("Sample saved")
            : data.available
              ? t("Saving adds the name to the selected library immediately.")
              : t("No new sample available.")}
        </p>
      )}
      {data?.available && !!data.names?.length && (
        <VoiceSelect
          label={t("Select existing speaker")}
          items={data.names.map((n) => ({ label: n, value: n }))}
          value={data.names.includes(name) ? name : ""}
          onChange={onSelect}
        />
      )}
      {data?.available && !enrolled && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={busy || !name.trim()}
          onClick={() => void change()}
        >
          {t("Save voiceprint under this name")}
        </Button>
      )}
    </section>
  )
}
