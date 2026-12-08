"use client"

import { useState } from "react"
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  LogIn,
  Upload,
} from "lucide-react"

import { useTranslations } from "@/components/locale-provider"
import { api } from "@/lib/api"
import { ProviderLogo } from "@/components/provider-logo"
import { Alert } from "@/components/panelui/alert"
import { Button } from "@/components/panelui/button"
import { Frame } from "@/components/panelui/frame"
import { Input } from "@/components/panelui/input"
import { Spinner } from "@/components/panelui/spinner"
import { Textarea } from "@/components/panelui/textarea"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"

/** Prefix of the handle that stands for a finished, not yet saved sign-in. */
export const chatGPTFlowPrefix = "chatgpt-flow:"

type AuthorizeResponse = {
  flowId: string
  authorizationUrl: string
  redirectUri: string
}

type SignInResponse = {
  credential: string
  email?: string
}

/**
 * Connects a person's own ChatGPT plan. OpenAI only redirects to a 127.0.0.1
 * address on the computer running the browser, so the person approves the
 * sign-in in a new tab and pastes the address that tab ends up on. JustAI then
 * finishes the sign-in on the server. The form only ever holds a handle; the
 * tokens stay encrypted on the server.
 */
export function ChatGPTSignIn({
  endpointId,
  credential,
  storedSignIn,
  onChange,
}: {
  endpointId?: string
  credential: string
  storedSignIn: boolean
  onChange: (credential: string) => void
}) {
  const { t } = useTranslations()
  const [flow, setFlow] = useState<AuthorizeResponse | null>(null)
  const [callbackUrl, setCallbackUrl] = useState("")
  const [record, setRecord] = useState("")
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState<"" | "start" | "complete" | "import">("")
  const [error, setError] = useState("")
  const [copied, setCopied] = useState(false)
  const signedIn = credential.startsWith(chatGPTFlowPrefix)

  async function run<T>(kind: typeof busy, action: () => Promise<T>) {
    setBusy(kind)
    setError("")
    try {
      return await action()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : t("The ChatGPT sign-in failed.")
      )
      return undefined
    } finally {
      setBusy("")
    }
  }

  async function start() {
    // Open the tab synchronously so the browser does not block it as a popup.
    const tab = window.open("about:blank", "_blank")
    const result = await run("start", () =>
      api.post<AuthorizeResponse>(
        "/api/v1/providers/chatgpt/authorize",
        endpointId ? { endpointId } : {}
      )
    )
    if (!result) {
      tab?.close()
      return
    }
    setFlow(result)
    setCallbackUrl("")
    if (tab) {
      tab.opener = null
      tab.location.href = result.authorizationUrl
    }
  }

  function accept(result: SignInResponse | undefined) {
    if (!result) return
    setEmail(result.email ?? "")
    setFlow(null)
    setCallbackUrl("")
    setRecord("")
    onChange(result.credential)
  }

  async function complete() {
    if (!flow) return
    accept(
      await run("complete", () =>
        api.post<SignInResponse>("/api/v1/providers/chatgpt/complete", {
          flowId: flow.flowId,
          callbackUrl,
        })
      )
    )
  }

  async function importRecord() {
    accept(
      await run("import", () =>
        api.post<SignInResponse>("/api/v1/providers/chatgpt/import", {
          record,
        })
      )
    )
  }

  async function copyLink() {
    if (!flow) return
    try {
      await navigator.clipboard.writeText(flow.authorizationUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError(t("Copying failed. Use “Open again” and copy the link there."))
    }
  }

  const connected = signedIn || storedSignIn
  const pasted = callbackUrl.trim()
  const pastedLooksWrong =
    pasted !== "" &&
    !(
      (pasted.includes("code=") || pasted.includes("error=")) &&
      pasted.includes("state=")
    )

  return (
    <Frame>
      <Frame.Panel>
        <Frame.Row className="gap-4 py-3.5">
          <Frame.Media className="size-9 rounded-lg bg-muted text-muted-foreground">
            <ProviderLogo provider="chatgpt" className="size-5" />
          </Frame.Media>
          <Frame.Content>
            <Frame.Title
              as="p"
              className="overflow-visible! text-clip! whitespace-normal!"
            >
              {signedIn
                ? email
                  ? t("Signed in as {email}", { email })
                  : t("Signed in with ChatGPT")
                : storedSignIn
                  ? t("Connected to ChatGPT")
                  : t("Connect your ChatGPT account")}
            </Frame.Title>
            <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
              {signedIn
                ? t("Save the endpoint to keep this sign-in.")
                : storedSignIn
                  ? t("Sign in again only to switch accounts or renew it.")
                  : t("Uses your plan instead of an API key.")}
            </Frame.Description>
          </Frame.Content>
          <Frame.Actions>
            {connected && !flow ? (
              <CheckCircle2
                aria-hidden="true"
                className="size-5 text-success-foreground"
              />
            ) : null}
            {!flow && (
              <Button
                type="button"
                size="sm"
                variant={connected ? "outline" : "default"}
                onClick={() => void start()}
                disabled={busy !== ""}
              >
                {busy === "start" ? (
                  <Spinner className="size-4" />
                ) : (
                  <LogIn data-icon="inline-start" aria-hidden="true" />
                )}
                {connected ? t("Sign in again") : t("Sign in")}
              </Button>
            )}
          </Frame.Actions>
        </Frame.Row>

        {flow && (
          <Frame.Row className="flex-col items-stretch gap-3 py-3.5">
            <ol className="flex flex-col gap-2.5 text-sm">
              {[
                <>
                  {t("Approve the sign-in in the new tab.")}{" "}
                  <a
                    className="inline-flex items-center gap-1 text-muted-foreground underline underline-offset-2 hover:text-foreground"
                    href={flow.authorizationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("Open again")}
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                </>,
                <>
                  {t(
                    "The tab then says the connection was refused. That is fine: OpenAI may only send the sign-in back to 127.0.0.1, where nothing runs, but the code JustAI needs is in that page's address."
                  )}
                </>,
                <>
                  {t(
                    "Copy the complete address from the address bar of that tab and paste it here:"
                  )}
                </>,
              ].map((text, index) => (
                <li key={index} className="flex items-start gap-2.5">
                  <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-medium tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 text-pretty">{text}</span>
                </li>
              ))}
            </ol>
            <div className="flex gap-2 pl-7.5">
              <Input
                id="chatgpt-callback-url"
                aria-label={t("Address after the sign-in")}
                className="min-w-0 flex-1 font-mono text-xs"
                value={callbackUrl}
                onChange={(event) => setCallbackUrl(event.target.value)}
                placeholder="http://127.0.0.1:1455/auth/callback?code=…"
                autoComplete="off"
                spellCheck={false}
                autoFocus
              />
              <Button
                type="button"
                size="sm"
                onClick={() => void complete()}
                disabled={busy !== "" || !callbackUrl.trim()}
              >
                {busy === "complete" && <Spinner className="size-4" />}
                {t("Finish")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setFlow(null)}
                disabled={busy !== ""}
              >
                {t("Cancel")}
              </Button>
            </div>
            <p className="pl-7.5 text-xs text-pretty text-muted-foreground">
              {pastedLooksWrong
                ? t(
                    "This is not the right address. It starts with http://127.0.0.1:1455/auth/callback and contains code= and state=."
                  )
                : t(
                    "No address bar in that window? Copy the sign-in link, open it in a normal browser tab and continue there."
                  )}{" "}
              {!pastedLooksWrong && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground"
                  onClick={() => void copyLink()}
                >
                  {copied ? (
                    <Check className="size-3" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3" aria-hidden="true" />
                  )}
                  {copied ? t("Copied") : t("Copy sign-in link")}
                </button>
              )}
            </p>
          </Frame.Row>
        )}

        {error && (
          <Frame.Row className="py-3">
            <Alert tone="destructive" variant="plain" className="w-full">
              <Alert.Description>{error}</Alert.Description>
            </Alert>
          </Frame.Row>
        )}
      </Frame.Panel>

      {!flow && (
        <Collapsible>
          <Frame.Footer className="flex-col items-stretch gap-2">
            <CollapsibleTrigger
              render={<Button type="button" variant="ghost" size="sm" />}
              className="self-start text-muted-foreground"
            >
              <Upload data-icon="inline-start" aria-hidden="true" />
              {t("Import a sign-in from another app")}
            </CollapsibleTrigger>
            <CollapsibleContent className="flex flex-col gap-2">
              <Textarea
                aria-label={t("ChatGPT sign-in record")}
                className="font-mono text-xs"
                placeholder='{"client_id": "…", "access_token": "…", "refresh_token": "…"}'
                value={record}
                onChange={(event) => setRecord(event.target.value)}
                rows={3}
                spellCheck={false}
                autoComplete="off"
              />
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  {t(
                    "JustAI renews it at once and manages it from then on; stop using it in the other app."
                  )}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void importRecord()}
                  disabled={busy !== "" || !record.trim()}
                >
                  {busy === "import" && <Spinner className="size-4" />}
                  {t("Import")}
                </Button>
              </div>
            </CollapsibleContent>
          </Frame.Footer>
        </Collapsible>
      )}
    </Frame>
  )
}
