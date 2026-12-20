"use client"

import { useRef, useState } from "react"
import { api } from "@/lib/api"
import { editCanvas, replaceSelection, type Version } from "@/lib/canvas"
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

export function ChatCanvas({
  storageKey,
  original,
  endpointId,
  close,
}: {
  storageKey: string
  original: string
  endpointId: string
  close: () => void
}) {
  const { t } = useTranslations()
  const [history, setHistory] = useState(() =>
    loadHistory(storageKey, original)
  )
  const text = history.at(-1)!.text
  const typing = useRef(false)
  const [preview, setPreview] = useState(false)
  const [version, setVersion] = useState<number | null>(null)
  const [range, setRange] = useState([0, 0])
  const [start, end] = range
  const selection = text.slice(start, end)
  const [instruction, setInstruction] = useState("")
  const [proposal, setProposal] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const [failed, setFailed] = useState(false)
  function change(next: string, manual = false) {
    const updated = editCanvas(history, next, manual && typing.current)
    setHistory(updated)
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated))
      setFailed(false)
    } catch {
      setFailed(true)
    }
    typing.current = manual
    setRange([0, 0])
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
  return (
    <aside
      aria-label="Canvas"
      className="absolute inset-0 z-30 flex min-h-0 flex-col gap-3 overflow-auto bg-card p-4 text-sm shadow-lg lg:relative lg:w-1/2"
    >
      <header className="flex flex-wrap items-center gap-1">
        <strong className="mr-auto">Canvas</strong>
        <Button size="sm" variant="ghost" onClick={download}>
          {t("Export Markdown")}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy || !text.trim() || version !== null || reviewing}
          onClick={save}
        >
          {t("Save to Knowledge")}
        </Button>
        <Button size="sm" variant="ghost" onClick={close}>
          {t("Close")}
        </Button>
      </header>
      {failed && (
        <p role="alert" className="text-destructive">
          {t("Browser storage unavailable. Export to keep changes.")}
        </p>
      )}
      {status && <p role="status">{status}</p>}
      {reviewing ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="overflow-auto break-words whitespace-pre-wrap">
            <h3>{t("Original selection")}</h3>
            <del className="block bg-destructive/10 p-3">{selection}</del>
            <h3 className="mt-4">{t("Suggested revision")}</h3>
            <ins className="block bg-primary/10 p-3">{proposal}</ins>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => {
                change(replaceSelection(text, start, end, proposal))
                setInstruction("")
              }}
            >
              {t("Accept")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setProposal(null)}
            >
              {t("Reject")}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t("Version history")}
              className="max-w-full rounded-md bg-muted p-2"
              disabled={busy}
              value={version ?? ""}
              onChange={(event) =>
                setVersion(
                  event.target.value === "" ? null : Number(event.target.value)
                )
              }
            >
              <option value="">{t("Current version")}</option>
              {history
                .slice(0, -1)
                .map((v, i) => (
                  <option key={i} value={i}>
                    #{i + 1} · {new Date(v.time).toLocaleString()}
                  </option>
                ))
                .reverse()}
            </select>
            {version !== null ? (
              <Button size="sm" onClick={() => change(history[version].text)}>
                {t("Restore")}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => setPreview(!preview)}
              >
                {preview ? t("Edit") : t("Preview")}
              </Button>
            )}
          </div>
          {preview || version !== null ? (
            <div className="min-h-40 flex-1 overflow-auto">
              <StaticAssistantMarkdown
                content={version === null ? text : history[version].text}
              />
            </div>
          ) : (
            <>
              <Textarea
                aria-label="Markdown"
                className="[field-sizing:fixed] min-h-40 flex-1 font-mono"
                value={text}
                readOnly={busy}
                onChange={(e) => change(e.target.value, true)}
                onBlur={() => {
                  typing.current = false
                }}
                onSelect={(e) => {
                  if (!busy)
                    setRange([
                      e.currentTarget.selectionStart,
                      e.currentTarget.selectionEnd,
                    ])
                }}
              />
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!busy && selection.trim() && instruction.trim())
                    void revise()
                }}
              >
                <Input
                  aria-label={t("Revision instructions")}
                  placeholder={
                    selection.trim()
                      ? t("How should JustAI revise this?")
                      : t("Select a passage to revise")
                  }
                  value={instruction}
                  disabled={busy}
                  onChange={(e) => setInstruction(e.target.value)}
                />
                <Button
                  size="sm"
                  type="submit"
                  disabled={busy || !selection.trim() || !instruction.trim()}
                >
                  {t("Revise")}
                </Button>
              </form>
            </>
          )}
        </>
      )}
    </aside>
  )
}
