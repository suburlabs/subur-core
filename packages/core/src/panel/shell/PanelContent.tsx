import type { JSX, ReactNode } from 'react'

/** The content of an own screen inside the engine's template. `data-panel` scopes the reset our shadcn components rely on. */
export function PanelContent({ children }: { children: ReactNode }): JSX.Element {
  return <div data-panel="">{children}</div>
}
