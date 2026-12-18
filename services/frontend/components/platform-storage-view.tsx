"use client"

import {
  AudioLines,
  Clock,
  File,
  Film,
  HardDrive,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"

import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { useTranslations } from "@/components/locale-provider"
import { Alert } from "@/components/panelui/alert"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Frame } from "@/components/panelui/frame"
import { Spinner } from "@/components/panelui/spinner"
import { Progress } from "@/components/ui/progress"
import { api } from "@/lib/api"
import { feedbackMessage, notifyError } from "@/lib/feedback"
import { formatBackupBytes } from "@/lib/platform-backup"

const POLL_MS = 2000

type Totals = { key: string; items: number; files: number; bytes: number }

type StorageUsage = {
  status: "idle" | "scanning" | "cleaning"
  error?: string
  report?: {
    scannedAt: string
    stores: Array<{
      driver: "local" | "s3"
      files: number
      bytes: number
      diskFree?: number
      diskTotal?: number
      failed?: boolean
    }>
    categories: Totals[]
    orphans: Totals[]
    orphanTotal: Totals
    recent: Totals
    orphanSamples: Array<{
      driver: string
      kind: string
      key: string
      files: number
      bytes: number
      modified: string
    }>
    workspaces: Array<{
      id: string
      name: string
      files: number
      bytes: number
    }>
    database: { bytes: number; areas: Totals[] }
  }
  lastCleanup?: {
    finishedAt: string
    items: number
    files: number
    bytes: number
    failed: number
  }
}

const kinds: Record<string, { label: string; icon: typeof File }> = {
  recordings: { label: "Audio recordings", icon: AudioLines },
  videos: { label: "Uploaded videos", icon: Film },
  processing: { label: "Temporary processing files", icon: Clock },
  uploads: { label: "Unfinished uploads", icon: Upload },
  other: { label: "Not created by JustAI", icon: File },
}

const databaseAreas: Record<string, string> = {
  transcripts: "Transcripts",
  knowledge: "Knowledge",
  files: "Generated files and templates",
  chats: "Chats",
  logs: "Audit and request logs",
  other: "Everything else",
}

