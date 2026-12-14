"use client"

import { useMemo, useRef, useState } from "react"
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  LoaderCircle,
  Sparkles,
} from "lucide-react"
import { StaticAssistantMarkdown } from "@/components/assistant-ui/markdown-text"
import { useTranslations } from "@/components/locale-provider"
import {
  chatModels,
  DocumentDropZone,
  maxToolFile,
  ModelSelect,
  pickModel,
  saveFile,
  toolUploadTimeout,
} from "@/components/tool-shared"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Page, PageActions, PageTitle } from "@/components/ui/page"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { api } from "@/lib/api"
import {
  compareTexts,
  countWords,
  normalizeCompareText,
  summaryChanges,
  type ComparePart,
  type DocumentChange,
} from "@/lib/document-compare"
import type { Endpoint } from "@/lib/types"
import { cn } from "@/lib/utils"

type Version = { name: string; text: string; ocrPages: number }

type Side = "original" | "revised"

/** Unchanged stretches longer than this are folded in the changes view. */
const foldLength = 700
const foldKeep = 240

export function CompareWorkspace({
  endpoints,
  aiDisabled,
}: {
  endpoints: Endpoint[]
  aiDisabled: boolean
}) {
  const { t, locale } = useTranslations()
  const [versions, setVersions] = useState<Partial<Record<Side, Version>>>({})
  const [loading, setLoading] = useState<Side | null>(null)
  const [error, setError] = useState("")
  const [folded, setFolded] = useState(true)
  const [opened, setOpened] = useState<Set<number>>(new Set())
  const [focused, setFocused] = useState<number | null>(null)
  const [endpointId, setEndpointId] = useState("")
  const [summary, setSummary] = useState("")
  const [summarizing, setSummarizing] = useState(false)
  const documentRef = useRef<HTMLDivElement>(null)
  const models = chatModels(endpoints)
  const selectedModel = pickModel(models, endpointId)
  const { original, revised } = versions

  const comparison = useMemo(
    () =>
      original && revised ? compareTexts(original.text, revised.text) : null,
    [original, revised]
  )
  const stats = useMemo(() => {
    if (!comparison) return { added: 0, removed: 0 }
    let added = 0
    let removed = 0
    for (const part of comparison.parts) {
      if (part.kind === "added") added += countWords(part.text)
      if (part.kind === "removed") removed += countWords(part.text)
    }
    return { added, removed }
  }, [comparison])

  async function load(side: Side, file: File) {
    if (loading) return
    setError("")
    if (file.size > maxToolFile) {
      setError(t("The file exceeds 10 MiB."))
      return
    }
    setLoading(side)
    try {
      const form = new FormData()
      form.append("file", file)
      const result = await api.upload<{
        text: string
        pages: { text: string; ocr: boolean }[]
      }>("/api/v1/tools/documents/text", form, {
        timeoutMs: toolUploadTimeout,
      })
      setVersions((previous) => ({
        ...previous,
        [side]: {
          name: file.name,
          text: normalizeCompareText(result.text),
          ocrPages: result.pages.filter((page) => page.ocr).length,
        },
      }))
      setSummary("")
      setFocused(null)
      setOpened(new Set())
    } catch (issue) {
      setError(
        issue instanceof Error
          ? t(issue.message)
          : t("The file could not be opened.")
      )
    } finally {
      setLoading(null)
    }
  }

  async function summarize() {
    if (!comparison || !selectedModel || summarizing) return
    setError("")
    setSummarizing(true)
    try {
      const { changes, shortened } = summaryChanges(comparison.changes)
      const result = await api.post<{ summary: string }>(
        "/api/v1/tools/compare/summarize",
        {
          endpointId: selectedModel.id,
          language: locale,
          original: original!.name,
          revised: revised!.name,
          changes,
          shortened,
        },
        { timeoutMs: 130_000 }
      )
      setSummary(result.summary)
    } catch (issue) {
      setError(
        issue instanceof Error
          ? t(issue.message)
          : t("The changes could not be summarized.")
      )
    } finally {
      setSummarizing(false)
    }
  }

  function jumpTo(id: number) {
    setFocused(id)
    // A folded stretch never holds a change, so the change is always in view.
    requestAnimationFrame(() => {
      documentRef.current
        ?.querySelector(`[data-change="${id}"]`)
        ?.scrollIntoView({
          block: "center",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "instant"
            : "smooth",
        })
    })
  }

  function step(direction: 1 | -1) {
    const count = comparison?.changes.length ?? 0
    if (!count) return
    const next =
      focused === null
        ? direction === 1
          ? 1
          : count
        : ((focused - 1 + direction + count) % count) + 1
    jumpTo(next)
  }

  function downloadReport() {
    if (!comparison || !original || !revised) return
    const quote = (text: string) =>
      text ? `„${text.replace(/\s+/g, " ")}“` : "–"
    const lines = [
      `# ${t("Comparison: {value0} → {value1}", {
        value0: original.name,
        value1: revised.name,
      })}`,
      "",
      t("Words added: {value0} · Words removed: {value1} · Changes: {value2}", {
        value0: stats.added,
        value1: stats.removed,
        value2: comparison.changes.length,
      }),
      "",
    ]
    if (summary) lines.push(`## ${t("Summary")}`, "", summary, "")
    lines.push(`## ${t("Changes")}`, "")
    for (const change of comparison.changes) {
      lines.push(
        `${change.id}. **${t("Removed")}:** ${quote(change.removed)}  `,
        `   **${t("Added")}:** ${quote(change.added)}`
      )
    }
    saveFile(
      new Blob([lines.join("\n") + "\n"], {
        type: "text/markdown;charset=utf-8",
      }),
      t("document-comparison.md")
    )
  }

  const errorAlert = error ? (
    <Alert variant="destructive">
      <AlertDescription role="alert">{error}</AlertDescription>
    </Alert>
  ) : null

  if (!comparison || !original || !revised) {
    return (
      <div className="w-full overflow-y-auto p-4 sm:p-6 lg:p-8">
        <Page>
          <PageTitle>{t("Document comparison")}</PageTitle>
          {errorAlert}
          <div className="grid gap-4 md:grid-cols-2">
            {(["original", "revised"] as const).map((side) => {
              const version = versions[side]
              return (
                <DocumentDropZone
                  key={side}
                  className={version ? "border-solid" : undefined}
                  title={
                    version
                      ? version.name
                      : side === "original"
                        ? t("Original version")
                        : t("Revised version")
                  }
                  hint={
                    version
                      ? t("{value0} words", {
                          value0: countWords(version.text),
                        })
                      : t("PDF, scan or photo, DOCX, TXT, Markdown or CSV")
                  }
                  limits={
                    version
                      ? undefined
                      : t("Up to 10 MiB and 150,000 characters")
                  }
                  loading={loading === side}
                  onFile={(file) => void load(side, file)}
                />
              )
            })}
          </div>
          <p className="text-sm text-muted-foreground">
            {t(
              "The comparison runs in your browser. Neither document is stored."
            )}
          </p>
        </Page>
      </div>
    )
  }

  const changes = comparison.changes

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <PageTitle>{t("Document comparison")}</PageTitle>
      <PageActions className="max-md:px-4 max-md:pt-4">
        <Tabs
          value={folded ? "changes" : "full"}
          onValueChange={(value) => setFolded(value === "changes")}
        >
          <TabsList className="group-data-horizontal/tabs:h-8">
            <TabsTrigger value="changes">{t("Changes")}</TabsTrigger>
            <TabsTrigger value="full">{t("Full text")}</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button size="sm" variant="secondary" onClick={downloadReport}>
          <Download data-icon="inline-start" />
          {t("Download report")}
        </Button>
      </PageActions>

      <section
        aria-label={t("Comparison")}
        className="flex min-w-0 flex-col lg:flex-1"
      >
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border/60 px-4 sm:px-6">
          <FileText
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
          <span className="min-w-0 truncate text-sm">
            {original.name} → {revised.name}
          </span>
          <span className="shrink-0 text-xs text-emerald-700 tabular-nums dark:text-emerald-400">
            +{stats.added}
          </span>
          <span className="shrink-0 text-xs text-red-700 tabular-nums dark:text-red-400">
            −{stats.removed}
          </span>
          <div className="-mr-2.5 ml-auto flex shrink-0 items-center">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("Previous change")}
              disabled={!changes.length}
              onClick={() => step(-1)}
            >
              <ChevronUp />
            </Button>
            <span className="min-w-12 text-center text-xs text-muted-foreground tabular-nums">
              {focused ? `${focused} / ${changes.length}` : changes.length}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("Next change")}
              disabled={!changes.length}
              onClick={() => step(1)}
            >
              <ChevronDown />
            </Button>
            <Button
              className="text-muted-foreground"
              variant="ghost"
              size="sm"
              onClick={() => {
                setVersions({})
                setSummary("")
                setFocused(null)
              }}
            >
              {t("Other documents")}
            </Button>
          </div>
        </div>
        <div className="max-h-[60svh] min-h-0 flex-1 overflow-y-auto bg-muted/50 p-3 sm:p-6 lg:max-h-none">
          <div
            ref={documentRef}
            className="mx-auto min-h-[60svh] max-w-3xl rounded-xs bg-white px-6 py-8 text-sm leading-7 break-words whitespace-pre-wrap text-neutral-900 shadow-md sm:px-14 sm:py-14"
          >
            {changes.length === 0 ? (
              <p className="text-neutral-500 italic">
                {t("The texts of both versions are the same.")}
              </p>
            ) : null}
            {comparison.parts.map((part, index) => (
              <Part
                key={index}
                part={part}
                first={index === 0}
                last={index === comparison.parts.length - 1}
                fold={folded && !opened.has(index)}
                focused={part.change !== undefined && part.change === focused}
                anchor={
                  part.change !== undefined &&
                  comparison.parts[index - 1]?.change !== part.change
                }
                onOpen={() =>
                  setOpened((previous) => new Set(previous).add(index))
                }
              />
            ))}
          </div>
        </div>
      </section>

      <aside
        aria-label={t("Changes")}
        className="flex min-h-0 shrink-0 flex-col border-border/60 max-lg:border-t lg:w-96 lg:border-l"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
          {errorAlert}
          {(original.ocrPages > 0 || revised.ocrPages > 0) && (
            <p className="text-xs leading-5 text-muted-foreground">
              {t(
                "Some pages were recognized from images. Misread words can show up as changes."
              )}
            </p>
          )}
          <section className="space-y-3">
            <h2 className="text-sm font-medium">{t("Summary")}</h2>
            {summary ? (
              <>
                <StaticAssistantMarkdown
                  content={summary}
                  className="text-sm"
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="-ml-2.5 text-muted-foreground"
                  disabled={summarizing}
                  onClick={() => void summarize()}
                >
                  {t("Summarize again")}
                </Button>
              </>
            ) : aiDisabled || !selectedModel ? (
              <p className="text-sm text-muted-foreground">
                {t("Summaries require an enabled chat endpoint.")}
              </p>
            ) : changes.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("There is nothing to summarize.")}
              </p>
            ) : (
              <div className="space-y-3">
                <ModelSelect
                  models={models}
                  value={selectedModel.id}
                  onChange={setEndpointId}
                />
                <Button
                  className="w-full"
                  disabled={summarizing}
                  onClick={() => void summarize()}
                >
                  {summarizing ? (
                    <LoaderCircle
                      className="motion-safe:animate-spin"
                      data-icon="inline-start"
                    />
                  ) : (
                    <Sparkles data-icon="inline-start" />
                  )}
                  {summarizing
                    ? t("Summarizing changes…")
                    : t("Summarize changes")}
                </Button>
                <p className="text-xs leading-5 text-muted-foreground">
                  {t(
                    "The changes and a few words around each are sent to the selected model."
                  )}
                </p>
              </div>
            )}
          </section>

          {changes.length > 0 && (
            <section>
              <h2 className="mb-1 text-sm font-medium">
                {t("Changes")}{" "}
                <span className="font-normal text-muted-foreground tabular-nums">
                  {changes.length}
                </span>
              </h2>
              <ol>
                {changes.map((change) => (
                  <ChangeRow
                    key={change.id}
                    change={change}
                    focused={change.id === focused}
                    onSelect={() => jumpTo(change.id)}
                  />
                ))}
              </ol>
            </section>
          )}
        </div>
      </aside>
    </div>
  )
}

