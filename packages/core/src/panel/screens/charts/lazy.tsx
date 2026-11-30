'use client'

import { type ComponentProps, type JSX, lazy, type ReactNode, Suspense } from 'react'

import { Skeleton } from '../../ui/skeleton.js'
import { cn } from '../../../utilities/ui.js'

// The chart library loads only when a chart is drawn, never with the panel's first load: every view of the panel is
// bundled into the engine's one admin route, so a chart imported directly would weigh on every screen. The lazy charts
// are for client modules; a server one renders a function component such as `StatusRingChart`.
export const AreaTrendChart = lazy(() => import('./AreaTrendChart.js').then((m) => ({ default: m.AreaTrendChart })))
export const FlowChart = lazy(() => import('./FlowChart.js').then((m) => ({ default: m.FlowChart })))
export const StageFunnel = lazy(() => import('./StageFunnel.js').then((m) => ({ default: m.StageFunnel })))
const StatusRing = lazy(() => import('./StatusRing.js').then((m) => ({ default: m.StatusRing })))

/** A placeholder the size of the chart it waits for, so nothing moves when the chart arrives. */
export function ChartSlot({ children, height }: { children: ReactNode; height: string }): JSX.Element {
  return <Suspense fallback={<Skeleton className={cn('w-full', height)} data-testid="chart-loading" />}>{children}</Suspense>
}

/** The status ring, loaded lazily behind its placeholder: a client component the server can render. */
export function StatusRingChart(props: ComponentProps<typeof StatusRing>): JSX.Element {
  return (
    <ChartSlot height="h-40">
      <StatusRing {...props} />
    </ChartSlot>
  )
}
