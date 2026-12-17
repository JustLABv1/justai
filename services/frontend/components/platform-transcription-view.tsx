"use client"

import { PlugZap, RotateCcw } from "lucide-react"
import { useEffect, useState } from "react"

import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Frame } from "@/components/panelui/frame"
import { Input } from "@/components/panelui/input"
import { Spinner } from "@/components/panelui/spinner"
import { Tooltip } from "@/components/panelui/tooltip"
import { api } from "@/lib/api"
import { notifyError, notifySuccess } from "@/lib/feedback"

type LimitKey =
  | "audioRetentionDays"
  | "maxSessionHours"
  | "videoUploadMaxBytes"
  | "videoMaxDurationHours"
  | "liveStreamReconnectSeconds"

type LimitSetting = {
  value: number
  stored?: number
  default: number
  pinned: boolean
  min: number
  max: number
}

type TranscriptionSettings = {
  limits: Record<LimitKey, LimitSetting>
  storage: {
    driver: "local" | "s3"
    localPath?: string
    s3Endpoint?: string
    s3ProcessingEndpoint?: string
    s3Region?: string
    s3Bucket?: string
    lastTestedAt?: string
    lastError?: string
  }
}

const GiB = 1024 ** 3

const limits: Array<{
  key: LimitKey
  title: string
  description: string
  unit: string
  variable: string
  // scale converts between the stored value and what the admin types.
  scale?: number
}> = [
  {
    key: "audioRetentionDays",
    title: "Keep recordings",
    description:
      "Audio and video files are deleted after this time. Transcripts are kept.",
    unit: "days",
    variable: "transcription.audio_retention_days",
  },
  {
    key: "maxSessionHours",
    title: "Longest live session",
    description: "Live transcriptions stop automatically after this time.",
    unit: "hours",
    variable: "transcription.max_session_hours",
  },
  {
    key: "videoUploadMaxBytes",
    title: "Largest video upload",
    description: "Larger video and audio files are refused before the upload.",
    unit: "GiB",
    variable: "JUSTAI_TRANSCRIPTION_VIDEO_UPLOAD_MAX_BYTES",
    scale: GiB,
  },
  {
    key: "videoMaxDurationHours",
    title: "Longest video",
    description: "Longer videos are not transcribed.",
    unit: "hours",
    variable: "JUSTAI_TRANSCRIPTION_VIDEO_MAX_DURATION_HOURS",
  },
  {
    key: "liveStreamReconnectSeconds",
    title: "Stream reconnect delay",
    description:
      "How long a live stream transcription waits before it reconnects after the stream drops.",
    unit: "seconds",
    variable: "JUSTAI_TRANSCRIPTION_LIVE_STREAM_RECONNECT_SECONDS",
  },
]

const toInput = (value: number | undefined, scale = 1) =>
  value === undefined ? "" : String(Math.round((value / scale) * 100) / 100)

const draftFrom = (settings: TranscriptionSettings) =>
  Object.fromEntries(
    limits.map(({ key, scale }) => [
      key,
      toInput(settings.limits[key].stored, scale),
    ])
  ) as Record<LimitKey, string>

/**
 * Retention and limits for transcriptions, and the storage recordings are kept
 * in. Limits set in the server configuration are shown read-only; storage is
 * always set there.
 */
export function PlatformTranscriptionView() {
  const { t } = useTranslations()
  const [settings, setSettings] = useState<TranscriptionSettings | null>(null)

  useEffect(() => {
    let cancelled = false
    void api
      .get<TranscriptionSettings>("/api/v1/admin/transcription")
      .then((result) => {
        if (!cancelled) setSettings(result)
      })
      .catch((caught) =>
        notifyError(
          t("Transcription settings could not be loaded."),
          caught,
          t("Try again.")
        )
      )
    return () => {
      cancelled = true
    }
  }, [t])

  if (!settings) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> {t("Loading…")}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <LimitsFrame
        key={JSON.stringify(settings.limits)}
        onSaved={setSettings}
        settings={settings}
      />
      <StorageFrame settings={settings} />
    </div>
  )
}

