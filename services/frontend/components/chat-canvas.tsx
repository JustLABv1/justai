"use client"

import { createPortal } from "react-dom"
import { FileText, GitCompareArrows, PanelRightOpen } from "lucide-react"
import { diffArrays } from "diff"
import { CanvasSession, type CanvasChannel } from "@/lib/canvas-session"
import { useEffect, useRef, useState } from "react"
import { canvasFiles } from "@/lib/design-artifact"
import { DesignCanvas } from "./design-canvas"
import { CanvasEditor, type Passage } from "./canvas-editor"
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Eye,
  RotateCcw,
  Bold,
  Italic,
  History,
  Maximize2,
  Minimize2,
  Ellipsis,
  X,
  Download,
  BookMarked,
  CodeXml,
  Sparkles,
  ArrowUp,
  LoaderCircle,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
} from "./ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { api } from "@/lib/api"
import {
  canvasBlocks,
  editCanvas,
  replaceSelection,
  type Version,
} from "@/lib/canvas"
import { StaticAssistantMarkdown } from "./assistant-ui/markdown-text"
import { Button } from "./ui/button"
import { Textarea } from "./ui/textarea"
import { Input } from "./ui/input"
import { useTranslations } from "./locale-provider"

function loadHistory(key: string, original: string): Version[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null")
    if (
      Array.isArray(saved) &&
      saved.length &&
      saved.every((v) => typeof v?.text === "string" && Number.isFinite(v.time))
    )
      return saved
  } catch {
    /* Storage may be disabled. The editor remains usable. */
  }
  return [{ text: original.replace(/\r\n?/g, "\n"), time: Date.now() }]
}

