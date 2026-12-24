"use client"

import { diffArrays } from "diff"
import {
  CanvasSession,
  readCanvasDraft,
  type CanvasChannel,
  type CanvasDraft,
} from "@/lib/canvas-session"
import { useEffect, useRef, useState } from "react"
import { canvasFiles, changedSlide } from "@/lib/design-artifact"
import { publishCanvas } from "@/lib/canvas-previews"
import { canvasTitle } from "./canvas-preview"
import { DesignCanvas, VariantTabs } from "./design-canvas"
import { CanvasEditor, type Passage } from "./canvas-editor"
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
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
  LoaderCircle,
} from "lucide-react"
import { CanvasRevisionBar } from "./canvas-revision-bar"
import { ConfirmActionDialog } from "./confirm-action-dialog"
import { Menu } from "@/components/panelui/menu"
import { cn } from "@/lib/utils"
import { api } from "@/lib/api"
import {
  canvasBlocks,
  editCanvas,
  replaceSelection,
  versionAt,
} from "@/lib/canvas"
import { StaticAssistantMarkdown } from "./assistant-ui/markdown-text"
import { Button } from "@/components/panelui/button"
import { Textarea } from "@/components/panelui/textarea"
import { useTranslations } from "./locale-provider"

function loadDraft(key: string) {
  try {
    return readCanvasDraft(localStorage.getItem(key))
  } catch {
    return null
  }
}

