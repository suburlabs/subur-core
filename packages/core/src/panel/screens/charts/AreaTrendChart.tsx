'use client'

import { type JSX, useId } from 'react'
import { Area, AreaChart, CartesianGrid, type DotItemDotProps, XAxis, YAxis } from 'recharts'

import type { PanelLocale } from '../../i18n/strings.js'
import { type ChartConfig, ChartContainer, ChartTooltip } from '../../ui/chart.js'
import { numberText } from '../figureFormat.js'
import { AXIS_TICK } from './palette.js'

type Point = { label: string; value: number }
type Row = Point & { done: number | null; inProgress: boolean; open: number | null }

const config = { value: { color: 'var(--chart-1)' } } satisfies ChartConfig

/** The tooltip on hover: the period and its figure, in text tokens. */
function TrendTooltip({
  active,
  inProgressLabel,
  locale,
  payload,
  seriesLabel,
}: {
  active?: boolean
  inProgressLabel?: string
  locale: PanelLocale
  payload?: readonly { payload?: Row }[]
  seriesLabel: string
}): JSX.Element | null {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  return (
    <div className="grid min-w-32 gap-1 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
      <span className="font-medium text-foreground">{row.inProgress && inProgressLabel ? inProgressLabel : row.label}</span>
      <span className="flex justify-between gap-4 text-muted-foreground">
        {seriesLabel}
        <span className="font-medium text-foreground tabular-nums">{numberText(row.value, locale)}</span>
      </span>
    </div>
  )
}

/**
 * One series as an area: a soft gradient under the line, small dots (unless `dots` is false, for a long daily series),
 * a faint dashed grid and a tooltip. When `inProgressLabel` is given, the last point is a period still in progress: its
 * segment is dashed and unfilled, so a half-counted period does not read as a fall (decision F), and its tooltip says so
 * with that label.
 */
export function AreaTrendChart({
  data,
  dots = true,
  inProgressLabel,
  locale,
  seriesLabel,
}: {
  data: Point[]
  dots?: boolean
  inProgressLabel?: string
  locale: PanelLocale
  seriesLabel: string
}): JSX.Element {
  const gradient = `area-fill-${useId().replace(/:/g, '')}`
  const last = data.length - 1
  const inProgress = inProgressLabel !== undefined && last > 0
  const rows: Row[] = data.map((point, index) => ({
    ...point,
    done: inProgress && index === last ? null : point.value,
    inProgress: inProgress && index === last,
    open: inProgress && index >= last - 1 ? point.value : null,
  }))
  const openDot = ({ cx, cy, index }: DotItemDotProps) =>
    index === last && cx !== undefined && cy !== undefined ? (
      <circle cx={cx} cy={cy} fill="var(--card)" key="open" r={3.5} stroke="var(--color-value)" strokeDasharray="2 2" strokeWidth={2} />
    ) : (
      <g key={`none-${index}`} />
    )

  return (
    // The chart takes the keyboard (its arrow keys walk the points with the tooltip): it shows where the focus is.
    <ChartContainer
      className="aspect-auto h-56 w-full [&_.recharts-surface:focus-visible]:rounded-sm [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-solid [&_.recharts-surface:focus-visible]:outline-offset-2 [&_.recharts-surface:focus-visible]:outline-ring"
      config={config}
      data-testid="area-trend-chart"
    >
      <AreaChart data={rows} margin={{ bottom: 0, left: 0, right: 12, top: 12 }}>
        <defs>
          <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--color-value)" stopOpacity={0.28} />
            <stop offset="100%" stopColor="var(--color-value)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
        <XAxis axisLine={false} dataKey="label" interval="preserveStartEnd" minTickGap={16} tick={AXIS_TICK} tickLine={false} tickMargin={8} />
        <YAxis allowDecimals={false} axisLine={false} tick={AXIS_TICK} tickFormatter={(value: number) => numberText(value, locale)} tickLine={false} tickMargin={4} width="auto" />
        <ChartTooltip
          content={(props) => <TrendTooltip {...props} inProgressLabel={inProgressLabel} locale={locale} seriesLabel={seriesLabel} />}
          cursor={{ stroke: 'var(--muted-foreground)', strokeDasharray: '2 3' }}
        />
        <Area
          activeDot={{ fill: 'var(--card)', r: 5, stroke: 'var(--color-value)', strokeWidth: 2 }}
          dataKey="done"
          dot={dots ? { fill: 'var(--card)', r: 3, stroke: 'var(--color-value)', strokeWidth: 2 } : false}
          fill={`url(#${gradient})`}
          isAnimationActive={false}
          stroke="var(--color-value)"
          strokeWidth={2}
          type="monotone"
        />
        {inProgress && (
          <Area
            activeDot={false}
            dataKey="open"
            dot={openDot}
            fill="none"
            isAnimationActive={false}
            stroke="var(--color-value)"
            strokeDasharray="4 5"
            strokeOpacity={0.7}
            strokeWidth={2}
            type="monotone"
          />
        )}
      </AreaChart>
    </ChartContainer>
  )
}