/** What the platform stores, and files nothing refers to any more. */
export function PlatformStorageView() {
  const { t, locale } = useTranslations()
  const [usage, setUsage] = useState<StorageUsage | null>(null)
  const [loadError, setLoadError] = useState("")
  const [starting, setStarting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const firstScan = useRef(false)

  const bytes = (value: number) => formatBackupBytes(value, locale)
  const number = (value: number) => value.toLocaleString(locale)
  const date = (value: string) =>
    new Date(value).toLocaleString(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    })
  const files = (count: number) =>
    t(count === 1 ? "{count} file" : "{count} files", { count: number(count) })

  const load = useCallback(async () => {
    try {
      const result = await api.get<StorageUsage>("/api/v1/admin/storage")
      setUsage(result)
      setLoadError("")
      return result
    } catch (caught) {
      setLoadError(
        feedbackMessage(caught, "Storage information could not be loaded.")
      )
      return null
    }
  }, [])

  const start = useCallback(
    async (action: "scan" | "cleanup") => {
      setStarting(true)
      try {
        setUsage(
          await api.post<StorageUsage>(`/api/v1/admin/storage/${action}`)
        )
      } catch (caught) {
        notifyError(
          t(
            action === "scan"
              ? "The storage could not be checked."
              : "The cleanup could not be started."
          ),
          caught,
          t("Try again.")
        )
        void load()
      } finally {
        setStarting(false)
      }
    },
    [load, t]
  )

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load().then((result) => {
        // There is nothing to show before the first scan, so start it.
        if (
          result &&
          !result.report &&
          !result.error &&
          result.status === "idle" &&
          !firstScan.current
        ) {
          firstScan.current = true
          void start("scan")
        }
      })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load, start])

  const running = usage != null && usage.status !== "idle"
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => void load(), POLL_MS)
    return () => window.clearInterval(timer)
  }, [load, running])

  if (!usage) {
    return loadError ? (
      <Alert tone="destructive" variant="plain">
        <Alert.Description>{t(loadError)}</Alert.Description>
      </Alert>
    ) : (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> {t("Loading…")}
      </p>
    )
  }

  const { report, lastCleanup } = usage
  const busy = running || starting
  const fileBytes = report?.stores.reduce((sum, store) => sum + store.bytes, 0)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p
          className="flex items-center gap-2 text-sm text-muted-foreground"
          role="status"
        >
          {running ? (
            <>
              <Spinner />
              {t(
                usage.status === "cleaning"
                  ? "Removing files…"
                  : "Checking the storage…"
              )}
            </>
          ) : report ? (
            t("Checked {value0}. Repeats every day.", {
              value0: date(report.scannedAt),
            })
          ) : null}
        </p>
        <Button
          disabled={busy}
          onClick={() => void start("scan")}
          size="sm"
          variant="outline"
        >
          <RefreshCw data-icon="inline-start" />
          {t("Check now")}
        </Button>
      </div>

      {loadError || (usage.error && !running) ? (
        <Alert tone="destructive" variant="plain">
          <Alert.Description>
            {t(
              loadError ||
                "The last check failed. The backend log has the details."
            )}
          </Alert.Description>
        </Alert>
      ) : null}
      {report?.stores.some((store) => store.failed) ? (
        <Alert tone="warning" variant="plain">
          <Alert.Description>
            {t(
              "Not all files could be listed, so the numbers are incomplete. Check the storage connection under Transcription."
            )}
          </Alert.Description>
        </Alert>
      ) : null}

      {report ? (
        <>
          <Frame>
            <Frame.Header>
              <Frame.Title>{t("Files without a transcription")}</Frame.Title>
              <Frame.Description>
                {t(
                  "They are left behind when a transcription, user or workspace was deleted but its files were not. Nothing in JustAI uses them."
                )}
              </Frame.Description>
            </Frame.Header>
            <Frame.Panel>
              {report.orphans.length === 0 ? (
                <p className="px-4 py-6 text-sm text-muted-foreground">
                  {t("Nothing to clean up.")}
                </p>
              ) : (
                report.orphans.map((item) => {
                  const { label, icon: Icon } = kinds[item.key] ?? kinds.other
                  return (
                    <Frame.Row key={item.key}>
                      <Frame.Media>
                        <Icon aria-hidden />
                      </Frame.Media>
                      <Frame.Content>
                        <Frame.Title as="p">{t(label)}</Frame.Title>
                        <Frame.Description>
                          {item.key === "uploads"
                            ? number(item.items)
                            : files(item.files)}
                        </Frame.Description>
                      </Frame.Content>
                      <Frame.Actions>
                        <span className="text-sm tabular-nums">
                          {item.key === "uploads"
                            ? t("Size unknown")
                            : bytes(item.bytes)}
                        </span>
                      </Frame.Actions>
                    </Frame.Row>
                  )
                })
              )}
              {report.orphanSamples.length > 0 ? (
                <details className="border-t px-4 py-3 text-sm">
                  <summary className="cursor-pointer text-muted-foreground">
                    {report.orphanTotal.items > report.orphanSamples.length
                      ? t("Show the {value0} largest", {
                          value0: number(report.orphanSamples.length),
                        })
                      : t("Show files")}
                  </summary>
                  <ul className="mt-3 flex flex-col gap-2">
                    {report.orphanSamples.map((item) => (
                      <li
                        className="flex flex-wrap justify-between gap-x-4 text-xs"
                        key={`${item.driver}:${item.kind}:${item.key}`}
                      >
                        <span className="min-w-0 font-mono break-all">
                          {item.key}
                        </span>
                        <span className="text-muted-foreground tabular-nums">
                          {date(item.modified)}
                          {item.kind === "uploads"
                            ? null
                            : ` · ${bytes(item.bytes)}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </Frame.Panel>
            <Frame.Footer className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                {lastCleanup ? (
                  <p>
                    {t("Last cleanup {value0}: {value1} freed.", {
                      value0: date(lastCleanup.finishedAt),
                      value1: bytes(lastCleanup.bytes),
                    })}{" "}
                    {lastCleanup.failed > 0
                      ? t("{value0} could not be removed.", {
                          value0: number(lastCleanup.failed),
                        })
                      : null}
                  </p>
                ) : null}
                <p>
                  {t(
                    "Files from the last 24 hours are never removed, as they may still be in use."
                  )}
                </p>
              </div>
              <Button
                disabled={busy || report.orphanTotal.items === 0}
                onClick={() => setConfirming(true)}
                variant="destructive"
              >
                <Trash2 data-icon="inline-start" />
                {report.orphanTotal.bytes > 0
                  ? t("Clean up {value0}", {
                      value0: bytes(report.orphanTotal.bytes),
                    })
                  : t("Clean up")}
              </Button>
            </Frame.Footer>
          </Frame>

          <div className="grid items-start gap-5 @4xl:grid-cols-2">
            <UsageFrame
              bytes={bytes}
              rows={report.categories.map((item) => ({
                key: item.key,
                label: t((kinds[item.key] ?? kinds.other).label),
                detail: files(item.files),
                bytes: item.bytes,
              }))}
              title={t("Stored files")}
              total={fileBytes ?? 0}
            >
              {report.stores.map((store) => (
                <Frame.Row key={store.driver}>
                  <Frame.Media>
                    <HardDrive aria-hidden />
                  </Frame.Media>
                  <Frame.Content>
                    <Frame.Title as="p">
                      {store.driver === "s3" ? "S3" : t("Local directory")}
                    </Frame.Title>
                    <Frame.Description>
                      {store.diskTotal
                        ? t("{value0} of {value1} free on the disk", {
                            value0: bytes(store.diskFree ?? 0),
                            value1: bytes(store.diskTotal),
                          })
                        : files(store.files)}
                    </Frame.Description>
                  </Frame.Content>
                  <Frame.Actions>
                    {store.failed ? (
                      <Badge variant="warning">{t("Incomplete")}</Badge>
                    ) : null}
                    <span className="text-sm tabular-nums">
                      {bytes(store.bytes)}
                    </span>
                  </Frame.Actions>
                </Frame.Row>
              ))}
            </UsageFrame>
            <UsageFrame
              bytes={bytes}
              rows={report.database.areas.map((area) => ({
                key: area.key,
                label: t(databaseAreas[area.key] ?? databaseAreas.other),
                bytes: area.bytes,
              }))}
              title={t("Database")}
              total={report.database.bytes}
            />
            {report.workspaces.length > 0 ? (
              <UsageFrame
                bytes={bytes}
                rows={report.workspaces.map((workspace) => ({
                  key: workspace.id,
                  label: workspace.name,
                  detail: files(workspace.files),
                  bytes: workspace.bytes,
                }))}
                title={t("Recordings and videos by workspace")}
              />
            ) : null}
          </div>
        </>
      ) : null}

      <ConfirmActionDialog
        confirmLabel={t("Clean up")}
        description={t(
          "All files without a transcription are permanently deleted. If another JustAI installation uses the same bucket or directory, its files also appear here: do not continue in that case."
        )}
        onConfirm={() => {
          setConfirming(false)
          void start("cleanup")
        }}
        onOpenChange={setConfirming}
        open={confirming}
        title={t("Delete these files?")}
      />
    </div>
  )
}

/** Sizes as rows, each with its share of the largest row. */
function UsageFrame({
  title,
  total,
  rows,
  bytes,
  children,
}: {
  title: string
  total?: number
  rows: Array<{ key: string; label: string; detail?: string; bytes: number }>
  bytes: (value: number) => string
  children?: React.ReactNode
}) {
  const { t } = useTranslations()
  const largest = Math.max(1, ...rows.map((row) => row.bytes))
  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>{title}</Frame.Title>
        {total !== undefined ? (
          <Frame.Action>
            <span className="text-sm font-medium tabular-nums">
              {bytes(total)}
            </span>
          </Frame.Action>
        ) : null}
      </Frame.Header>
      <Frame.Panel>
        {children}
        {rows.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            {t("No files stored.")}
          </p>
        ) : (
          rows.map((row) => (
            <div
              className="flex flex-col gap-1.5 border-t px-4 py-3 first:border-t-0"
              key={row.key}
            >
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">{row.label}</span>
                <span className="shrink-0 tabular-nums">
                  {row.detail ? (
                    <span className="mr-2 text-xs text-muted-foreground">
                      {row.detail}
                    </span>
                  ) : null}
                  {bytes(row.bytes)}
                </span>
              </div>
              <Progress aria-hidden value={(row.bytes / largest) * 100} />
            </div>
          ))
        )}
      </Frame.Panel>
    </Frame>
  )
}
