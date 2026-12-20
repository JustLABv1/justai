"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useAui } from "@assistant-ui/react"
import {
  ArrowUp,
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
  X,
} from "lucide-react"
import {
  canvasFiles,
  designDocument,
  designFile,
  type Artifact,
} from "@/lib/design-artifact"
import { downloadFile, exportProject } from "@/lib/design-export"
import { useTranslations } from "./locale-provider"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
import { Textarea } from "./ui/textarea"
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
type Picked = { label: string; selector: string }
function DesignFrame({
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
    <div
      ref={host}
      className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-muted"
    >
      {error ? (
        <p role="alert" className="p-4">
          {error}
        </p>
      ) : doc ? (
        <iframe
          title={file.name}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          ref={frame}
          onLoad={send}
          srcDoc={doc}
          className="absolute left-1/2 origin-top-left bg-white"
          style={{
            width: width || "100%",
            height: 100 / scale + "%",
            transform: `scale(${scale}) translateX(-50%)`,
          }}
        />
      ) : (
        <p className="p-4">{t("Loading…")}</p>
      )}
    </div>
  )
}

function Slides({ code }: { code: string }) {
  const slides = code.split(/^---\s*$/m).filter((s) => s.trim())
  const [index, setIndex] = useState(0)
  const i = Math.min(index, Math.max(0, slides.length - 1))
  const { t } = useTranslations()
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-auto bg-muted p-5">
      <div className="flex aspect-video w-full flex-col justify-center overflow-auto rounded-xl border bg-background p-[7%] shadow-sm">
        <StaticAssistantMarkdown
          className="[&_h1]:text-3xl [&_li]:text-base"
          content={slides[i] ?? ""}
        />
      </div>
      <div className="flex items-center gap-3">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={t("Previous")}
          disabled={!i}
          onClick={() => setIndex(i - 1)}
        >
          <ChevronLeft />
        </Button>
        {i + 1} / {slides.length}
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={t("Next")}
          disabled={i >= slides.length - 1}
          onClick={() => setIndex(i + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  )
}

export function DesignCanvas({
  text,
  write,
  busy = false,
  live = false,
  initialVariant = 0,
  onVariant,
}: {
  text: string
  write?: (next: string) => void
  busy?: boolean
  live?: boolean
  initialVariant?: number
  onVariant?: (index: number) => void
}) {
  const files = canvasFiles(text, live)
  const [selected, setSelected] = useState(initialVariant)
  const [width, setWidth] = useState(0)
  const [source, setSource] = useState(false)
  const [compare, setCompare] = useState(false)
  const [inspect, setInspect] = useState(false)
  const [picked, pick] = useState<Picked | null>(null)
  const [instruction, setInstruction] = useState("")
  const [error, setError] = useState("")
  const aui = useAui()
  const { t } = useTranslations()
  const index = live
    ? Math.max(
        0,
        files.findLastIndex((f) => f.complete)
      )
    : Math.min(selected, files.length - 1)
  const file = files[index]
  if (!file)
    return (
      <pre className="flex-1 overflow-auto p-5 whitespace-pre-wrap">{text}</pre>
    )
  const design = designFile(file)
  const codeOnly = !design && !["mermaid", "slides"].includes(file.language)
  const code = source || codeOnly || !file.complete
  const choose = (n: number) => {
    setSelected(n)
    onVariant?.(n)
    pick(null)
    setInspect(false)
    setCompare(false)
    setSource(false)
  }
  const devices = [
    [0, Maximize, t("Fit to panel")],
    [1280, Monitor, t("Desktop")],
    [768, Tablet, t("Tablet")],
    [390, Smartphone, t("Mobile")],
  ] as const
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-1 border-b px-3 py-2 text-muted-foreground">
        <div className="mr-auto flex max-w-full items-center gap-1 overflow-x-auto">
          {files.map((f, i) => (
            <Button
              key={i}
              size="sm"
              title={f.name}
              variant={index === i ? "secondary" : "ghost"}
              aria-pressed={i === index}
              disabled={live}
              onClick={() => choose(i)}
            >
              <span className="max-w-36 truncate">{f.name}</span>
            </Button>
          ))}
        </div>
        {design && !code && (
          <>
            {devices.map(([size, Icon, label]) => (
              <Button
                key={size}
                size="icon-sm"
                title={label}
                aria-label={label}
                variant={width === size ? "secondary" : "ghost"}
                onClick={() => setWidth(size)}
              >
                <Icon />
              </Button>
            ))}
            {files.length > 1 && (
              <Button
                size="icon-sm"
                title={t("Compare")}
                aria-label={t("Compare")}
                variant={compare ? "secondary" : "ghost"}
                onClick={() => {
                  setCompare(!compare)
                  setInspect(false)
                  pick(null)
                }}
              >
                <Columns2 />
              </Button>
            )}
            {write && !compare && (
              <Button
                disabled={busy}
                size="icon-sm"
                title={t("Select element")}
                aria-label={t("Select element")}
                variant={inspect ? "secondary" : "ghost"}
                onClick={() => {
                  setInspect(!inspect)
                  pick(null)
                }}
              >
                <MousePointer2 />
              </Button>
            )}
          </>
        )}
        {!codeOnly && !live && (
          <Button
            size="icon-sm"
            variant={source ? "secondary" : "ghost"}
            title={source ? t("Preview") : t("Code")}
            aria-label={source ? t("Preview") : t("Code")}
            onClick={() => {
              setSource(!source)
              setInspect(false)
              pick(null)
            }}
          >
            <CodeXml />
          </Button>
        )}
        {!live && (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("Download")}
            title={t("Download")}
            onClick={() =>
              downloadFile(
                "Variant" +
                  (index + 1) +
                  "." +
                  (design
                    ? "tsx"
                    : file.language === "slides"
                      ? "md"
                      : file.language === "mermaid"
                        ? "mmd"
                        : file.language),
                new Blob([file.code], { type: "text/plain" })
              )
            }
          >
            <Download />
          </Button>
        )}
        {design && !live && (
          <Button
            size="icon-sm"
            variant="ghost"
            title={t("Export project")}
            aria-label={t("Export project")}
            onClick={() =>
              void exportProject(files, index).catch((err) =>
                setError(String(err))
              )
            }
          >
            <FileArchive />
          </Button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {code ? (
        <Textarea
          key={index}
          aria-label={t("Code")}
          spellCheck={false}
          readOnly={busy || !write || live}
          className="[field-sizing:fixed] min-h-0 flex-1 resize-none rounded-none border-none p-5 font-mono text-sm"
          value={file.code}
          onChange={(e) =>
            write?.(
              text.slice(0, file.start) + e.target.value + text.slice(file.end)
            )
          }
        />
      ) : file.language === "mermaid" ? (
        <div className="overflow-auto p-6">
          <MermaidPreview code={file.code} />
        </div>
      ) : file.language === "slides" ? (
        <Slides code={file.code} />
      ) : compare ? (
        <div className="grid min-h-0 flex-1 auto-rows-[minmax(18rem,1fr)] grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))] gap-3 overflow-auto bg-muted p-3">
          {files.map(
            (f, i) =>
              designFile(f) &&
              f.complete && (
                <div
                  key={i}
                  className="flex flex-col overflow-hidden rounded-xl border bg-background"
                >
                  <Button variant="ghost" onClick={() => choose(i)}>
                    {f.name}
                  </Button>
                  <DesignFrame
                    file={f}
                    width={width || 1024}
                    inspect={false}
                    pick={pick}
                  />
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
        <form
          className="flex items-center gap-2 border-t p-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!instruction.trim() || busy) return
            aui
              .thread()
              .append(
                `[Canvas · ${index + 1} · ${file.name} · ${picked.selector} · ${JSON.stringify(picked.label)}] ${instruction}`
              )
            pick(null)
            setInstruction("")
          }}
        >
          <span className="max-w-28 truncate text-xs">{picked.label}</span>
          <Input
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            aria-label={t("Revision instructions")}
            placeholder={t("How should JustAI revise this?")}
          />
          <Button
            type="submit"
            size="icon-sm"
            disabled={busy || !instruction.trim()}
            aria-label={t("Revise")}
          >
            <ArrowUp />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            type="button"
            aria-label={t("Close")}
            onClick={() => pick(null)}
          >
            <X />
          </Button>
        </form>
      )}
    </section>
  )
}
