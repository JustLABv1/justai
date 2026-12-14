"use client"

import { useState } from "react"
import { Copy, Download, FileText, LoaderCircle } from "lucide-react"
import { useTranslations } from "@/components/locale-provider"
import {
  DocumentDropZone,
  maxToolFile,
  saveFile,
  toolUploadTimeout,
  useCopy,
} from "@/components/tool-shared"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Page, PageActions, PageTitle } from "@/components/ui/page"
import { api } from "@/lib/api"

type Result = {
  name: string
  file: File
  /** A PDF or a picture, which can also be saved as a searchable PDF. */
  paged: boolean
  text: string
  pages: { text: string; ocr: boolean }[]
}

/** Reads the text of scans and photos, page by page. */
export function OcrWorkspace() {
  const { t } = useTranslations()
  const copy = useCopy()
  const [result, setResult] = useState<Result | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [everyPage, setEveryPage] = useState(false)
  const [exporting, setExporting] = useState(false)

  async function read(file: File) {
    if (loading) return
    setError("")
    if (file.size > maxToolFile) {
      setError(t("The file exceeds 10 MiB."))
      return
    }
    setLoading(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const response = await api.upload<Pick<Result, "text" | "pages">>(
        `/api/v1/tools/documents/text${everyPage ? "?ocr=1" : ""}`,
        form,
        { timeoutMs: toolUploadTimeout }
      )
      setResult({
        name: file.name,
        file,
        paged: /\.(pdf|png|jpe?g|webp|tiff?)$/i.test(file.name),
        ...response,
      })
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

  async function downloadSearchable() {
    if (!result || exporting) return
    setError("")
    setExporting(true)
    try {
      const form = new FormData()
      form.append("file", result.file)
      const blob = await api.uploadForBlob(
        `/api/v1/tools/documents/searchable${everyPage ? "?ocr=1" : ""}`,
        form,
        { timeoutMs: toolUploadTimeout }
      )
      saveFile(
        blob,
        t("{value0}-searchable.pdf", { value0: baseName(result.name) })
      )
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

  const errorAlert = error ? (
    <Alert variant="destructive">
      <AlertDescription role="alert">{error}</AlertDescription>
    </Alert>
  ) : null

  const dropZone = (
    <DocumentDropZone
      title={t("Drop a scan or photo here")}
      hint={t("PDF, PNG, JPG, WebP or TIFF")}
      limits={t("Up to 10 MiB · up to 40 scanned pages")}
      loading={loading}
      onFile={(file) => void read(file)}
    >
      <div className="flex items-center gap-2">
        <Checkbox
          id="ocr-every-page"
          checked={everyPage}
          onCheckedChange={(checked) => setEveryPage(checked)}
        />
        <Label htmlFor="ocr-every-page" className="text-sm font-normal">
          {t("Also recognize pages that already contain text")}
        </Label>
      </div>
    </DocumentDropZone>
  )

  if (!result) {
    return (
      <div className="w-full">
        <Page>
          <PageTitle>{t("Text recognition")}</PageTitle>
          {errorAlert}
          {dropZone}
          <p className="text-sm text-muted-foreground">
            {t(
              "Text recognition runs on the JustAI server. Neither the file nor the text is stored."
            )}
          </p>
        </Page>
      </div>
    )
  }

  const recognized = result.pages.filter((page) => page.ocr).length
  const pages = result.pages.length
    ? result.pages
    : [{ text: result.text, ocr: false }]

  return (
    <div className="w-full">
      <Page>
        <PageTitle>{t("Text recognition")}</PageTitle>
        <PageActions>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void copy(result.text)}
          >
            <Copy data-icon="inline-start" />
            {t("Copy text")}
          </Button>
          <Button
            size="sm"
            variant={result.paged ? "secondary" : "default"}
            onClick={() =>
              saveFile(
                new Blob([result.text], { type: "text/plain;charset=utf-8" }),
                `${baseName(result.name)}.txt`
              )
            }
          >
            <Download data-icon="inline-start" />
            {t("Download TXT")}
          </Button>
          {result.paged && (
            <Button
              size="sm"
              disabled={exporting}
              title={t(
                "The pages look like the original, and their text can be searched and copied."
              )}
              onClick={() => void downloadSearchable()}
            >
              {exporting ? (
                <LoaderCircle
                  className="motion-safe:animate-spin"
                  data-icon="inline-start"
                />
              ) : (
                <Download data-icon="inline-start" />
              )}
              {t("Download searchable PDF")}
            </Button>
          )}
        </PageActions>
        {errorAlert}
        <div className="flex items-center gap-2">
          <FileText
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
          <span className="min-w-0 truncate text-sm">{result.name}</span>
          <span
            className="shrink-0 text-xs text-muted-foreground"
            role="status"
          >
            {t("Text recognized on {value0} of {value1} pages", {
              value0: recognized,
              value1: pages.length,
            })}
          </span>
          <Button
            className="-mr-2.5 ml-auto shrink-0 text-muted-foreground"
            variant="ghost"
            size="sm"
            disabled={loading}
            onClick={() => setResult(null)}
          >
            {t("Other document")}
          </Button>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">
          {t(
            "Recognition can misread words, especially in handwriting, tables and poor scans. Check the text before you rely on it."
          )}
        </p>
        <div className="space-y-4">
          {pages.map((page, index) => (
            <section
              key={index}
              aria-label={t("Page {value0}", { value0: index + 1 })}
              className="rounded-xs bg-white px-6 py-6 text-sm leading-7 break-words whitespace-pre-wrap text-neutral-900 shadow-md sm:px-10"
            >
              {pages.length > 1 && (
                <h2 className="mb-2 text-xs text-neutral-500">
                  {t("Page {value0}", { value0: index + 1 })}
                  {page.ocr ? ` · ${t("OCR")}` : ""}
                </h2>
              )}
              {page.text || (
                <span className="text-neutral-500 italic">
                  {t("No text on this page.")}
                </span>
              )}
            </section>
          ))}
        </div>
      </Page>
    </div>
  )
}

function baseName(name: string) {
  return name.replace(/\.[^.]+$/, "") || "document"
}
