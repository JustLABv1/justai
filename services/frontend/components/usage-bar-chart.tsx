"use client"

import { Bar } from "@/components/charts/bar"
import { BarChart } from "@/components/charts/bar-chart"
import { BarXAxis } from "@/components/charts/bar-x-axis"
import { BarYAxis } from "@/components/charts/bar-y-axis"
import { Grid } from "@/components/charts/grid"
import {
  Legend,
  LegendItem,
  LegendLabel,
  LegendMarker,
} from "@/components/charts/legend"
import { ChartTooltip } from "@/components/charts/tooltip"
import { YAxis } from "@/components/charts/y-axis"
import { cn } from "@/lib/utils"

export type UsageBarSeries = {
  key: string
  label: string
  color: string
}

type UsageBarChartProps = {
  data: Array<Record<string, unknown>>
  /** Category key, drawn on the category axis and as the tooltip title. */
  xDataKey: string
  series: UsageBarSeries[]
  /** Accessible description of the chart. */
  label: string
  stacked?: boolean
  /** "horizontal" draws bars left to right with categories down the side. */
  orientation?: "vertical" | "horizontal"
  aspectRatio?: string
  className?: string
  legend?: boolean
  /** Most category labels to show along the axis. */
  maxLabels?: number
  formatValue?: (value: number) => string
}

/** Bklit bar chart with the axes, grid, tooltip and legend the app's usage charts share. */
export function UsageBarChart({
  data,
  xDataKey,
  series,
  label,
  stacked = false,
  orientation = "vertical",
  aspectRatio = "3 / 1",
  className,
  legend = false,
  maxLabels = 7,
  formatValue = (value) => value.toLocaleString(),
}: UsageBarChartProps) {
  const horizontal = orientation === "horizontal"
  return (
    <figure
      aria-label={label}
      className={cn("flex min-w-0 flex-col gap-3", className)}
    >
      <BarChart
        aspectRatio={aspectRatio}
        data={data}
        margin={
          horizontal
            ? { top: 8, right: 16, bottom: 8, left: 120 }
            : { top: 12, right: 8, bottom: 32, left: 44 }
        }
        orientation={horizontal ? "horizontal" : "vertical"}
        stacked={stacked}
        stackGap={stacked ? 2 : undefined}
        xDataKey={xDataKey}
      >
        <Grid
          fadeHorizontal={horizontal}
          horizontal={!horizontal}
          numTicksRows={4}
          vertical={horizontal}
        />
        {series.map((item) => (
          <Bar
            dataKey={item.key}
            fill={item.color}
            key={item.key}
            lineCap={3}
          />
        ))}
        {horizontal ? (
          <BarYAxis showAllLabels />
        ) : (
          <>
            <BarXAxis maxLabels={maxLabels} />
            <YAxis formatValue={formatValue} numTicks={4} />
          </>
        )}
        <ChartTooltip
          showCrosshair={!horizontal}
          rows={(point) =>
            series.map((item) => ({
              color: item.color,
              label: item.label,
              value: formatValue(Number(point[item.key] ?? 0)),
            }))
          }
        />
      </BarChart>
      {legend && series.length > 1 && (
        <Legend
          className="flex-row flex-wrap justify-center gap-x-4 gap-y-1"
          items={series.map((item) => ({
            label: item.label,
            color: item.color,
            value: 0,
          }))}
        >
          <LegendItem className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <LegendMarker />
            <LegendLabel />
          </LegendItem>
        </Legend>
      )}
    </figure>
  )
}
