'use client'

import { type JSX, lazy, type ReactNode, Suspense } from 'react'

import { Skeleton } from '../../ui/skeleton.js'
import { cn } from '../../../utilities/ui.js'

// The chart library loads only when a chart is drawn, never with the panel's first load: every view of the panel is
// bundled into the engine's one admin route, so a chart imported directly would weigh on every screen.
export const AreaTrendChart = lazy(() => import('./AreaTrendChart.js').then((m) => ({ default: m.AreaTrendChart })))
export const FlowChart = lazy(() => import('./FlowChart.js').then((m) => ({ default: m.FlowChart })))
export const StageFunnel = lazy(() => import('./StageFunnel.js').then((m) => ({ default: m.StageFunnel })))
export const StatusRing = lazy(() => import('./StatusRing.js').then((m) => ({ default: m.StatusRing })))

/** A placeholder the size of the chart it waits for, so nothing moves when the chart arrives. */
export function ChartSlot({ children, height }: { children: ReactNode; height: string }): JSX.Element {
  return <Suspense fallback={<Skeleton className={cn('w-full', height)} data-testid="chart-loading" />}>{children}</Suspense>
}
