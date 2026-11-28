import type { JSX, ReactNode } from 'react'

import { CardTitle } from '../ui/card.js'

/** A card's title on a screen: a level-2 heading under the screen's own title. */
export function BlockTitle({ children }: { children: ReactNode }): JSX.Element {
  return (
    <CardTitle aria-level={2} role="heading">
      {children}
    </CardTitle>
  )
}
