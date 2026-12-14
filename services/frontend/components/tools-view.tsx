"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, type ComponentType } from "react"
import {
  ArrowRight,
  Copy,
  Download,
  FileText,
  GitCompareArrows,
  KeyRound,
  LoaderCircle,
  Plus,
  ScanLine,
  ScanText,
  Sparkles,
  VenetianMask,
} from "lucide-react"
import { CompareWorkspace } from "@/components/compare-view"
import { HelpLink } from "@/components/help-link"
import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button as PanelButton } from "@/components/panelui/button"
import { Card as PanelCard } from "@/components/panelui/card"
import { OcrWorkspace } from "@/components/ocr-view"
import { PseudonymRestore } from "@/components/pseudonym-restore"
import {
  RedactionPages,
  type TextSelection,
} from "@/components/redaction-pages"
import {
  chatModels,
  DocumentDropZone,
  maxToolFile,
  ModelSelect,
  pickModel,
  saveFile,
  toolUploadTimeout,
  useCopy,
  useSlowHint,
} from "@/components/tool-shared"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
  Page,
  PageActions,
  PageDescription,
  PageHeader,
  PageHeading,
  PageTitle,
} from "@/components/ui/page"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { api } from "@/lib/api"
import {
  assignPseudonyms,
  pseudonymBars,
  pseudonymizeText,
  pseudonymKey,
  pseudonymWording,
  textReplacements,
  type PlacedPseudonym,
} from "@/lib/pseudonymize"
import {
  groupFindings,
  locateFinding,
  mergeRedactions,
  placePdfWords,
  redactedWords,
  redactionBars,
  redactText,
  splitRedactionText,
  type Finding,
  type PdfPage,
  type PlacedPage,
  type RedactionRange,
} from "@/lib/redaction"
import type { Endpoint } from "@/lib/types"
import { cn } from "@/lib/utils"
import type { WorkspaceToolId } from "@/lib/workspace-routes"
import styles from "./tools-view.module.css"

const path = "/api/v1/tools/redaction"

type ToolId = WorkspaceToolId

const tools: {
  id: ToolId
  title: string
  description: string
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  /** What the tool reads. */
  formats: string
  /** Whether a step can use a chat model, which then receives text. */
  ai: boolean
}[] = [
  {
    id: "redaction",
    title: "Redaction",
    description: "Find and redact personal data in documents.",
    icon: ScanLine,
    formats: "PDF, scan, DOCX, text",
    ai: true,
  },
  {
    id: "pseudonymize",
    title: "Pseudonymization",
    description:
      "Replace personal data with placeholders and restore it in answers later.",
    icon: VenetianMask,
    formats: "PDF, scan, DOCX, text",
    ai: true,
  },
  {
    id: "compare",
    title: "Document comparison",
    description:
      "See what changed between two versions and have it summarized.",
    icon: GitCompareArrows,
    formats: "Two versions, any format",
    ai: true,
  },
  {
    id: "ocr",
    title: "Text recognition",
    description: "Turn scans and photos of documents into text.",
    icon: ScanText,
    formats: "PDF, scan, photo",
    ai: false,
  },
]

/** Placeholder words, by kind of finding. */
const placeholderLabels: Record<string, string> = {
  name: "Person",
  contact: "Contact",
  address: "Address",
  identifier: "Identifier",
  personal: "Detail",
  manual: "Detail",
}

type Mode = "redact" | "pseudonymize"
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
  file: File
  /** The extension the export keeps: pdf, docx, txt, md or csv. */
  format: string
  /** Only for a PDF or a picture, which is shown and exported page by page. */
  pdf?: { file: File; pages: PlacedPage[] }
}

/** The format an upload is exported in. Pictures become a PDF. */
function exportFormat(name: string, paged: boolean) {
  if (paged) return "pdf"
  const extension = name.split(".").pop()?.toLowerCase() ?? ""
  return ["docx", "md", "csv"].includes(extension) ? extension : "txt"
}

const formatTypes: Record<string, string> = {
  txt: "text/plain;charset=utf-8",
  md: "text/markdown;charset=utf-8",
  csv: "text/csv;charset=utf-8",
}

