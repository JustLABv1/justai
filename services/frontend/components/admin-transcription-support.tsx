"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { LifeBuoy, RotateCcw } from "lucide-react"
import { Button } from "@/components/panelui/button"
import { Checkbox } from "@/components/panelui/checkbox"
import { Spinner } from "@/components/panelui/spinner"
import { Textarea } from "@/components/panelui/textarea"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/panelui/dialog"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useTranslations } from "@/components/locale-provider"
import { api } from "@/lib/api"
import { workspacePath } from "@/lib/workspace-routes"

// Workspace admins see the members' transcriptions that need a hand and can take
// support access to one for two hours. The grant, its reason and every change made
// with it show up in the transcription's log and in the audit trail.

type AdminTranscription = {
  id: string
  title: string
  status: string
  ownerName: string
  ownerEmail: string
  createdAt: string
  endedAt?: string
  problems: string[]
  supportUntil?: string
  processingNote?: string
}

function errorText(caught: unknown, fallback: string) {
  return caught instanceof Error && caught.message ? caught.message : fallback
}

export function AdminTranscriptionSupport({
  organizationId,
}: {
  organizationId: string
}) {
  const { t } = useTranslations()
  const router = useRouter()
  const [onlyProblems, setOnlyProblems] = useState(true)
  const [round, setRound] = useState(0)
  const [items, setItems] = useState<AdminTranscription[] | null>(null)
  const [error, setError] = useState("")
  const [target, setTarget] = useState<AdminTranscription | null>(null)

  const problemLabels: Record<string, string> = {
    processing_failed: t("Processing failed"),
    open_topics: t("Items still open"),
    topic_speakers_failed: t("Speaker separation failed"),
    topic_speakers_stuck: t("Speaker separation stuck"),
    capture_aborted: t("Capture aborted"),
  }

  useEffect(() => {
    let cancelled = false
    api
      .get<{ transcriptions: AdminTranscription[] }>(
        `/api/v1/organizations/${organizationId}/admin/transcriptions${onlyProblems ? "?problems=1" : ""}`
      )
      .then((result) => {
        if (cancelled) return
        setItems(result.transcriptions)
        setError("")
      })
      .catch((caught) => {
        if (!cancelled) {
          setError(errorText(caught, t("Transcriptions could not be loaded.")))
        }
      })
    return () => {
      cancelled = true
    }
  }, [organizationId, onlyProblems, round, t])

  const open = (id: string) =>
    router.push(workspacePath("transcription", null, id))
  const date = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  })

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <LifeBuoy /> {t("Transcription support")}
            </CardTitle>
            <CardDescription>
              {t(
                "Members' transcriptions that need a hand. With support access you can put one right for two hours; its owner sees that in the log."
              )}
            </CardDescription>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <label className="flex items-center gap-2">
              <Checkbox
                checked={onlyProblems}
                onCheckedChange={(next) => setOnlyProblems(Boolean(next))}
              />
              {t("Only with problems")}
            </label>
            <Button
              aria-label={t("Refresh")}
              onClick={() => setRound((value) => value + 1)}
              size="sm"
              variant="ghost"
            >
              <RotateCcw />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : items === null ? (
          <Spinner />
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {onlyProblems
              ? t("No transcription needs a hand right now.")
              : t("No transcriptions yet.")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="pb-2 font-medium">{t("Transcription")}</th>
                  <th className="pb-2 font-medium">{t("Owner")}</th>
                  <th className="pb-2 font-medium">{t("Started")}</th>
                  <th className="pb-2 font-medium">{t("Problems")}</th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr className="border-t align-top" key={item.id}>
                    <td className="py-2 pr-3 font-medium">
                      {item.title || t("Untitled transcription")}
                    </td>
                    <td className="py-2 pr-3">
                      {item.ownerName || item.ownerEmail || "—"}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">
                      {date.format(new Date(item.createdAt))}
                    </td>
                    <td className="py-2 pr-3">
                      {item.problems.length === 0 ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <ul className="flex flex-col gap-0.5">
                          {item.problems.map((problem) => (
                            <li key={problem}>
                              {problemLabels[problem] ?? problem}
                              {problem === "processing_failed" &&
                              item.processingNote ? (
                                <span className="block text-muted-foreground">
                                  {item.processingNote}
                                </span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="py-2 text-right">
                      {item.supportUntil ? (
                        <Button
                          onClick={() => open(item.id)}
                          size="sm"
                          variant="secondary"
                        >
                          {t("Open")}
                        </Button>
                      ) : (
                        <Button
                          onClick={() => setTarget(item)}
                          size="sm"
                          variant="secondary"
                        >
                          <LifeBuoy data-icon="inline-start" />
                          {t("Support access")}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
      {target ? (
        <SupportAccessDialog
          item={target}
          onGranted={() => open(target.id)}
          onOpenChange={(next) => !next && setTarget(null)}
          organizationId={organizationId}
        />
      ) : null}
    </Card>
  )
}

function SupportAccessDialog({
  item,
  organizationId,
  onGranted,
  onOpenChange,
}: {
  item: AdminTranscription
  organizationId: string
  onGranted: () => void
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslations()
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const grant = async () => {
    setBusy(true)
    setError("")
    try {
      await api.post(
        `/api/v1/organizations/${organizationId}/admin/transcriptions/${item.id}/support`,
        { reason: reason.trim() }
      )
      onGranted()
    } catch (caught) {
      setError(errorText(caught, t("Support access could not be granted.")))
      setBusy(false)
    }
  }
  return (
    <Dialog onOpenChange={(next) => !busy && onOpenChange(next)} open>
      <DialogContent>
        <DialogHeader
          description={t(
            "You can edit “{value0}” for two hours. The reason is written to its log, where {value1} sees it, and to the audit trail.",
            {
              value0: item.title || t("Untitled transcription"),
              value1: item.ownerName || item.ownerEmail || t("its owner"),
            }
          )}
          title={t("Support access")}
        />
        <DialogBody className="flex flex-col gap-2 text-sm">
          <label className="font-medium" htmlFor="support-reason">
            {t("Why do you need to work on it?")}
          </label>
          <Textarea
            id="support-reason"
            onChange={(event) => setReason(event.target.value)}
            placeholder={t("e.g. Item 27 did not end; asked by the owner")}
            rows={3}
            value={reason}
          />
          {error ? (
            <p className="text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            disabled={busy}
            onClick={() => onOpenChange(false)}
            variant="secondary"
          >
            {t("Cancel")}
          </Button>
          <Button
            disabled={busy || reason.trim().length < 5}
            onClick={() => void grant()}
          >
            {busy ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <LifeBuoy data-icon="inline-start" />
            )}
            {t("Grant and open")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
