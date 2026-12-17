"use client"

import { useEffect, useState } from "react"
import { Download, Gauge, Square } from "lucide-react"
import { Button } from "@/components/panelui/button"
import { Micro } from "@/components/panelui/micro"
import { Spinner } from "@/components/panelui/spinner"
import { Switch } from "@/components/panelui/switch"
import { useTranslations } from "@/components/locale-provider"
import { toast } from "@/components/ui/toast"
import { VoiceSelect } from "@/components/voice-select"
import { api } from "@/lib/api"
import type { Endpoint } from "@/lib/types"

function useText() {
  const { locale } = useTranslations()
  return (de: string, en: string) => (locale.startsWith("de") ? de : en)
}

type ImportRun = {
  running: boolean
  total: number
  done: number
  current?: string
  error?: string
  canceled?: boolean
  scheduled?: boolean
  finished?: string
}

type ImportSchedule = {
  enabled: boolean
  endpointId: string
  limit: number
  hour: number
  lastRun?: ImportRun
  lastError?: string
  next?: string
}

type ImportState = {
  run: ImportRun
  counts: Partial<Record<"imported" | "skipped" | "failed", number>>
  schedule?: ImportSchedule
}

const importPath = "/api/v1/speaker-library/import/bundestag"
const importSizes = ["20", "50", "100", "250", "500"]
const importHours = Array.from({ length: 24 }, (_, hour) => String(hour))

/** The summary of the nightly import's last run, or null before the first. */
export function lastNightly(
  schedule: Pick<ImportSchedule, "lastRun" | "lastError"> | undefined,
  l: (de: string, en: string) => string
) {
  if (schedule?.lastError) {
    return l(
      `Letzter Lauf nicht gestartet: ${schedule.lastError}`,
      `Last run did not start: ${schedule.lastError}`
    )
  }
  const run = schedule?.lastRun
  if (!run) return null
  if (run.error)
    return l(
      `Letzter Lauf fehlgeschlagen: ${run.error}`,
      `Last run failed: ${run.error}`
    )
  if (run.canceled) {
    return l(
      `Letzter Lauf abgebrochen nach ${run.done} von ${run.total} Reden`,
      `Last run canceled after ${run.done} of ${run.total} speeches`
    )
  }
  return run.total
    ? l(
        `Letzter Lauf: ${run.total} neue Reden analysiert`,
        `Last run: ${run.total} new speeches analysed`
      )
    : l("Letzter Lauf: keine neuen Reden", "Last run: no new speeches")
}

/**
 * Builds the Bundestag library from the Mediathek's single speeches: each has
 * one announced speaker, whose voice is stored under that name.
 */
