'use client'

import type { JSX } from 'react'
import { Funnel, FunnelChart } from 'recharts'

import type { AgendaSummary } from '../../data/types.js'
import type { PanelStrings } from '../../i18n/strings.js'
import { type ChartConfig, ChartContainer } from '../../ui/chart.js'
import { shareText } from '../figureFormat.js'
import { FUNNEL_STAGES } from './palette.js'

/** One stage's row height, the same for the drawn stage and its label beside it. */
const ROW = 52
const config = {} satisfies ChartConfig

/**
 * The agenda's funnel: each stage drawn as a band as wide as its count, beside its name, its count and how many come
 * from the stage before («3 de 5», a percentage only on a base of 20 or more). The words live beside the drawing, in
 * text tokens: the drawing is decoration on top of them. An empty funnel draws nothing.
 */
export function StageFunnel({ funnel, strings }: { funnel: AgendaSummary['funnel']; strings: PanelStrings }): JSX.Element {
  const height = ROW * FUNNEL_STAGES.length
  const data = FUNNEL_STAGES.map(({ color, key, label }) => ({ fill: color, name: strings[label], value: funnel[key] }))
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6" data-testid="stage-funnel">
      {funnel.received > 0 ? (
        <ChartContainer aria-hidden className="aspect-auto w-full" config={config} style={{ height }}>
          <FunnelChart margin={{ bottom: 0, left: 0, right: 0, top: 0 }}>
            <Funnel data={data} dataKey="value" isAnimationActive={false} lastShapeType="rectangle" nameKey="name" stroke="var(--card)" strokeWidth={2} />
          </FunnelChart>
        </ChartContainer>
      ) : (
        <div aria-hidden className="rounded-md bg-muted" style={{ height }} />
      )}
      <ol className="grid" style={{ gridTemplateRows: `repeat(${FUNNEL_STAGES.length}, ${ROW}px)` }}>
        {FUNNEL_STAGES.map(({ key, label }, index) => {
          const before = FUNNEL_STAGES[index - 1]
          const share = before ? shareText(funnel[key], funnel[before.key], strings) : null
          return (
            <li className="flex min-w-0 flex-col justify-center" key={key}>
              <span className="flex items-baseline gap-2 text-sm">
                <span className="truncate">{strings[label]}</span>
                <span className="font-medium tabular-nums">{funnel[key]}</span>
              </span>
              {share && <span className="text-xs text-muted-foreground tabular-nums">{share}</span>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
