"use client"

import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react"

import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Card } from "@/components/panelui/card"
import { Frame } from "@/components/panelui/frame"
import { Skeleton } from "@/components/ui/skeleton"
import {
  halfOverHalfTrend,
  requestHalves,
  StatCard,
} from "@/components/stat-card"
import { UsageBarChart } from "@/components/usage-bar-chart"
import { workspaceActivityDays } from "@/lib/workspace-activity"
import type { AdminDashboardResponse, AdminTab } from "@/lib/types"

const attentionTones: Record<
  string,
  {
    icon: typeof CircleAlert
    className: string
    badge: "destructive" | "warning" | "info"
  }
> = {
  critical: {
    icon: CircleAlert,
    className: "text-destructive",
    badge: "destructive",
  },
  warning: {
    icon: TriangleAlert,
    className: "text-warning",
    badge: "warning",
  },
  info: { icon: Info, className: "text-info", badge: "info" },
}

export function PlatformAdminDashboard({
  dashboard,
  onTabChange,
}: {
  dashboard: AdminDashboardResponse | null
  onTabChange: (tab: AdminTab) => void
}) {
  const { t, locale } = useTranslations()
  if (!dashboard)
    return (
      <div
        className="flex min-w-0 flex-col gap-5"
        aria-label={t("Loading platform overview…")}
        aria-busy="true"
      >
        <Skeleton className="h-12 w-full rounded-xl" />
        <div className="grid gap-4 @2xl:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-32 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    )
  const { health, usage, attention } = dashboard
  const operational =
    health.database.ok &&
    health.providers.ok &&
    health.mcp.ok &&
    health.agents.ok &&
    health.workers.rag &&
    health.workers.transcription &&
    health.workers.agents
  const number = new Intl.NumberFormat(locale)
  const generatedAt = new Date(dashboard.generatedAt)
  const formatDay = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  })
  const days = workspaceActivityDays(usage.timeSeries, generatedAt).slice(-30)
  const data = days.map((day) => ({
    name: formatDay.format(new Date(`${day.date}T00:00:00Z`)),
    requests: day.requests,
  }))
  const requestSeries = days.map((day) => ({
    date: day.date,
    value: day.requests,
  }))
  const hasRequests = usage.summary.requests > 0
  const byDate = new Map(usage.timeSeries.map((day) => [day.date, day]))
  const halves = requestHalves(
    days.map((day) => {
      const recorded = byDate.get(day.date)
      return {
        requests: recorded?.requests ?? 0,
        succeeded: recorded?.succeeded ?? 0,
        averageLatencyMs: recorded?.averageLatencyMs ?? 0,
      }
    })
  )
  // Rates compare in percentage points; latency as a request-weighted change.
  const successTrend = halves
    ? (halves[1].succeeded / halves[1].requests -
        halves[0].succeeded / halves[0].requests) *
      100
    : null
  const latencyBefore = halves
    ? halves[0].latencyWeight / halves[0].requests
    : 0
  const latencyTrend =
    halves && latencyBefore > 0
      ? ((halves[1].latencyWeight / halves[1].requests - latencyBefore) /
          latencyBefore) *
        100
      : null
  const metrics = [
    {
      label: "Requests",
      value: usage.summary.requests,
      series: requestSeries,
      trend: halfOverHalfTrend(requestSeries.map((point) => point.value)),
      color: "var(--chart-1)",
    },
    {
      label: "Success rate",
      value: hasRequests
        ? (usage.summary.succeeded / usage.summary.requests) * 100
        : null,
      suffix: "%",
      format: { maximumFractionDigits: 0 },
      trend: successTrend,
      trendUnit: "points" as const,
      color: "var(--success)",
    },
    {
      label: "Average latency",
      value: hasRequests ? Math.round(usage.summary.averageLatencyMs) : null,
      suffix: " ms",
      trend: latencyTrend,
      invertTrend: true,
      color: "var(--chart-3)",
    },
  ]
  const inventory: Array<{ key: string; label: string; tab: AdminTab }> = [
    { key: "users", label: "Users", tab: "users" },
    { key: "workspaces", label: "Workspaces", tab: "workspaces" },
    { key: "endpoints", label: "Endpoints", tab: "endpoints" },
    { key: "mcpServers", label: "MCP servers", tab: "mcp" },
  ]
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <Frame>
        <Frame.Header>
          <Frame.Title>{t("System status")}</Frame.Title>
          <Frame.Description>
            {t("Updated {value0}", {
              value0: generatedAt.toLocaleTimeString(locale, {
                hour: "2-digit",
                minute: "2-digit",
              }),
            })}
          </Frame.Description>
          <Frame.Action>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onTabChange("health")}
            >
              {t("View system health")}
            </Button>
          </Frame.Action>
        </Frame.Header>
        <Frame.Panel>
          {attention.length === 0 && (
            <Frame.Row chevron onClick={() => onTabChange("health")}>
              <Frame.Media>
                {operational ? (
                  <CircleCheck aria-hidden className="text-success" />
                ) : (
                  <TriangleAlert aria-hidden className="text-warning" />
                )}
              </Frame.Media>
              <Frame.Content>
                <Frame.Title as="p">
                  {t(
                    operational
                      ? "All systems operational"
                      : "Some systems need attention"
                  )}
                </Frame.Title>
              </Frame.Content>
            </Frame.Row>
          )}
          {attention.map((item) => {
            const tone = attentionTones[item.severity] ?? attentionTones.info
            const Icon = tone.icon
            return (
              <Frame.Row
                key={item.id}
                chevron
                onClick={() => onTabChange(item.tab)}
              >
                <Frame.Media>
                  <Icon aria-hidden className={tone.className} />
                </Frame.Media>
                <Frame.Content>
                  <Frame.Title as="p">{t(item.title)}</Frame.Title>
                  <Frame.Description>{t(item.description)}</Frame.Description>
                </Frame.Content>
                {item.metric != null && (
                  <Frame.Actions>
                    <Badge size="sm" variant={tone.badge}>
                      {number.format(item.metric)}
                    </Badge>
                  </Frame.Actions>
                )}
              </Frame.Row>
            )
          })}
        </Frame.Panel>
      </Frame>
      <div className="grid min-w-0 gap-4 @2xl:grid-cols-3">
        {metrics.map((metric) => (
          <StatCard
            key={metric.label}
            caption={t("Last 30 days")}
            color={metric.color}
            format={metric.format}
            invertTrend={metric.invertTrend}
            trendUnit={metric.trendUnit}
            series={metric.series}
            suffix={metric.suffix}
            title={t(metric.label)}
            trend={metric.trend}
            value={metric.value}
          />
        ))}
      </div>
      <div className="grid items-start gap-5 @4xl:grid-cols-[minmax(0,2fr)_minmax(15rem,1fr)]">
        <Card className="min-w-0">
          <Card.Header>
            <Card.Title>{t("Request activity")}</Card.Title>
            <Card.Description>
              {t("Last 30 days · daily requests")}
            </Card.Description>
            <Card.Action>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onTabChange("analytics")}
              >
                {t("View analytics")}
              </Button>
            </Card.Action>
          </Card.Header>
          <Card.Content>
            {data.some((day) => day.requests > 0) ? (
              <UsageBarChart
                aspectRatio="2.6 / 1"
                data={data}
                formatValue={(value) => number.format(value)}
                label={t("Daily platform requests over the last 30 days")}
                maxLabels={6}
                series={[
                  {
                    key: "requests",
                    label: t("Requests"),
                    color: "var(--chart-1)",
                  },
                ]}
                xDataKey="name"
              />
            ) : (
              <div className="flex h-56 items-center justify-center text-sm text-muted-foreground">
                {t("No activity for this period.")}
              </div>
            )}
          </Card.Content>
        </Card>
        <Frame>
          <Frame.Header>
            <Frame.Title>{t("Platform inventory")}</Frame.Title>
            <Frame.Description>
              {t("Manage people, workspaces and connections.")}
            </Frame.Description>
          </Frame.Header>
          <Frame.Panel>
            {inventory.map((item) => (
              <Frame.Row
                key={item.key}
                onClick={() => onTabChange(item.tab)}
                chevron
              >
                <Frame.Content>
                  <Frame.Title as="p">{t(item.label)}</Frame.Title>
                </Frame.Content>
                <Frame.Actions>
                  <span className="text-sm font-medium tabular-nums">
                    {dashboard.counts[item.key] == null
                      ? "—"
                      : number.format(dashboard.counts[item.key])}
                  </span>
                </Frame.Actions>
              </Frame.Row>
            ))}
          </Frame.Panel>
        </Frame>
      </div>
    </div>
  )
}