export function BundestagImport({
  endpoints,
  onImported,
}: {
  endpoints: Endpoint[]
  onImported: () => void
}) {
  const l = useText()
  const choices = endpoints.filter(
    (e) => e.enabled && e.providerType === "pyannote"
  )
  const [endpoint, setEndpoint] = useState("")
  const chosen = choices.some((e) => e.id === endpoint)
    ? endpoint
    : (choices[0]?.id ?? "")
  const [state, setState] = useState<ImportState>()
  const [tick, setTick] = useState(0)
  const [size, setSize] = useState("20")
  const [stopping, setStopping] = useState(false)
  const running = state?.run.running ?? false

  useEffect(() => {
    let active = true
    api
      .get<ImportState>(importPath)
      .then((value) => {
        if (active) setState(value)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [tick])
  // Poll while a run is going; refresh the library when it ends.
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setTick((n) => n + 1), 3000)
    return () => {
      clearInterval(timer)
      onImported()
    }
  }, [running, onImported])

  async function start() {
    try {
      await api.post(importPath, { endpointId: chosen, limit: Number(size) })
      setStopping(false)
      setTick((n) => n + 1)
    } catch {
      toast.add({
        title: l("Import konnte nicht starten", "Import could not start"),
        type: "destructive",
      })
    }
  }
  // The speech being analysed is dropped and analysed again next time.
  async function cancel() {
    setStopping(true)
    try {
      await api.delete(importPath)
      setTick((n) => n + 1)
    } catch {
      setStopping(false)
      toast.add({
        title: l(
          "Import konnte nicht abgebrochen werden",
          "Could not cancel the import"
        ),
        type: "destructive",
      })
    }
  }
  if (!choices.length) return null
  const counts = state?.counts ?? {}
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-muted/50 p-4 text-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {l(
              "Reden aus der Bundestag-Mediathek",
              "Bundestag Mediathek speeches"
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {running
              ? stopping
                ? l("Wird abgebrochen …", "Stopping …")
                : l(
                    `${state!.run.scheduled ? "Nächtlicher Import · " : ""}Analysiere ${state!.run.done + 1} von ${state!.run.total}${state!.run.current ? ` · ${state!.run.current}` : ""}`,
                    `${state!.run.scheduled ? "Nightly import · " : ""}Analysing ${state!.run.done + 1} of ${state!.run.total}${state!.run.current ? ` · ${state!.run.current}` : ""}`
                  )
              : l(
                  `Neue Einzelreden analysieren; die angekündigte Stimme wird unter ihrem Namen gespeichert. Bisher: ${counts.imported ?? 0} übernommen, ${counts.skipped ?? 0} übersprungen, ${counts.failed ?? 0} fehlgeschlagen.`,
                  `Analyse new single speeches; the announced voice is stored under its name. So far: ${counts.imported ?? 0} imported, ${counts.skipped ?? 0} skipped, ${counts.failed ?? 0} failed.`
                )}
          </p>
          {running && state!.run.total > 0 && (
            <Micro.Progress
              className="mt-2 max-w-sm"
              value={state!.run.done}
              max={state!.run.total}
            />
          )}
          {state?.run.canceled && !running && (
            <p className="mt-1 text-xs text-muted-foreground">
              {l(
                `Letzter Import abgebrochen nach ${state.run.done} von ${state.run.total} Reden.`,
                `Last import canceled after ${state.run.done} of ${state.run.total} speeches.`
              )}
            </p>
          )}
          {state?.run.error && !running && (
            <p className="mt-1 text-xs text-destructive">{state.run.error}</p>
          )}
        </div>
        {choices.length > 1 && !running && (
          <VoiceSelect
            label="Pyannote"
            items={choices.map((e) => ({ value: e.id, label: e.name }))}
            value={chosen}
            onChange={setEndpoint}
          />
        )}
        {!running && (
          <VoiceSelect
            label={l("Anzahl Reden", "Number of speeches")}
            items={importSizes.map((n) => ({
              value: n,
              label: l(`${n} Reden`, `${n} speeches`),
            }))}
            value={size}
            onChange={setSize}
          />
        )}
        {running ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={stopping}
            onClick={() => void cancel()}
          >
            {stopping ? <Spinner data-icon="inline-start" /> : <Square />}
            {l("Abbrechen", "Cancel")}
          </Button>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => void start()}>
            <Download />
            {l("Reden importieren", "Import speeches")}
          </Button>
        )}
      </div>
      {state && (
        <NightlyImport
          schedule={state.schedule}
          endpoint={chosen}
          onSaved={(schedule) => setState({ ...state, schedule })}
        />
      )}
    </div>
  )
}

/**
 * Imports the speeches published since the last run every night, so the
 * library keeps up with the Bundestag without anyone starting it.
 */
