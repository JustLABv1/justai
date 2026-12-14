"use client"

import { useRef, useState } from "react"
import { Copy, KeyRound } from "lucide-react"
import { useTranslations } from "@/components/locale-provider"
import { useCopy } from "@/components/tool-shared"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  parsePseudonymKey,
  restorePseudonyms,
  type Pseudonym,
} from "@/lib/pseudonymize"

/**
 * Turns placeholders in a text, such as a model's answer about the
 * pseudonymized document, back into the original wording. It runs in the
 * browser only; neither the key nor the text is sent anywhere.
 */
export function PseudonymRestore({ entries }: { entries?: Pseudonym[] }) {
  const { t } = useTranslations()
  const copy = useCopy()
  const keyInputRef = useRef<HTMLInputElement>(null)
  const [loaded, setLoaded] = useState<{ name: string; entries: Pseudonym[] }>()
  const [input, setInput] = useState("")
  const [error, setError] = useState("")
  const key = entries ?? loaded?.entries
  const restored = key && input ? restorePseudonyms(input, key) : null

  async function readKey(file?: File) {
    if (!file) return
    setError("")
    try {
      const parsed = parsePseudonymKey(await file.text())
      setLoaded({ name: parsed.document || file.name, entries: parsed.entries })
    } catch {
      setError(t("This is not a pseudonymization key."))
    }
  }

  return (
    <div className="space-y-3">
      {!entries && (
        <>
          <input
            ref={keyInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => {
              void readKey(event.target.files?.[0])
              event.target.value = ""
            }}
          />
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => keyInputRef.current?.click()}
            >
              <KeyRound data-icon="inline-start" />
              {loaded ? t("Load another key") : t("Load key file")}
            </Button>
            {loaded && (
              <span className="min-w-0 truncate text-sm text-muted-foreground">
                {t("{value0} · {value1} placeholders", {
                  value0: loaded.name,
                  value1: loaded.entries.length,
                })}
              </span>
            )}
          </div>
          {error && (
            <Alert variant="destructive">
              <AlertDescription role="alert">{error}</AlertDescription>
            </Alert>
          )}
        </>
      )}
      <Textarea
        value={input}
        onChange={(event) => setInput(event.target.value)}
        disabled={!key}
        aria-label={t("Text with placeholders")}
        placeholder={
          key
            ? t("Paste a text with placeholders, such as a model's answer.")
            : t("Load the key file first.")
        }
        className="max-h-60 min-h-24"
      />
      {restored && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <p className="text-xs text-muted-foreground" role="status">
              {restored.count === 1
                ? t("1 placeholder restored")
                : t("{value0} placeholders restored", {
                    value0: restored.count,
                  })}
            </p>
            <Button
              className="-mr-2.5 ml-auto"
              size="sm"
              variant="ghost"
              onClick={() => void copy(restored.text)}
            >
              <Copy data-icon="inline-start" />
              {t("Copy")}
            </Button>
          </div>
          <div className="max-h-72 overflow-y-auto rounded-md bg-muted/60 px-3 py-2 text-sm leading-6 break-words whitespace-pre-wrap">
            {restored.text}
          </div>
        </div>
      )}
    </div>
  )
}
