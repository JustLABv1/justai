"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useAui } from "@assistant-ui/react"
import {
  ChevronLeft,
  ChevronRight,
  CodeXml,
  Columns2,
  Download,
  FileArchive,
  Maximize,
  Monitor,
  MousePointer2,
  Smartphone,
  Tablet,
} from "lucide-react"
import {
  canvasFiles,
  designDocument,
  designFile,
  slidePages,
  type Artifact,
} from "@/lib/design-artifact"
import { downloadFile, exportProject, fileName } from "@/lib/design-export"
import { useTranslations } from "./locale-provider"
import { CanvasRevisionBar } from "./canvas-revision-bar"
import { Tabs } from "@/components/panelui/tabs"
import { Toolbar } from "@/components/panelui/toolbar"
import { Workbench } from "@/components/panelui/workbench"
import {
  MermaidPreview,
  StaticAssistantMarkdown,
} from "./assistant-ui/markdown-text"

let bundle: Promise<string> | undefined
function runtime() {
  return (bundle ??= fetch("/design-runtime.js")
    .then(async (r) => {
      if (!r.ok || !r.headers.get("content-type")?.includes("javascript"))
        throw Error("Design runtime unavailable")
      return r.text()
    })
    .catch((error) => {
      bundle = undefined
      throw error
    }))
}

/** The sheet a design, a diagram or code lies on, on the workbench's stage. */
const sheet =
  "size-full overflow-hidden rounded-xl bg-background shadow-[0_24px_60px_-24px_rgb(0_0_0/0.45)] ring-1 ring-foreground/10"
/** 32px controls, as in every other JustAI toolbar. */
const compactBar = "[--toolbar-icon:1rem] [--toolbar-item:2rem]"
const toggled = "aria-pressed:bg-primary/10 aria-pressed:text-primary"

type Picked = { label: string; selector: string }
export function DesignFrame({
  file,
  inspect,
  pick,
  width,
}: {
  file: Artifact
  inspect: boolean
  pick: (item: Picked) => void
  width: number
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [script, setScript] = useState("")
  const [error, setError] = useState("")
  const [available, setAvailable] = useState(0)
  const { t } = useTranslations()
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    void runtime()
      .then(setScript)
      .catch((err) => setError(String(err)))
    const observer = new ResizeObserver(([entry]) =>
      setAvailable(entry.contentRect.width)
    )
    observer.observe(host.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const receive = (e: MessageEvent) => {
      if (
        !inspect ||
        !frame.current ||
        e.source !== frame.current.contentWindow ||
        e.data?.type !== "canvas-selection"
      )
        return
      const { label, selector } = e.data
      if (typeof label === "string" && typeof selector === "string")
        pick({ label: label.slice(0, 100), selector: selector.slice(0, 360) })
    }
    window.addEventListener("message", receive)
    return () => window.removeEventListener("message", receive)
  }, [inspect, pick])
  const send = () =>
    frame.current?.contentWindow?.postMessage(
      { type: "inspect", enabled: inspect },
      "*"
    )
  useEffect(() => {
    frame.current?.contentWindow?.postMessage(
      { type: "inspect", enabled: inspect },
      "*"
    )
  }, [inspect])
  const doc = useMemo(
    () => (script ? designDocument(script, file.code) : ""),
    [script, file.code]
  )
  const scale = width && available ? Math.min(1, available / width) : 1
  return (
    <div ref={host} className="relative min-h-0 w-full min-w-0 flex-1">
      {error ? (
        <p role="alert" className="p-4">
          {error}
        </p>
      ) : doc ? (
        <iframe
          // Chromium can leave a scaled frame blank when its srcdoc is replaced.
          key={file.code}
          title={file.name}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          ref={frame}
          onLoad={send}
          srcDoc={doc}
          className="absolute left-1/2 origin-top-left bg-white shadow-[0_24px_60px_-24px_rgb(0_0_0/0.45)] ring-1 ring-foreground/10"
          style={{
            width: width || "100%",
            height: 100 / scale + "%",
            borderRadius: 12 / scale,
            transform: `scale(${scale}) translateX(-50%)`,
          }}
        />
      ) : (
        <p className="p-4">{t("Loading…")}</p>
      )}
    </div>
  )
}

/** One slide, laid out at its own size and scaled to fill its positioned
 * parent, so it reads the same in a preview, a panel and on the full screen. */
export function SlidePage({ content = "" }: { content?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setScale(entry.contentRect.width / 960)
    )
    observer.observe(host.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={host} className="absolute inset-0">
      <div
        className="absolute top-0 left-0 flex h-[540px] w-[960px] origin-top-left [scrollbar-width:thin] overflow-auto px-16 py-12"
        style={{ transform: `scale(${scale})` }}
      >
        <StaticAssistantMarkdown
          className="m-auto w-full text-xl leading-relaxed [&_h1]:mt-0 [&_h1]:text-5xl [&_h1]:leading-tight [&_h2]:mt-0 [&_h2]:text-4xl [&_h3]:text-2xl"
          content={content}
        />
      </div>
    </div>
  )
}

