"use client"

import { useMemo } from "react"
import { useTranslations } from "@/components/locale-provider"
import { Bot, Cpu, Pencil, Plug, ShieldCheck, Users } from "lucide-react"

import { workspaceActivityDays } from "@/lib/workspace-activity"

import { compactNumber } from "@/components/admin-usage-charts"
import { Avatar } from "@/components/panelui/avatar"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Card } from "@/components/panelui/card"
import { Frame } from "@/components/panelui/frame"
import { Skeleton } from "@/components/ui/skeleton"
import {
  halfOverHalfTrend,
  requestHalves,
  StatCard,
  weeklyPoints,
} from "@/components/stat-card"
import { UsageBarChart } from "@/components/usage-bar-chart"
import type {
  AdminAnalyticsResponse,
  Endpoint,
  MCPServer,
  Organization,
} from "@/lib/types"

type WorkspaceSettingsDashboardProps = {
  organization: Organization
  memberCount: number
  membersLoading: boolean
  endpoints: Endpoint[]
  mcpServers: MCPServer[]
  analytics: AdminAnalyticsResponse | null
  analyticsLoading: boolean
  canManage: boolean
  onRename: () => void
}

function WorkspaceActivity({
  analytics,
  loading,
}: {
  analytics: AdminAnalyticsResponse | null
  loading: boolean
}) {
  const { t, locale } = useTranslations()
  // 90 daily bars would be hairlines, so show the same window by week.
  const data = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    })
    const days = workspaceActivityDays(analytics?.timeSeries ?? [])
    const weeks: { name: string; requests: number }[] = []
    for (let end = days.length; end > 0; end -= 7) {
      const chunk = days.slice(Math.max(0, end - 7), end)
      weeks.unshift({
        name: format.format(new Date(`${chunk[0].date}T00:00:00Z`)),
        requests: chunk.reduce((sum, day) => sum + day.requests, 0),
      })
    }
    return weeks
  }, [analytics, locale])
  const total = data.reduce((sum, day) => sum + day.requests, 0)
  return (
    <Card className="min-w-0">
      <Card.Header>
        <Card.Title>{t("Usage trends")}</Card.Title>
        <Card.Description>
          {t("Workspace runs over the last 90 days.")}
        </Card.Description>
        {!loading && total > 0 && (
          <Card.Action>
            <span className="text-lg font-semibold tabular-nums">
              {compactNumber(total, locale)}
            </span>
          </Card.Action>
        )}
      </Card.Header>
      <Card.Content>
        {loading ? (
          <Skeleton className="h-56 w-full rounded-xl" />
        ) : total > 0 ? (
          <UsageBarChart
            data={data}
            formatValue={(value) => compactNumber(value, locale)}
            label={t("Workspace runs over the last 90 days.")}
            series={[
              {
                key: "requests",
                label: t("AI runs · 90d"),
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
  )
}

export function WorkspaceSettingsDashboard({
  organization,
  memberCount,
  membersLoading,
  endpoints,
  mcpServers,
  analytics,
  analyticsLoading,
  canManage,
  onRename,
}: WorkspaceSettingsDashboardProps) {
  const { t, locale } = useTranslations()

  const enabledEndpoints = endpoints.filter(
    (endpoint) => endpoint.enabled
  ).length
  const enabledServers = mcpServers.filter((server) => server.enabled).length
  const requests = analytics?.summary.requests ?? 0
  const successRate = requests
    ? Math.round(((analytics?.summary.succeeded ?? 0) / requests) * 100)
    : null

  // 90 daily values are mostly idle spikes; weekly sums read as a trend.
  const runSeries = weeklyPoints(
    workspaceActivityDays(analytics?.timeSeries ?? []).map((day) => ({
      date: day.date,
      value: day.requests,
    }))
  )
  const byDate = new Map(
    (analytics?.timeSeries ?? []).map((day) => [day.date, day])
  )
  const halves = requestHalves(
    workspaceActivityDays(analytics?.timeSeries ?? []).map((day) => ({
      requests: day.requests,
      succeeded: byDate.get(day.date)?.succeeded ?? 0,
      averageLatencyMs: 0,
    }))
  )
  const successTrend = halves
    ? (halves[1].succeeded / halves[1].requests -
        halves[0].succeeded / halves[0].requests) *
      100
    : null
  const weekOf = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })

  const stats = [
    {
      label: t("Members"),
      value: membersLoading ? undefined : memberCount,
      icon: Users,
    },
    {
      label: t("AI runs · 90d"),
      value: analyticsLoading ? undefined : requests,
      icon: Bot,
      series: runSeries,
      trend: halfOverHalfTrend(runSeries.map((point) => point.value)),
      formatPoint: (date: string) =>
        t("Week of {value0}", {
          value0: weekOf.format(new Date(`${date}T00:00:00Z`)),
        }),
    },
    {
      label: t("Success rate"),
      value: analyticsLoading ? undefined : successRate,
      icon: ShieldCheck,
      suffix: "%",
      trend: successTrend,
      trendUnit: "points" as const,
    },
    { label: t("Connected tools"), value: enabledServers, icon: Plug },
  ]

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <Card.Content className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar name={organization.name} shape="square" size="xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-semibold tracking-tight">
                {organization.name}
              </h2>
              <Badge size="sm" variant="secondary">
                {t("Current workspace")}
              </Badge>
              <Badge size="sm" variant="outline">
                {organization.role || "member"}
              </Badge>
            </div>
            <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
              {organization.slug}
            </p>
          </div>
          {canManage && (
            <Button onClick={onRename} size="sm" variant="outline">
              <Pencil data-icon="inline-start" /> {t("Rename")}
            </Button>
          )}
        </Card.Content>
      </Card>

      <div className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">
        {stats.map((stat) => (
          <StatCard
            key={stat.label}
            format={{ notation: "compact", maximumFractionDigits: 1 }}
            formatPoint={stat.formatPoint}
            icon={stat.icon}
            series={stat.series}
            suffix={stat.suffix}
            title={stat.label}
            trend={stat.trend}
            trendUnit={stat.trendUnit}
            value={stat.value}
          />
        ))}
      </div>

      <div className="grid items-start gap-5 @5xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
        {canManage && (
          <WorkspaceActivity analytics={analytics} loading={analyticsLoading} />
        )}
        <Frame>
          <Frame.Header>
            <Frame.Title>{t("Workspace stack")}</Frame.Title>
            <Frame.Description>
              {t("Connected capacity at a glance.")}
            </Frame.Description>
          </Frame.Header>
          <Frame.Panel>
            {[
              {
                label: t("Endpoints enabled"),
                value: enabledEndpoints,
                total: endpoints.length,
                icon: Cpu,
              },
              {
                label: t("MCP servers enabled"),
                value: enabledServers,
                total: mcpServers.length,
                icon: Plug,
              },
            ].map(({ label, value, total, icon: Icon }) => (
              <Frame.Row key={label}>
                <Frame.Media>
                  <Icon aria-hidden="true" />
                </Frame.Media>
                <Frame.Content>
                  <Frame.Title as="p">{label}</Frame.Title>
                </Frame.Content>
                <Frame.Actions>
                  <Badge
                    size="sm"
                    variant={
                      value === total && total > 0 ? "success" : "outline"
                    }
                  >
                    {value} / {total}
                  </Badge>
                </Frame.Actions>
              </Frame.Row>
            ))}
          </Frame.Panel>
        </Frame>
      </div>
    </div>
  )
}
