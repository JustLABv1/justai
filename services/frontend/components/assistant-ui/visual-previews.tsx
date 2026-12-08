"use client"

import { useEffect, useMemo, useState } from "react"
import { curveMonotoneX } from "d3-shape"

import { Area, AreaChart } from "@/components/charts/area-chart"
import { Grid } from "@/components/charts/grid"
import {
  Legend,
  LegendItem,
  LegendLabel,
  LegendMarker,
} from "@/components/charts/legend"
import { Line, LineChart } from "@/components/charts/line-chart"
import { PieCenter } from "@/components/charts/pie-center"
import { PieChart } from "@/components/charts/pie-chart"
import { PieSlice } from "@/components/charts/pie-slice"
import { ChartTooltip } from "@/components/charts/tooltip"
import { XAxis } from "@/components/charts/x-axis"
import { YAxis } from "@/components/charts/y-axis"
import { UsageBarChart } from "@/components/usage-bar-chart"

import { useTranslations } from "@/components/locale-provider"
import { chartDates, parseChartSpec } from "@/lib/chart-spec"
import { cn } from "@/lib/utils"

const chartColors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
]

/** Renders Graphviz/DOT source to an <img>, so the SVG can never run scripts. */
export function GraphvizPreview({ code }: { code: string }) {
  const { t } = useTranslations()
  const [result, setResult] = useState<{
    code: string
    src?: string
  }>({ code: "" })

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const { instance } = await import("@viz-js/viz")
        const viz = await instance()
        const svg = viz.renderString(code, { format: "svg" })
        if (active) {
          setResult({
            code,
            src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
          })
        }
      } catch {
        if (active) setResult({ code })
      }
    })()
    return () => {
      active = false
    }
  }, [code])

  if (result.code !== code) {
    return (
      <p
        className="rounded-xl bg-muted/50 p-3 text-muted-foreground"
        role="status"
      >
        {t("Loading…")}
      </p>
    )
  }
  if (!result.src) {
    return (
      <p
        className="rounded-xl bg-destructive/10 p-3 text-destructive"
        role="alert"
      >
        {t("The diagram could not be rendered.")}
      </p>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={t("Diagram")}
      className="max-h-[32rem] w-full rounded-xl bg-white p-3"
      src={result.src}
    />
  )
}

/** Chart from the JSON of a ```chart block (see `lib/chart-spec.ts`). */
export function ChartPreview({ code }: { code: string }) {
  const { t } = useTranslations()
  const parsed = useMemo(() => parseChartSpec(code), [code])

  if (!parsed.ok) {
    return (
      <p
        className="rounded-xl bg-destructive/10 p-3 text-destructive"
        role="alert"
      >
        {t("This chart definition is not valid.")}
      </p>
    )
  }

  const { spec } = parsed
  const color = (index: number) => chartColors[index % chartColors.length]
  const series = spec.series.map((key, index) => ({
    key,
    label: key,
    color: color(index),
  }))
  const labels = spec.data.map((row) => String(row[spec.x]))
  // Lines and areas need a time axis; categories are drawn as bars instead.
  const dates =
    spec.type === "line" || spec.type === "area" ? chartDates(spec) : null
  const timeData = dates
    ? spec.data.map((row, index) => ({ ...row, date: dates[index] }))
    : []
  const format = (value: number) => value.toLocaleString()
  const legend = (items: Array<{ label: string; color: string }>) =>
    items.length > 1 && (
      <Legend
        className="mt-3 flex-row flex-wrap justify-center gap-x-4 gap-y-1"
        items={items.map((item) => ({ ...item, value: 0 }))}
      >
        <LegendItem className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <LegendMarker />
          <LegendLabel />
        </LegendItem>
      </Legend>
    )
  const timeChildren = (
    <>
      <Grid horizontal numTicksRows={4} />
      {series.map((item) =>
        spec.type === "area" ? (
          <Area
            curve={curveMonotoneX}
            dataKey={item.key}
            fill={item.color}
            key={item.key}
            stroke={item.color}
            strokeWidth={2}
          />
        ) : (
          <Line
            curve={curveMonotoneX}
            dataKey={item.key}
            key={item.key}
            stroke={item.color}
            strokeWidth={2}
          />
        )
      )}
      <XAxis labels={labels} numTicks={6} />
      <YAxis formatValue={format} numTicks={4} />
      <ChartTooltip
        dateLabels={labels}
        rows={(point) =>
          series.map((item) => ({
            color: item.color,
            label: item.label,
            value: format(Number(point[item.key] ?? 0)),
          }))
        }
      />
    </>
  )
  const timeMargin = { top: 12, right: 12, bottom: 32, left: 48 }
  const pieData = spec.data.map((row, index) => ({
    label: String(row[spec.x]),
    value: Number(row[spec.series[0]]),
    color: color(index),
  }))

  return (
    <figure className="rounded-xl bg-muted/30 p-3">
      {spec.title && (
        <figcaption className="mb-2 text-sm font-medium">
          {spec.title}
        </figcaption>
      )}
      {spec.type === "pie" ? (
        <div className="flex flex-col items-center">
          <PieChart data={pieData} innerRadius={70} size={260}>
            {pieData.map((slice, index) => (
              <PieSlice index={index} key={`${slice.label}-${index}`} />
            ))}
            <PieCenter defaultLabel={spec.series[0]} />
          </PieChart>
          {legend(pieData)}
        </div>
      ) : dates && spec.type === "area" ? (
        <>
          <AreaChart className="h-72" data={timeData} margin={timeMargin}>
            {timeChildren}
          </AreaChart>
          {legend(series)}
        </>
      ) : dates ? (
        <>
          <LineChart className="h-72" data={timeData} margin={timeMargin}>
            {timeChildren}
          </LineChart>
          {legend(series)}
        </>
      ) : (
        <UsageBarChart
          aspectRatio="2 / 1"
          data={spec.data}
          formatValue={format}
          label={spec.title ?? t("Chart")}
          legend
          series={series}
          xDataKey={spec.x}
        />
      )}
    </figure>
  )
}

/** Unified diff with added and removed lines highlighted. */
export function DiffPreview({ code }: { code: string }) {
  const lines = code.split("\n")
  return (
    <div className="max-h-96 overflow-auto rounded-xl bg-muted/50 py-2 font-mono text-xs leading-5">
      {lines.map((line, index) => (
        <div
          className={cn(
            "px-3 whitespace-pre",
            line.startsWith("+") && !line.startsWith("+++")
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : line.startsWith("-") && !line.startsWith("---")
                ? "bg-red-500/15 text-red-700 dark:text-red-300"
                : line.startsWith("@@")
                  ? "text-primary"
                  : /^(\+\+\+|---|diff |index )/.test(line)
                    ? "font-semibold text-muted-foreground"
                    : "text-foreground"
          )}
          key={index}
        >
          {line || " "}
        </div>
      ))}
    </div>
  )
}
