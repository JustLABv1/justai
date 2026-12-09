"use client"

import { useEffect, useMemo, useState } from "react"
import { BarChart3, KeyRound, RefreshCw, Search, Trash2 } from "lucide-react"

import {
  APITokenUsageLine,
  APITokenUsageSheet,
  type APITokenUsageDay,
  type APITokenUsageSummary,
} from "@/components/api-token-usage"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Frame } from "@/components/panelui/frame"
import { Input } from "@/components/panelui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/panelui/select"
import { StatCard } from "@/components/stat-card"
import { ToastFeedback } from "@/components/toast-feedback"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"
import { notifySuccess } from "@/lib/feedback"

type AdminAPIToken = {
  id: string
  name: string
  prefix: string
  organizationId: string
  organizationName: string
  expiresAt?: string
  lastUsedAt?: string
  createdAt: string
  revokedAt?: string
  revokedByAdmin: boolean
  revokedByName?: string
  ownerId: string
  ownerName: string
  ownerEmail: string
  lastUsedIp?: string
  status: "active" | "expired" | "revoked"
  usage: APITokenUsageSummary
}

type AdminAPITokenResponse = {
  tokens: AdminAPIToken[]
  total: number
  enabled: boolean
  summary: {
    activeTokens: number
    owners: number
    requests30d: number
    errors30d: number
    tokens30d: number
    days: APITokenUsageDay[]
  }
}

const statusOptions = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "expired", label: "Expired" },
  { value: "revoked", label: "Revoked" },
]

const pageSize = 25

/**
 * Every personal API token on the platform: who owns it, which workspace it
 * belongs to, how much it is used, and a way to revoke it.
 */
