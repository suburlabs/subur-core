import type { JSX, ReactNode } from 'react'

import { PanelNotifierProvider } from './PanelNotifier.js'

/**
 * The content of an own screen inside the engine's template. `data-panel` scopes the reset our shadcn components rely on.
 * Our screens raise toasts with `useNotify()`, which this provides with the engine's toast function.
 */
export function PanelContent({ children }: { children: ReactNode }): JSX.Element {
  return (
    <div data-panel="">
      <PanelNotifierProvider>{children}</PanelNotifierProvider>
    </div>
  )
}