function Slides({
  code,
  live,
  index,
  setIndex,
}: {
  code: string
  /** Being written: stay on the slide in progress. */
  live: boolean
  index: number
  setIndex: (index: number) => void
}) {
  const slides = slidePages(code)
  const last = Math.max(0, slides.length - 1)
  const i = live ? last : Math.min(index, last)
  const { t } = useTranslations()
  return (
    <>
      <Workbench.Artboard>
        <SlidePage content={slides[i]} />
      </Workbench.Artboard>
      <Toolbar
        aria-label={t("Slides")}
        tooltipSide="top"
        className={compactBar + " absolute! bottom-4"}
      >
        <Toolbar.Button
          label={t("Previous")}
          disabled={live || !i}
          onClick={() => setIndex(i - 1)}
        >
          <ChevronLeft />
        </Toolbar.Button>
        <span className="px-1 text-sm text-muted-foreground tabular-nums">
          {i + 1} / {last + 1}
        </span>
        <Toolbar.Button
          label={t("Next")}
          disabled={live || i >= last}
          onClick={() => setIndex(i + 1)}
        >
          <ChevronRight />
        </Toolbar.Button>
      </Toolbar>
    </>
  )
}

/** Names the variants in the canvas header, where a title would stand. */
export function VariantTabs({
  files,
  value,
  onChange,
}: {
  files: Artifact[]
  value: number
  onChange: (index: number) => void
}) {
  const { t } = useTranslations()
  const list = useRef<HTMLDivElement>(null)
  const active = Math.min(value, files.length - 1)
  // JustAI also changes the tab, which may lie outside a narrow row.
  useEffect(() => {
    list.current
      ?.querySelectorAll('[role="tab"]')
      [active]?.scrollIntoView({ block: "nearest", inline: "center" })
  }, [active])
  return (
    <Tabs
      ref={list}
      value={active}
      onValueChange={(next) => onChange(next as number)}
      className="mr-auto min-w-0"
    >
      <Tabs.List aria-label={t("Variants")}>
        {files.map((file, i) => (
          <Tabs.Trigger key={i} value={i} title={file.name}>
            <span className="max-w-31 truncate @3xl:max-w-64">{file.name}</span>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </Tabs>
  )
}

export function DesignCanvas({
  text,
  write,
  busy = false,
  live = false,
  variant = 0,
  onVariant,
  startSlide = 0,
}: {
  text: string
  write?: (next: string) => void
  busy?: boolean
  live?: boolean
  variant?: number
  onVariant?: (index: number) => void
  startSlide?: number
}) {
  const files = canvasFiles(text, live)
  // Dashboards and pages are designed for a desktop; the frame scales to fit.
  const [width, setWidth] = useState(1280)
  const [source, setSource] = useState(false)
  const [compare, setCompare] = useState(false)
  const [inspect, setInspect] = useState(false)
  const [picked, pick] = useState<Picked | null>(null)
  const [error, setError] = useState("")
  const [slide, setSlide] = useState(startSlide)
  const [shown, setShown] = useState(variant)
  // A selection belongs to the variant it was made in.
  if (shown !== variant) {
    setShown(variant)
    setCompare(false)
    setInspect(false)
    pick(null)
  }
  const liveCode = useRef<HTMLTextAreaElement>(null)
  // Follow the code while it is being written.
  useEffect(() => {
    if (live && liveCode.current)
      liveCode.current.scrollTop = liveCode.current.scrollHeight
  }, [live, text])
  const aui = useAui()
  const { t } = useTranslations()
  const index = live
    ? Math.max(
        0,
        files.findLastIndex((f) => f.complete)
      )
    : Math.min(variant, files.length - 1)
  const file = files[index]
  if (!file)
    return (
      <pre className="flex-1 overflow-auto p-5 whitespace-pre-wrap">{text}</pre>
    )
  const design = designFile(file)
  const codeOnly = !design && !["mermaid", "slides"].includes(file.language)
  // Slides are readable while they are written; a design or diagram is not.
  const slides = file.language === "slides"
  const code = source || codeOnly || (!file.complete && !slides)
  const devices = [
    [0, Maximize, t("Fit to panel")],
    [1280, Monitor, t("Desktop")],
    [768, Tablet, t("Tablet")],
    [390, Smartphone, t("Mobile")],
  ] as const
  return (
    <Workbench
      focusShortcut={false}
      className="min-h-0 flex-1 rounded-none bg-transparent p-2 pt-0 ring-0 dark:bg-transparent"
    >
      {!live && (
        <Workbench.Bar className="z-20">
          <Toolbar aria-label={t("Canvas tools")} className={compactBar}>
            {/* Tools that do not apply are disabled, not removed, so none moves. */}
            {design && (
              <>
                <Toolbar.Group
                  aria-label={t("Preview size")}
                  value={code ? "" : String(width)}
                  disabled={code}
                  onValueChange={(size) => setWidth(Number(size))}
                >
                  {devices.map(([size, Icon, label]) => (
                    <Toolbar.Tool key={size} value={String(size)} label={label}>
                      <Icon />
                    </Toolbar.Tool>
                  ))}
                </Toolbar.Group>
                <Toolbar.Separator />
              </>
            )}
            {design && files.length > 1 && (
              <Toolbar.Button
                disabled={code}
                label={t("Compare")}
                aria-pressed={compare}
                className={toggled}
                onClick={() => {
                  setCompare(!compare)
                  setInspect(false)
                  pick(null)
                }}
              >
                <Columns2 />
              </Toolbar.Button>
            )}
            {design && write && (
              <Toolbar.Button
                disabled={busy || code || compare}
                label={t("Select element")}
                aria-pressed={inspect}
                className={toggled}
                onClick={() => {
                  setInspect(!inspect)
                  pick(null)
                }}
              >
                <MousePointer2 />
              </Toolbar.Button>
            )}
            {!codeOnly && (
              <Toolbar.Button
                label={t("Code")}
                aria-pressed={source}
                className={toggled}
                onClick={() => {
                  setSource(!source)
                  setInspect(false)
                  pick(null)
                }}
              >
                <CodeXml />
              </Toolbar.Button>
            )}
            {!codeOnly && <Toolbar.Separator />}
            <Toolbar.Button
              label={t("Download file")}
              onClick={() =>
                downloadFile(
                  fileName(file, index),
                  new Blob([file.code], { type: "text/plain" })
                )
              }
            >
              <Download />
            </Toolbar.Button>
            {design && (
              <Toolbar.Button
                label={t("Export project")}
                onClick={() =>
                  void exportProject(files, index).catch((err) =>
                    setError(String(err))
                  )
                }
              >
                <FileArchive />
              </Toolbar.Button>
            )}
          </Toolbar>
        </Workbench.Bar>
      )}
      <Workbench.Canvas
        className={
          live && !slides
            ? "flex-col gap-3 p-3"
            : "flex-col gap-3 px-3 pt-[4.25rem] pb-3" +
              (slides && !code ? " pb-20" : "")
        }
      >
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {code ? (
          <textarea
            key={index}
            ref={liveCode}
            aria-label={t("Code")}
            spellCheck={false}
            readOnly={busy || !write || live}
            className={
              sheet +
              " min-h-0 flex-1 resize-none [scrollbar-width:thin] overflow-auto! p-4 font-mono text-xs/5 outline-none focus-visible:ring-ring/60"
            }
            value={file.code}
            onChange={(e) =>
              write?.(
                text.slice(0, file.start) +
                  e.target.value +
                  text.slice(file.end)
              )
            }
          />
        ) : file.language === "mermaid" ? (
          <div
            className={
              sheet +
              " min-h-0 flex-1 overflow-auto! p-4 [&_img]:bg-transparent"
            }
          >
            <MermaidPreview code={file.code} />
          </div>
        ) : slides ? (
          <Slides
            code={file.code}
            live={live}
            index={slide}
            setIndex={setSlide}
          />
        ) : compare ? (
          <div className="grid min-h-0 w-full flex-1 [scrollbar-width:thin] auto-rows-[minmax(18rem,1fr)] grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))] gap-4 overflow-auto p-px">
            {files.map(
              (f, i) =>
                designFile(f) &&
                f.complete && (
                  <div key={i} className="flex min-w-0 flex-col gap-2">
                    <button
                      type="button"
                      className="w-fit max-w-full cursor-pointer truncate rounded-md px-1 text-sm font-medium outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => {
                        setCompare(false)
                        onVariant?.(i)
                      }}
                    >
                      {f.name}
                    </button>
                    <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl">
                      <DesignFrame
                        file={f}
                        width={width || 1280}
                        inspect={false}
                        pick={pick}
                      />
                    </div>
                  </div>
                )
            )}
          </div>
        ) : (
          <DesignFrame
            file={file}
            width={width}
            inspect={inspect}
            pick={(item) => {
              pick(item)
              setInspect(false)
            }}
          />
        )}
        {picked && (
          <CanvasRevisionBar
            key={picked.selector}
            label={picked.label}
            busy={busy}
            close={() => pick(null)}
            submit={(instruction) => {
              aui.thread().append(
                t("{instruction} (element “{label}” in “{name}”)", {
                  instruction,
                  label: picked.label.replace(/\s+/g, " ").trim().slice(0, 60),
                  name: file.name,
                })
              )
              pick(null)
            }}
          />
        )}
      </Workbench.Canvas>
    </Workbench>
  )
}
