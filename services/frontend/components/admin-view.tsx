"use client"
import { VoiceSettings } from "@/components/voice-controls"
import { ToastFeedback } from "@/components/toast-feedback"

import { Spinner } from "@/components/panelui/spinner"
import { useTranslations } from "@/components/locale-provider"
import { useEffect, useMemo, useState } from "react"
import { BarChart3, Check, ShieldCheck } from "lucide-react"

import { api } from "@/lib/api"
import { notifyError } from "@/lib/feedback"
import type { AdminAnalyticsResponse, Endpoint, MCPServer } from "@/lib/types"
import { AdminUsageCharts } from "@/components/admin-usage-charts"
import { AdminTranscriptionSupport } from "@/components/admin-transcription-support"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

type DefaultsResponse = {
  endpointId: string | null
  mcpServerIds: string[]
}

type AdminViewProps = {
  organizationId: string | null
  organizationRole?: string
  platformAdmin?: boolean
  endpoints: Endpoint[]
  mcpServers: MCPServer[]
}

export function AdminView({
  organizationId,
  organizationRole,
  platformAdmin = false,
  endpoints,
  mcpServers,
}: AdminViewProps) {
  const { t } = useTranslations()

  const canManage =
    platformAdmin ||
    organizationRole === "owner" ||
    organizationRole === "admin"
  const [defaults, setDefaults] = useState<DefaultsResponse>({
    endpointId: null,
    mcpServerIds: [],
  })
  const [globalDefaults, setGlobalDefaults] = useState<DefaultsResponse>({
    endpointId: null,
    mcpServerIds: [],
  })
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(
    null
  )
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savingGlobal, setSavingGlobal] = useState(false)
  const [analyticsDays, setAnalyticsDays] = useState(30)
  const [notice, setNotice] = useState("")

  const enabledChatEndpoints = useMemo(
    () =>
      endpoints.filter(
        (endpoint) =>
          endpoint.enabled &&
          (endpoint.capabilities?.chat === true ||
            Boolean(endpoint.chatModel?.trim()))
      ),
    [endpoints]
  )
  const globalChatEndpoints = useMemo(
    () =>
      enabledChatEndpoints.filter(
        (endpoint) => endpoint.scopeType === "global"
      ),
    [enabledChatEndpoints]
  )
  const enabledServers = useMemo(
    () => mcpServers.filter((server) => server.enabled),
    [mcpServers]
  )
  const analyticsRangeLabel =
    analyticsDays === 7
      ? t("Last 7 days")
      : analyticsDays === 30
        ? t("Last 30 days")
        : analyticsDays === 90
          ? t("Last 90 days")
          : t("Last year")

  useEffect(() => {
    if (!canManage || (!organizationId && !platformAdmin)) {
      return
    }
    let cancelled = false
    void Promise.all([
      platformAdmin
        ? api.get<DefaultsResponse>("/api/v1/admin/defaults")
        : api.get<DefaultsResponse>(
            `/api/v1/organizations/${organizationId}/admin/defaults`
          ),
      api.get<AdminAnalyticsResponse>(
        platformAdmin
          ? `/api/v1/admin/analytics?days=${analyticsDays}`
          : `/api/v1/organizations/${organizationId}/admin/analytics?days=${analyticsDays}`
      ),
    ])
      .then(([nextDefaults, nextAnalytics]) => {
        if (cancelled) return
        if (platformAdmin) {
          setGlobalDefaults(nextDefaults)
        } else {
          setDefaults(nextDefaults)
        }
        setAnalytics(nextAnalytics)
      })
      .catch((caught) => {
        if (!cancelled) {
          setNotice(
            caught instanceof Error
              ? caught.message
              : "Admin data could not be loaded."
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [analyticsDays, canManage, organizationId, platformAdmin])

  async function saveDefaults() {
    if (!organizationId || !canManage) return
    setSaving(true)
    setNotice("")
    try {
      await api.put(
        `/api/v1/organizations/${organizationId}/admin/defaults`,
        defaults
      )
      setNotice("Workspace defaults saved.")
    } catch (caught) {
      setNotice(
        notifyError(
          "Workspace defaults could not be saved",
          caught,
          "Defaults could not be saved."
        )
      )
    } finally {
      setSaving(false)
    }
  }

  async function saveGlobalDefaults() {
    if (!platformAdmin) return
    setSavingGlobal(true)
    setNotice("")
    try {
      const next = await api.put<DefaultsResponse>("/api/v1/admin/defaults", {
        endpointId: globalDefaults.endpointId,
      })
      setGlobalDefaults(next)
      setNotice("Platform defaults saved.")
    } catch (caught) {
      setNotice(
        notifyError(
          "Platform defaults could not be saved",
          caught,
          "Platform defaults could not be saved."
        )
      )
    } finally {
      setSavingGlobal(false)
    }
  }

  if (!canManage) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck /> {t("Workspace operations")}
          </CardTitle>
          <CardDescription>
            {t(
              "Organization owners and administrators can manage defaults and analytics."
            )}
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  if (loading) {
    return (
      <div className="flex min-h-56 items-center justify-center text-sm text-muted-foreground">
        <Spinner className="mr-2 size-4" /> {t("Loading workspace operations…")}
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      {notice && <ToastFeedback message={notice} type={"info"} />}

      <Card size="sm" className="gap-0">
        <CardHeader className="border-b pb-4">
          <CardTitle>{t("New chat defaults")}</CardTitle>
          <CardDescription>
            {t("These choices are applied when a new conversation is created.")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 pt-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl bg-muted/40 p-4">
              <label className="block space-y-2 text-sm font-medium">
                <span className="block">{t("Default chat endpoint")}</span>
                <Select
                  value={defaults.endpointId ?? "none"}
                  onValueChange={(value) =>
                    setDefaults((current) => ({
                      ...current,
                      endpointId: value === "none" ? null : value,
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={t("Choose an endpoint")} />
                  </SelectTrigger>
                  <SelectContent
                    align="start"
                    className="max-w-[calc(100vw-2rem)] min-w-[min(30rem,calc(100vw-2rem))]"
                  >
                    <SelectItem value="none">
                      {t("Use routing precedence")}
                    </SelectItem>
                    {enabledChatEndpoints.map((endpoint) => (
                      <SelectItem key={endpoint.id} value={endpoint.id}>
                        {endpoint.name} ·{" "}
                        {endpoint.chatModel || "model not configured"}
                      </SelectItem>
                    ))}
                    {enabledChatEndpoints.length === 0 && (
                      <SelectItem value="no-endpoints" disabled>
                        {t("No enabled chat endpoints configured")}
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </label>
            </div>
            <div className="rounded-xl bg-muted/40 p-4">
              <span className="text-sm font-medium">
                {t("Default MCP servers")}
              </span>
              <div className="mt-2 grid gap-1 rounded-xl bg-muted/50 p-1">
                {enabledServers.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    {t("No enabled MCP servers.")}
                  </p>
                )}
                {enabledServers.map((server) => {
                  const selected = defaults.mcpServerIds.includes(server.id)
                  return (
                    <button
                      aria-pressed={selected}
                      className={`flex min-h-9 items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition-[background-color,border-color,color,transform] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none active:scale-[0.99] ${selected ? "border-primary/50 bg-primary/10 text-foreground" : "border-border/70 bg-card hover:border-border hover:bg-muted/40"}`}
                      key={server.id}
                      onClick={() =>
                        setDefaults((current) => ({
                          ...current,
                          mcpServerIds: selected
                            ? current.mcpServerIds.filter(
                                (id) => id !== server.id
                              )
                            : [...current.mcpServerIds, server.id],
                        }))
                      }
                      type="button"
                    >
                      <span
                        className={`flex size-4 items-center justify-center rounded border ${selected ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}
                      >
                        {selected && <Check className="size-3" />}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {server.name}
                      </span>
                      <span className="text-muted-foreground">
                        {server.toolCount ?? server.allowedTools.length} tools
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <Button disabled={saving} onClick={() => void saveDefaults()}>
              {saving && <Spinner />} {t("Save defaults")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {platformAdmin && (
        <Card size="sm" className="gap-0">
          <CardHeader className="border-b pb-4">
            <CardTitle>{t("Platform defaults")}</CardTitle>
            <CardDescription>
              {t(
                "Fallback endpoint selection for organizations without an explicit default."
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-end gap-4 pt-4">
            <label className="min-w-64 flex-1 space-y-2 text-sm font-medium">
              <span className="block">{t("Global chat endpoint")}</span>
              <Select
                value={globalDefaults.endpointId ?? "none"}
                onValueChange={(value) =>
                  setGlobalDefaults((current) => ({
                    ...current,
                    endpointId: value === "none" ? null : value,
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t("Choose an endpoint")} />
                </SelectTrigger>
                <SelectContent
                  align="start"
                  className="max-w-[calc(100vw-2rem)] min-w-[min(30rem,calc(100vw-2rem))]"
                >
                  <SelectItem value="none">
                    {t("Use endpoint routing precedence")}
                  </SelectItem>
                  {globalChatEndpoints.map((endpoint) => (
                    <SelectItem key={endpoint.id} value={endpoint.id}>
                      {endpoint.name} ·{" "}
                      {endpoint.chatModel || "model not configured"}
                    </SelectItem>
                  ))}
                  {globalChatEndpoints.length === 0 && (
                    <SelectItem value="no-global-endpoints" disabled>
                      {t("No global chat endpoints configured")}
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
            </label>
            <Button
              disabled={savingGlobal}
              onClick={() => void saveGlobalDefaults()}
            >
              {savingGlobal && <Spinner />} {t("Save platform default")}
            </Button>
          </CardContent>
        </Card>
      )}

      {organizationId &&
      (organizationRole === "owner" || organizationRole === "admin") ? (
        <>
          <VoiceSettings key={organizationId} />
          <AdminTranscriptionSupport organizationId={organizationId} />
        </>
      ) : null}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 /> {t("Analytics")}
              </CardTitle>
              <CardDescription>
                {t("Operational and usage metrics from chat runs.")}
              </CardDescription>
            </div>
            <Select
              value={String(analyticsDays)}
              onValueChange={(value) => setAnalyticsDays(Number(value))}
            >
              <SelectTrigger className="w-40">
                <SelectValue>{analyticsRangeLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">{t("Last 7 days")}</SelectItem>
                <SelectItem value="30">{t("Last 30 days")}</SelectItem>
                <SelectItem value="90">{t("Last 90 days")}</SelectItem>
                <SelectItem value="365">{t("Last year")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {[
              [t("Requests"), analytics?.summary.requests ?? 0],
              [
                t("Success rate"),
                `${analytics?.summary.requests ? Math.round((analytics.summary.succeeded / analytics.summary.requests) * 100) : 0}%`,
              ],
              [
                t("Avg latency"),
                `${Math.round(analytics?.summary.averageLatencyMs ?? 0)} ms`,
              ],
              [
                "Avg TTFT",
                `${Math.round(analytics?.summary.averageTtftMs ?? 0)} ms`,
              ],
              [t("Tool calls"), analytics?.summary.toolCalls ?? 0],
              ["Total tokens", analytics?.summary.totalTokens ?? "—"],
            ].map(([label, value]) => (
              <div className="rounded-xl bg-muted/50 p-3" key={label}>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-xl font-semibold">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-2xl bg-muted/40 p-3 sm:p-4">
            <AdminUsageCharts analytics={analytics} />
          </div>
          {analytics?.byEndpoint && analytics.byEndpoint.length > 0 && (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="pb-2 font-medium">{t("Endpoint")}</th>
                    <th className="pb-2 font-medium">{t("Model")}</th>
                    <th className="pb-2 font-medium">{t("Requests")}</th>
                    <th className="pb-2 font-medium">{t("Errors")}</th>
                    <th className="pb-2 font-medium">{t("Avg latency")}</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.byEndpoint.map((item) => (
                    <tr
                      className="border-t"
                      key={`${item.endpointId}:${item.model}`}
                    >
                      <td className="py-2">{item.endpointName}</td>
                      <td className="py-2 text-muted-foreground">
                        {item.model || "—"}
                      </td>
                      <td className="py-2">{item.requests}</td>
                      <td className="py-2">{item.errors}</td>
                      <td className="py-2">
                        {Math.round(item.averageLatencyMs)} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {analytics?.timeSeries && analytics.timeSeries.length > 0 && (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="pb-2 font-medium">{t("Day")}</th>
                    <th className="pb-2 font-medium">{t("Requests")}</th>
                    <th className="pb-2 font-medium">{t("Success")}</th>
                    <th className="pb-2 font-medium">{t("Errors")}</th>
                    <th className="pb-2 font-medium">{t("Avg latency")}</th>
                    <th className="pb-2 font-medium">{t("Tools")}</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.timeSeries.map((item) => (
                    <tr className="border-t" key={item.date}>
                      <td className="py-2">{item.date}</td>
                      <td className="py-2">{item.requests}</td>
                      <td className="py-2">{item.succeeded}</td>
                      <td className="py-2">{item.failed + item.cancelled}</td>
                      <td className="py-2">
                        {Math.round(item.averageLatencyMs)} ms
                      </td>
                      <td className="py-2">{item.toolCalls}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {analytics?.summary.inputTokens == null && (
            <p className="mt-4 text-xs text-muted-foreground">
              {t("Token usage is unavailable for the selected providers.")}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
