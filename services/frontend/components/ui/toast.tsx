"use client"

import { useSyncExternalStore } from "react"
import { Copy } from "lucide-react"

import { useTranslations } from "@/components/locale-provider"
import { Alert } from "@/components/panelui/alert"
import { Button } from "@/components/panelui/button"
import { Dialog } from "@/components/panelui/dialog"
import { Toast, createToaster } from "@/components/panelui/toast"
import {
  type ErrorDetails,
  errorReport,
  openErrorDetails,
  requestErrorFor,
  showErrorDetails,
  shortened,
  subscribeErrorDetails,
  TOAST_TEXT_LIMIT,
} from "@/lib/error-details"
import { resolveLocale } from "@/lib/i18n/locale"
import { translate } from "@/lib/i18n/translate"

const manager = createToaster()
type ToastOptions = Parameters<typeof manager.add>[0]
const recent: Array<{ text: string; at: number; id: string }> = []

/** Compatibility entry point: every existing notification uses PanelUI. */
export const toast = {
  ...manager,
  add(options: ToastOptions) {
    const locale = resolveLocale(
      typeof document === "undefined" ? null : document.documentElement.lang
    )
    const localize = (value: ToastOptions["title"]) =>
      typeof value === "string" ? translate(locale, value) : value
    const title = localize(options.title)
    const description = localize(options.description)
    const text =
      typeof description === "string" && description
        ? description
        : typeof title === "string"
          ? title
          : ""
    const now = Date.now()
    // Some legacy actions report the same error via both feedback and page state.
    const duplicate =
      text &&
      recent.find((entry) => entry.text === text && now - entry.at < 1000)
    if (duplicate) return duplicate.id
    const type = options.type === "error" ? "destructive" : options.type
    const problem = type === "destructive" || type === "warning"
    const fullTitle = typeof title === "string" ? title : ""
    const fullDescription = typeof description === "string" ? description : ""
    const long =
      fullTitle.length > TOAST_TEXT_LIMIT ||
      fullDescription.length > TOAST_TEXT_LIMIT
    const request = requestErrorFor([fullTitle, fullDescription], now, problem)
    const headline = fullTitle || fullDescription
    const message = [
      fullTitle ? fullDescription : "",
      request && !text.includes(request.message) ? request.message : "",
    ]
      .filter(Boolean)
      .join("\n\n")
    const tone: ErrorDetails["tone"] =
      type === "warning" ? "warning" : problem ? "destructive" : "neutral"
    // Problems and long messages can be opened in full, and stay open.
    const details =
      headline && !options.actionProps && (long || problem)
        ? {
            ...request,
            tone,
            title: headline,
            message: message || undefined,
            at: request?.at ?? now,
          }
        : null
    const id = manager.add({
      ...options,
      title: typeof title === "string" ? shortened(title) : title,
      description:
        typeof description === "string" ? shortened(description) : description,
      type,
      // Errors are read and acted on: they stay a little longer.
      timeout: options.timeout ?? (problem ? 10000 : undefined),
      actionProps: details
        ? {
            children: translate(locale, "Details"),
            onClick: () => showErrorDetails(details),
          }
        : options.actionProps,
    })
    if (text) {
      recent.push({ text, at: now, id })
      while (recent.length > 30) recent.shift()
    }
    return id
  },
}

/** The whole message of a notification, with what the request reported. */
function ErrorDetailsDialog() {
  const { t, locale } = useTranslations()
  const error = useSyncExternalStore(
    subscribeErrorDetails,
    openErrorDetails,
    () => null
  )
  const fields: Array<[string, string | number | undefined]> = error
    ? [
        ["Status", error.status || undefined],
        ["Code", error.code],
        ["Request ID", error.requestId],
        ["Request", error.path],
        [
          "Time",
          new Intl.DateTimeFormat(locale, {
            dateStyle: "medium",
            timeStyle: "medium",
          }).format(new Date(error.at)),
        ],
      ]
    : []
  async function copy() {
    if (!error) return
    try {
      await navigator.clipboard.writeText(errorReport(error, t))
      toast.add({ title: t("Copied"), type: "success" })
    } catch {
      toast.add({ title: t("The text could not be copied."), type: "error" })
    }
  }
  return (
    <Dialog
      open={error !== null}
      onOpenChange={(next) => {
        if (!next) showErrorDetails(null)
      }}
    >
      <Dialog.Content size="lg">
        <Dialog.Header
          title={t(
            error?.tone === "destructive"
              ? "Error details"
              : error?.tone === "warning"
                ? "Warning"
                : "Details"
          )}
        />
        {error ? (
          <Dialog.Body className="flex flex-col gap-4 text-sm">
            <Alert
              tone={error.tone ?? "neutral"}
              variant="plain"
              className="[overflow-wrap:anywhere] whitespace-pre-wrap select-text"
            >
              <Alert.Icon />
              <Alert.Title>{error.title}</Alert.Title>
              {error.message ? (
                <Alert.Description>{error.message}</Alert.Description>
              ) : null}
            </Alert>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
              {fields
                .filter(([, value]) => value !== undefined && value !== "")
                .map(([name, value]) => (
                  <div className="contents" key={name}>
                    <dt className="text-muted-foreground">{t(name)}</dt>
                    <dd className="font-mono [overflow-wrap:anywhere] select-text">
                      {value}
                    </dd>
                  </div>
                ))}
            </dl>
            {error.details !== undefined && error.details !== null ? (
              <pre className="max-h-64 overflow-auto rounded-lg bg-muted/50 p-3 font-mono text-xs [overflow-wrap:anywhere] whitespace-pre-wrap select-text">
                {JSON.stringify(error.details, null, 2)}
              </pre>
            ) : null}
          </Dialog.Body>
        ) : null}
        <Dialog.Footer>
          <Dialog.Close render={<Button variant="secondary" />}>
            {t("Close")}
          </Dialog.Close>
          <Button onClick={() => void copy()}>
            <Copy data-icon="inline-start" />
            {t("Copy details")}
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  )
}

export function Toaster() {
  return (
    <>
      <Toast.Provider
        toastManager={manager}
        position="bottom-right"
        timeout={6000}
      />
      <ErrorDetailsDialog />
    </>
  )
}
