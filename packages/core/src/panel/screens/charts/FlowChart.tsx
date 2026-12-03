'use client'

import type { JSX } from 'react'
import { Sankey } from 'recharts'

import type { AgendaSummary, ContactStatus } from '../../data/types.js'
import { fill } from '../../i18n/fill.js'
import type { PanelLocale, PanelStrings } from '../../i18n/strings.js'
import { type ChartConfig, ChartContainer } from '../../ui/chart.js'
import { numberText } from '../figureFormat.js'
import { channelLabel } from '../contactFormat.js'
import { CONTACT_STATUSES, statusLabel } from '../StatusPill.js'
import { CHANNEL_COLORS, CHANNELS } from './palette.js'

type Flows = NonNullable<AgendaSummary['flows']>
type FlowNode = { color: string; name: string; side: 'channel' | 'status' }

const LABEL_GAP = 8
const config = {} satisfies ChartConfig

/** A node: its bar and, outside it in the text colour, its name and count. Channels to the left, statuses to the right. */
function Node(props: { height: number; locale: PanelLocale; payload: FlowNode & { value?: number }; width: number; x: number; y: number }): JSX.Element {
  const { height, locale, payload, width, x, y } = props
  const left = payload.side === 'channel'
  return (
    <g>
      <rect fill={payload.color} height={height} rx={2} width={width} x={x} y={y} />
      <text
        className="fill-foreground text-xs font-medium"
        dominantBaseline="middle"
        textAnchor={left ? 'end' : 'start'}
        x={left ? x - LABEL_GAP : x + width + LABEL_GAP}
        y={y + height / 2}
      >
        {`${payload.name} · ${numberText(payload.value ?? 0, locale)}`}
      </text>
    </g>
  )
}

/** A link: a band in its channel's colour, translucent so crossings stay readable. */
function Link(props: {
  linkWidth: number
  payload: { source: FlowNode }
  sourceControlX: number
  sourceX: number
  sourceY: number
  targetControlX: number
  targetX: number
  targetY: number
}): JSX.Element {
  const { linkWidth, payload, sourceControlX, sourceX, sourceY, targetControlX, targetX, targetY } = props
  return (
    <path
      d={`M${sourceX},${sourceY} C${sourceControlX},${sourceY} ${targetControlX},${targetY} ${targetX},${targetY}`}
      fill="none"
      stroke={payload.source.color}
      strokeOpacity={0.4}
      strokeWidth={Math.max(1, linkWidth)}
    />
  )
}

/**
 * Where each contact came in and where it is now: a flow from channel to status, one categorical colour per channel
 * (decision E). Every node names itself and its count, so no figure depends on colour. It keeps the width its longest
 * labels need and, on a phone, scrolls sideways inside its own region, which the keyboard reaches (`title` names it).
 */
export function FlowChart({ flows, locale, strings, title }: { flows: Flows; locale: PanelLocale; strings: PanelStrings; title: string }): JSX.Element {
  const channels = CHANNELS.filter((channel) => flows.some((flow) => flow.channel === channel && flow.count > 0))
  const statuses: ContactStatus[] = CONTACT_STATUSES.filter((status) => flows.some((flow) => flow.status === status && flow.count > 0))
  const nodes: FlowNode[] = [
    ...channels.map((channel) => ({ color: CHANNEL_COLORS[channel], name: channelLabel(channel, strings), side: 'channel' as const })),
    ...statuses.map((status) => ({ color: 'var(--muted-foreground)', name: statusLabel(status, strings), side: 'status' as const })),
  ]
  const links = flows
    .filter((flow) => flow.count > 0)
    .map((flow) => ({ source: channels.indexOf(flow.channel), target: channels.length + statuses.indexOf(flow.status), value: flow.count }))
  return (
    <div
      aria-label={fill(strings.chartScrollLabel, { title })}
      className="overflow-x-auto rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      data-testid="flow-scroll"
      role="region"
      tabIndex={0}
    >
      <div className="min-w-[640px]">
        <ChartContainer className="aspect-auto h-64 w-full" config={config} data-testid="flow-chart">
          <Sankey
            data={{ links, nodes }}
            link={(props) => <Link {...(props as unknown as Parameters<typeof Link>[0])} />}
            margin={{ bottom: 8, left: 140, right: 180, top: 8 }}
            node={(props) => <Node {...(props as unknown as Parameters<typeof Node>[0])} locale={locale} />}
            nodePadding={14}
            nodeWidth={10}
            sort={false}
          />
        </ChartContainer>
      </div>
    </div>
  )
}
