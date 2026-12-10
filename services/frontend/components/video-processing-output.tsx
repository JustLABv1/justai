"use client"

import { useTranslations } from "@/components/locale-provider"
import { useEffect, useRef, useState } from "react"
import { Alert } from "@/components/panelui/alert"
import { Frame } from "@/components/panelui/frame"
import { speakerDisplayName } from "@/components/video-transcript-workspace"
import type {
  TranscriptionSegment,
  TranscriptionSpeaker,
  TranscriptionVideoUpload,
} from "@/lib/types"
import styles from "./video-processing-progress.module.css"

function timestamp(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}

export function VideoProcessingOutput({
  step,
  upload,
  segments,
  speakers,
  error,
}: {
  step: string
  upload: TranscriptionVideoUpload
  segments: TranscriptionSegment[]
  speakers: TranscriptionSpeaker[]
  error?: string
}) {
  const { t } = useTranslations()

  const viewport = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const parallel = upload.pipeline?.find(
    (item) => item.key === "transcription"
  )?.parallel
  const preview = parallel?.previewSegments ?? []
  const speakerById = new Map(speakers.map((speaker) => [speaker.id, speaker]))
  // One transcript for every step after upload: speakers and corrections are
  // added to the rows already on screen instead of replacing them.
  const usePreview =
    step === "transcription" &&
    preview.length > 0 &&
    !segments.some((s) => s.text.trim())
  const blocks: TranscriptBlock[] = (
    usePreview
      ? preview.map((block, index) => ({
          key: `${block.startOffsetMs}:${block.endOffsetMs}:${index}`,
          startOffsetMs: block.startOffsetMs,
          text: block.text,
        }))
      : segments.map((segment) => {
          const speaker = segment.speakerId
            ? speakerById.get(segment.speakerId)
            : undefined
          return {
            key: segment.id,
            startOffsetMs: segment.startOffsetMs,
            text: segment.text,
            polished: segment.polishedText?.trim() || undefined,
            speaker: speaker
              ? {
                  name: speakerDisplayName(speaker, t),
                  color: speaker.color,
                }
              : undefined,
          }
        })
  )
    .filter((block) => block.text.trim())
    .sort((a, b) => a.startOffsetMs - b.startOffsetMs)
    .slice(-200)
  const polishedCount = blocks.filter((block) => block.polished).length
  const showsTranscript = [
    "transcription",
    "diarization",
    "speaker_names",
    "grammar",
    "finalization",
  ].includes(step)
  const lastBlock = blocks.at(-1)
  useEffect(() => {
    following.current = true
  }, [step])
  useEffect(() => {
    if (following.current && viewport.current)
      viewport.current.scrollTop = viewport.current.scrollHeight
  }, [step, blocks.length, lastBlock?.text])
  const heading =
    upload.status === "queued"
      ? t("Waiting to start")
      : step === "upload"
        ? t("Uploading your recording")
        : t("Transcript preview")
  const count =
    step === "transcription" && parallel?.sliceCount
      ? t("{value0} / {value1} blocks processed", {
          value0: parallel.completedSlices ?? 0,
          value1: parallel.sliceCount,
        })
      : (step === "diarization" || step === "speaker_names") && speakers.length
        ? t("{value0} speakers", { value0: speakers.length })
        : step === "grammar" && blocks.length
          ? t("{value0} / {value1} text blocks polished", {
              value0: polishedCount,
              value1: blocks.length,
            })
          : blocks.length
            ? t("{value0} text blocks", { value0: blocks.length })
            : null
  const muted = "text-sm text-muted-foreground"
  return (
    <Frame aria-label={t("Current step output")}>
      <Frame.Header>
        <Frame.Title>{heading}</Frame.Title>
        {count ? (
          <Frame.Action>
            <span role="status">{count}</span>
          </Frame.Action>
        ) : null}
      </Frame.Header>
      <Frame.Panel>
        {error ? (
          <Frame.Row>
            <Frame.Content>
              <Alert tone="destructive" variant="plain">
                <Alert.Title>{t("Processing needs attention")}</Alert.Title>
                <Alert.Description>{t(error)}</Alert.Description>
              </Alert>
            </Frame.Content>
          </Frame.Row>
        ) : null}
        {upload.status === "queued" ? (
          <Frame.Row>
            <Frame.Content>
              <p className={muted}>
                {upload.workerStatus?.queuePosition
                  ? t(
                      "Position {value0} in the queue. Processing starts when a worker is available.",
                      { value0: upload.workerStatus.queuePosition }
                    )
                  : t(
                      "Your video is queued. Processing will start automatically."
                    )}
              </p>
            </Frame.Content>
          </Frame.Row>
        ) : step === "upload" ? (
          <Frame.Row>
            <Frame.Content>
              <Frame.Title as="p">{upload.fileName}</Frame.Title>
              <Frame.Description>
                {(upload.bytes / 1048576).toFixed(1)} /{" "}
                {(upload.expectedBytes / 1048576).toFixed(1)} {t("MB uploaded")}
              </Frame.Description>
            </Frame.Content>
          </Frame.Row>
        ) : showsTranscript && blocks.length ? (
          <Frame.Row className="items-start">
            <div
              ref={viewport}
              onScroll={() => {
                const el = viewport.current
                if (el)
                  following.current =
                    el.scrollHeight - el.scrollTop - el.clientHeight < 40
              }}
              tabIndex={0}
              aria-label={heading}
              className="flex max-h-80 min-w-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain rounded-md focus-visible:outline-2 focus-visible:outline-ring"
            >
              {blocks.map((block, index) => (
                <TranscriptRow
                  block={block}
                  // Speakers arrive all at once; let them land line by line
                  // down the lines in view, which sit at the end of the list.
                  cascadeMs={Math.max(0, index - (blocks.length - 14)) * 70}
                  key={block.key}
                  pendingSpeaker={step === "diarization"}
                />
              ))}
            </div>
          </Frame.Row>
        ) : showsTranscript ? (
          <Frame.Row>
            <Frame.Content>
              <p className={muted}>
                {t("Text blocks will appear here as they arrive.")}
              </p>
            </Frame.Content>
          </Frame.Row>
        ) : (
          <Frame.Row>
            <Frame.Content>
              <p className={muted}>
                {segments.length} {t("transcript segments and")}{" "}
                {speakers.length}{" "}
                {t("speakers. Saving the transcript for review and export.")}
              </p>
            </Frame.Content>
          </Frame.Row>
        )}
        {showsTranscript && blocks.length > 0 ? (
          <Frame.Row>
            <Frame.Content>
              <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                {step === "diarization" && !speakers.length
                  ? error
                    ? t(
                        "No speaker assignments are available. Retry or continue without speaker separation."
                      )
                    : t(
                        "Speaker assignments will appear when recognition finishes."
                      )
                  : t(
                      "Preview · text and speaker assignments may still change."
                    )}
              </Frame.Description>
            </Frame.Content>
          </Frame.Row>
        ) : null}
      </Frame.Panel>
    </Frame>
  )
}

