"use client"

import NumberFlow, { type Format } from "@number-flow/react"
import { ArrowDownRight, ArrowUpRight } from "lucide-react"
import type { ComponentType, ReactNode } from "react"

import { useNumberFlowElementReady } from "@/components/charts/chart-stat-flow"
import { AreaSparkline, useSparklineHover } from "@/components/charts/sparkline"
import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Card } from "@/components/panelui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/** One point of a stat card's sparkline, usually a UTC day (`YYYY-MM-DD`). */
export type StatCardPoint = { date: string; value: number }

type StatCardProps = {
  title: string
  /** `undefined` while loading, `null` when there is nothing to show. */
  value: number | null | undefined
  /** Shown under the value, e.g. the period it covers. */
  caption?: string
  format?: Format
  suffix?: string
  /** Percent change against the previous period. */
  trend?: number | null
  /** Rising is bad for this metric (latency, errors), so colour it red. */
  invertTrend?: boolean
  /** `points` shows the trend as a change in percentage points (for rates). */
  trendUnit?: "percent" | "points"
  /** Daily values; hovering one shows that day in the card. */
  series?: StatCardPoint[]
  color?: string
  /** Labels a hovered point; defaults to its UTC day. */
  formatPoint?: (date: string) => string
  icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  /** Extra content under the value, such as a progress bar. */
  children?: ReactNode
  className?: string
}

/**
 * The app's stat card: a NumberFlow value with a trend badge and, when there
 * is a daily series, an area sparkline bled to the card edges. Hovering the
 * sparkline swaps the headline for that day's value.
 */
export function StatCard({
  title,
  value,
  caption,
  format,
  suffix,
  trend,
  invertTrend = false,
  trendUnit = "percent",
  series,
  color = "var(--chart-1)",
  formatPoint,
  icon: Icon,
  children,
  className,
}: StatCardProps) {
  const { locale } = useTranslations()
  const numberFlowReady = useNumberFlowElementReady()
  const hover = useSparklineHover<StatCardPoint>()
  // A handful of points does not read as a trend, so short series are left out.
  const hasSeries = Boolean(series && series.length >= 4)
  const hovered = hasSeries ? hover.datum : null
  const shownValue = hovered ? hovered.value : value
  const shownCaption = hovered
    ? formatPoint
      ? formatPoint(hovered.date)
      : new Intl.DateTimeFormat(locale, {
          day: "numeric",
          month: "short",
          timeZone: "UTC",
        }).format(new Date(`${hovered.date}T00:00:00Z`))
    : caption
  const showTrend = trend != null && Number.isFinite(trend) && !hovered

  return (
    <Card
      className={cn(
        "flex h-full min-w-0 flex-col gap-0 overflow-hidden py-0",
        className
      )}
    >
      <div className="flex flex-col gap-3 p-4">
        <p
          className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground"
          title={title}
        >
          {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
          <span className="truncate">{title}</span>
        </p>
        <span className="text-3xl leading-none font-semibold tracking-tight tabular-nums">
          {shownValue === undefined ? (
            <Skeleton className="h-[1em] w-20" />
          ) : shownValue === null ? (
            "—"
          ) : numberFlowReady ? (
            <NumberFlow
              format={format}
              locales={locale}
              suffix={suffix}
              value={shownValue}
            />
          ) : (
            `${new Intl.NumberFormat(locale, format).format(shownValue)}${suffix ?? ""}`
          )}
        </span>
        {(shownCaption || showTrend) && (
          <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {showTrend && (
              <TrendBadge value={trend} invert={invertTrend} unit={trendUnit} />
            )}
            {shownCaption && <span>{shownCaption}</span>}
          </div>
        )}
        {children}
      </div>
      {hasSeries && series && (
        <div className="mt-auto h-14 w-full">
          <AreaSparkline
            aria-label={title}
            color={color}
            crosshair="gradient"
            data={series}
            dataKey="value"
            fillOpacity={0.3}
            height={56}
            padding={{ top: 4, right: 0, bottom: 0, left: 0 }}
            strokeWidth={1.75}
            yDomain={[0, undefined]}
            {...hover.sparklineProps}
          />
        </div>
      )}
    </Card>
  )
}

function TrendBadge({
  value,
  invert,
  unit,
}: {
  value: number
  invert: boolean
  unit: "percent" | "points"
}) {
  const { locale, t } = useTranslations()
  const rising = value >= 0
  const good = invert ? !rising : rising
  const Arrow = rising ? ArrowUpRight : ArrowDownRight
  return (
    <Badge
      size="sm"
      title={t("Compared with the first half of the period")}
      variant={
        Math.abs(value) < 0.5 ? "secondary" : good ? "success" : "destructive"
      }
    >
      <Arrow aria-hidden className="size-3" />
      {new Intl.NumberFormat(locale, {
        maximumFractionDigits: Math.abs(value) < 10 ? 1 : 0,
        signDisplay: "exceptZero",
      }).format(value)}
      {unit === "points" ? ` ${t("pp")}` : "%"}
    </Badge>
  )
}

/** Request-weighted figures of one half of a window, for rate and latency trends. */
export type RequestHalf = {
  requests: number
  succeeded: number
  /** Sum of each day's average latency times its requests. */
  latencyWeight: number
}

/**
 * Splits daily request figures into the first and second half of the window,
 * or `null` when either half has too few requests to compare rates.
 */
export function requestHalves(
  days: Array<{
    requests: number
    succeeded: number
    averageLatencyMs: number
  }>,
  minimumRequests = 10
): [RequestHalf, RequestHalf] | null {
  const middle = Math.floor(days.length / 2)
  const sum = (part: typeof days): RequestHalf =>
    part.reduce(
      (total, day) => ({
        requests: total.requests + day.requests,
        succeeded: total.succeeded + day.succeeded,
        latencyWeight:
          total.latencyWeight + day.averageLatencyMs * day.requests,
      }),
      { requests: 0, succeeded: 0, latencyWeight: 0 }
    )
  const halves: [RequestHalf, RequestHalf] = [
    sum(days.slice(0, middle)),
    sum(days.slice(days.length - middle)),
  ]
  return halves.every((half) => half.requests >= minimumRequests)
    ? halves
    : null
}

/**
 * Percent change of the second half of a series against the first half, or
 * `null` when the first half is too sparse to compare against (a mostly idle
 * start turns any activity into a meaningless four-digit jump).
 */
export function halfOverHalfTrend(
  values: number[],
  mode: "sum" | "mean" = "sum"
): number | null {
  if (values.length < 4) return null
  const middle = Math.floor(values.length / 2)
  const first = values.slice(0, middle)
  const second = values.slice(values.length - middle)
  if (first.filter((value) => value > 0).length < first.length / 3) return null
  const aggregate = (part: number[]) => {
    const sum = part.reduce((total, value) => total + value, 0)
    return mode === "sum" ? sum : sum / part.length
  }
  const before = aggregate(first)
  if (before === 0) return null
  const change = ((aggregate(second) - before) / before) * 100
  return Math.abs(change) > 500 ? null : change
}

/** Sums daily points into weeks (ending on the last day), for smoother sparklines. */
export function weeklyPoints(points: StatCardPoint[]): StatCardPoint[] {
  const weeks: StatCardPoint[] = []
  for (let end = points.length; end > 0; end -= 7) {
    const chunk = points.slice(Math.max(0, end - 7), end)
    weeks.unshift({
      date: chunk[0].date,
      value: chunk.reduce((sum, point) => sum + point.value, 0),
    })
  }
  return weeks
}
