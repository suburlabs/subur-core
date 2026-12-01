import type { JSX, ReactNode } from 'react'

import { cn } from '../../utilities/ui.js'

/** A cell of a screen's card grid that stretches its card to the row's height; `className` places it (its column span). */
export function GridCell({ children, className }: { children: ReactNode; className?: string }): JSX.Element {
  return <div className={cn('grid min-w-0 grid-cols-1', className)}>{children}</div>
}
