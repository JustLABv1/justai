"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react"
import {
  BarChart3,
  Check,
  ChevronDown,
  Copy,
  KeyRound,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react"

import {
  APITokenUsageLine,
  APITokenUsageSheet,
  type APITokenUsageSummary,
} from "@/components/api-token-usage"

import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { HelpLink } from "@/components/help-link"
import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/panelui/card"
import { Dialog } from "@/components/panelui/dialog"
import { Input } from "@/components/panelui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/panelui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toast"
import { api, resolveAPIURL } from "@/lib/api"
import type { Organization } from "@/lib/types"

type APIToken = {
  id: string
  name: string
  prefix: string
  organizationId: string
  organizationName: string
  expiresAt?: string
  lastUsedAt?: string
  createdAt: string
  expired: boolean
  revokedAt?: string
  revokedByAdmin: boolean
  usage: APITokenUsageSummary
}

const expiryOptions = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
  { value: "0", label: "No expiry" },
]

/** The base URL OpenAI clients use: the same origin as the app's API. */
function openAIBaseURL() {
  const path = "/api/v1/openai"
  const resolved = resolveAPIURL(path)
  if (resolved !== path) return resolved
  if (typeof window === "undefined") return path
  return `${window.location.origin}${path}`
}

const subscribeNever = () => () => {}

function CopyButton({ value, label }: { value: string; label: string }) {
  const { t } = useTranslations()
  const [copied, setCopied] = useState(false)
  return (
    <Button
      aria-label={t(label)}
      onClick={() => {
        void navigator.clipboard
          .writeText(value)
          .then(() => {
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1500)
          })
          .catch(() =>
            toast.add({
              title: t("Copying failed. Select the text and copy it manually."),
              type: "destructive",
            })
          )
      }}
      size="icon-sm"
      title={t(label)}
      variant="ghost"
    >
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
    </Button>
  )
}