export function ToolsView({
  tool,
  endpoints,
  aiDisabled,
}: {
  tool: ToolId | null
  endpoints: Endpoint[]
  aiDisabled: boolean
}) {
  const { t } = useTranslations()
  if (tool === "redaction" || tool === "pseudonymize") {
    return (
      <RedactionWorkspace
        mode={tool === "pseudonymize" ? "pseudonymize" : "redact"}
        endpoints={endpoints}
        aiDisabled={aiDisabled}
      />
    )
  }
  if (tool === "compare") {
    return <CompareWorkspace endpoints={endpoints} aiDisabled={aiDisabled} />
  }
  if (tool === "ocr") return <OcrWorkspace />

  return (
    <Page>
      <PageHeader>
        <PageHeading>
          <PageTitle>{t("Tools")}</PageTitle>
          <PageDescription>
            {t(
              "Work on documents without storing them: find personal data, compare versions and read scans."
            )}
          </PageDescription>
        </PageHeading>
        <PageActions>
          <HelpLink article="user/tools" />
        </PageActions>
      </PageHeader>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {tools.map(({ id, title, description, icon: Icon, formats, ai }) => (
          <PanelCard className="min-w-0" key={id}>
            <PanelCard.Header>
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-4.5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <PanelCard.Title>{t(title)}</PanelCard.Title>
                  <PanelCard.Description className="line-clamp-2">
                    {t(description)}
                  </PanelCard.Description>
                </div>
              </div>
            </PanelCard.Header>
            <PanelCard.Content className="flex flex-wrap gap-1.5">
              <Badge size="sm" variant="outline">
                {t(formats)}
              </Badge>
              <Badge size="sm" variant={ai ? "info" : "secondary"}>
                {ai ? <Sparkles aria-hidden="true" /> : null}
                {t(ai ? "AI optional" : "Without an AI model")}
              </Badge>
            </PanelCard.Content>
            <PanelCard.Footer className="mt-auto justify-end" variant="panel">
              <PanelButton
                render={<Link href={`/tools/${id}`} />}
                size="sm"
                variant="outline"
              >
                {t("Open")}
                <ArrowRight data-icon="inline-end" />
              </PanelButton>
            </PanelCard.Footer>
          </PanelCard>
        ))}
      </div>
    </Page>
  )
}