/** Index of the first file an edit changed, or -1 for text and no-ops. */
function changedFile(before: string, after: string) {
  const old = canvasFiles(before)
  return canvasFiles(after).findIndex((file, i) => file.code !== old[i]?.code)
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
export type CanvasFocus = {
  variant: number
  /** The version an earlier answer left behind; the current one if unset. */
  version?: number
}

export function ChatCanvas({
  visible,
  focus,
  channel,
  conversationId,
  documentId,
  storageKey,
  original,
  endpointId,
  close,
}: {
  visible: boolean
  /** What was picked in the chat; a new object for every pick. */
  focus: CanvasFocus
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
  const [initialDraft] = useState(() => loadDraft(storageKey))
  const [history, setHistory] = useState(
    () =>
      initialDraft?.history ?? [
        { text: original.replace(/\r\n?/g, "\n"), time: Date.now() },
      ]
  )
  const text = history.at(-1)!.text
  const textRef = useRef(text)
  useEffect(() => {
    textRef.current = text
  }, [text])
  const files = canvasFiles(text)
  const [variant, setVariant] = useState(focus.variant)
  const variantRef = useRef(variant)
  useEffect(() => {
    variantRef.current = variant
  }, [variant])
  const [focused, setFocused] = useState(focus)
  const [slide, setSlide] = useState(0)
  const typing = useRef(false)
  const [source, setSource] = useState(false)
  const [full, setFull] = useState(false)
  const [width, setWidth] = useState(52)
  const [passage, select] = useState<Passage | null>(null)
  const [version, setVersion] = useState<number | null>(null)
  const selection = passage?.text ?? ""
  const [proposal, setProposal] = useState<string | null>(null)
  const focusRef = useRef(focus)
  useEffect(() => {
    focusRef.current = focus
  }, [focus])
  const [working, setBusy] = useState(false)
  const [sync, setSync] = useState(conversationId ? "loading" : "offline")
  const [discardDraft, setDiscardDraft] = useState(false)
  const [failed, setFailed] = useState(false)
  const [stream, setStream] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [compare, setCompare] = useState(false)
  const [target, setTarget] = useState<number | null>(null)
  const [highlight, setHighlight] = useState(false)
  const [generation, refresh] = useState(0)
  if (focused !== focus) {
    const next = versionAt(
      history.map((v) => v.time),
      focus.version
    )
    setFocused(focus)
    setVariant(focus.variant)
    if (next !== version) {
      setVersion(next)
      setCompare(false)
      setTarget(null)
      select(null)
      setProposal(null)
    }
    if (next !== null) setHighlight(false)
  }
  const session = useRef<CanvasSession | null>(null)
  const busy = working || running || sync === "loading"
  const [initial] = useState(history)
  useEffect(() => {
    if (!conversationId) return
    let active = true
    let receivedDraft = false
    const failed = () => {
      if (active) setSync(client.conflicted ? "conflict" : "error")
    }
    // Avoid clearing a newer draft written by another mounted session/tab.
    let lastStored: string | null = null
    try {
      const value = localStorage.getItem(storageKey)
      if (
        JSON.stringify(readCanvasDraft(value)) === JSON.stringify(initialDraft)
      )
        lastStored = value
    } catch {
      // Storage may be disabled.
    }
    const persist = (draft: CanvasDraft | null) => {
      try {
        const value = draft ? JSON.stringify(draft) : null
        if (value !== null) {
          localStorage.setItem(storageKey, value)
          lastStored = value
        } else if (localStorage.getItem(storageKey) === lastStored) {
          localStorage.removeItem(storageKey)
          lastStored = null
        }
        if (active) setFailed(false)
      } catch {
        if (active) setFailed(true)
      }
    }
    const client = new CanvasSession(
      `/api/v1/conversations/${conversationId}/canvas/${encodeURIComponent(documentId)}`,
      failed,
      persist,
      () => {
        if (active) setSync("ready")
      }
    )
    session.current = client
    const ready = Promise.resolve()
      .then(async () => {
        if (!active) return
        const versions = await client.load(initial, initialDraft)
        if (!active) return
        setHistory(versions)
        setVersion(
          versionAt(
            versions.map((v) => v.time),
            focusRef.current.version
          )
        )
        refresh((n) => n + 1)
        setSync(
          client.conflicted ? "conflict" : client.pending ? "error" : "ready"
        )
      })
      .catch(failed)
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
          time?: number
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
          const changed = changedFile(textRef.current, event.delta)
          if (changed >= 0) setVariant(changed)
          setSlide(changedSlide(textRef.current, event.delta))
          // Keep the server's time: the answer in the chat refers to it.
          setHistory((prev) =>
            editCanvas(prev, event.delta, false, event.time || undefined)
          )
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
  }, [conversationId, documentId, channel, initial, initialDraft, storageKey])
  // The preview in the chat follows the document, open or not.
  useEffect(() => {
    if (sync === "loading") return
    publishCanvas(documentId, {
      text,
      stream,
      failed: sync === "error" || sync === "conflict",
      versions: history.map((v) => v.time),
    })
    return () => publishCanvas(documentId, { stream: null })
  }, [documentId, text, stream, sync, history])
  useEffect(() => {
    publishCanvas(documentId, {
      variant: visible ? variant : null,
      version: visible ? version : null,
    })
    return () => publishCanvas(documentId, { variant: null, version: null })
  }, [documentId, visible, variant, version])
  const [status, setStatus] = useState("")
  function change(next: string, manual = false) {
    const updated = editCanvas(history, next, manual && typing.current)
    setHistory(updated)
    if (updated !== history) {
      if (session.current) {
        session.current.schedule(updated)
      } else {
        try {
          localStorage.setItem(storageKey, JSON.stringify(updated))
          setFailed(false)
        } catch {
          setFailed(true)
        }
      }
    }
    typing.current = manual
    if (!manual) select(null)
    setStatus("")
    setProposal(null)
    setVersion(null)
  }
  async function revise(instruction: string) {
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
  const title = canvasTitle(text, files, t)
  const variants = version === null ? files : canvasFiles(history[version].text)
  const resize = (n: number) => setWidth(Math.min(63, Math.max(34, n)))
  return (
    <>
      <aside
        aria-label="Canvas"
        data-canvas-panel={visible || undefined}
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
        <header
          className={cn(
            "@container flex h-14 shrink-0 items-center gap-1 px-3 text-muted-foreground [&_[data-variant=ghost]]:text-muted-foreground",
            !files.length && "border-b"
          )}
        >
          {variants.length > 1 && stream === null ? (
            <VariantTabs
              files={variants}
              value={variant}
              onChange={setVariant}
            />
          ) : (
            <strong
              className="mr-auto truncate px-2 font-medium text-foreground"
              title={title}
            >
              {title}
            </strong>
          )}
          {running && (
            <LoaderCircle
              role="status"
              aria-label={t("Revising document…")}
              className="mx-2 size-4 shrink-0 animate-spin text-primary"
            />
          )}
          <Menu>
            <Menu.Trigger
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
            </Menu.Trigger>
            <Menu.Content align="end" className="max-h-72">
              <Menu.RadioGroup
                value={version ?? history.length - 1}
                onValueChange={(next: number) => {
                  select(null)
                  setCompare(false)
                  setTarget(null)
                  setHighlight(false)
                  setVersion(next === history.length - 1 ? null : next)
                }}
              >
                {history
                  .map((v, i) => (
                    <Menu.RadioItem key={i} value={i} closeOnClick>
                      {i === history.length - 1
                        ? t("Current version")
                        : t("Version") + " " + (i + 1)}
                      <Menu.Description>
                        {dateFormat.format(v.time)}
                      </Menu.Description>
                    </Menu.RadioItem>
                  ))
                  .reverse()}
              </Menu.RadioGroup>
            </Menu.Content>
          </Menu>
          {/* Designs, code and slides bring their own source and export actions. */}
          {!files.length && (
            <Menu>
              <Menu.Trigger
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
              </Menu.Trigger>
              <Menu.Content align="end">
                <Menu.Group>
                  <Menu.Item
                    disabled={busy || reviewing || version !== null}
                    onClick={() => {
                      select(null)
                      setSource(!source)
                    }}
                  >
                    <CodeXml />
                    {source ? t("Preview") : t("Markdown source")}
                  </Menu.Item>
                  <Menu.Item disabled={version !== null} onClick={download}>
                    <Download />
                    {t("Export Markdown")}
                  </Menu.Item>
                  <Menu.Item
                    disabled={
                      busy || !text.trim() || reviewing || version !== null
                    }
                    onClick={save}
                  >
                    <BookMarked />
                    {t("Save to Knowledge")}
                  </Menu.Item>
                </Menu.Group>
              </Menu.Content>
            </Menu>
          )}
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
            <Button
              className="ml-2"
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={async () => {
                const client = session.current
                if (!client) return
                setBusy(true)
                try {
                  const versions = await client.retry(history)
                  if (versions) {
                    setHistory(versions)
                    setVersion(null)
                    select(null)
                    setProposal(null)
                    setTarget(null)
                    setCompare(false)
                    typing.current = false
                    refresh((n) => n + 1)
                  }
                  setSync(
                    client.conflicted
                      ? "conflict"
                      : client.pending
                        ? "error"
                        : "ready"
                  )
                } catch {
                  setSync(client.conflicted ? "conflict" : "error")
                } finally {
                  setBusy(false)
                }
              }}
            >
              {t("Retry")}
            </Button>
          </p>
        )}
        {sync === "conflict" && (
          <div role="alert" className="px-5 py-2 text-destructive">
            {t(
              "Canvas changed on the server. Your local draft is still open; export it before loading the server version."
            )}
            <Button
              className="ml-2"
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => setDiscardDraft(true)}
            >
              {t("Load server version")}
            </Button>
          </div>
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
          <DesignCanvas key="live" text={stream} busy live />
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
          <>
            <div className="mx-2 my-2 flex shrink-0 items-center gap-2 rounded-xl bg-muted/60 p-1 text-xs">
              <span className="mr-auto pl-2 font-medium">{t("Changes")}</span>
              <Button size="sm" onClick={() => setHighlight(false)}>
                {t("Continue editing")}
              </Button>
            </div>
            <div className="mx-auto w-full max-w-3xl overflow-auto p-6">
              <Comparison
                before={history[history.length - 2].text}
                after={text}
              />
            </div>
          </>
        ) : version !== null ? (
          <>
            <div className="mx-2 my-2 flex shrink-0 items-center gap-1 rounded-xl bg-muted/60 p-1 text-xs text-muted-foreground [&_[data-variant=ghost]]:text-muted-foreground">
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
                    <Menu>
                      <Menu.Trigger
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
                      </Menu.Trigger>
                      <Menu.Content>
                        <Menu.Group>
                          <Menu.Item onClick={() => setTarget(null)}>
                            {t("Current version")}
                          </Menu.Item>
                          {history.slice(0, -1).map((v, i) =>
                            i === version ? null : (
                              <Menu.Item key={i} onClick={() => setTarget(i)}>
                                {t("Version")} {i + 1} ·{" "}
                                {dateFormat.format(v.time)}
                              </Menu.Item>
                            )
                          )}
                        </Menu.Group>
                      </Menu.Content>
                    </Menu>
                  </>
                ) : (
                  <span>{dateFormat.format(history[version].time)}</span>
                )}
              </div>
              {!files.length && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCompare(!compare)}
                >
                  {compare ? t("Preview") : t("Compare")}
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => change(history[version].text)}
              >
                <RotateCcw />
                {t("Restore")}
              </Button>
            </div>
            {canvasFiles(history[version].text).length && !compare ? (
              <DesignCanvas
                key={"version-" + version}
                text={history[version].text}
                busy
                variant={variant}
                onVariant={setVariant}
              />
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
            key={"document-" + generation}
            text={text}
            busy={busy}
            variant={variant}
            onVariant={setVariant}
            startSlide={slide}
            write={(next) => change(next, true)}
          />
        ) : (
          <>
            <div
              inert={busy || reviewing}
              className="min-h-0 flex-1 overflow-y-auto"
              onKeyDown={(e) => {
                if (e.key !== "Escape" || !passage) return
                e.stopPropagation()
                select(null)
              }}
            >
              <div className="mx-auto h-full max-w-3xl px-6 pt-8 pb-24 sm:px-10">
                {source ? (
                  <Textarea
                    aria-label="Markdown"
                    variant="ghost"
                    maxRows={Infinity}
                    className="min-h-full font-mono"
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
                <del className="text-muted-foreground decoration-muted-foreground/60">
                  <StaticAssistantMarkdown content={selection} />
                </del>
                <h3 className="text-primary">{t("Suggested revision")}</h3>
                <StaticAssistantMarkdown content={proposal} />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      typing.current = false
                      passage?.replace(proposal)
                      select(null)
                      setProposal(null)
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
                <CanvasRevisionBar
                  busy={busy}
                  submit={(instruction) => void revise(instruction)}
                  close={() => select(null)}
                >
                  {passage?.format &&
                    (["bold", "italic"] as const).map((style) => (
                      <Button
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
                </CanvasRevisionBar>
              )
            )}
          </>
        )}
      </aside>
      <ConfirmActionDialog
        open={discardDraft}
        title={t("Discard local Canvas draft?")}
        description={t(
          "This replaces the unsynced local history with the server version. Export any changes you want to keep first."
        )}
        confirmLabel={t("Load server version")}
        pending={working}
        onOpenChange={setDiscardDraft}
        onConfirm={async () => {
          const client = session.current
          if (!client) return
          setBusy(true)
          try {
            const versions = await client.useServerVersion()
            setHistory(versions)
            setVersion(null)
            setTarget(null)
            setCompare(false)
            select(null)
            setProposal(null)
            setHighlight(false)
            typing.current = false
            refresh((n) => n + 1)
            setDiscardDraft(false)
          } catch {
            setStatus(
              t("Could not load the server version. Your draft was kept.")
            )
            setDiscardDraft(false)
          } finally {
            setBusy(false)
          }
        }}
      />
    </>
  )
}
