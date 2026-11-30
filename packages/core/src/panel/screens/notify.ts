'use client'
import { createContext, useContext } from 'react'

/** How our screens raise a toast. The shell provides it with the engine's own toast function: one toast system in the panel. */
export type PanelNotifier = {
  error(message: string): void
  success(message: string, options?: { action?: { label: string; onClick: () => void } }): void
}

const NOOP: PanelNotifier = { error: () => {}, success: () => {} }

/** Outside the panel's frame (a test, a screen rendered on its own) there is no provider: toasts are dropped, nothing breaks. */
export const PanelNotifierContext = createContext<PanelNotifier>(NOOP)

export function useNotify(): PanelNotifier {
  return useContext(PanelNotifierContext)
}