function Comparison({ before, after }: { before: string; after: string }) {
  const { t } = useTranslations()
  const oldBlocks = canvasBlocks(before),
    newBlocks = canvasBlocks(after)
  const parts = diffArrays(oldBlocks, newBlocks, { maxEditLength: 1000 }) ?? [
    { removed: true, added: false, value: oldBlocks },
    { added: true, removed: false, value: newBlocks },
  ]
  return (
    <div className="flex flex-col gap-4 break-words">
      {!parts.some((part) => part.added || part.removed) && (
        <p className="text-xs text-muted-foreground">{t("No text changes")}</p>
      )}
      {parts.map((part, index) => (
        <div
          key={index}
          className={cn(
            "min-w-0",
            part.added &&
              "rounded-r-lg border-l-2 border-primary bg-primary/5 px-4 py-2",
            part.removed &&
              "rounded-r-lg border-l-2 border-destructive/60 bg-destructive/5 px-4 py-2"
          )}
        >
          {(part.added || part.removed) && (
            <span className="text-xs font-medium text-muted-foreground">
              {part.added ? t("Added") : t("Removed")}
            </span>
          )}
          <StaticAssistantMarkdown
            content={part.value.join("\n\n")}
            className="[&_hr]:my-6"
          />
        </div>
      ))}
    </div>
  )
}
export function ChatCanvas({
  cardHost,
  visible,
  reveal,
  detach,
  channel,
  conversationId,
  documentId,
  storageKey,
  original,
  endpointId,
  close,
}: {
  cardHost: HTMLDivElement | null
  visible: boolean
  reveal: () => void
  detach: () => void
  channel: CanvasChannel
  conversationId: string | null
  documentId: string
  storageKey: string
  original: string
  endpointId: string
  close: () => void
}) {
  const { t, locale } = useTranslations()
  const dateFormat = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
  const [history, setHistory] = useState(() =>
    loadHistory(storageKey, original)
  )
  const text = history.at(-1)!.text
  const files = canvasFiles(text)
  const [variant, setVariant] = useState(0)
  const variantRef = useRef(0)
  const typing = useRef(false)
  const [source, setSource] = useState(false)
  const [full, setFull] = useState(false)
  const [width, setWidth] = useState(52)
  const [passage, select] = useState<Passage | null>(null)
  const [version, setVersion] = useState<number | null>(null)
  const selection = passage?.text ?? ""
  const [instruction, setInstruction] = useState("")
  const [proposal, setProposal] = useState<string | null>(null)
  const [working, setBusy] = useState(false)
  const [sync, setSync] = useState(conversationId ? "loading" : "offline")
  const [stream, setStream] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [compare, setCompare] = useState(false)
  const [target, setTarget] = useState<number | null>(null)
  const [highlight, setHighlight] = useState(false)
  const [generation, refresh] = useState(0)
  const session = useRef<CanvasSession | null>(null)
  const busy = working || running || sync === "loading"
  const [initial] = useState(history)
  useEffect(() => {
    if (!conversationId) return
    let active = true
    let receivedDraft = false
    const failed = () => {
      if (active) setSync("error")
    }
    const client = new CanvasSession(
      `/api/v1/conversations/${conversationId}/canvas/${encodeURIComponent(documentId)}`,
      failed
    )
    session.current = client
    const ready = Promise.resolve().then(async () => {
      if (!active) return
      const versions = await client.load(initial)
      if (!active) return
      setHistory(versions)
      refresh((n) => n + 1)
      setSync("ready")
    })
    void ready.catch(failed)
    channel({
      async prepare(id) {
        if (id !== conversationId) return
        await ready
        if (!active) return
        receivedDraft = false
        setRunning(true)
        try {
          await client.flush()
        } catch (error) {
          failed()
          setRunning(false)
          throw error
        }
        return {
          id: documentId,
          revision: client.revision,
          variant: variantRef.current + 1,
        }
      },
      receive(value) {
        const event = value as {
          id: string
          revision: number
          kind: string
          delta: string
        }
        if (
          !active ||
          !event ||
          event.id !== documentId ||
          event.revision !== client.revision
        )
          return
        if (event.kind === "delta") {
          if (!receivedDraft) {
            receivedDraft = true
            setFull(false)
            reveal()
          }
          select(null)
          setProposal(null)
          setVersion(null)
          setHighlight(false)
          setStream((prev) => (prev ?? "") + event.delta)
        }
        if (event.kind === "commit") {
          client.revision++
          typing.current = false
          setHistory((prev) => editCanvas(prev, event.delta))
          setSource(false)
          refresh((n) => n + 1)
          setHighlight(!canvasFiles(event.delta).length)
          setStream(null)
        }
      },
      finish() {
        receivedDraft = false
        setRunning(false)
        setStream(null)
      },
    })
    return () => {
      active = false
      channel(null)
      void client.flush().catch(() => {})
    }
  }, [conversationId, documentId, channel, initial, reveal])
  useEffect(() => {
    if (!highlight) return
    const timer = setTimeout(() => setHighlight(false), 5000)
    return () => clearTimeout(timer)
  }, [highlight])
  const [status, setStatus] = useState("")
  const [failed, setFailed] = useState(false)
  function change(next: string, manual = false) {
    const updated = editCanvas(history, next, manual && typing.current)
    setHistory(updated)
    if (updated !== history) session.current?.schedule(updated)
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated))
      setFailed(false)
    } catch {
      setFailed(true)
    }
    typing.current = manual
    if (!manual) select(null)
    setStatus("")
    setProposal(null)
    setVersion(null)
  }
  async function revise() {
    setBusy(true)
    setStatus("")
    try {
      const result = await api.post<{ replacement: string }>(
        "/api/v1/tools/canvas/revise",
        { selection, instruction, endpointId }
      )
      setProposal(result.replacement.replace(/\r\n?/g, "\n"))
    } catch (error) {
      setStatus(error instanceof Error ? error.message : t("Revision failed"))
    } finally {
      setBusy(false)
    }
  }
  const file = () => new File([text], "canvas.md", { type: "text/markdown" })
  function download() {
    const url = URL.createObjectURL(file())
    const link = document.createElement("a")
    link.href = url
    link.download = "canvas.md"
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
  async function save() {
    setBusy(true)
    setStatus("")
    const form = new FormData()
    form.append("file", file())
    form.append("title", "canvas.md")
    form.append("scopeType", "user")
    try {
      await api.upload("/api/v1/knowledge/sources", form)
      setStatus(t("Saved to personal Knowledge"))
    } catch (error) {
      setStatus(error instanceof Error ? error.message : t("Save failed"))
    } finally {
      setBusy(false)
    }
  }
  const reviewing = proposal !== null
  const title =
    files[0]?.name ||
    text.match(/^#{1,3} +(.+)$/m)?.[1].replace(/\*\*|__|`/g, "") ||
    text.trim().split("\n")[0]?.slice(0, 90) ||
    "Canvas"
  const resize = (n: number) => setWidth(Math.min(63, Math.max(34, n)))
  return (
    <>
      {cardHost &&
        !visible &&
        createPortal(
          <div className="mx-auto mb-2 flex w-full max-w-3xl items-center gap-1 rounded-xl border bg-background px-2 py-1 shadow-sm">
            <button
              type="button"
              onClick={reveal}
              title={t("Open in Canvas")}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-muted"
            >
              {stream !== null ? (
                <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" />
              ) : (
                <FileText className="size-4 shrink-0 text-muted-foreground" />
              )}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">{title}</span>
                <span
                  role="status"
                  className="truncate text-xs text-muted-foreground"
                >
                  {sync === "error" ? (
                    t("Canvas sync failed")
                  ) : sync === "loading" ? (
                    t("Loading…")
                  ) : stream !== null ? (
                    t("Revising document…")
                  ) : (
                    <>
                      {history.length > 1 ? t("Updated") : "Canvas"} ·{" "}
                      {t("Version")} {history.length}
                    </>
                  )}
                </span>
              </span>
              <PanelRightOpen className="size-4 shrink-0 text-muted-foreground" />
            </button>
            {history.length > 1 && (
              <Button
                disabled={busy || reviewing}
                variant="ghost"
                size="icon-sm"
                title={t("View changes")}
                aria-label={t("View changes")}
                onClick={() => {
                  setHighlight(false)
                  setCompare(true)
                  setTarget(null)
                  setVersion(history.length - 2)
                  reveal()
                }}
              >
                <GitCompareArrows />
              </Button>
            )}
            <Button
              disabled={running}
              variant="ghost"
              size="icon-sm"
              title={t("Detach Canvas from chat")}
              aria-label={t("Detach Canvas from chat")}
              onClick={detach}
            >
              <X />
            </Button>
          </div>,
          cardHost
        )}
      <aside
        aria-label="Canvas"
        style={
          {
            "--panel": width + "%",
            display: visible ? undefined : "none",
          } as React.CSSProperties
        }
        className={cn(
          "absolute inset-0 z-40 flex min-h-0 min-w-0 flex-col border-l bg-background text-sm",
          !full &&
            "lg:relative lg:w-[var(--panel)] lg:max-w-[calc(100%-24rem)] lg:shrink-0"
        )}
      >
        {!full && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={t("Resize side panel")}
            aria-valuenow={width}
            aria-valuemin={34}
            aria-valuemax={63}
            tabIndex={0}
            className="absolute inset-y-0 -left-1 z-10 hidden w-2 cursor-col-resize touch-none hover:bg-primary/20 lg:block"
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") resize(width + 2)
              if (e.key === "ArrowRight") resize(width - 2)
            }}
            onPointerDown={(e) =>
              e.currentTarget.setPointerCapture(e.pointerId)
            }
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                const box =
                  e.currentTarget.parentElement!.parentElement!.getBoundingClientRect()
                resize(Math.round((100 * (box.right - e.clientX)) / box.width))
              }
            }}
          />
        )}
        <header className="flex h-14 shrink-0 items-center gap-1 border-b px-3 text-muted-foreground">
          <strong
            className="mr-auto truncate px-2 font-medium text-foreground"
            title={title}
          >
            {title}
          </strong>
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={busy || reviewing}
              render={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  title={t("Version history")}
                  aria-label={t("Version history")}
                />
              }
            >
              <History />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-72 overflow-auto">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => setVersion(null)}>
                  {t("Current version")}
                </DropdownMenuItem>
                {history
                  .slice(0, -1)
                  .map((v, i) => (
                    <DropdownMenuItem
                      key={i}
                      onClick={() => {
                        select(null)
                        setCompare(false)
                        setTarget(null)
                        setHighlight(false)
                        setVersion(i)
                      }}
                    >
                      {t("Version")} {i + 1} · {dateFormat.format(v.time)}
                    </DropdownMenuItem>
                  ))
                  .reverse()}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title={t("More actions")}
                  aria-label={t("More actions")}
                />
              }
            >
              <Ellipsis />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem
                  disabled={busy || reviewing || version !== null}
                  onClick={() => {
                    select(null)
                    setSource(!source)
                  }}
                >
                  <CodeXml />
                  {source ? t("Preview") : t("Markdown source")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={version !== null}
                  onClick={download}
                >
                  <Download />
                  {t("Export Markdown")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={
                    busy || !text.trim() || reviewing || version !== null
                  }
                  onClick={save}
                >
                  <BookMarked />
                  {t("Save to Knowledge")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            className="hidden lg:inline-flex"
            variant="ghost"
            size="icon-sm"
            title={full ? t("Exit full screen") : t("Full screen")}
            aria-label={full ? t("Exit full screen") : t("Full screen")}
            onClick={() => setFull(!full)}
          >
            {full ? <Minimize2 /> : <Maximize2 />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title={t("Close")}
            aria-label={t("Close")}
            onClick={() => {
              setFull(false)
              close()
            }}
          >
            <X />
          </Button>
        </header>
        {sync === "error" && (
          <p role="alert" className="px-5 py-2 text-destructive">
            {t("Canvas sync failed. Export your changes before reopening.")}
          </p>
        )}
        {failed && (
          <p role="alert" className="p-3 text-destructive">
            {t("Browser storage unavailable. Export to keep changes.")}
          </p>
        )}
        {status && (
          <p role="status" className="p-3">
            {status}
          </p>
        )}
        {stream !== null && stream.trimStart().startsWith("```") ? (
          <DesignCanvas text={stream} busy live />
        ) : stream !== null ? (
          <div className="mx-auto w-full max-w-3xl overflow-auto px-6 py-8">
            <div
              role="status"
              className="mb-4 flex items-center gap-2 text-primary"
            >
              <LoaderCircle className="size-4 animate-spin" />
              {t("Revising document…")}
            </div>
            <StaticAssistantMarkdown content={stream} />
          </div>
        ) : highlight && history.length > 1 ? (
          <div className="mx-auto w-full max-w-3xl overflow-auto p-6">
            <Button
              size="sm"
              variant="secondary"
              className="mb-4"
              onClick={() => setHighlight(false)}
            >
              {t("Current version")}
            </Button>
            <Comparison
              before={history[history.length - 2].text}
              after={text}
            />
          </div>
        ) : version !== null ? (
          <>
            <div className="flex shrink-0 flex-wrap items-center gap-1 border-b px-3 py-2 text-xs text-muted-foreground">
              <Button
                size="icon-sm"
                variant="ghost"
                title={t("Back to current version")}
                aria-label={t("Back to current version")}
                onClick={() => setVersion(null)}
              >
                <ArrowLeft />
              </Button>
              <div className="mr-auto flex min-w-0 items-center gap-2">
                <span
                  title={dateFormat.format(history[version].time)}
                  className="font-medium text-foreground"
                >
                  {t("Version")} {version + 1}
                </span>
                {compare ? (
                  <>
                    <ArrowRight className="size-3.5" />
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={t("Compare with")}
                          />
                        }
                      >
                        {target === null
                          ? t("Current version")
                          : t("Version") + " " + (target + 1)}
                        <ChevronDown />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuGroup>
                          <DropdownMenuItem onClick={() => setTarget(null)}>
                            {t("Current version")}
                          </DropdownMenuItem>
                          {history.slice(0, -1).map((v, i) =>
                            i === version ? null : (
                              <DropdownMenuItem
                                key={i}
                                onClick={() => setTarget(i)}
                              >
                                {t("Version")} {i + 1} ·{" "}
                                {dateFormat.format(v.time)}
                              </DropdownMenuItem>
                            )
                          )}
                        </DropdownMenuGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </>
                ) : (
                  <span>{dateFormat.format(history[version].time)}</span>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={compare ? t("Preview") : t("Compare")}
                title={compare ? t("Preview") : t("Compare")}
                onClick={() => setCompare(!compare)}
              >
                {compare ? <Eye /> : <GitCompareArrows />}
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                title={t("Restore")}
                aria-label={t("Restore")}
                disabled={busy}
                onClick={() => change(history[version].text)}
              >
                <RotateCcw />
              </Button>
            </div>
            {canvasFiles(history[version].text).length && !compare ? (
              <DesignCanvas text={history[version].text} busy />
            ) : (
              <div className="mx-auto min-h-0 w-full max-w-3xl flex-1 overflow-auto px-6 py-6 sm:px-10">
                {compare ? (
                  <Comparison
                    before={history[version].text}
                    after={target === null ? text : history[target].text}
                  />
                ) : (
                  <StaticAssistantMarkdown content={history[version].text} />
                )}
              </div>
            )}
          </>
        ) : files.length && !source ? (
          <DesignCanvas
            text={text}
            busy={busy}
            initialVariant={variant}
            onVariant={(i) => {
              variantRef.current = i
              setVariant(i)
            }}
            write={(next) => change(next, true)}
          />
        ) : (
          <>
            <div
              inert={busy || reviewing}
              className="min-h-0 flex-1 overflow-y-auto"
            >
              <div className="mx-auto h-full max-w-3xl px-6 pt-8 pb-24 sm:px-10">
                {source ? (
                  <Textarea
                    aria-label="Markdown"
                    className="min-h-full resize-none border-0 bg-transparent font-mono shadow-none dark:bg-transparent"
                    value={text}
                    onChange={(e) => {
                      select(null)
                      change(e.target.value, true)
                    }}
                    onSelect={(e) => {
                      const { selectionStart: a, selectionEnd: b } =
                        e.currentTarget
                      select(
                        a === b
                          ? null
                          : {
                              text: text.slice(a, b),
                              replace: (value) =>
                                change(replaceSelection(text, a, b, value)),
                            }
                      )
                    }}
                  />
                ) : (
                  <CanvasEditor
                    key={generation}
                    initial={text}
                    write={(value) => change(value, true)}
                    select={select}
                  />
                )}
              </div>
            </div>
            {reviewing ? (
              <section className="mx-auto flex max-h-[50%] w-full max-w-3xl flex-col gap-3 overflow-auto border-t p-5">
                <h3 className="text-muted-foreground">
                  {t("Original selection")}
                </h3>
                <del className="whitespace-pre-wrap">{selection}</del>
                <h3 className="text-primary">{t("Suggested revision")}</h3>
                <div className="whitespace-pre-wrap">{proposal}</div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      typing.current = false
                      passage?.replace(proposal)
                      select(null)
                      setProposal(null)
                      setInstruction("")
                    }}
                  >
                    {t("Accept")}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setProposal(null)}
                  >
                    {t("Reject")}
                  </Button>
                </div>
              </section>
            ) : (
              selection.trim() && (
                <form
                  className="absolute inset-x-3 bottom-5 mx-auto flex max-w-xl items-center gap-1 rounded-2xl border bg-popover p-2 shadow-lg"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!busy && instruction.trim()) void revise()
                  }}
                >
                  {passage?.format &&
                    (["bold", "italic"] as const).map((style) => (
                      <Button
                        type="button"
                        key={style}
                        size="icon-sm"
                        variant="ghost"
                        disabled={busy}
                        aria-label={style === "bold" ? t("Bold") : t("Italic")}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => passage.format?.(style)}
                      >
                        {style === "bold" ? <Bold /> : <Italic />}
                      </Button>
                    ))}
                  <Sparkles className="ml-1 size-4 shrink-0 text-primary" />
                  <Input
                    aria-label={t("Revision instructions")}
                    placeholder={t("How should JustAI revise this?")}
                    value={instruction}
                    disabled={busy}
                    onChange={(e) => setInstruction(e.target.value)}
                    className="min-w-0 border-0 bg-transparent shadow-none dark:bg-transparent"
                  />
                  <Button
                    type="submit"
                    size="icon-sm"
                    aria-label={t("Revise")}
                    disabled={busy || !instruction.trim()}
                  >
                    {busy ? (
                      <LoaderCircle className="animate-spin" />
                    ) : (
                      <ArrowUp />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={busy}
                    aria-label={t("Close")}
                    onClick={() => select(null)}
                  >
                    <X />
                  </Button>
                </form>
              )
            )}
          </>
        )}
      </aside>
    </>
  )
}
