import { MinusIcon, TrendingDownIcon, TrendingUpIcon } from 'lucide-react'
import type { JSX, ReactNode } from 'react'

import { Badge } from '../reui/badge.js'
import { IconTile } from '../reui/icon-tile.js'
import { Card, CardContent, CardDescription, CardHeader } from '../ui/card.js'
import type { TrendText } from './figureFormat.js'

/** The tile's colour: brand, muted, ok (done) or warm (needs attention). The label always says what the figure is. */
const TONES = {
  brand: 'text-panel-link',
  muted: 'text-muted-foreground',
  ok: 'text-panel-ok',
  warm: 'text-panel-warm',
} as const

/** The direction is in the sign and the icon as well as the colour. */
const TRENDS = {
  down: { icon: TrendingDownIcon, variant: 'secondary' },
  flat: { icon: MinusIcon, variant: 'secondary' },
  up: { icon: TrendingUpIcon, variant: 'success-light' },
} as const

/**
 * One figure: what it counts (and over which period), the number with its change beside it, and exactly one line of
 * explanation below (spec 4.5). `valueNote` is a short word next to the number («hores», «de 14 tancats»).
 */
export function StatCard({
  caption,
  icon,
  label,
  testId,
  tone = 'brand',
  trend,
  value,
  valueNote,
}: {
  caption: ReactNode
  icon: ReactNode
  label: string
  testId?: string
  tone?: keyof typeof TONES
  trend?: TrendText
  value: string
  valueNote?: string
}): JSX.Element {
  const change = trend ? TRENDS[trend.direction] : null
  return (
    <Card data-testid={testId}>
      <CardHeader className="flex items-center gap-2">
        <IconTile className={TONES[tone]} size="sm" variant="soft">
          {icon}
        </IconTile>
        <span className="font-medium">{label}</span>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-serif text-4xl leading-none tabular-nums">{value}</span>
          {valueNote && <span className="text-sm text-muted-foreground">{valueNote}</span>}
          {trend && change && (
            <Badge className="self-center tabular-nums" size="lg" variant={change.variant}>
              <change.icon aria-hidden />
              {trend.text}
            </Badge>
          )}
        </div>
        <CardDescription>{caption}</CardDescription>
      </CardContent>
    </Card>
  )
}
