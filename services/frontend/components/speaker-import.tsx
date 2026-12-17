"use client"

import { useEffect, useState } from "react"
import { Download, Gauge } from "lucide-react"
import { Button } from "@/components/panelui/button"
import { Spinner } from "@/components/panelui/spinner"
import { useTranslations } from "@/components/locale-provider"
import { toast } from "@/components/ui/toast"
import { VoiceSelect } from "@/components/voice-select"
import { api } from "@/lib/api"
import type { Endpoint } from "@/lib/types"

function useText() {
  const { locale } = useTranslations()
  return (de: string, en: string) => (locale.startsWith("de") ? de : en)
}

type ImportState = {
  run: {
    running: boolean
    total: number
    done: number
    current?: string
    error?: string
  }
  counts: Partial<Record<"imported" | "skipped" | "failed", number>>
}

const importPath = "/api/v1/speaker-library/import/bundestag"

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
      await api.post(importPath, { endpointId: chosen, limit: 20 })
      setTick((n) => n + 1)
    } catch {
      toast.add({
        title: l("Import konnte nicht starten", "Import could not start"),
        type: "destructive",
      })
    }
  }
  if (!choices.length) return null
  const counts = state?.counts ?? {}
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-muted/50 p-4 text-sm sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {l(
            "Reden aus der Bundestag-Mediathek",
            "Bundestag Mediathek speeches"
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          {running
            ? l(
                `Analysiere ${state!.run.done + 1} von ${state!.run.total}${state!.run.current ? ` · ${state!.run.current}` : ""}`,
                `Analysing ${state!.run.done + 1} of ${state!.run.total}${state!.run.current ? ` · ${state!.run.current}` : ""}`
              )
            : l(
                `Bis zu 20 neue Einzelreden; die angekündigte Stimme wird unter ihrem Namen gespeichert. Bisher: ${counts.imported ?? 0} übernommen, ${counts.skipped ?? 0} übersprungen, ${counts.failed ?? 0} fehlgeschlagen.`,
                `Up to 20 new single speeches; the announced voice is stored under its name. So far: ${counts.imported ?? 0} imported, ${counts.skipped ?? 0} skipped, ${counts.failed ?? 0} failed.`
              )}
        </p>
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
      <Button
        variant="secondary"
        size="sm"
        disabled={running}
        onClick={() => void start()}
      >
        {running ? <Spinner data-icon="inline-start" /> : <Download />}
        {running
          ? l("Import läuft", "Importing")
          : l("Reden importieren", "Import speeches")}
      </Button>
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