function RedactionWorkspace({
  mode,
  endpoints,
  aiDisabled,
}: {
  mode: Mode
  endpoints: Endpoint[]
  aiDisabled: boolean
}) {
  const { t } = useTranslations()
  const router = useRouter()
  const copy = useCopy()
  const pseudonymizing = mode === "pseudonymize"
  const [source, setSource] = useState<Source | null>(null)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [marks, setMarks] = useState<Mark[]>([])
  const [selection, setSelection] = useState<TextSelection | null>(null)
  const [search, setSearch] = useState("")
  const [endpointId, setEndpointId] = useState("")
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [scanning, setScanning] = useState(false)
  const [scanned, setScanned] = useState(false)
  const [focusedMark, setFocusedMark] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const documentRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLDivElement>(null)
  const scanRef = useRef<AbortController | null>(null)
  const slowUpload = useSlowHint(loading)
  const models = chatModels(endpoints)
  const selectedModel = pickModel(models, endpointId)
  const active = marks.filter((mark) => mark.active)
  const focused = marks.find((mark) => mark.id === focusedMark)
  const groups = source ? groupFindings(source.text, marks) : []
  const redacted = source && !source.pdf ? redactText(source.text, active) : ""
  const matches =
    source && search.trim() ? locateFinding(source.text, search.trim()) : []
  const labels = Object.fromEntries(
    Object.entries(placeholderLabels).map(([kind, label]) => [kind, t(label)])
  )
  const pseudonyms =
    source && pseudonymizing
      ? assignPseudonyms(source.text, active, labels, t("Detail"))
      : { ranges: [], entries: [] }
  const placeholderFor = new Map(
    pseudonyms.entries.map((entry) => [entry.text, entry.placeholder])
  )
  const pseudonymized =
    source && pseudonymizing
      ? pseudonymizeText(source.text, pseudonyms.ranges)
      : ""
  const ocrPages = source?.pdf?.pages.filter((page) => page.ocr).length ?? 0
  const actionLabel = pseudonymizing ? t("Pseudonymize") : t("Redact")
  const title = pseudonymizing ? t("Pseudonymization") : t("Redaction")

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

  async function upload(file?: File, recognize = false) {
    if (!file || loading || scanning || exporting) return
    setError("")
    if (file.size > maxToolFile) {
      setError(t("The file exceeds 10 MiB."))
      return
    }
    setLoading(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const result = await api.upload<{ text: string; pages?: PdfPage[] }>(
        `${path}/extract${recognize ? "?ocr=1" : ""}`,
        form,
        { timeoutMs: toolUploadTimeout }
      )
      if (result.pages) {
        const { text, pages } = placePdfWords(result.pages)
        setSource({
          name: file.name,
          text,
          file,
          format: "pdf",
          pdf: { file, pages },
        })
      } else {
        setSource({
          name: file.name,
          text: result.text,
          file,
          format: exportFormat(file.name, false),
        })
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

  /** The file name of the export, in the format of the upload. */
  function exportName(format = source?.format ?? "txt") {
    return `${t(pseudonymizing ? "pseudonymized-document" : "redacted-document")}.${format}`
  }

  async function download() {
    if (!source || exporting) return
    setError("")
    setNotice("")
    if (source.format !== "pdf" && source.format !== "docx") {
      saveFile(
        new Blob([pseudonymizing ? pseudonymized : redacted], {
          type: formatTypes[source.format] ?? formatTypes.txt,
        }),
        exportName()
      )
      return
    }
    setExporting(true)
    try {
      let blob: Blob
      if (source.pdf) {
        const form = new FormData()
        // The bars exactly as the review shows them, also for recognized pages.
        const boxes = pseudonymizing
          ? pseudonymBars(source.pdf.pages, pseudonyms.ranges)
          : source.pdf.pages.map((page) =>
              redactionBars(page, redactedWords(page, active)).map(
                ({ x0, y0, x1, y1 }) => ({ x0, y0, x1, y1 })
              )
            )
        if (pseudonymizing) form.append("style", "pseudonym")
        form.append("boxes", JSON.stringify(boxes))
        form.append("file", source.pdf.file)
        blob = await api.uploadForBlob(`${path}/export`, form, {
          timeoutMs: 90_000,
        })
      } else {
        const form = new FormData()
        const placeholders = new Map(
          pseudonyms.entries.map((entry) => [entry.text, entry.placeholder])
        )
        form.append(
          "replacements",
          JSON.stringify(
            textReplacements(source.text, active, (wording) =>
              pseudonymizing ? (placeholders.get(wording) ?? "████") : "████"
            )
          )
        )
        form.append("file", source.file)
        const result = await api.upload<{
          document: string
          unmatched: number
        }>(`${path}/docx`, form, { timeoutMs: 60_000 })
        const bytes = Uint8Array.from(atob(result.document), (character) =>
          character.charCodeAt(0)
        )
        blob = new Blob([bytes], {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        })
        if (result.unmatched > 0) {
          setNotice(
            t(
              result.unmatched === 1
                ? "1 passage was not found in the Word file, for example because it is split by a field or a text box. Check the document."
                : "{value0} passages were not found in the Word file, for example because they are split by a field or a text box. Check the document.",
              { value0: result.unmatched }
            )
          )
        }
      }
      saveFile(blob, exportName())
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

  function downloadText() {
    saveFile(
      new Blob([pseudonymized], { type: formatTypes.txt }),
      exportName("txt")
    )
  }

  function downloadKey() {
    if (!source) return
    saveFile(
      new Blob(
        [
          JSON.stringify(
            pseudonymKey(source.name, pseudonyms.entries),
            null,
            2
          ),
        ],
        { type: "application/json" }
      ),
      t("pseudonymization-key.json")
    )
  }

  function switchMode(next: Mode) {
    if (next === mode) return
    setSelection(null)
    router.replace(
      next === "pseudonymize" ? "/tools/pseudonymize" : "/tools/redaction"
    )
  }

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,.docx,.txt,.md,.csv"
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
  ) : notice ? (
    <Alert>
      <AlertDescription role="status">{notice}</AlertDescription>
    </Alert>
  ) : null

  if (!source) {
    return (
      <div className="w-full overflow-y-auto p-4 sm:p-6 lg:p-8">
        <Page>
          <PageTitle>{title}</PageTitle>
          {errorAlert}
          <DocumentDropZone
            title={t("Drop a document here")}
            hint={t("PDF, scan or photo, DOCX, TXT, Markdown or CSV")}
            limits={t(
              "Up to 10 MiB and 20,000 characters · PDF up to 40 pages"
            )}
            loading={loading}
            onFile={(file) => void upload(file)}
          />
          {pseudonymizing && (
            <Card>
              <CardContent className="space-y-3">
                <div className="flex items-start gap-3">
                  <KeyRound
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  />
                  <div className="space-y-1">
                    <h2 className="text-sm font-medium">
                      {t("Restore names in a text")}
                    </h2>
                    <p className="text-sm leading-5 text-muted-foreground">
                      {t(
                        "Load the key of an earlier pseudonymization and paste the answer you got for it."
                      )}
                    </p>
                  </div>
                </div>
                <PseudonymRestore />
              </CardContent>
            </Card>
          )}
        </Page>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <PageTitle>{title}</PageTitle>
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
          {t("Download {value0}", { value0: source.format.toUpperCase() })}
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
            {preview ? exportName() : source.name}
          </span>
          {source.pdf && (
            <span className="shrink-0 text-xs text-muted-foreground">
              {source.pdf.pages.length === 1
                ? t("1 page")
                : t("{value0} pages", { value0: source.pdf.pages.length })}
            </span>
          )}
          {ocrPages > 0 && (
            <span
              className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
              title={t("Text recognized on {value0} of {value1} pages", {
                value0: ocrPages,
                value1: source.pdf!.pages.length,
              })}
            >
              {t("OCR")}
            </span>
          )}
          <div className="-mr-2.5 ml-auto flex shrink-0 items-center">
            {source.pdf &&
              ocrPages < source.pdf.pages.length &&
              source.pdf.file.name.toLowerCase().endsWith(".pdf") && (
                <Button
                  className="text-muted-foreground max-sm:hidden"
                  variant="ghost"
                  size="sm"
                  disabled={loading || scanning || exporting}
                  title={t(
                    "Read the page images instead of the PDF's text layer, for example when the text layer is broken."
                  )}
                  onClick={() => void upload(source.pdf!.file, true)}
                >
                  {t("Recognize text")}
                </Button>
              )}
            <Button
              className="text-muted-foreground"
              variant="ghost"
              size="sm"
              disabled={loading || scanning || exporting}
              onClick={() => inputRef.current?.click()}
            >
              {loading
                ? slowUpload
                  ? t("Recognizing text…")
                  : t("Reading document…")
                : t("Replace file")}
            </Button>
          </div>
        </div>
        <div className="max-h-[60svh] min-h-0 flex-1 overflow-y-auto bg-muted/50 p-3 sm:p-6 lg:max-h-none">
          <div ref={documentRef} className="relative mx-auto max-w-3xl">
            {preview && pseudonymizing && !source.pdf ? (
              <div className="min-h-[60svh] rounded-xs bg-white px-6 py-8 text-sm leading-7 break-words whitespace-pre-wrap text-neutral-900 shadow-md sm:px-14 sm:py-14">
                <PseudonymText text={source.text} ranges={pseudonyms.ranges} />
              </div>
            ) : source.pdf ? (
              <RedactionPages
                pages={source.pdf.pages}
                active={active}
                focused={focused}
                preview={preview}
                pseudonyms={pseudonymizing ? pseudonyms.ranges : undefined}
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
                  {actionLabel}
                </Button>
              </div>
            )}
          </div>
        </div>
      </section>

      {preview ? (
        <aside className="flex min-h-0 shrink-0 flex-col gap-3 overflow-y-auto border-border/60 p-4 max-lg:border-t lg:w-80 lg:border-l">
          <ModeTabs mode={mode} onChange={switchMode} />
          <h2 className="text-sm font-medium">{t("Export preview")}</h2>
          {errorAlert}
          <p className="text-sm" role="status">
            {t("Selected passages: {value0}", { value0: active.length })}
          </p>
          <p className="text-sm leading-5 text-muted-foreground">
            {source.format === "pdf"
              ? t(
                  pseudonymizing
                    ? "The PDF keeps the page layout and shows the placeholders where the passages were. Text in the exported pages cannot be selected or searched."
                    : "The PDF keeps the page layout. Text in the exported pages cannot be selected or searched."
                )
              : source.format === "docx"
                ? t(
                    "The Word document keeps its formatting. Comments, tracked changes and document properties are removed. Pictures in the document are not checked."
                  )
                : t("The export keeps the file format ({value0}).", {
                    value0: source.format.toUpperCase(),
                  })}
          </p>
          {pseudonymizing && (
            <p className="text-sm leading-5 text-muted-foreground">
              {t(
                "Keep the key separately: it turns the placeholders back into names."
              )}
            </p>
          )}
          {progress.total > progress.done && (
            <p role="status" className="text-sm">
              {t("{value0} of {value1} sections checked", {
                value0: progress.done,
                value1: progress.total,
              })}
            </p>
          )}
          {pseudonymizing && (
            <>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void copy(pseudonymized)}
                >
                  <Copy data-icon="inline-start" />
                  {t("Copy text")}
                </Button>
                {(source.format === "pdf" || source.format === "docx") && (
                  <Button size="sm" variant="secondary" onClick={downloadText}>
                    <Download data-icon="inline-start" />
                    {t("Download TXT")}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!pseudonyms.entries.length}
                  onClick={downloadKey}
                >
                  <KeyRound data-icon="inline-start" />
                  {t("Download key")}
                </Button>
              </div>
              {pseudonyms.entries.length > 0 && (
                <section>
                  <h3 className="mb-1 text-xs text-muted-foreground">
                    {t("Placeholders")}
                  </h3>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                    {pseudonyms.entries.map((entry) => (
                      <div key={entry.placeholder} className="contents">
                        <dt className="font-mono text-xs leading-5 text-primary">
                          {entry.placeholder}
                        </dt>
                        <dd className="min-w-0 truncate" title={entry.text}>
                          {entry.text}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
              <section className="space-y-2 border-t border-border/60 pt-3">
                <h3 className="text-sm font-medium">
                  {t("Restore names in a text")}
                </h3>
                <p className="text-xs leading-5 text-muted-foreground">
                  {t(
                    "Paste what a model answered about the pseudonymized text. The names are put back in your browser only."
                  )}
                </p>
                <PseudonymRestore entries={pseudonyms.entries} />
              </section>
            </>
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
            <ModeTabs mode={mode} onChange={switchMode} />
            {errorAlert}
            {ocrPages > 0 && (
              <p className="text-xs leading-5 text-muted-foreground">
                {t(
                  "The text of {value0} pages was recognized from the image. Recognition can misread words, so check the pages yourself as well.",
                  { value0: ocrPages }
                )}
              </p>
            )}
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
                <ModelSelect
                  models={models}
                  value={selectedModel.id}
                  onChange={setEndpointId}
                />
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
                            aria-label={`${actionLabel}: ${text}`}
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
                            {on > 0 &&
                              placeholderFor.has(pseudonymWording(text)) && (
                                <span className="shrink-0 font-mono text-[11px] text-primary">
                                  {placeholderFor.get(pseudonymWording(text))}
                                </span>
                              )}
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
                aria-label={
                  pseudonymizing
                    ? t("Pseudonymize more text")
                    : t("Redact more text")
                }
                aria-describedby="redaction-search-hint"
                placeholder={
                  pseudonymizing
                    ? t("Pseudonymize more text")
                    : t("Redact more text")
                }
              />
              <Button
                aria-label={
                  pseudonymizing
                    ? t("Pseudonymize all matches")
                    : t("Redact all matches")
                }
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
                  ? t(
                      pseudonymizing
                        ? "Pseudonymize all matches ({value0})"
                        : "Redact all matches ({value0})",
                      { value0: matches.length }
                    )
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

function ModeTabs({
  mode,
  onChange,
}: {
  mode: Mode
  onChange: (mode: Mode) => void
}) {
  const { t } = useTranslations()
  return (
    <Tabs value={mode} onValueChange={(value) => onChange(value as Mode)}>
      <TabsList
        aria-label={t("Output")}
        className="w-full group-data-horizontal/tabs:h-8"
      >
        <TabsTrigger value="redact">{t("Redact")}</TabsTrigger>
        <TabsTrigger value="pseudonymize">{t("Pseudonymize")}</TabsTrigger>
      </TabsList>
    </Tabs>
  )
}

/** The document as exported, with the placeholders standing out. */
function PseudonymText({
  text,
  ranges,
}: {
  text: string
  ranges: PlacedPseudonym[]
}) {
  let cursor = 0
  const parts = ranges.flatMap((range) => {
    const before = text.slice(cursor, range.start)
    cursor = range.end
    return [
      before,
      <span
        key={range.start}
        className={cn(
          "rounded-sm bg-[#2675ff]/15 px-0.5 font-mono text-[0.85em] text-[#1d4fd8]",
          styles.mark
        )}
      >
        {range.placeholder}
      </span>,
    ]
  })
  return [...parts, text.slice(cursor)]
}
