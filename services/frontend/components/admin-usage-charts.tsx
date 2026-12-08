"use client"

import { curveMonotoneX } from "d3-shape"

import {
  useTranslations,
  useTranslatedConfig,
} from "@/components/locale-provider"
import { Area } from "@/components/charts/area-chart"
import { ComposedChart } from "@/components/charts/composed-chart"
import { Grid } from "@/components/charts/grid"
import {
  Legend,
  LegendItem,
  LegendLabel,
  LegendMarker,
} from "@/components/charts/legend"
import { Line } from "@/components/charts/line-chart"
import { ChartTooltip } from "@/components/charts/tooltip"
import { XAxis } from "@/components/charts/x-axis"
import { YAxis } from "@/components/charts/y-axis"
import { UsageBarChart } from "@/components/usage-bar-chart"
import { adminChartDays, type AnalyticsRange } from "@/lib/admin-chart-data"
import type { AdminAnalyticsResponse } from "@/lib/types"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

type SeriesConfig = Record<string, { label: string; color: string }>

const requestConfigMessages: SeriesConfig = {
  succeeded: { label: "Successful", color: "var(--chart-1)" },
  failed: { label: "Errors", color: "var(--destructive)" },
  cancelled: { label: "Cancelled", color: "var(--chart-4)" },
}

const tokenConfigMessages: SeriesConfig = {
  inputTokens: { label: "Input tokens", color: "var(--chart-2)" },
  outputTokens: { label: "Output tokens", color: "var(--chart-1)" },
}

const latencyConfigMessages: SeriesConfig = {
  averageLatencyMs: { label: "Average latency", color: "var(--chart-5)" },
  toolCalls: { label: "Tool calls", color: "var(--chart-4)" },
}

function compactNumber(
  value: number | string | null | undefined,
  locale = "en"
) {
  if (value == null) return "—"
  const numericValue = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(numericValue)) return "—"
  return new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(numericValue)
}

function formatDay(value: string, locale: string) {
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
  }).format(date)
}

function chartData(
  analytics: AdminAnalyticsResponse,
  locale: string,
  range?: AnalyticsRange
) {
  return adminChartDays(analytics.timeSeries, range).map((item) => ({
    ...item,
    // Local midnight, so the time axis does not shift the day west of UTC.
    date: new Date(`${item.date}T00:00:00`),
    label: formatDay(item.date, locale),
    inputTokens: item.inputTokens ?? 0,
    outputTokens: item.outputTokens ?? 0,
    averageLatencyMs:
      item.averageLatencyMs === null ? null : Math.round(item.averageLatencyMs),
  }))
}

function SeriesLegend({ config }: { config: SeriesConfig }) {
  return (
    <Legend
      className="mt-3 flex-row flex-wrap justify-center gap-x-4 gap-y-1"
      items={Object.values(config).map((item) => ({ ...item, value: 0 }))}
    >
      <LegendItem className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <LegendMarker />
        <LegendLabel />
      </LegendItem>
    </Legend>
  )
}

export function AdminUsageCharts({
  analytics,
  showLatency = false,
  range,
}: {
  analytics: AdminAnalyticsResponse | null
  showLatency?: boolean
  range?: AnalyticsRange
}) {
  const requestConfig = useTranslatedConfig(requestConfigMessages)
  const tokenConfig = useTranslatedConfig(tokenConfigMessages)
  const latencyConfig = useTranslatedConfig(latencyConfigMessages)

  const { t, locale } = useTranslations()

  if (!analytics || analytics.timeSeries.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("Usage trends")}</CardTitle>
          <CardDescription>
            {t("Charts will appear once the platform has recorded chat runs.")}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex min-h-56 items-center justify-center text-sm text-muted-foreground">
          {t("No activity for this period.")}
        </CardContent>
      </Card>
    )
  }

  const data = chartData(analytics, locale, range)
  const labels = data.map((item) => item.label)
  const hasTokens = analytics.summary.totalTokens != null
  const compact = (value: number) => compactNumber(value, locale)

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t("Request outcomes")}</CardTitle>
          <CardDescription>
            {t("Successful, failed, and cancelled runs by UTC day.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ComposedChart
            className="h-64"
            data={data}
            margin={{ top: 12, right: 12, bottom: 32, left: 44 }}
          >
            <Grid horizontal numTicksRows={4} />
            <Area
              curve={curveMonotoneX}
              dataKey="succeeded"
              fill={requestConfig.succeeded.color}
              stroke={requestConfig.succeeded.color}
              strokeWidth={2}
            />
            <Line
              curve={curveMonotoneX}
              dataKey="failed"
              stroke={requestConfig.failed.color}
              strokeWidth={2}
            />
            <Line
              curve={curveMonotoneX}
              dataKey="cancelled"
              stroke={requestConfig.cancelled.color}
              strokeWidth={2}
            />
            <XAxis labels={labels} numTicks={6} />
            <YAxis formatValue={compact} numTicks={4} />
            <ChartTooltip
              dateLabels={labels}
              rows={(point) =>
                Object.entries(requestConfig).map(([key, item]) => ({
                  ...item,
                  value: compact(Number(point[key] ?? 0)),
                }))
              }
            />
          </ComposedChart>
          <SeriesLegend config={requestConfig} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("Token consumption")}</CardTitle>
          <CardDescription>
            {t("Input and output tokens reported by configured providers.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {hasTokens ? (
            <UsageBarChart
              aspectRatio="2 / 1"
              data={data}
              formatValue={compact}
              label={t("Token consumption")}
              legend
              maxLabels={6}
              series={Object.entries(tokenConfig).map(([key, item]) => ({
                key,
                ...item,
              }))}
              stacked
              xDataKey="label"
            />
          ) : (
            <div className="flex min-h-56 items-center justify-center text-sm text-muted-foreground">
              {t("Token telemetry is unavailable for this period.")}
            </div>
          )}
        </CardContent>
      </Card>

      {showLatency && (
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>{t("Latency and tool calls")}</CardTitle>
            <CardDescription>
              {t("Average completed-run latency and tool activity by UTC day.")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ComposedChart
              className="h-64"
              data={data}
              margin={{ top: 12, right: 52, bottom: 32, left: 60 }}
            >
              <Grid horizontal numTicksRows={4} yAxisId="latency" />
              <Line
                connectNulls={false}
                curve={curveMonotoneX}
                dataKey="averageLatencyMs"
                stroke={latencyConfig.averageLatencyMs.color}
                strokeWidth={2}
                yAxisId="latency"
              />
              <Line
                curve={curveMonotoneX}
                dataKey="toolCalls"
                stroke={latencyConfig.toolCalls.color}
                strokeWidth={2}
                yAxisId="tools"
              />
              <XAxis labels={labels} numTicks={6} />
              <YAxis
                formatValue={(value) => `${compact(value)} ms`}
                numTicks={4}
                yAxisId="latency"
              />
              <YAxis
                formatValue={compact}
                numTicks={4}
                orientation="right"
                yAxisId="tools"
              />
              <ChartTooltip
                dateLabels={labels}
                rows={(point) => [
                  {
                    ...latencyConfig.averageLatencyMs,
                    value:
                      point.averageLatencyMs == null
                        ? "—"
                        : `${compact(Number(point.averageLatencyMs))} ms`,
                  },
                  {
                    ...latencyConfig.toolCalls,
                    value: compact(Number(point.toolCalls ?? 0)),
                  },
                ]}
              />
            </ComposedChart>
            <SeriesLegend config={latencyConfig} />
          </CardContent>
        </Card>
      )}
    </div>
  )
}

export { compactNumber }
