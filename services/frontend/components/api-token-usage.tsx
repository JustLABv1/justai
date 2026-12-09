"use client"

import { useEffect, useMemo, useState } from "react"
import { Activity, MonitorSmartphone } from "lucide-react"

import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/panelui/card"
import { Sheet } from "@/components/panelui/sheet"
import { Table } from "@/components/panelui/table"
import { StatCard } from "@/components/stat-card"
import { Skeleton } from "@/components/ui/skeleton"
import { UsageBarChart } from "@/components/usage-bar-chart"
import { api } from "@/lib/api"

/** Usage of one API token, as GET …/api-tokens/:id/usage returns it. */
export type APITokenUsageSummary = {
  requests30d: number
  errors30d: number
  tokens30d: number
  completions: number
  tokensTotal: number
  lastRequestAt?: string
}

export type APITokenUsageDay = {
  date: string
  requests: number
  errors: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
}

type APITokenRequestEntry = {
  id: number
  createdAt: string
  method: string
  path: string
  statusCode: number
  errorCode?: string
  model?: string
  stream: boolean
  durationMs: number
  clientIp?: string
  userAgent?: string
  totalTokens?: number
}

type APITokenUsageDetail = {
  days: APITokenUsageDay[]
  models: Array<{ model: string; requests: number; tokens: number }>
  clients: Array<{
    clientIp: string
    userAgent: string
    requests: number
    lastSeenAt: string
  }>
  requests: APITokenRequestEntry[]
  nextBefore?: string
  events: Array<{
    action: string
    createdAt: string
    actorName?: string
    actorEmail?: string
    byOwner: boolean
  }>
  retentionDays: number
}

function useNumberFormats(locale: string) {
  return useMemo(
    () => ({
      number: new Intl.NumberFormat(locale),
      compact: new Intl.NumberFormat(locale, {
        notation: "compact",
        maximumFractionDigits: 1,
      }),
      day: new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }),
      time: new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
    }),
    [locale]
  )
}

/** One line of 30-day figures for a token list row. */
export function APITokenUsageLine({ usage }: { usage: APITokenUsageSummary }) {
  const { t, locale } = useTranslations()
  const { compact, number } = useNumberFormats(locale)
  if (usage.requests30d === 0 && usage.completions === 0) {
    return <>{t("No requests in the last 30 days")}</>
  }
  return (
    <>
      {[
        t("{value0} requests", { value0: number.format(usage.requests30d) }),
        t("{value0} tokens", { value0: compact.format(usage.tokens30d) }),
        usage.errors30d > 0
          ? t("{value0} errors", { value0: number.format(usage.errors30d) })
          : null,
      ]
        .filter(Boolean)
        .join(" · ")}{" "}
      <span className="text-muted-foreground/70">{t("(30 days)")}</span>
    </>
  )
}

/** A short, readable name for a client's user agent. */
function clientName(userAgent: string) {
  if (!userAgent) return "Unknown client"
  const match = /^([\w .-]+?)\/[\d.]+/.exec(userAgent)
  return match ? match[1] : userAgent.slice(0, 40)
}

function statusVariant(status: number) {
  if (status >= 500) return "destructive" as const
  if (status >= 400) return "warning" as const
  return "success" as const
}

const eventLabels: Record<string, string> = {
  "api_token.created": "Created",
  "api_token.revoked": "Revoked",
}

/**
 * Statistics and usage log of one API token in a side sheet: requests,
 * errors and tokens per day, models, clients (address and user agent), every
 * request with its outcome, and when the token was created or revoked.
 */
