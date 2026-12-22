"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  AppWindow,
  CodeXml,
  FileText,
  LoaderCircle,
  PanelRightOpen,
  Presentation,
  Unlink,
  Workflow,
} from "lucide-react"
import { Button } from "@/components/panelui/button"
import { api } from "@/lib/api"
import type { Version } from "@/lib/canvas"
import {
  canvasPreview,
  publishCanvas,
  useCanvasPreview,
} from "@/lib/canvas-previews"
import {
  canvasFiles,
  designFile,
  revisedFiles,
  slidePages,
  type Artifact,
} from "@/lib/design-artifact"
import { cn } from "@/lib/utils"
import {
  MermaidPreview,
  StaticAssistantMarkdown,
} from "./assistant-ui/markdown-text"
import { DesignFrame, SlidePage } from "./design-canvas"
import { useTranslations } from "./locale-provider"

type Translate = ReturnType<typeof useTranslations>["t"]

export function canvasTitle(text: string, files: Artifact[], t: Translate) {
  return (
    (files.length > 1 && t("{count} variants", { count: files.length })) ||
    (files[0]?.name === "Design 1" && "Design") ||
    (files[0]?.name === "MERMAID 1" && t("Diagram")) ||
    (files[0]?.name === "SLIDES 1" && t("Presentation")) ||
    files[0]?.name ||
    text.match(/^#{1,3} +(.+)$/m)?.[1].replace(/\*\*|__|`/g, "") ||
    text.trim().split("\n")[0]?.slice(0, 90) ||
    "Canvas"
  )
}

const ignore = () => {}

function FilePreview({ file }: { file: Artifact }) {
  if (file.language === "slides") {
    const pages = slidePages(file.code)
    return <SlidePage content={pages[file.complete ? 0 : pages.length - 1]} />
  }
  // Unfinished code cannot run yet, so its newest lines are shown instead.
  if (!file.complete || (!designFile(file) && file.language !== "mermaid"))
    return (
      <pre
        className={cn(
          "absolute inset-x-0 p-3 text-left font-mono text-[10px]/4 whitespace-pre-wrap text-muted-foreground",
          file.complete ? "top-0" : "bottom-0"
        )}
      >
        {file.complete ? file.code.slice(0, 2000) : file.code.slice(-2000)}
      </pre>
    )
  if (file.language === "mermaid")
    return (
      <div className="flex size-full items-center justify-center p-3 [&_img]:max-h-full [&_img]:bg-transparent [&_img]:object-contain">
        <MermaidPreview code={file.code} />
      </div>
    )
  return (
    <div className="flex size-full">
      <DesignFrame file={file} width={1280} inspect={false} pick={ignore} />
    </div>
  )
}

function Tile({
  label,
  caption,
  className,
  disabled,
  open,
  children,
}: {
  label: string
  caption?: string
  className: string
  disabled: boolean
  open: () => void
  children: ReactNode
}) {
  const host = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  // Designs run in their own frame; start one only when it is about to show.
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setNear(true)
        observer.disconnect()
      },
      { rootMargin: "400px" }
    )
    observer.observe(host.current!)
    return () => observer.disconnect()
  }, [])
  // The button lies over the preview instead of around it: a document can
  // hold buttons of its own, such as those of a code block.
  return (
    <div
      ref={host}
      className="group/tile relative flex min-w-0 flex-col gap-1.5"
    >
      <div
        inert
        className={cn(
          "relative w-full overflow-hidden rounded-lg bg-background ring-1 ring-foreground/10 transition-shadow group-has-[>button:enabled:hover]/tile:ring-primary/60",
          className
        )}
      >
        {near && children}
      </div>
      {caption && (
        <span
          aria-hidden
          className="w-full truncate px-0.5 text-xs text-muted-foreground group-has-[>button:enabled:hover]/tile:text-foreground"
        >
          {caption}
        </span>
      )}
      <button
        type="button"
        disabled={disabled}
        aria-label={label}
        onClick={open}
        className="absolute inset-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring enabled:cursor-pointer"
      />
    </div>
  )
}