export function PlatformAPITokensView() {
  const { t, locale } = useTranslations()
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("all")
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState<{
    key: string
    data: AdminAPITokenResponse | null
    error: string
  } | null>(null)
  const [usageToken, setUsageToken] = useState<AdminAPIToken | null>(null)
  const [revoking, setRevoking] = useState<AdminAPIToken | null>(null)
  const [revokePending, setRevokePending] = useState(false)
  const [actionError, setActionError] = useState("")
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    [locale]
  )

  const requestKey = JSON.stringify({ query, status, page, reloadKey })
  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
    })
    if (query.trim()) params.set("query", query.trim())
    if (status !== "all") params.set("status", status)
    // Wait briefly while someone types in the search field.
    const timer = window.setTimeout(() => {
      api
        .get<AdminAPITokenResponse>(`/api/v1/admin/api-tokens?${params}`)
        .then((data) => {
          if (!cancelled) setResult({ key: requestKey, data, error: "" })
        })
        .catch((caught) => {
          if (!cancelled)
            setResult({
              key: requestKey,
              data: null,
              error:
                caught instanceof Error
                  ? caught.message
                  : "API tokens could not be loaded.",
            })
        })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [page, query, requestKey, status])

  const data = result?.data ?? null
  const loading = result?.key !== requestKey
  const summary = data?.summary
  const tokens = data?.tokens ?? []
  const total = data?.total ?? 0

  async function revokeToken(token: AdminAPIToken) {
    setRevokePending(true)
    setActionError("")
    try {
      await api.post(`/api/v1/admin/api-tokens/${token.id}/revoke`)
      notifySuccess("API token revoked.")
      setRevoking(null)
      setReloadKey((value) => value + 1)
    } catch (caught) {
      setActionError(
        caught instanceof Error
          ? caught.message
          : "The API token could not be revoked."
      )
    } finally {
      setRevokePending(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {(actionError || result?.error) && (
        <ToastFeedback
          message={actionError || result?.error || ""}
          type="destructive"
        />
      )}
      {data && !data.enabled && (
        <p className="rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">
          {t(
            "API access is turned off under Platform controls. Tokens are kept but cannot be used, and nobody can create new ones."
          )}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {summary ? (
          <>
            <StatCard
              caption={t("{value0} people", {
                value0: summary.owners.toLocaleString(locale),
              })}
              icon={KeyRound}
              title={t("Active tokens")}
              value={summary.activeTokens}
            />
            <StatCard
              caption={t("Last 30 days")}
              color="var(--chart-2)"
              series={summary.days.map((day) => ({
                date: day.date,
                value: day.requests,
              }))}
              title={t("Requests")}
              value={summary.requests30d}
            />
            <StatCard
              caption={t("Last 30 days")}
              color="var(--chart-1)"
              series={summary.days.map((day) => ({
                date: day.date,
                value: day.totalTokens,
              }))}
              title={t("Tokens")}
              value={summary.tokens30d}
            />
            <StatCard
              caption={t("{value0}% of requests", {
                value0: (summary.requests30d
                  ? Math.round(
                      (summary.errors30d / summary.requests30d) * 1000
                    ) / 10
                  : 0
                ).toLocaleString(locale),
              })}
              color="var(--destructive)"
              series={summary.days.map((day) => ({
                date: day.date,
                value: day.errors,
              }))}
              title={t("Errors")}
              value={summary.errors30d}
            />
          </>
        ) : (
          Array.from({ length: 4 }, (_, index) => (
            <Skeleton className="h-28 rounded-2xl" key={index} />
          ))
        )}
      </div>

      <Frame>
        <Frame.Header>
          <Frame.Title>{t("API tokens")}</Frame.Title>
          <Frame.Description>
            {t(
              "Personal tokens for the OpenAI-compatible API, with their owner, workspace and usage."
            )}
          </Frame.Description>
          <Frame.Action>
            <Button
              aria-label={t("Refresh")}
              onClick={() => setReloadKey((value) => value + 1)}
              size="icon-sm"
              variant="ghost"
            >
              <RefreshCw aria-hidden="true" />
            </Button>
          </Frame.Action>
        </Frame.Header>
        <Frame.Panel>
          <Frame.Row>
            <div className="grid w-full gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
              <Input.Group>
                <Input.Addon>
                  <Search className="size-4" />
                </Input.Addon>
                <Input
                  aria-label={t("Search API tokens")}
                  onChange={(event) => {
                    setPage(1)
                    setQuery(event.target.value)
                  }}
                  placeholder={t("Search by token, person or workspace…")}
                  value={query}
                />
              </Input.Group>
              <Select
                onValueChange={(value) => {
                  setPage(1)
                  setStatus(typeof value === "string" ? value : "all")
                }}
                value={status}
              >
                <SelectTrigger aria-label={t("Filter by status")}>
                  <SelectValue>
                    {t(
                      statusOptions.find((option) => option.value === status)
                        ?.label ?? "All statuses"
                    )}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {statusOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {t(option.label)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </Frame.Row>
          {loading && !data ? (
            <Frame.Row>
              <Skeleton className="h-12 w-full rounded-xl" />
            </Frame.Row>
          ) : tokens.length === 0 ? (
            <Frame.Row>
              <p className="text-sm text-muted-foreground">
                {t("No API tokens found.")}
              </p>
            </Frame.Row>
          ) : (
            tokens.map((token) => (
              <Frame.Row className="flex-wrap gap-3" key={token.id}>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <KeyRound aria-hidden="true" className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="truncate text-sm font-medium">{token.name}</p>
                    <code className="text-xs text-muted-foreground">
                      {token.prefix}…
                    </code>
                    <Badge
                      size="sm"
                      variant={
                        token.status === "active"
                          ? "success"
                          : token.status === "expired"
                            ? "warning"
                            : "secondary"
                      }
                    >
                      {t(
                        token.status === "active"
                          ? "Active"
                          : token.status === "expired"
                            ? "Expired"
                            : "Revoked"
                      )}
                    </Badge>
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {[
                      `${token.ownerName || token.ownerEmail} (${token.ownerEmail})`,
                      token.organizationName,
                    ].join(" · ")}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {[
                      t("Created {value0}", {
                        value0: dateFormatter.format(new Date(token.createdAt)),
                      }),
                      token.lastUsedAt
                        ? t("Last used {value0}", {
                            value0: dateFormatter.format(
                              new Date(token.lastUsedAt)
                            ),
                          }) +
                          (token.lastUsedIp ? ` (${token.lastUsedIp})` : "")
                        : t("Never used"),
                      token.revokedAt
                        ? t("Revoked {value0}", {
                            value0: dateFormatter.format(
                              new Date(token.revokedAt)
                            ),
                          }) +
                          (token.revokedByAdmin && token.revokedByName
                            ? ` · ${token.revokedByName}`
                            : "")
                        : token.expiresAt
                          ? t("Expires {value0}", {
                              value0: dateFormatter.format(
                                new Date(token.expiresAt)
                              ),
                            })
                          : t("No expiry"),
                    ].join(" · ")}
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
                  {token.status !== "revoked" && (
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
              </Frame.Row>
            ))
          )}
        </Frame.Panel>
        {total > 0 && (
          <Frame.Footer className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground" role="status">
              {t("{start}–{end} of {total}", {
                start: (page - 1) * pageSize + 1,
                end: Math.min((page - 1) * pageSize + tokens.length, total),
                total,
              })}
            </span>
            {total > pageSize && (
              <div className="flex gap-2">
                <Button
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  size="sm"
                  variant="outline"
                >
                  {t("Previous page")}
                </Button>
                <Button
                  disabled={page * pageSize >= total}
                  onClick={() => setPage(page + 1)}
                  size="sm"
                  variant="outline"
                >
                  {t("Next page")}
                </Button>
              </div>
            )}
          </Frame.Footer>
        )}
      </Frame>

      <APITokenUsageSheet
        description={
          usageToken
            ? `${usageToken.prefix}… · ${usageToken.ownerEmail} · ${usageToken.organizationName}`
            : undefined
        }
        onOpenChange={(open) => {
          if (!open) setUsageToken(null)
        }}
        title={usageToken?.name ?? ""}
        usageURL={
          usageToken ? `/api/v1/admin/api-tokens/${usageToken.id}/usage` : null
        }
      />

      <ConfirmActionDialog
        confirmLabel={t("Revoke")}
        description={t(
          "“{value0}” of {value1} stops working immediately. The owner sees that an administrator revoked it.",
          {
            value0: revoking?.name ?? "",
            value1: revoking?.ownerName || revoking?.ownerEmail || "",
          }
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
