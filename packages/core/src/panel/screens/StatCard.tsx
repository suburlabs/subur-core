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

/** The direction is in the sign and the icon; the colour only adds whether it is the good one. */
const ICONS = { down: TrendingDownIcon, flat: MinusIcon, up: TrendingUpIcon } as const

/**
 * One figure: what it counts (and over which period), the number with its change beside it, and exactly one line of
 * explanation below (spec 4.5). `valueNote` is a short word next to the number («hores», «de 14 tancats»). `trendGood`
 * says which direction is good (`down` for a bounce rate): only a change that way takes the positive tone, any other
 * stays neutral. `aside` sits after them on the number's line: a link to what the figure leads to, for instance.
 * `titleExtra` sits at the right end of the title row: a short mark such as «Exemple».
 */
export function StatCard({
  aside,
  caption,
  icon,
  label,
  testId,
  titleExtra,
  tone = 'brand',
  trend,
  trendGood = 'up',
  value,
  valueNote,
}: {
  aside?: ReactNode
  caption: ReactNode
  icon: ReactNode
  label: string
  testId?: string
  titleExtra?: ReactNode
  tone?: keyof typeof TONES
  trend?: TrendText
  trendGood?: 'up' | 'down'
  value: string
  valueNote?: string
}): JSX.Element {
  const TrendIcon = trend ? ICONS[trend.direction] : null
  return (
    <Card data-testid={testId}>
      <CardHeader className="flex items-center gap-2">
        <IconTile className={TONES[tone]} size="sm" variant="soft">
          {icon}
        </IconTile>
        <span className="font-medium">{label}</span>
        {/* Into the card's right padding a little, so a long name and the mark still share one line. */}
        {titleExtra && <span className="ms-auto -me-3 shrink-0">{titleExtra}</span>}
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-serif text-4xl leading-none tabular-nums">{value}</span>
          {valueNote && <span className="text-sm text-muted-foreground">{valueNote}</span>}
          {trend && TrendIcon && (
            <Badge
              className="self-center tabular-nums"
              data-good={trend.direction === trendGood || undefined}
              size="lg"
              variant={trend.direction === trendGood ? 'success-light' : 'secondary'}
            >
              <TrendIcon aria-hidden />
              {trend.text}
            </Badge>
          )}
          {aside}
        </div>
        <CardDescription>{caption}</CardDescription>
      </CardContent>
    </Card>
  )
}