type TranscriptBlock = {
  key: string
  startOffsetMs: number
  text: string
  polished?: string
  speaker?: { name: string; color: string }
}

/** A transcript line; its corrected wording fades in over the raw text when it arrives. */
function TranscriptRow({
  block,
  cascadeMs,
  pendingSpeaker,
}: {
  block: TranscriptBlock
  cascadeMs: number
  /** Speakers are being separated: hold a place for the label. */
  pendingSpeaker: boolean
}) {
  const { t } = useTranslations()
  // Only lines corrected while on screen are highlighted, not ones that arrived corrected.
  const [arrivedPolished] = useState(() => Boolean(block.polished))
  const polished = Boolean(block.polished)
  return (
    <div
      className={`${styles.result} grid grid-cols-[3rem_minmax(0,1fr)] gap-x-2 gap-y-0.5`}
      data-polished={polished || undefined}
    >
      <p className="pt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
        {timestamp(block.startOffsetMs)}
      </p>
      <div className="min-w-0">
        {block.speaker ? (
          // Keyed by name, so a recognised name replaces "Speaker 1" with the same motion.
          <p
            className={`${styles.speaker} flex items-center gap-1.5 text-xs font-medium`}
            key={block.speaker.name}
            style={{
              color: block.speaker.color,
              animationDelay: `${cascadeMs}ms`,
            }}
          >
            <span
              aria-hidden="true"
              className={`${styles.speakerDot} size-1.5 rounded-full bg-current`}
            />
            {block.speaker.name}
          </p>
        ) : pendingSpeaker ? (
          <p
            className={`${styles.speakerPending} flex items-center gap-1.5 text-xs font-medium text-muted-foreground`}
          >
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-current opacity-50"
            />
            {t("Speaker ?")}
          </p>
        ) : null}
        <p
          className={`${styles.text} text-sm leading-6`}
          data-flash={polished && !arrivedPolished ? "" : undefined}
        >
          <span
            aria-hidden={polished || undefined}
            className={`${styles.raw} text-muted-foreground`}
          >
            {block.text}
          </span>
          {block.polished ? (
            <span className={styles.polished}>{block.polished}</span>
          ) : null}
        </p>
      </div>
    </div>
  )
}
