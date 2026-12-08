"use client"

import { useEffect, useState } from "react"
import { Gauge } from "lucide-react"

import { useTranslations } from "@/components/locale-provider"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/panelui/card"
import { PageSection } from "@/components/ui/page"
import { Kpi } from "@/components/panelui/kpi"
import { Skeleton } from "@/components/ui/skeleton"
import { StatCard } from "@/components/stat-card"
import { UsageBarChart } from "@/components/usage-bar-chart"
import { api } from "@/lib/api"
import type { UsageDay } from "@/lib/usage"
import { useUsage } from "@/lib/use-usage"

/** The signed-in member's token use: this month so far, and day by day for the last 30 days. */
export function ProfileUsageSection() {
  const { t, locale } = useTranslations()
  const usage = useUsage()
  const [days, setDays] = useState<UsageDay[] | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .get<{ days: UsageDay[] }>("/api/v1/usage/history")
      .then((result) => {
        if (!cancelled) setDays(result.days)
      })
      .catch(() => {
        if (!cancelled) setDays([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  const number = new Intl.NumberFormat(locale)
  const compact = new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: 1,
  })
  const dayLabel = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
  const limit = usage?.monthlyTokenLimit ?? null
  const share =
    usage && limit ? Math.min(100, (usage.totalTokens / limit) * 100) : 0
  const resets = usage
    ? new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: "long",
        timeZone: "UTC",
      }).format(new Date(usage.periodEnd))
    : ""
  const chartData = (days ?? []).map((day) => ({
    name: dayLabel.format(new Date(`${day.date}T00:00:00Z`)),
    input: day.inputTokens,
    output: day.outputTokens,
  }))
  const tokenSeries = (days ?? []).map((day) => ({
    date: day.date,
    value: day.totalTokens,
  }))
  const requestSeries = (days ?? []).map((day) => ({
    date: day.date,
    value: day.requests,
  }))
  const activeDays = (days ?? []).filter((day) => day.totalTokens > 0).length
  const total30 = (days ?? []).reduce((sum, day) => sum + day.totalTokens, 0)

  return (
    <PageSection
      description={t("Tokens your conversations used, counted per month.")}
      title={t("Usage")}
    >
      {usage ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard
            color="var(--chart-1)"
            series={tokenSeries}
            title={t("Tokens this month")}
            value={usage.totalTokens}
          >
            {limit !== null ? (
              <>
                <Kpi.Progress
                  aria-label={t("Used of the monthly limit")}
                  className="mt-2 gap-0"
                  value={share}
                />
                <p className="text-xs text-muted-foreground">
                  {t("of {value0} · resets on {value1}", {
                    value0: number.format(limit),
                    value1: resets,
                  })}
                </p>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t("No limit · resets on {value0}", { value0: resets })}
              </p>
            )}
          </StatCard>
          <StatCard
            color="var(--chart-2)"
            series={requestSeries}
            title={t("Requests this month")}
            value={usage.requests}
          />
          <StatCard
            caption={t("Last 30 days")}
            title={t("Active days (last 30)")}
            value={days ? activeDays : undefined}
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton className="h-28 rounded-2xl" key={index} />
          ))}
        </div>
      )}
      <Card size="sm">
        <CardHeader>
          <CardTitle>{t("Tokens per day")}</CardTitle>
          <CardDescription>{t("Last 30 days")}</CardDescription>
          {total30 > 0 && (
            <CardAction>
              <span className="text-lg font-semibold tabular-nums">
                {compact.format(total30)}
              </span>
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          {days === null ? (
            <Skeleton className="h-56 rounded-xl" />
          ) : total30 === 0 ? (
            <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
              <Gauge aria-hidden="true" className="size-4" />
              {t("No usage in the last 30 days.")}
            </p>
          ) : (
            <UsageBarChart
              data={chartData}
              formatValue={(value) => compact.format(value)}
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
    </PageSection>
  )
}
