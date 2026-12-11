"use client"

import { useEffect, useMemo, useState } from "react"
import { Info, Play, RefreshCw, TriangleAlert } from "lucide-react"
import { useTranslations } from "@/components/locale-provider"
import { Alert } from "@/components/panelui/alert"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { ProcessingStepRow } from "@/components/processing-step-row"
import { ProcessingTimeline } from "@/components/processing-timeline"
import { api } from "@/lib/api"
import {
  topicSpeakerSteps,
  topicSpeakerTimeline,
} from "@/lib/processing-timeline"
import type { TopicSpeakerState } from "./live-transcription-orbit"

/** The item's own run has not started and will not on its own before the sitting ends. */
const waitsForSitting = (state: TopicSpeakerState) =>
  state.status === "waiting" && state.stage === "sitting"

/** The item's speakers are still on their way: the panel opens first and follows them. */
export function topicSpeakersActive(
  state: TopicSpeakerState | null | undefined
) {
  if (!state) return false
  return (
    state.status === "processing" ||
    state.status === "failed" ||
    (state.status === "waiting" && !waitsForSitting(state))
  )
}

/** The panel has something to show: the run is coming, running, broken or skipped. */
export function topicSpeakersShown(
  state: TopicSpeakerState | null | undefined
) {
  return Boolean(state && state.status !== "edited")
}

const stepDetails: Record<string, string> = {
  wait: "Waiting for the last lines of the topic",
  audio: "Cutting the topic from the recording of the sitting",
  separation: "Telling the voices in the topic apart",
  names: "Placing voices on the lines and naming them from the announcements",
}

/**
 * Speaker separation of an agenda item's own transcript, step by step: like the
 * post-processing of a whole recording, shown in the workspace's processing tab.
 */
export function TopicSpeakerProcessingPanel({
  state,
  onRetried,
  onError,
  readOnly = false,
}: {
  state: TopicSpeakerState
  onRetried: () => void
  onError: (message: string) => void
  readOnly?: boolean
}) {
  const { t } = useTranslations()
  const [busy, setBusy] = useState(false)
  const waitingForEnd = state.status === "waiting" && !waitsForSitting(state)
  const now = useNow(waitingForEnd)
  const waitedMs =
    waitingForEnd && state.since
      ? Math.max(0, now - new Date(state.since).getTime())
      : undefined
  const timeline = useMemo(
    () => topicSpeakerTimeline(state, waitedMs),
    [state, waitedMs]
  )
  const steps = topicSpeakerSteps(state)
  const sitting = state.stage === "sitting"

  const start = async () => {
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

  const badge =
    state.status === "failed"
      ? { tone: "destructive" as const, label: t("Needs attention") }
      : state.status === "skipped"
        ? { tone: "secondary" as const, label: t("Skipped") }
        : state.status === "processing"
          ? { tone: "info" as const, label: t("In progress") }
          : { tone: "warning" as const, label: t("Queued") }
  const description =
    state.status === "failed"
      ? t("The transcript is saved. Try again to separate the speakers.")
      : state.status === "skipped"
        ? t(
            state.error ||
              "The speakers of this topic are not separated on their own."
          )
        : state.status === "processing" && sitting
          ? t(
              "The whole sitting is being separated by speaker. This topic takes over its voices."
            )
          : waitsForSitting(state)
            ? t(
                "The speakers of this topic are separated with the sitting once capture ends. You can start it now instead."
              )
            : t(
                "Until the speakers are separated, the whole topic is listed as one voice."
              )

  return (
    <section
      aria-label={t("Speaker separation of this topic")}
      className="flex shrink-0 flex-col gap-4"
    >
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            {t("Speaker separation of this topic")}
          </h2>
          <Badge dot size="sm" variant={badge.tone}>
            {badge.label}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>

      <ProcessingTimeline
        label={t("Speaker separation of this topic")}
        model={timeline}
      />

      <ul
        aria-label={t("Speaker separation of this topic")}
        className="flex flex-col gap-0.5"
      >
        {steps.map((step, index) => {
          const active = step.state === "active" || step.state === "failed"
          return (
            <ProcessingStepRow
              active={active}
              detail={
                step.state === "completed"
                  ? t("Completed")
                  : step.state === "skipped"
                    ? t("Skipped")
                    : step.state === "failed"
                      ? t("Needs attention")
                      : step.state === "active"
                        ? t(
                            sitting && step.key === "separation"
                              ? "The whole sitting is being separated"
                              : stepDetails[step.key]
                          )
                        : t("Pending")
              }
              index={index}
              key={step.key}
              label={t(step.label)}
              state={step.state}
            />
          )
        })}
      </ul>

      {state.status === "failed" ? (
        <Alert tone="destructive">
          <Alert.Title>
            {t("Speakers of this topic could not be separated")}
          </Alert.Title>
          {state.error ? (
            <Alert.Description>{t(state.error)}</Alert.Description>
          ) : null}
          {readOnly ? null : (
            <Alert.Actions>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void start()}
              >
                <RefreshCw data-icon="inline-start" />
                {t("Try again")}
              </Button>
            </Alert.Actions>
          )}
        </Alert>
      ) : waitsForSitting(state) && !readOnly ? (
        <div>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void start()}
          >
            <Play data-icon="inline-start" />
            {t("Separate speakers now")}
          </Button>
        </div>
      ) : null}
    </section>
  )
}

/** A clock that ticks every second while on, for the wait before the run starts. */
function useNow(on: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [on])
  return now
}

/**
 * Explains the speakers of an agenda item's own transcript above the speaker list.
 * Until they are separated the item lists a single voice, which otherwise looks like a
 * finished result; the steps themselves are in the post-processing tab.
 */
export function TopicSpeakerNotice({ state }: { state: TopicSpeakerState }) {
  const { t } = useTranslations()
  const title =
    state.status === "edited"
      ? t("Speakers are not separated for an edited transcript")
      : state.status === "failed"
        ? t("Speakers of this topic could not be separated")
        : state.status === "skipped"
          ? t("The speakers of this topic are not separated on their own")
          : state.status === "processing"
            ? t("Separating the speakers of this topic")
            : t("Speakers are not separated yet")
  const description =
    state.status === "edited"
      ? t(
          "This transcript was changed by hand, so speaker separation no longer replaces its speakers."
        )
      : state.status === "skipped"
        ? t(
            state.error || "Until then, the whole topic is listed as one voice."
          )
        : state.status === "failed"
          ? t(
              "The post-processing tab shows which step failed and lets you try again."
            )
          : t(
              "Until then, the whole topic is listed as one voice. The post-processing tab shows each step."
            )
  return (
    <Alert
      role="status"
      tone={state.status === "failed" ? "destructive" : "neutral"}
    >
      <Alert.Icon>
        <Info />
      </Alert.Icon>
      <Alert.Title>{title}</Alert.Title>
      <Alert.Description>{description}</Alert.Description>
    </Alert>
  )
}

/**
 * Above the transcript of an item that was not selected in a "selected topics only"
 * capture. It holds only what was recorded while a selected item still counted as
 * running, which otherwise looks like the whole item.
 */
export function TopicNotSelectedNotice() {
  const { t } = useTranslations()
  return (
    <Alert role="status" tone="warning" variant="plain">
      <Alert.Icon>
        <TriangleAlert />
      </Alert.Icon>
      <Alert.Title>{t("Only partly recorded")}</Alert.Title>
      <Alert.Description>
        {t(
          "This topic was not selected for recording. The transcript only holds what was recorded while a selected topic still counted as running."
        )}
      </Alert.Description>
    </Alert>
  )
}
