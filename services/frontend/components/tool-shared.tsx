"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { LoaderCircle, Upload } from "lucide-react"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "@/components/ui/toast"
import type { Endpoint } from "@/lib/types"
import { cn } from "@/lib/utils"

export const maxToolFile = 10 * 1024 * 1024
/** Scanned pages are recognized while the upload waits. */
export const toolUploadTimeout = 240_000
export const documentAccept =
  ".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,.docx,.txt,.md,.csv"

export function chatModels(endpoints: Endpoint[]) {
  return endpoints.filter(
    (endpoint) =>
      endpoint.enabled &&
      endpoint.capabilities.chat &&
      endpoint.providerType !== "mock"
  )
}

export function pickModel(models: Endpoint[], id: string) {
  return (
    models.find((model) => model.id === id) ??
    models.find((model) => model.isDefault) ??
    models[0]
  )
}

export function ModelSelect({
  models,
  value,
  onChange,
}: {
  models: Endpoint[]
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslations()
  return (
    <Select
      items={models.map((model) => ({ value: model.id, label: model.name }))}
      value={value}
      onValueChange={(next) => onChange(next ?? "")}
    >
      <SelectTrigger className="w-full" aria-label={t("AI model")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {models.map((model) => (
          <SelectItem key={model.id} value={model.id}>
            {model.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function useCopy() {
  const { t } = useTranslations()
  return async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.add({ title: t("Copied to the clipboard."), type: "success" })
    } catch {
      toast.add({ title: t("The text could not be copied."), type: "error" })
    }
  }
}

/**
 * True a few seconds into a request, when it is likely that scanned pages are
 * being recognized.
 */
export function useSlowHint(active: boolean, delay = 4000) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!active) return
    const timer = window.setTimeout(() => setSlow(true), delay)
    return () => {
      window.clearTimeout(timer)
      setSlow(false)
    }
  }, [active, delay])
  return active && slow
}

/** A card to drop a document on or pick one with a button. */
export function DocumentDropZone({
  title,
  hint,
  limits,
  loading,
  onFile,
  className,
  children,
}: {
  title: string
  hint: string
  limits?: string
  loading: boolean
  onFile: (file: File) => void
  className?: string
  children?: ReactNode
}) {
  const { t } = useTranslations()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const slow = useSlowHint(loading)
  return (
    <Card
      className={cn("border-dashed", dragging && "border-primary", className)}
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDragging(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        const file = event.dataTransfer.files[0]
        if (file && !loading) onFile(file)
      }}
    >
      <CardContent className="flex min-h-44 flex-col items-center justify-center gap-3 text-center">
        <input
          ref={inputRef}
          type="file"
          accept={documentAccept}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onFile(file)
            event.target.value = ""
          }}
        />
        {loading ? (
          <LoaderCircle className="size-6 text-muted-foreground motion-safe:animate-spin" />
        ) : (
          <Upload className="size-6 text-muted-foreground" />
        )}
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-medium">
            {loading ? t("Reading document…") : title}
          </h2>
          <p className="text-sm text-muted-foreground" role="status">
            {slow
              ? t("Recognizing scanned pages. This can take a minute.")
              : hint}
          </p>
          {limits && <p className="text-xs text-muted-foreground">{limits}</p>}
        </div>
        {children}
        <Button disabled={loading} onClick={() => inputRef.current?.click()}>
          {t("Choose file")}
        </Button>
      </CardContent>
    </Card>
  )
}
