"use client"

import { ArrowUp, Sparkles, X } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { useTranslations } from "./locale-provider"

/** The field floating over a canvas that asks JustAI to change what is selected. */
export function CanvasRevisionBar({
  label,
  busy,
  submit,
  close,
  children,
}: {
  /** Names the selected element; selected text speaks for itself. */
  label?: string
  busy: boolean
  submit: (instruction: string) => void
  close: () => void
  children?: ReactNode
}) {
  const { t } = useTranslations()
  const [instruction, setInstruction] = useState("")
  return (
    <form
      data-slot="canvas-revision-bar"
      className="absolute inset-x-4 bottom-4 z-20 mx-auto flex max-w-xl animate-in items-center gap-1 rounded-2xl bg-popover p-1.5 text-popover-foreground shadow-[0_10px_30px_-12px_rgb(0_0_0/0.3)] ring-1 ring-foreground/[0.06] duration-200 fade-in slide-in-from-bottom-2 focus-within:ring-ring/60 motion-reduce:animate-none dark:ring-foreground/10"
      onSubmit={(e) => {
        e.preventDefault()
        if (!busy && instruction.trim()) submit(instruction.trim())
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || busy) return
        e.stopPropagation()
        close()
      }}
    >
      {children}
      {label ? (
        <Badge variant="info" className="ml-1 max-w-36 shrink-0" title={label}>
          <span className="truncate">{label}</span>
        </Badge>
      ) : (
        <Sparkles className="mx-1 size-4 shrink-0 text-primary" />
      )}
      <input
        aria-label={t("Revision instructions")}
        placeholder={t("How should JustAI revise this?")}
        value={instruction}
        disabled={busy}
        onChange={(e) => setInstruction(e.target.value)}
        className="h-8 min-w-0 flex-1 bg-transparent px-1.5 text-sm outline-none placeholder:text-muted-foreground"
      />
      <Button
        type="submit"
        size="icon-sm"
        loading={busy}
        disabled={!instruction.trim()}
        aria-label={t("Revise")}
      >
        <ArrowUp />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={busy}
        aria-label={t("Close")}
        onClick={close}
      >
        <X />
      </Button>
    </form>
  )
}
