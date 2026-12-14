"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type DragEvent } from "react"
import {
  ArrowRight,
  Download,
  FileText,
  LoaderCircle,
  Plus,
  ScanLine,
  Upload,
} from "lucide-react"
import { useTranslations } from "@/components/locale-provider"
import {
  RedactionPages,
  type TextSelection,
} from "@/components/redaction-pages"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Page, PageActions, PageTitle } from "@/components/ui/page"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { api } from "@/lib/api"
import {
  groupFindings,
  locateFinding,
  mergeRedactions,
  placePdfWords,
  redactedWords,
  redactText,
  splitRedactionText,
  type Finding,
  type PdfPage,
  type PlacedPage,
  type RedactionRange,
} from "@/lib/redaction"
import type { Endpoint } from "@/lib/types"
import styles from "./tools-view.module.css"

const path = "/api/v1/tools/redaction"
/** Headings of the findings list, in the order they are shown. */
const kindLabels: Record<string, string> = {
  name: "Names",
  contact: "Contact details",
  address: "Addresses",
  identifier: "Personal identifiers",
  personal: "Other personal information",
  manual: "Added by you",
}

type Mark = RedactionRange & {
  id: string
  kind: string
  active: boolean
}

type Source = {
  name: string
  text: string
  /** Only for a PDF, which is shown and exported page by page. */
  pdf?: { file: File; pages: PlacedPage[] }
}

export function ToolsView({
  redaction,
  endpoints,
  aiDisabled,
}: {
  redaction: boolean
  endpoints: Endpoint[]
  aiDisabled: boolean
}) {
  const { t } = useTranslations()
  if (redaction) {
    return <RedactionWorkspace endpoints={endpoints} aiDisabled={aiDisabled} />
  }

  return (
    <section className="grid w-full gap-4 lg:grid-cols-2 2xl:grid-cols-3">
      <Link
        href="/tools/redaction"
        aria-labelledby="redaction-tool-title"
        className="group/tool rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Card className="h-full gap-0 transition-colors group-hover/tool:bg-muted/60">
          <CardContent className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ScanLine className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="redaction-tool-title" className="text-base font-semibold">
                {t("Redaction")}
              </h2>
              <p className="mt-1 text-sm leading-5 text-muted-foreground">
                {t("Find and redact personal data in documents.")}
              </p>
            </div>
            <ArrowRight
              aria-hidden
              className="mt-1 size-4 shrink-0 text-muted-foreground group-hover/tool:text-primary motion-safe:transition-transform motion-safe:group-hover/tool:translate-x-0.5"
            />
          </CardContent>
        </Card>
      </Link>
    </section>
  )
}

