'use client'

import type { JSX } from 'react'
import { Funnel, FunnelChart } from 'recharts'

import type { AgendaSummary } from '../../data/types.js'
import type { PanelLocale, PanelStrings } from '../../i18n/strings.js'
import { type ChartConfig, ChartContainer } from '../../ui/chart.js'
import { numberText, shareText } from '../figureFormat.js'
import { FUNNEL_STAGES } from './palette.js'

/** One stage's row height, the same for the drawn stage and its label beside it. */
const ROW = 52
const config = {} satisfies ChartConfig

/**
 * The agenda's funnel: each stage drawn as a band as wide as its count, beside its name, its count and how many come
 * from the stage before («3 de 5», a percentage only on a base of 20 or more). The words live beside the drawing, in
 * text tokens: the drawing is decoration on top of them. The words take the width they need and the drawing the rest,
 * so no label is cut on a phone. An empty funnel draws nothing.
 */
export function StageFunnel({
  funnel,
  locale,
  strings,
}: {
  funnel: AgendaSummary['funnel']
  locale: PanelLocale
  strings: PanelStrings
}): JSX.Element {
  const height = ROW * FUNNEL_STAGES.length
  const data = FUNNEL_STAGES.map(({ color, key, label }) => ({ fill: color, name: strings[label], value: funnel[key] }))
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-6" data-testid="stage-funnel">
      {funnel.received > 0 ? (
        // Hidden from assistive technology (the stages are written beside it): no keyboard stop of the chart library inside it.
        <ChartContainer aria-hidden className="aspect-auto w-full" config={config} style={{ height }}>
          <FunnelChart accessibilityLayer={false} margin={{ bottom: 0, left: 0, right: 0, top: 0 }}>
            <Funnel data={data} dataKey="value" isAnimationActive={false} lastShapeType="rectangle" nameKey="name" stroke="var(--card)" strokeWidth={2} />
          </FunnelChart>
        </ChartContainer>
      ) : (
        <div aria-hidden className="rounded-md bg-muted" style={{ height }} />
      )}
      <ol aria-label={strings.summaryFunnelTitle} className="grid" style={{ gridTemplateRows: `repeat(${FUNNEL_STAGES.length}, ${ROW}px)` }}>
        {FUNNEL_STAGES.map(({ key, label }, index) => {
          const before = FUNNEL_STAGES[index - 1]
          const share = before ? shareText(funnel[key], funnel[before.key], strings, locale) : null
          return (
            <li className="flex flex-col justify-center whitespace-nowrap" key={key}>
              <span className="flex items-baseline gap-2 text-sm">
                <span>{strings[label]}</span>
                <span className="font-medium tabular-nums">{numberText(funnel[key], locale)}</span>
              </span>
              {share && <span className="text-xs text-muted-foreground tabular-nums">{share}</span>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