/** A canvas document inside the answer that made or revised it. */
export function CanvasPreview({
  id,
  conversationId,
  compact,
  running,
  open,
  detach,
}: {
  id: string
  conversationId: string | null
  /** One line only: a later answer shows the document. */
  compact: boolean
  running: boolean
  open: (id: string, text: string, variant?: number) => void
  /** Set while follow-up messages refer to this document. */
  detach?: () => void
}) {
  const { t } = useTranslations()
  const preview = useCanvasPreview(id)
  const known = !!preview
  useEffect(() => {
    if (known || !conversationId) return
    void api
      .get<{ history: Version[] | null }>(
        `/api/v1/conversations/${conversationId}/canvas/${encodeURIComponent(id)}`
      )
      .then(({ history }) => {
        if (!canvasPreview(id))
          publishCanvas(id, { text: history?.at(-1)?.text ?? "" })
      })
      .catch(ignore)
  }, [known, conversationId, id])

  const text = preview?.text ?? ""
  const stream = compact ? null : (preview?.stream ?? null)
  const writing = stream !== null
  if (!text && !stream && !running) return null
  const saved = canvasFiles(text)
  const files = writing ? revisedFiles(saved, canvasFiles(stream, true)) : saved
  const file = files[0]
  const slides = file?.language === "slides" ? slidePages(file.code).length : 0
  const Icon = !file
    ? FileText
    : slides
      ? Presentation
      : file.language === "mermaid"
        ? Workflow
        : designFile(file)
          ? AppWindow
          : CodeXml
  const title = canvasTitle(text || (stream ?? ""), files, t)
  const show = (variant?: number) => open(id, text, variant)
  const label = t("Open in Canvas") + ": "
  return (
    <section
      aria-label={title}
      className={cn(
        "my-2 w-full overflow-hidden rounded-xl border bg-muted/30 text-sm leading-normal",
        compact ? "max-w-md" : files.length < 2 && "max-w-xl"
      )}
    >
      <div className="flex items-center gap-1 p-1">
        <button
          type="button"
          disabled={!text}
          title={t("Open in Canvas")}
          onClick={() => show()}
          className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring enabled:cursor-pointer enabled:hover:bg-muted"
        >
          {writing || (running && !text) ? (
            <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" />
          ) : (
            <Icon className="size-4 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate font-medium">
            {text || file ? title : t("Creating preview…")}
          </span>
          <span
            role="status"
            className={cn(
              "shrink-0 text-xs text-muted-foreground",
              preview?.failed && "text-destructive"
            )}
          >
            {preview?.failed
              ? t("Canvas sync failed")
              : writing && text
                ? t("Revising document…")
                : slides > 1
                  ? t("{count} slides", { count: slides })
                  : ""}
          </span>
          <PanelRightOpen className="ml-auto size-4 shrink-0 text-muted-foreground" />
        </button>
        {detach && (
          <Button
            disabled={running}
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            title={t("Detach Canvas from chat")}
            aria-label={t("Detach Canvas from chat")}
            onClick={detach}
          >
            <Unlink />
          </Button>
        )}
      </div>
      {!compact && (text || stream) && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3 px-3 pt-1 pb-3">
          {files.length ? (
            files.map((item, i) => (
              <Tile
                key={i}
                label={label + (files.length > 1 ? item.name : title)}
                caption={files.length > 1 ? item.name : undefined}
                className={
                  item.language === "slides" ? "aspect-video" : "aspect-[16/10]"
                }
                disabled={!text}
                open={() => show(i)}
              >
                <FilePreview file={item} />
              </Tile>
            ))
          ) : (
            <Tile
              label={label + title}
              className="h-56"
              disabled={!text}
              open={() => show()}
            >
              <div
                className={cn(
                  "absolute inset-x-0 px-6 py-4",
                  writing
                    ? "bottom-0"
                    : "top-0 h-full mask-b-from-60% mask-b-to-100%"
                )}
              >
                <StaticAssistantMarkdown content={stream ?? text} />
              </div>
            </Tile>
          )}
        </div>
      )}
    </section>
  )
}