function RedactionWorkspace({
  endpoints,
  aiDisabled,
}: {
  endpoints: Endpoint[]
  aiDisabled: boolean
}) {
  const { t } = useTranslations()
  const [source, setSource] = useState<Source | null>(null)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [marks, setMarks] = useState<Mark[]>([])
  const [selection, setSelection] = useState<TextSelection | null>(null)
  const [search, setSearch] = useState("")
  const [endpointId, setEndpointId] = useState("")
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState("")
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [scanning, setScanning] = useState(false)
  const [scanned, setScanned] = useState(false)
  const [focusedMark, setFocusedMark] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const documentRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLDivElement>(null)
  const scanRef = useRef<AbortController | null>(null)
  const models = endpoints.filter(
    (endpoint) =>
      endpoint.enabled &&
      endpoint.capabilities.chat &&
      endpoint.providerType !== "mock"
  )
  const selectedModel =
    models.find((model) => model.id === endpointId) ??
    models.find((model) => model.isDefault) ??
    models[0]
  const active = marks.filter((mark) => mark.active)
  const focused = marks.find((mark) => mark.id === focusedMark)
  const groups = source ? groupFindings(source.text, marks) : []
  const redacted = source && !source.pdf ? redactText(source.text, active) : ""
  const matches =
    source && search.trim() ? locateFinding(source.text, search.trim()) : []

  useEffect(() => () => scanRef.current?.abort(), [])

  useEffect(() => {
    let pressed = false
    function readSelection() {
      const root = textRef.current
      const current = window.getSelection()
      // The button waits for the pointer to be released, so that it never
      // appears under a selection that is still being dragged.
      if (!root) return
      if (pressed || !current?.rangeCount || current.isCollapsed) {
        setSelection(null)
        return
      }
      const range = current.getRangeAt(0)
      const selected = range.toString()
      if (
        !selected.trim() ||
        !root.contains(range.startContainer) ||
        !root.contains(range.endContainer)
      ) {
        setSelection(null)
        return
      }
      const prefix = range.cloneRange()
      prefix.selectNodeContents(root)
      prefix.setEnd(range.startContainer, range.startOffset)
      const start =
        prefix.toString().length + selected.length - selected.trimStart().length
      const box = range.getBoundingClientRect()
      const origin = root.offsetParent!.getBoundingClientRect()
      setSelection({
        start,
        end: start + selected.trim().length,
        x: box.left + box.width / 2 - origin.left,
        y: box.top - origin.top,
      })
    }
    function press(event: PointerEvent) {
      pressed = Boolean(textRef.current?.contains(event.target as Node))
    }
    function release() {
      if (!pressed) return
      pressed = false
      // A click that clears the selection does so after this event.
      requestAnimationFrame(readSelection)
    }
    document.addEventListener("selectionchange", readSelection)
    document.addEventListener("pointerdown", press)
    document.addEventListener("pointerup", release)
    document.addEventListener("pointercancel", release)
    return () => {
      document.removeEventListener("selectionchange", readSelection)
      document.removeEventListener("pointerdown", press)
      document.removeEventListener("pointerup", release)
      document.removeEventListener("pointercancel", release)
    }
  }, [])

  async function upload(file?: File) {
    if (!file || loading || scanning || exporting) return
    setError("")
    if (file.size > 10 * 1024 * 1024) {
      setError(t("The file exceeds 10 MiB."))
      return
    }
    setLoading(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const result = await api.upload<{ text: string; pages?: PdfPage[] }>(
        `${path}/extract`,
        form
      )
      if (result.pages) {
        const { text, pages } = placePdfWords(result.pages)
        setSource({ name: file.name, text, pdf: { file, pages } })
      } else {
        setSource({ name: file.name, text: result.text })
      }
      setMarks([])
      setSelection(null)
      setSearch("")
      setPreview(false)
      setFocusedMark(null)
      setScanned(false)
      setProgress({ done: 0, total: 0 })
    } catch (issue) {
      setError(
        issue instanceof Error
          ? t(issue.message)
          : t("The file could not be opened.")
      )
    } finally {
      setLoading(false)
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    void upload(event.dataTransfer.files[0])
  }

  async function scan() {
    if (!source || !selectedModel || aiDisabled || scanRef.current || loading)
      return
    const controller = new AbortController()
    scanRef.current = controller
    const chunks = splitRedactionText(source.text)
    setProgress({ done: 0, total: chunks.length })
    setError("")
    setScanning(true)
    setPreview(false)
    setSelection(null)
    try {
      for (const [index, excerpt] of chunks.entries()) {
        const { findings } = await api.post<{ findings: Finding[] }>(
          `${path}/scan`,
          {
            text: excerpt.text,
            endpointId: selectedModel.id,
          },
          { signal: controller.signal, timeoutMs: 65_000 }
        )
        if (controller.signal.aborted) break
        const batch = findings.flatMap((finding) =>
          locateFinding(excerpt.text, finding.text, excerpt.offset).map(
            (range) => ({
              ...range,
              id: `range-${range.start}-${range.end}`,
              active: true,
              kind: finding.kind,
            })
          )
        )
        setMarks((previous) => {
          const seen = new Set(previous.map((mark) => mark.id))
          return [
            ...previous,
            ...batch.filter((mark) => {
              if (seen.has(mark.id)) return false
              seen.add(mark.id)
              return true
            }),
          ].sort((a, b) => a.start - b.start)
        })
        setProgress({ done: index + 1, total: chunks.length })
        if (index === chunks.length - 1) setScanned(true)
      }
    } catch (issue) {
      if (!controller.signal.aborted) {
        setError(
          issue instanceof Error
            ? t(issue.message)
            : t("The scan could not be completed.")
        )
      }
    } finally {
      scanRef.current = null
      setScanning(false)
    }
  }

  function addManual(ranges: RedactionRange[]) {
    setMarks((previous) => {
      const byId = new Map(previous.map((mark) => [mark.id, mark]))
      for (const range of ranges) {
        const id = `range-${range.start}-${range.end}`
        byId.set(id, { ...range, id, kind: "manual", active: true })
      }
      return [...byId.values()].sort((a, b) => a.start - b.start)
    })
    setSelection(null)
    window.getSelection()?.removeAllRanges()
  }

  function setGroupActive(group: Mark[], active: boolean) {
    setFocusedMark(null)
    const ids = new Set(group.map((mark) => mark.id))
    setMarks((previous) =>
      previous.map((mark) => (ids.has(mark.id) ? { ...mark, active } : mark))
    )
  }

  /** Shows a finding in the text; asking again moves on to its next place. */
  function jumpTo(group: Mark[]) {
    const current = group.findIndex((mark) => mark.id === focusedMark)
    const mark = group[(current + 1) % group.length]
    setSelection(null)
    setFocusedMark(mark.id)
    if (preview) setPreview(false)
    requestAnimationFrame(() => {
      documentRef.current
        ?.querySelector(`[data-finding="${mark.id}"]`)
        ?.scrollIntoView({
          block: "center",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "instant"
            : "smooth",
        })
    })
  }

  async function download() {
    if (!source || exporting) return
    setError("")
    setExporting(true)
    try {
      let blob = new Blob([redacted], { type: "text/plain;charset=utf-8" })
      if (source.pdf) {
        const form = new FormData()
        form.append(
          "redactions",
          JSON.stringify(
            source.pdf.pages.map((page) => redactedWords(page, active))
          )
        )
        form.append("file", source.pdf.file)
        blob = await api.uploadForBlob(`${path}/export`, form)
      }
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = source.pdf
        ? t("redacted-document.pdf")
        : t("redacted-document.txt")
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (issue) {
      setError(
        issue instanceof Error
          ? t(issue.message)
          : t("The document could not be exported.")
      )
    } finally {
      setExporting(false)
    }
  }

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept=".txt,.md,.csv,.pdf,.docx"
      className="hidden"
      onChange={(event) => {
        void upload(event.target.files?.[0])
        event.target.value = ""
      }}
    />
  )
  const errorAlert = error ? (
    <Alert variant="destructive">
      <AlertDescription role="alert">{error}</AlertDescription>
    </Alert>
  ) : null

  if (!source) {
    return (
      <div className="w-full overflow-y-auto p-4 sm:p-6 lg:p-8">
        <Page>
          <PageTitle>{t("Redaction")}</PageTitle>
          {fileInput}
          {errorAlert}
          <Card
            className={
              dragging ? "border-dashed border-primary" : "border-dashed"
            }
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={(event) => {
              if (
                !event.currentTarget.contains(
                  event.relatedTarget as Node | null
                )
              )
                setDragging(false)
            }}
            onDrop={drop}
          >
            <CardContent className="flex min-h-44 flex-col items-center justify-center gap-3 text-center">
              {loading ? (
                <LoaderCircle className="size-6 text-muted-foreground motion-safe:animate-spin" />
              ) : (
                <Upload className="size-6 text-muted-foreground" />
              )}
              <div className="flex flex-col gap-1">
                <h2 className="text-base font-medium">
                  {loading ? t("Reading document…") : t("Drop a document here")}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {t("PDF with selectable text, DOCX, TXT, Markdown or CSV")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("Up to 10 MiB and 20,000 characters · PDF up to 40 pages")}
                </p>
              </div>
              <Button
                disabled={loading}
                onClick={() => inputRef.current?.click()}
              >
                {t("Choose file")}
              </Button>
            </CardContent>
          </Card>
        </Page>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <PageTitle>{t("Redaction")}</PageTitle>
      {fileInput}
      <PageActions className="max-md:px-4 max-md:pt-4">
        <Tabs
          value={preview ? "preview" : "review"}
          onValueChange={(value) => {
            setPreview(value === "preview")
            setSelection(null)
          }}
        >
          <TabsList className="group-data-horizontal/tabs:h-8">
            <TabsTrigger value="review">{t("Edit")}</TabsTrigger>
            <TabsTrigger disabled={scanning} value="preview">
              {t("Preview")}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <Button
          size="sm"
          variant={active.length ? "default" : "secondary"}
          disabled={!active.length || scanning || loading || exporting}
          onClick={() => void download()}
        >
          {exporting ? (
            <LoaderCircle
              className="motion-safe:animate-spin"
              data-icon="inline-start"
            />
          ) : (
            <Download data-icon="inline-start" />
          )}
          {source.pdf ? t("Download PDF") : t("Download TXT")}
        </Button>
      </PageActions>

      <section
        aria-label={preview ? t("Export preview") : t("Document text")}
        className="flex min-w-0 flex-col lg:flex-1"
      >
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border/60 px-4 sm:px-6">
          <FileText
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
          <span
            className="min-w-0 truncate text-sm"
            title={preview ? undefined : source.name}
          >
            {preview
              ? t(
                  source.pdf ? "redacted-document.pdf" : "redacted-document.txt"
                )
              : source.name}
          </span>
          {source.pdf && (
            <span className="shrink-0 text-xs text-muted-foreground">
              {source.pdf.pages.length === 1
                ? t("1 page")
                : t("{value0} pages", { value0: source.pdf.pages.length })}
            </span>
          )}
          <Button
            className="-mr-2.5 ml-auto shrink-0 text-muted-foreground"
            variant="ghost"
            size="sm"
            disabled={loading || scanning || exporting}
            onClick={() => inputRef.current?.click()}
          >
            {loading ? t("Reading document…") : t("Replace file")}
          </Button>
        </div>
        <div className="max-h-[60svh] min-h-0 flex-1 overflow-y-auto bg-muted/50 p-3 sm:p-6 lg:max-h-none">
          <div ref={documentRef} className="relative mx-auto max-w-3xl">
            {source.pdf ? (
              <RedactionPages
                pages={source.pdf.pages}
                active={active}
                focused={focused}
                preview={preview}
                selection={selection}
                onSelect={setSelection}
              />
            ) : (
              <div className="min-h-[60svh] rounded-xs bg-white px-6 py-8 text-sm leading-7 break-words whitespace-pre-wrap text-neutral-900 shadow-md sm:px-14 sm:py-14">
                {preview ? (
                  redacted
                ) : (
                  <div ref={textRef}>
                    <ReviewText
                      text={source.text}
                      active={active}
                      focused={focused}
                    />
                  </div>
                )}
              </div>
            )}
            {selection && !preview && (
              <div
                className="absolute z-10 -translate-x-1/2 -translate-y-full pb-1.5"
                style={{
                  left: `clamp(3rem, ${selection.x}px, 100% - 3rem)`,
                  top: selection.y,
                }}
              >
                <Button
                  className="shadow-md motion-safe:animate-in motion-safe:duration-150 motion-safe:fade-in"
                  size="sm"
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => addManual([selection])}
                >
                  {t("Redact")}
                </Button>
              </div>
            )}
          </div>
        </div>
      </section>

      {preview ? (
        <aside className="shrink-0 space-y-3 border-border/60 p-4 max-lg:border-t lg:w-80 lg:border-l">
          <h2 className="text-sm font-medium">{t("Export preview")}</h2>
          {errorAlert}
          <p className="text-sm" role="status">
            {t("Selected passages: {value0}", { value0: active.length })}
          </p>
          <p className="text-sm leading-5 text-muted-foreground">
            {source.pdf
              ? t(
                  "The PDF keeps the page layout. Text in the exported pages cannot be selected or searched."
                )
              : t("The export contains the redacted text as a TXT file.")}
          </p>
          {progress.total > progress.done && (
            <p role="status" className="text-sm">
              {t("{value0} of {value1} sections checked", {
                value0: progress.done,
                value1: progress.total,
              })}
            </p>
          )}
        </aside>
      ) : (
        <aside
          aria-label={t("Findings")}
          className="flex min-h-0 shrink-0 flex-col border-border/60 max-lg:border-t lg:w-80 lg:border-l"
        >
          <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border/60 px-4">
            <h2 className="text-sm font-medium">{t("Findings")}</h2>
            {marks.length > 0 && (
              <span className="text-sm text-muted-foreground tabular-nums">
                {active.length} / {marks.length}
              </span>
            )}
            {scanned && !scanning && !aiDisabled && selectedModel && (
              <Button
                className="-mr-2.5 ml-auto text-muted-foreground"
                variant="ghost"
                size="sm"
                onClick={() => setScanned(false)}
              >
                {t("Scan again")}
              </Button>
            )}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
            {errorAlert}
            {scanning ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                  <p role="status">
                    {t("{value0} of {value1} sections checked", {
                      value0: progress.done,
                      value1: progress.total,
                    })}
                  </p>
                  <Button
                    className="-mr-2.5"
                    variant="ghost"
                    size="sm"
                    onClick={() => scanRef.current?.abort()}
                  >
                    {t("Stop")}
                  </Button>
                </div>
                <Progress
                  aria-label={t("Scan progress")}
                  value={(100 * progress.done) / progress.total}
                />
              </div>
            ) : aiDisabled || !selectedModel ? (
              <p className="text-sm text-muted-foreground">
                {t(
                  "AI scanning requires an enabled chat endpoint. Manual redaction is available."
                )}
              </p>
            ) : !scanned ? (
              <div className="space-y-3">
                {progress.total > 0 && progress.done < progress.total && (
                  <p className="text-sm">
                    {t(
                      "Only {value0} of {value1} sections were checked. Scan again to cover the whole document.",
                      { value0: progress.done, value1: progress.total }
                    )}
                  </p>
                )}
                <Select
                  items={models.map((model) => ({
                    value: model.id,
                    label: model.name,
                  }))}
                  value={selectedModel.id}
                  onValueChange={(value) => setEndpointId(value ?? "")}
                >
                  <SelectTrigger className="w-full" aria-label={t("AI model")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {models.map((model) => (
                      <SelectItem key={model.id} value={model.id}>
                        {model.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  className="w-full"
                  variant={active.length ? "secondary" : "default"}
                  disabled={loading}
                  onClick={() => void scan()}
                >
                  <ScanLine data-icon="inline-start" />
                  {t("Find personal data")}
                </Button>
                <p className="text-xs leading-5 text-muted-foreground">
                  {t("The document text is sent to the selected model.")}
                </p>
              </div>
            ) : groups.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("The model found no personal data.")}
              </p>
            ) : null}

            {Object.entries(kindLabels).map(([kind, label]) => {
              const rows = groups.filter(
                (group) =>
                  (group.kind in kindLabels ? group.kind : "personal") === kind
              )
              if (rows.length === 0) return null
              return (
                <section key={kind}>
                  <h3 className="mb-1 text-xs text-muted-foreground">
                    {t(label)}
                  </h3>
                  <ul>
                    {rows.map(({ text, marks: places }) => {
                      const on = places.filter((mark) => mark.active).length
                      return (
                        <li
                          key={text}
                          className="-mx-2 flex items-center gap-3 rounded-md px-2 hover:bg-muted/60 motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in"
                        >
                          <Checkbox
                            checked={on === places.length}
                            indeterminate={on > 0 && on < places.length}
                            aria-label={`${t("Redact")}: ${text}`}
                            onCheckedChange={(checked) =>
                              setGroupActive(places, checked)
                            }
                          />
                          <button
                            type="button"
                            className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            title={text}
                            onClick={() => jumpTo(places)}
                          >
                            <span
                              className={
                                on
                                  ? "min-w-0 flex-1 truncate"
                                  : "min-w-0 flex-1 truncate text-muted-foreground"
                              }
                            >
                              {text}
                            </span>
                            {places.length > 1 && (
                              <span className="text-xs text-muted-foreground tabular-nums">
                                {places.some(
                                  (place) => place.id === focusedMark
                                )
                                  ? `${places.findIndex((place) => place.id === focusedMark) + 1} / ${places.length}`
                                  : `${places.length}×`}
                              </span>
                            )}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )
            })}
          </div>

          <form
            className="shrink-0 space-y-2 border-t border-border/60 p-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (!matches.length) return
              addManual(matches)
              setSearch("")
            }}
          >
            <div className="flex gap-2">
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label={t("Redact more text")}
                aria-describedby="redaction-search-hint"
                placeholder={t("Redact more text")}
              />
              <Button
                aria-label={t("Redact all matches")}
                size="icon"
                variant="secondary"
                type="submit"
                disabled={!matches.length}
              >
                <Plus />
              </Button>
            </div>
            <p
              id="redaction-search-hint"
              role="status"
              className="text-xs leading-5 text-muted-foreground"
            >
              {!search.trim()
                ? t("Or select a passage in the document.")
                : matches.length
                  ? t("Redact all matches ({value0})", {
                      value0: matches.length,
                    })
                  : t("This text does not appear in the document.")}
            </p>
          </form>
        </aside>
      )}
    </div>
  )
}

function ReviewText({
  text,
  active,
  focused,
}: {
  text: string
  active: Mark[]
  focused?: Mark
}) {
  const ranges = mergeRedactions(active)
  const boundaries = new Set([
    0,
    text.length,
    ...ranges.flatMap(({ start, end }) => [start, end]),
  ])
  if (focused) {
    boundaries.add(focused.start)
    boundaries.add(focused.end)
  }
  const offsets = [...boundaries].sort((a, b) => a - b)
  let rangeIndex = 0
  return offsets.slice(0, -1).map((start, index) => {
    const end = offsets[index + 1]
    while (ranges[rangeIndex] && ranges[rangeIndex].end <= start) rangeIndex++
    const marked = ranges[rangeIndex] && ranges[rangeIndex].start <= start
    const highlighted = focused && focused.start <= start && end <= focused.end
    return (
      <span
        key={start}
        data-finding={focused?.start === start ? focused.id : undefined}
        className={
          highlighted
            ? "rounded-sm bg-[#2675ff]/50"
            : marked
              ? `rounded-sm bg-[#2675ff]/25 ${styles.mark}`
              : undefined
        }
      >
        {text.slice(start, end)}
      </span>
    )
  })
}