/** Personal API tokens and how to use the OpenAI-compatible API. */
export function APITokensSection({
  organization,
}: {
  organization?: Organization
}) {
  const { t, locale } = useTranslations()
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    [locale]
  )
  const [loading, setLoading] = useState(true)
  const [enabled, setEnabled] = useState(false)
  const [tokens, setTokens] = useState<APIToken[]>([])
  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState("")
  const [expiry, setExpiry] = useState("90")
  const [creating, setCreating] = useState(false)
  const [secret, setSecret] = useState("")
  const [revoking, setRevoking] = useState<APIToken | null>(null)
  const [revokePending, setRevokePending] = useState(false)
  const [usageToken, setUsageToken] = useState<APIToken | null>(null)
  const [showRevoked, setShowRevoked] = useState(false)
  // The browser's origin is only known on the client; the server renders the
  // relative path and the client fills in the origin without a mismatch.
  const baseURL = useSyncExternalStore(
    subscribeNever,
    openAIBaseURL,
    () => "/api/v1/openai"
  )

  const showError = useCallback(
    (caught: unknown, fallback: string) =>
      toast.add({
        title: caught instanceof Error ? caught.message : t(fallback),
        type: "destructive",
        priority: "high",
        timeout: 10000,
      }),
    [t]
  )

  useEffect(() => {
    let cancelled = false
    void api
      .get<{ enabled: boolean; tokens: APIToken[] }>("/api/v1/api-tokens")
      .then((result) => {
        if (cancelled) return
        setEnabled(result.enabled)
        setTokens(result.tokens)
      })
      .catch((caught) => {
        if (!cancelled) showError(caught, "API tokens could not be loaded.")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [showError])

  async function createToken(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) return
    setCreating(true)
    try {
      const result = await api.post<{ token: APIToken; secret: string }>(
        "/api/v1/api-tokens",
        { name: name.trim(), expiresInDays: Number(expiry) }
      )
      setTokens((current) => [result.token, ...current])
      setSecret(result.secret)
      setName("")
    } catch (caught) {
      showError(caught, "The API token could not be created.")
    } finally {
      setCreating(false)
    }
  }

  async function revokeToken(token: APIToken) {
    setRevokePending(true)
    try {
      await api.delete(`/api/v1/api-tokens/${token.id}`)
      const revokedAt = new Date().toISOString()
      setTokens((current) =>
        current.map((item) =>
          item.id === token.id
            ? { ...item, revokedAt, revokedByAdmin: false }
            : item
        )
      )
      setRevoking(null)
      toast.add({ title: t("API token revoked."), type: "success" })
    } catch (caught) {
      showError(caught, "The API token could not be revoked.")
    } finally {
      setRevokePending(false)
    }
  }

  function closeCreateDialog(open: boolean) {
    if (open || creating) return
    setCreateOpen(false)
    setSecret("")
    setName("")
    setExpiry("90")
  }

  const activeTokens = tokens.filter((token) => !token.revokedAt)
  const revokedTokens = tokens.filter((token) => token.revokedAt)

  function tokenRow(token: APIToken) {
    return (
      <li
        className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
        key={token.id}
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <KeyRound aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="truncate text-sm font-medium">{token.name}</p>
            <code className="text-xs text-muted-foreground">
              {token.prefix}…
            </code>
            {token.revokedAt ? (
              <Badge className="h-5 text-[11px]" variant="secondary">
                {token.revokedByAdmin
                  ? t("Revoked by an administrator")
                  : t("Revoked")}
              </Badge>
            ) : (
              token.expired && (
                <Badge className="h-5 text-[11px]" variant="destructive">
                  {t("Expired")}
                </Badge>
              )
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {[
              token.organizationName,
              token.revokedAt
                ? t("Revoked {value0}", {
                    value0: dateFormatter.format(new Date(token.revokedAt)),
                  })
                : token.lastUsedAt
                  ? t("Last used {value0}", {
                      value0: dateFormatter.format(new Date(token.lastUsedAt)),
                    })
                  : t("Never used"),
              token.revokedAt
                ? null
                : token.expiresAt
                  ? t("Expires {value0}", {
                      value0: dateFormatter.format(new Date(token.expiresAt)),
                    })
                  : t("No expiry"),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            <APITokenUsageLine usage={token.usage} />
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button
            onClick={() => setUsageToken(token)}
            size="sm"
            variant="ghost"
          >
            <BarChart3 aria-hidden="true" className="size-3.5" />
            {t("Usage")}
          </Button>
          {!token.revokedAt && (
            <Button
              className="text-destructive hover:not-disabled:text-destructive"
              onClick={() => setRevoking(token)}
              size="sm"
              variant="ghost"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              {t("Revoke")}
            </Button>
          )}
        </div>
      </li>
    )
  }

  const example = `curl ${baseURL}/chat/completions \\
  -H "Authorization: Bearer $JUSTAI_API_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"model": "default", "messages": [{"role": "user", "content": "Hallo!"}]}'`

  return (
    <div className="flex flex-col gap-5">
      {!loading && !enabled && (
        <div className="flex items-start gap-3 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          <TriangleAlert
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
          />
          <p>
            {t(
              "API access is not enabled on this platform. A platform administrator can turn it on under Platform admin → Controls."
            )}
          </p>
        </div>
      )}
      <Card size="sm">
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>{t("OpenAI-compatible API")}</CardTitle>
            <HelpLink article="user/api" />
          </div>
          <CardDescription>
            {t(
              "Use JustAI from scripts, IDE plugins and tools such as n8n that speak the OpenAI API. Requests run as you, use your workspace's models and count toward your usage."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              {t("Base URL")}
            </p>
            <div className="flex items-center gap-2 rounded-lg bg-muted/40 py-1 pr-1 pl-3">
              <code className="min-w-0 flex-1 truncate text-sm">{baseURL}</code>
              <CopyButton label="Copy base URL" value={baseURL} />
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              {t("Example")}
            </p>
            <div className="relative rounded-lg bg-muted/40">
              <pre className="overflow-x-auto p-3 pr-10 text-xs leading-relaxed">
                {example}
              </pre>
              <div className="absolute top-1 right-1">
                <CopyButton label="Copy example" value={example} />
              </div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {t(
              "Use the model “default” for your workspace's default model, or pick one from GET /models. Tool calling is not available through the API."
            )}
          </p>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>{t("API tokens")}</CardTitle>
            {!loading && (
              <Badge variant="secondary">
                {activeTokens.length.toLocaleString(locale)}
              </Badge>
            )}
          </div>
          <CardDescription>
            {t(
              "A token works like your password for the API. Each token belongs to one workspace."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-3 py-2">
              <Skeleton className="size-10 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-44" />
              </div>
            </div>
          ) : activeTokens.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">
              {t("You have no API tokens yet.")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {activeTokens.map(tokenRow)}
            </ul>
          )}
          {revokedTokens.length > 0 && (
            <div className="mt-4 border-t pt-3">
              <Button
                aria-expanded={showRevoked}
                onClick={() => setShowRevoked((value) => !value)}
                size="sm"
                variant="ghost"
              >
                <ChevronDown
                  aria-hidden="true"
                  className={`size-3.5 transition-transform ${showRevoked ? "rotate-180" : ""}`}
                />
                {t("Revoked tokens ({value0})", {
                  value0: revokedTokens.length,
                })}
              </Button>
              {showRevoked && (
                <ul className="mt-2 divide-y divide-border opacity-80">
                  {revokedTokens.map(tokenRow)}
                </ul>
              )}
            </div>
          )}
        </CardContent>
        <CardFooter className="justify-end border-t pt-3">
          <Button
            disabled={loading || !enabled || !organization}
            onClick={() => setCreateOpen(true)}
            size="sm"
          >
            <Plus data-icon="inline-start" />
            {t("Create token")}
          </Button>
        </CardFooter>
      </Card>

      <Dialog onOpenChange={closeCreateDialog} open={createOpen}>
        <Dialog.Content>
          {secret ? (
            <>
              <Dialog.Header>
                <Dialog.Title>{t("Copy your API token")}</Dialog.Title>
                <Dialog.Description>
                  {t(
                    "This is the only time the token is shown. Store it somewhere safe, such as a password manager or your tool's credential store."
                  )}
                </Dialog.Description>
              </Dialog.Header>
              <Dialog.Body>
                <div className="flex items-center gap-2 rounded-lg bg-muted/40 py-1 pr-1 pl-3">
                  <code className="min-w-0 flex-1 text-sm break-all">
                    {secret}
                  </code>
                  <CopyButton label="Copy token" value={secret} />
                </div>
              </Dialog.Body>
              <Dialog.Footer>
                <Button onClick={() => closeCreateDialog(false)}>
                  <Check data-icon="inline-start" />
                  {t("Done")}
                </Button>
              </Dialog.Footer>
            </>
          ) : (
            <form onSubmit={(event) => void createToken(event)}>
              <Dialog.Header>
                <Dialog.Title>{t("Create API token")}</Dialog.Title>
                <Dialog.Description>
                  {t("The token can use the models of {value0}.", {
                    value0: organization?.name ?? "",
                  })}
                </Dialog.Description>
              </Dialog.Header>
              <Dialog.Body className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  {t("Name")}
                  <Input
                    autoFocus
                    maxLength={80}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={t("For example n8n or VS Code")}
                    value={name}
                  />
                </label>
                <div className="flex flex-col gap-1.5 text-sm font-medium">
                  <span id="api-token-expiry">{t("Expires after")}</span>
                  <Select
                    onValueChange={(value) => {
                      if (typeof value === "string") setExpiry(value)
                    }}
                    value={expiry}
                  >
                    <SelectTrigger aria-labelledby="api-token-expiry">
                      <SelectValue>
                        {t(
                          expiryOptions.find((item) => item.value === expiry)
                            ?.label ?? ""
                        )}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {expiryOptions.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {t(item.label)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </Dialog.Body>
              <Dialog.Footer>
                <Button
                  disabled={creating}
                  onClick={() => closeCreateDialog(false)}
                  type="button"
                  variant="outline"
                >
                  {t("Cancel")}
                </Button>
                <Button disabled={creating || !name.trim()} type="submit">
                  {creating ? t("Creating…") : t("Create token")}
                </Button>
              </Dialog.Footer>
            </form>
          )}
        </Dialog.Content>
      </Dialog>

      <APITokenUsageSheet
        description={
          usageToken
            ? `${usageToken.prefix}… · ${usageToken.organizationName}`
            : undefined
        }
        onOpenChange={(open) => {
          if (!open) setUsageToken(null)
        }}
        title={usageToken?.name ?? ""}
        usageURL={
          usageToken ? `/api/v1/api-tokens/${usageToken.id}/usage` : null
        }
      />

      <ConfirmActionDialog
        confirmLabel={t("Revoke")}
        description={t(
          "Tools that use “{value0}” lose access immediately. This cannot be undone.",
          { value0: revoking?.name ?? "" }
        )}
        destructive
        onConfirm={() => {
          if (revoking) void revokeToken(revoking)
        }}
        onOpenChange={(open) => {
          if (!open && !revokePending) setRevoking(null)
        }}
        open={Boolean(revoking)}
        pending={revokePending}
        title={t("Revoke API token?")}
      />
    </div>
  )
}
