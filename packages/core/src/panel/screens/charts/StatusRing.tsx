'use client'

import type { JSX } from 'react'
import { Pie, PieChart } from 'recharts'

import type { ContactStatus, StatusCounts } from '../../data/types.js'
import type { PanelLocale, PanelStrings } from '../../i18n/strings.js'
import { type ChartConfig, ChartContainer } from '../../ui/chart.js'
import { numberText } from '../figureFormat.js'
import { statusLabel } from '../StatusPill.js'
import { CLOSED_COLOR, STAGE_COLORS } from './palette.js'

/** The stage scale in the funnel's order, light to dark, and the closed tone for lost (decision E). */
const SEGMENTS: readonly { color: string; status: ContactStatus }[] = [
  { color: STAGE_COLORS[0], status: 'new' },
  { color: STAGE_COLORS[1], status: 'contacted' },
  { color: STAGE_COLORS[2], status: 'quoted' },
  { color: STAGE_COLORS[3], status: 'won' },
  { color: CLOSED_COLOR, status: 'lost' },
]

const config = {} satisfies ChartConfig

/**
 * Every contact by status, now: a thin ring with 2 px gaps between segments and the open contacts (new, contacted and
 * quoted) in the centre, beside a legend that names each status and its count, so no figure depends on colour.
 */
export function StatusRing({ counts, locale, strings }: { counts: StatusCounts; locale: PanelLocale; strings: PanelStrings }): JSX.Element {
  const open = counts.new + counts.contacted + counts.quoted
  const total = SEGMENTS.reduce((sum, { status }) => sum + counts[status], 0)
  const segments =
    total === 0
      ? [{ fill: 'var(--muted)', name: 'empty', value: 1 }]
      : SEGMENTS.filter(({ status }) => counts[status] > 0).map(({ color, status }) => ({ fill: color, name: status, value: counts[status] }))
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative size-40 shrink-0">
        {/* Hidden from assistive technology (the list beside it says the same): no keyboard stop of the chart library inside it. */}
        <ChartContainer aria-hidden className="aspect-square size-40" config={config} initialDimension={{ height: 160, width: 160 }}>
          <PieChart accessibilityLayer={false} margin={{ bottom: 0, left: 0, right: 0, top: 0 }}>
            <Pie
              data={segments}
              dataKey="value"
              endAngle={-270}
              innerRadius={66}
              isAnimationActive={false}
              nameKey="name"
              outerRadius={78}
              rootTabIndex={-1}
              startAngle={90}
              stroke="var(--card)"
              strokeWidth={total === 0 || segments.length === 1 ? 0 : 2}
            />
          </PieChart>
        </ChartContainer>
        <div className="absolute inset-0 grid place-content-center text-center" data-testid="status-ring-open">
          <span className="font-serif text-4xl leading-none tabular-nums">{numberText(open, locale)}</span>
          <span className="text-xs text-muted-foreground">{strings.ringOpen}</span>
        </div>
      </div>
      <ul aria-label={strings.ringLabel} className="flex min-w-36 flex-1 flex-col gap-3 text-sm">
        {SEGMENTS.map(({ color, status }) => (
          <li className="flex items-center gap-2" key={status}>
            <span aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: color }} />
            <span>{statusLabel(status, strings)}</span>
            <span className="ml-auto font-medium tabular-nums">{numberText(counts[status], locale)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
