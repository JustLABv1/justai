"use client"

import { useState } from "react"
import { CircleAlert, Info, RefreshCw } from "lucide-react"
import { useTranslations } from "@/components/locale-provider"
import { Alert } from "@/components/panelui/alert"
import { Button } from "@/components/panelui/button"
import { Spinner } from "@/components/panelui/spinner"
import { api } from "@/lib/api"
import type { TopicSpeakerState } from "./live-transcription-orbit"

/**
 * Explains the speakers of an agenda item's own transcript. Until they are separated
 * the item lists a single voice, which otherwise looks like a finished result.
 */
export function TopicSpeakerNotice({
  state,
  onRetried,
  onError,
}: {
  state: TopicSpeakerState
  onRetried: () => void
  onError: (message: string) => void
}) {
  const { t } = useTranslations()
  const [busy, setBusy] = useState(false)

  if (state.status === "failed") {
    const retry = async () => {
      setBusy(true)
      try {
        await api.post(`/api/v1/transcription/topics/${state.topicId}/speakers`)
        onRetried()
      } catch (error) {
        onError(
          error instanceof Error
            ? error.message
            : t("Speaker separation could not be started.")
        )
      } finally {
        setBusy(false)
      }
    }
    return (
      <Alert tone="destructive">
        <Alert.Icon>
          <CircleAlert />
        </Alert.Icon>
        <Alert.Title>
          {t("Speakers of this topic could not be separated")}
        </Alert.Title>
        {state.error ? (
          <Alert.Description>{t(state.error)}</Alert.Description>
        ) : null}
        <Alert.Actions>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void retry()}
          >
            <RefreshCw data-icon="inline-start" />
            {t("Try again")}
          </Button>
        </Alert.Actions>
      </Alert>
    )
  }

  if (state.status === "processing") {
    return (
      <Alert role="status" tone="info">
        <Alert.Icon>
          <Spinner size="sm" />
        </Alert.Icon>
        <Alert.Title>
          {t("Separating the speakers of this topic")}
        </Alert.Title>
        <Alert.Description>
          {t("Until then, the whole topic is listed as one voice.")}
        </Alert.Description>
      </Alert>
    )
  }

  return (
    <Alert role="status">
      <Alert.Icon>
        <Info />
      </Alert.Icon>
      <Alert.Title>
        {state.status === "edited"
          ? t("Speakers are not separated for an edited transcript")
          : t("Speakers are not separated yet")}
      </Alert.Title>
      <Alert.Description>
        {state.status === "edited"
          ? t(
              "This transcript was changed by hand, so speaker separation no longer replaces its speakers."
            )
          : t(
              "The speakers of this topic are separated together with the sitting once its recording ends. Until then, the whole topic is listed as one voice."
            )}
      </Alert.Description>
    </Alert>
  )
}