function LimitsFrame({
  settings,
  onSaved,
}: {
  settings: TranscriptionSettings
  onSaved: (settings: TranscriptionSettings) => void
}) {
  const { t, locale } = useTranslations()
  const [draft, setDraft] = useState(() => draftFrom(settings))
  const [saving, setSaving] = useState(false)
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const changed = limits.some(
    ({ key, scale }) =>
      draft[key] !== toInput(settings.limits[key].stored, scale)
  )

  const save = async () => {
    const body: Partial<Record<LimitKey, number | null>> = {}
    for (const { key, title, scale = 1 } of limits) {
      const limit = settings.limits[key]
      if (limit.pinned) continue
      const text = draft[key].trim().replace(",", ".")
      if (!text) {
        body[key] = null
        continue
      }
      const value = Math.round(Number(text) * scale)
      if (!Number.isFinite(value) || value < limit.min || value > limit.max) {
        notifyError(
          t("{value0} is out of range.", { value0: t(title) }),
          null,
          t("Enter a value between {value0} and {value1}.", {
            value0: number.format(limit.min / scale),
            value1: number.format(limit.max / scale),
          })
        )
        return
      }
      body[key] = value
    }
    setSaving(true)
    try {
      const result = await api.put<TranscriptionSettings>(
        "/api/v1/admin/transcription",
        body
      )
      onSaved(result)
      notifySuccess(t("Transcription limits saved."))
    } catch (caught) {
      notifyError(
        t("Transcription limits could not be saved."),
        caught,
        t("Check the values and try again.")
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>{t("Retention and limits")}</Frame.Title>
        <Frame.Description>
          {t(
            "Apply to every workspace. Leave a field empty to use the default."
          )}
        </Frame.Description>
      </Frame.Header>
      <Frame.Panel>
        {limits.map(({ key, title, description, unit, variable, scale }) => {
          const limit = settings.limits[key]
          const id = `transcription-limit-${key}`
          return (
            <Frame.Row className="gap-5 py-4" key={key}>
              <Frame.Content>
                <Frame.Title as="p">
                  <label htmlFor={id}>{t(title)}</label>
                </Frame.Title>
                <p className="text-sm text-muted-foreground">
                  {t(description)}
                </p>
                {limit.pinned ? (
                  <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline">{t("Server configuration")}</Badge>
                    <span>
                      {t("Set by {value0}; change it there.", {
                        value0: variable,
                      })}
                    </span>
                  </p>
                ) : null}
              </Frame.Content>
              <Frame.Actions className="items-center gap-2">
                <Input
                  className="w-24 text-right tabular-nums"
                  disabled={limit.pinned || saving}
                  id={id}
                  inputMode="decimal"
                  onChange={(event) =>
                    setDraft({ ...draft, [key]: event.target.value })
                  }
                  placeholder={toInput(limit.default, scale)}
                  value={
                    limit.pinned ? toInput(limit.value, scale) : draft[key]
                  }
                />
                <span className="w-14 text-sm text-muted-foreground">
                  {t(unit)}
                </span>
                {!limit.pinned && draft[key] ? (
                  <Tooltip>
                    <Tooltip.Trigger
                      render={
                        <Button
                          aria-label={t("Use the default")}
                          disabled={saving}
                          onClick={() => setDraft({ ...draft, [key]: "" })}
                          size="icon-sm"
                          variant="ghost"
                        />
                      }
                    >
                      <RotateCcw aria-hidden="true" />
                    </Tooltip.Trigger>
                    <Tooltip.Content>{t("Use the default")}</Tooltip.Content>
                  </Tooltip>
                ) : (
                  <span aria-hidden className="size-8" />
                )}
              </Frame.Actions>
            </Frame.Row>
          )
        })}
      </Frame.Panel>
      <Frame.Footer className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {t("Changes apply to new recordings and sessions.")}
        </p>
        <Button
          disabled={saving || !changed}
          loading={saving}
          onClick={() => void save()}
        >
          {t(saving ? "Saving…" : "Save")}
        </Button>
      </Frame.Footer>
    </Frame>
  )
}

function StorageFrame({ settings }: { settings: TranscriptionSettings }) {
  const { t, locale } = useTranslations()
  const [storage, setStorage] = useState(settings.storage)
  const [testing, setTesting] = useState(false)
  const time = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
  })
  const rows: Array<[string, string | undefined]> =
    storage.driver === "s3"
      ? [
          [t("Type"), "S3"],
          [t("Endpoint"), storage.s3Endpoint || t("AWS default")],
          [t("Processing endpoint"), storage.s3ProcessingEndpoint],
          [t("Region"), storage.s3Region],
          [t("Bucket"), storage.s3Bucket],
        ]
      : [
          [t("Type"), t("Local directory")],
          [t("Path"), storage.localPath],
        ]

  const test = async () => {
    setTesting(true)
    try {
      await api.post("/api/v1/admin/transcription/storage/test")
      setStorage({
        ...storage,
        lastTestedAt: new Date().toISOString(),
        lastError: "",
      })
      notifySuccess(t("The storage works."))
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught)
      setStorage({
        ...storage,
        lastTestedAt: new Date().toISOString(),
        lastError: message,
      })
      notifyError(t("The storage test failed."), caught, message)
    } finally {
      setTesting(false)
    }
  }

  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>{t("Recording storage")}</Frame.Title>
        <Frame.Description>
          {t(
            "Where audio and video files are kept. Set in the server configuration, because moving it would leave existing recordings behind."
          )}
        </Frame.Description>
      </Frame.Header>
      <Frame.Panel>
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <Frame.Row className="gap-5 py-3" key={label}>
              <Frame.Content>
                <p className="text-sm text-muted-foreground">{label}</p>
              </Frame.Content>
              <Frame.Actions className="min-w-0">
                <span className="truncate font-mono text-sm">{value}</span>
              </Frame.Actions>
            </Frame.Row>
          ))}
      </Frame.Panel>
      <Frame.Footer className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {storage.lastTestedAt ? (
            storage.lastError ? (
              <>
                <Badge variant="destructive">{t("Test failed")}</Badge>
                <span className="break-all">{storage.lastError}</span>
              </>
            ) : (
              <>
                <Badge variant="success">{t("Test passed")}</Badge>
                <span>{time.format(new Date(storage.lastTestedAt))}</span>
              </>
            )
          ) : (
            <span>{t("The test writes, reads and deletes a small file.")}</span>
          )}
        </div>
        <Button
          disabled={testing}
          loading={testing}
          onClick={() => void test()}
          variant="outline"
        >
          <PlugZap data-icon="inline-start" />
          {t("Test storage")}
        </Button>
      </Frame.Footer>
    </Frame>
  )
}