function Part({
  part,
  first,
  last,
  fold,
  focused,
  anchor,
  onOpen,
}: {
  part: ComparePart
  first: boolean
  last: boolean
  fold: boolean
  focused: boolean
  anchor: boolean
  onOpen: () => void
}) {
  const { t } = useTranslations()
  if (part.kind === "same") {
    if (!fold || part.text.length <= foldLength) return part.text
    const head = first ? "" : part.text.slice(0, foldKeep)
    const tail = last ? "" : part.text.slice(-foldKeep)
    const hidden = part.text.length - head.length - tail.length
    return (
      <>
        {head}
        <button
          type="button"
          onClick={onOpen}
          className="my-1 block w-full cursor-pointer rounded-sm bg-neutral-100 px-2 py-1 text-center text-xs text-neutral-500 hover:bg-neutral-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("{value0} unchanged characters", {
            value0: hidden.toLocaleString(),
          })}
        </button>
        {tail}
      </>
    )
  }
  const Tag = part.kind === "added" ? "ins" : "del"
  return (
    <Tag
      data-change={anchor ? part.change : undefined}
      className={cn(
        "rounded-sm px-0.5 motion-safe:transition-shadow",
        part.kind === "added"
          ? "bg-emerald-100 text-emerald-950 no-underline"
          : "bg-red-100 text-red-900 line-through decoration-red-400",
        focused && "ring-2 ring-[#2675ff]"
      )}
    >
      {part.text}
    </Tag>
  )
}

function ChangeRow({
  change,
  focused,
  onSelect,
}: {
  change: DocumentChange
  focused: boolean
  onSelect: () => void
}) {
  const { t } = useTranslations()
  const kind = !change.removed
    ? t("Added")
    : !change.added
      ? t("Removed")
      : t("Replaced")
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          "-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring",
          focused && "bg-muted"
        )}
      >
        <span className="w-6 shrink-0 text-xs leading-5 text-muted-foreground tabular-nums">
          {change.id}
        </span>
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="block text-xs text-muted-foreground">{kind}</span>
          {change.removed && (
            <span className="line-clamp-2 text-red-700 line-through decoration-red-400/70 dark:text-red-400">
              {change.removed}
            </span>
          )}
          {change.added && (
            <span className="line-clamp-2 text-emerald-700 dark:text-emerald-400">
              {change.added}
            </span>
          )}
        </span>
      </button>
    </li>
  )
}