function NightlyImport({
  schedule,
  endpoint,
  onSaved,
}: {
  schedule?: ImportSchedule
  endpoint: string
  onSaved: (schedule: ImportSchedule) => void
}) {
  const l = useText()
  const { locale } = useTranslations()
  const [saving, setSaving] = useState(false)
  const enabled = schedule?.enabled ?? false
  const limit = String(schedule?.limit || 50)
  const hour = String(schedule?.hour ?? 3)

  async function save(change: Partial<ImportSchedule>) {
    setSaving(true)
    try {
      onSaved(
        await api.put<ImportSchedule>(`${importPath}/schedule`, {
          enabled,
          // Switching it on uses the endpoint chosen above.
          endpointId:
            enabled && schedule?.endpointId ? schedule.endpointId : endpoint,
          limit: Number(limit),
          hour: Number(hour),
          ...change,
        })
      )
    } catch {
      toast.add({
        title: l(
          "Zeitplan konnte nicht gespeichert werden",
          "Could not save the schedule"
        ),
        type: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }
  const next =
    enabled && schedule?.next
      ? new Intl.DateTimeFormat(locale, {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(schedule.next))
      : null
  const last = lastNightly(schedule, l)
  return (
    <div className="flex flex-col gap-3 border-t border-border/60 pt-3 sm:flex-row sm:items-center">
      <label className="flex min-w-0 flex-1 items-start gap-3">
        <Switch
          aria-label={l("Jede Nacht importieren", "Import every night")}
          checked={enabled}
          pending={saving}
          disabled={saving || (!enabled && !endpoint)}
          onCheckedChange={(value) => void save({ enabled: value })}
        />
        <span className="min-w-0">
          <span className="block font-medium">
            {l("Jede Nacht importieren", "Import every night")}
          </span>
          <span
            className={`block text-xs ${schedule?.lastError || schedule?.lastRun?.error ? "text-destructive" : "text-muted-foreground"}`}
          >
            {[
              next
                ? l(`Nächster Lauf ${next}`, `Next run ${next}`)
                : l(
                    "Holt neue Einzelreden automatisch; ein laufender Import wird abgewartet.",
                    "Fetches new single speeches automatically; a running import is waited for."
                  ),
              last,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      </label>
      {enabled && (
        <>
          <VoiceSelect
            label={l("Uhrzeit", "Time")}
            items={importHours.map((h) => ({
              value: h,
              label: `${h.padStart(2, "0")}:00`,
            }))}
            value={hour}
            onChange={(value) => void save({ hour: Number(value) })}
          />
          <VoiceSelect
            label={l("Reden pro Nacht", "Speeches per night")}
            items={importSizes.map((n) => ({
              value: n,
              label: l(`bis ${n} Reden`, `up to ${n} speeches`),
            }))}
            value={limit}
            onChange={(value) => void save({ limit: Number(value) })}
          />
        </>
      )}
    </div>
  )
}

type Calibration = {
  samples: number
  people: number
  genuine: number[] | null
  impostor: number[] | null
  correct: number
  wrong: number
  unanswered: number
  suggest: number
  automatic: number
  enough: boolean
}

function median(values: number[] | null) {
  return values?.length ? values[Math.floor(values.length / 2)] : undefined
}

/** Measures the stored Bundestag samples and proposes thresholds. */
export function VoiceCalibration({
  onApply,
}: {
  onApply: (values: { suggest: number; automatic: number }) => void
}) {
  const l = useText()
  const [result, setResult] = useState<Calibration>()
  const [busy, setBusy] = useState(false)
  async function run() {
    setBusy(true)
    try {
      setResult(
        await api.get<Calibration>(
          "/api/v1/speaker-library/calibration?scope=bundestag"
        )
      )
    } catch {
      toast.add({
        title: l("Kalibrierung fehlgeschlagen", "Calibration failed"),
        type: "destructive",
      })
    } finally {
      setBusy(false)
    }
  }
  const round = (n?: number) => (n === undefined ? "–" : n.toFixed(2))
  const enough = !!result?.enough
  return (
    <div className="space-y-3 rounded-xl bg-muted/50 p-4 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{l("Kalibrierung", "Calibration")}</p>
          <p className="text-xs text-muted-foreground">
            {l(
              "Vergleicht jede Probe der Bundestag-Bibliothek mit allen anderen und schlägt Schwellenwerte vor.",
              "Matches every Bundestag sample against all others and proposes thresholds."
            )}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() => void run()}
        >
          {busy ? <Spinner data-icon="inline-start" /> : <Gauge />}
          {l("Messen", "Measure")}
        </Button>
      </div>
      {result && (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              [
                l("Proben / Personen", "Samples / people"),
                `${result.samples} / ${result.people}`,
              ],
              [
                l("Gleiche Person (Median)", "Same person (median)"),
                round(median(result.genuine)),
              ],
              [
                l("Beste fremde (Median)", "Best other (median)"),
                round(median(result.impostor)),
              ],
              [
                l("Erkannt / falsch / offen", "Right / wrong / open"),
                `${result.correct} / ${result.wrong} / ${result.unanswered}`,
              ],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-background px-3 py-2">
                <dt className="text-[11px] text-muted-foreground">{label}</dt>
                <dd className="font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {enough ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="flex-1 text-xs text-muted-foreground">
                {l(
                  `Vorschlag: Hinweise ab ${round(result.suggest)}, automatische Zuordnung ab ${round(result.automatic)}.`,
                  `Proposal: suggestions from ${round(result.suggest)}, automatic assignment from ${round(result.automatic)}.`
                )}
              </p>
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  onApply({
                    suggest: Number(result.suggest.toFixed(2)),
                    automatic: Number(
                      Math.max(result.automatic, result.suggest).toFixed(2)
                    ),
                  })
                }
              >
                {l("Übernehmen", "Apply")}
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {l(
                "Für einen verlässlichen Vorschlag braucht es Proben von mindestens 10 Personen und 30 Proben insgesamt.",
                "A reliable proposal needs samples from at least 10 people and 30 samples in total."
              )}
            </p>
          )}
        </>
      )}
    </div>
  )
}
