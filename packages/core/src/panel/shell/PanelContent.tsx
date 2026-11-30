import type { JSX, ReactNode } from 'react'

import { Toaster } from '../ui/sonner.js'

/**
 * The content of an own screen inside the engine's template. `data-panel` scopes the reset our shadcn components rely on.
 * The toast container is our own: the engine mounts one, but on another major version of the toast library, whose store
 * never sees a toast raised from our screens.
 */
export function PanelContent({ children }: { children: ReactNode }): JSX.Element {
  return (
    <div data-panel="">
      {children}
      <Toaster />
    </div>
  )
}