export function APITokenUsageSheet({
  usageURL,
  title,
  description,
  onOpenChange,
}: {
  /** The usage endpoint, or null while the sheet is closed. */
  usageURL: string | null
  title: string
  description?: string
  onOpenChange: (open: boolean) => void
}) {
  const { t, locale } = useTranslations()
  const formats = useNumberFormats(locale)
  const [detail, setDetail] = useState<APITokenUsageDetail | null>(null)
  const [loadedURL, setLoadedURL] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [loadingMore, setLoadingMore] = useState(false)

  useEffect(() => {
    if (!usageURL) return
    let cancelled = false
    api
      .get<APITokenUsageDetail>(usageURL)
      .then((result) => {
        if (cancelled) return
        setDetail(result)
        setError("")
        setLoadedURL(usageURL)
      })
      .catch((caught) => {
        if (cancelled) return
        setDetail(null)
        setError(
          caught instanceof Error
            ? caught.message
            : t("Usage could not be loaded.")
        )
        setLoadedURL(usageURL)
      })
    return () => {
      cancelled = true
    }
  }, [usageURL, t])

  async function loadOlder() {
    if (!usageURL || !detail?.nextBefore) return
    setLoadingMore(true)
    try {
      const older = await api.get<APITokenUsageDetail>(
        `${usageURL}?before=${encodeURIComponent(detail.nextBefore)}`
      )
      setDetail((current) =>
        current
          ? {
              ...current,
              requests: [...current.requests, ...older.requests],
              nextBefore: older.nextBefore,
            }
          : current
      )
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : t("Usage could not be loaded.")
      )
    } finally {
      setLoadingMore(false)
    }
  }

  const ready = usageURL !== null && loadedURL === usageURL
  const days = ready ? (detail?.days ?? []) : []
  const totals = days.reduce(
    (sum, day) => ({
      requests: sum.requests + day.requests,
      errors: sum.errors + day.errors,
      tokens: sum.tokens + day.totalTokens,
    }),
    { requests: 0, errors: 0, tokens: 0 }
  )
  const errorRate = totals.requests
    ? Math.round((totals.errors / totals.requests) * 1000) / 10
    : 0

  return (
    <Sheet onOpenChange={onOpenChange} open={usageURL !== null} side="right">
      <Sheet.Content className="w-[min(48rem,calc(100vw-2*var(--sheet-gap)))]!">
        <Sheet.Header className="min-w-0 pr-6">
          <Sheet.Title className="break-words">{title}</Sheet.Title>
          {description && (
            <Sheet.Description className="break-all">
              {description}
            </Sheet.Description>
          )}
        </Sheet.Header>
        <Sheet.Body className="flex flex-col gap-5">
          {!ready ? (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {Array.from({ length: 3 }, (_, index) => (
                  <Skeleton className="h-28 rounded-2xl" key={index} />
                ))}
              </div>
              <Skeleton className="h-56 rounded-2xl" />
            </>
          ) : error && !detail ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : detail ? (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard
                  caption={t("Last 30 days")}
                  color="var(--chart-2)"
                  series={days.map((day) => ({
                    date: day.date,
                    value: day.requests,
                  }))}
                  title={t("Requests")}
                  value={totals.requests}
                />
                <StatCard
                  caption={t("Last 30 days")}
                  color="var(--chart-1)"
                  series={days.map((day) => ({
                    date: day.date,
                    value: day.totalTokens,
                  }))}
                  title={t("Tokens")}
                  value={totals.tokens}
                />
                <StatCard
                  caption={t("{value0}% of requests", {
                    value0: errorRate.toLocaleString(locale),
                  })}
                  color="var(--destructive)"
                  series={days.map((day) => ({
                    date: day.date,
                    value: day.errors,
                  }))}
                  title={t("Errors")}
                  value={totals.errors}
                />
              </div>

              <Card size="sm">
                <CardHeader>
                  <CardTitle>{t("Tokens per day")}</CardTitle>
                  <CardDescription>{t("Last 30 days")}</CardDescription>
                </CardHeader>
                <CardContent>
                  {totals.tokens === 0 ? (
                    <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                      <Activity aria-hidden="true" className="size-4" />
                      {t("No usage in the last 30 days.")}
                    </p>
                  ) : (
                    <UsageBarChart
                      data={days.map((day) => ({
                        name: formats.day.format(
                          new Date(`${day.date}T00:00:00Z`)
                        ),
                        input: day.inputTokens,
                        output: day.outputTokens,
                      }))}
                      formatValue={(value) => formats.compact.format(value)}
                      label={t("Tokens per day, last 30 days")}
                      legend
                      maxLabels={6}
                      series={[
                        {
                          key: "input",
                          label: t("Input tokens"),
                          color: "var(--chart-1)",
                        },
                        {
                          key: "output",
                          label: t("Output tokens"),
                          color: "var(--chart-2)",
                        },
                      ]}
                      stacked
                      xDataKey="name"
                    />
                  )}
                </CardContent>
              </Card>

              <div className="grid gap-3 lg:grid-cols-2">
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>{t("Models")}</CardTitle>
                    <CardDescription>{t("Last 30 days")}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {detail.models.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {t("No model requests yet.")}
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-2 text-sm">
                        {detail.models.map((model) => (
                          <li
                            className="flex items-baseline justify-between gap-3"
                            key={model.model}
                          >
                            <code className="min-w-0 truncate text-xs">
                              {model.model}
                            </code>
                            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                              {t("{value0} requests", {
                                value0: formats.number.format(model.requests),
                              })}{" "}
                              ·{" "}
                              {t("{value0} tokens", {
                                value0: formats.compact.format(model.tokens),
                              })}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>{t("Clients")}</CardTitle>
                    <CardDescription>
                      {t("Addresses and programs that used the token")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {detail.clients.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {t("The token has not been used yet.")}
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-3 text-sm">
                        {detail.clients.map((client) => (
                          <li
                            className="flex items-start gap-3"
                            key={`${client.clientIp}-${client.userAgent}`}
                          >
                            <MonitorSmartphone
                              aria-hidden="true"
                              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                className="truncate font-medium"
                                title={client.userAgent}
                              >
                                {t(clientName(client.userAgent))}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {[
                                  client.clientIp || t("Unknown address"),
                                  t("{value0} requests", {
                                    value0: formats.number.format(
                                      client.requests
                                    ),
                                  }),
                                  t("last {value0}", {
                                    value0: formats.time.format(
                                      new Date(client.lastSeenAt)
                                    ),
                                  }),
                                ].join(" · ")}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              </div>

              <Card size="sm">
                <CardHeader>
                  <CardTitle>{t("Usage log")}</CardTitle>
                  <CardDescription>
                    {t(
                      "Every request with this token, including refused ones. Kept for {value0} days.",
                      { value0: detail.retentionDays }
                    )}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {detail.requests.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("No requests recorded.")}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <Table.Header>
                          <Table.Row>
                            <Table.Head>{t("Time")}</Table.Head>
                            <Table.Head>{t("Request")}</Table.Head>
                            <Table.Head>{t("Status")}</Table.Head>
                            <Table.Head align="end">{t("Tokens")}</Table.Head>
                            <Table.Head align="end">{t("Duration")}</Table.Head>
                          </Table.Row>
                        </Table.Header>
                        <Table.Body>
                          {detail.requests.map((entry) => (
                            <Table.Row key={entry.id}>
                              <Table.Cell className="text-xs whitespace-nowrap">
                                {formats.time.format(new Date(entry.createdAt))}
                              </Table.Cell>
                              <Table.Cell className="max-w-64">
                                <p className="truncate text-xs">
                                  <span className="font-medium">
                                    {entry.method}
                                  </span>{" "}
                                  {entry.path.replace(/^\/api\/v1\/openai/, "")}
                                  {entry.stream ? ` · ${t("stream")}` : ""}
                                </p>
                                {(entry.model || entry.clientIp) && (
                                  <p
                                    className="truncate text-xs text-muted-foreground"
                                    title={entry.userAgent}
                                  >
                                    {[entry.model, entry.clientIp]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </p>
                                )}
                              </Table.Cell>
                              <Table.Cell>
                                <Badge
                                  size="sm"
                                  variant={statusVariant(entry.statusCode)}
                                >
                                  {entry.statusCode}
                                </Badge>
                                {entry.errorCode && (
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    {entry.errorCode}
                                  </p>
                                )}
                              </Table.Cell>
                              <Table.Cell align="end" className="text-xs">
                                {entry.totalTokens != null
                                  ? formats.number.format(entry.totalTokens)
                                  : "–"}
                              </Table.Cell>
                              <Table.Cell align="end" className="text-xs">
                                {entry.durationMs >= 1000
                                  ? `${(entry.durationMs / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} s`
                                  : `${entry.durationMs} ms`}
                              </Table.Cell>
                            </Table.Row>
                          ))}
                        </Table.Body>
                      </Table>
                    </div>
                  )}
                  {detail.nextBefore && (
                    <div className="mt-3 flex justify-center">
                      <Button
                        disabled={loadingMore}
                        onClick={() => void loadOlder()}
                        size="sm"
                        variant="outline"
                      >
                        {loadingMore ? t("Loading…") : t("Load older requests")}
                      </Button>
                    </div>
                  )}
                  {error && (
                    <p className="mt-2 text-xs text-destructive">{error}</p>
                  )}
                </CardContent>
              </Card>

              <Card size="sm">
                <CardHeader>
                  <CardTitle>{t("History")}</CardTitle>
                  <CardDescription>
                    {t("When the token was created and revoked, and by whom")}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="flex flex-col gap-2 text-sm">
                    {detail.events.map((event) => (
                      <li
                        className="flex flex-wrap items-baseline justify-between gap-x-3"
                        key={`${event.action}-${event.createdAt}`}
                      >
                        <span>
                          <span className="font-medium">
                            {t(eventLabels[event.action] ?? event.action)}
                          </span>{" "}
                          <span className="text-muted-foreground">
                            {event.byOwner
                              ? t("by the owner")
                              : t("by {value0} (platform admin)", {
                                  value0:
                                    event.actorName ||
                                    event.actorEmail ||
                                    t("an administrator"),
                                })}
                          </span>
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formats.time.format(new Date(event.createdAt))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </>
          ) : null}
        </Sheet.Body>
      </Sheet.Content>
    </Sheet>
  )
}
