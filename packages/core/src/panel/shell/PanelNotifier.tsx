'use client'
import { toast } from '@payloadcms/ui'
import type { JSX, ReactNode } from 'react'

import { type PanelNotifier, PanelNotifierContext } from '../screens/notify.js'

/** Toasts from our screens go through the engine's toast function, so they show in the container the engine already mounts. */
const ENGINE_NOTIFIER: PanelNotifier = {
  error: (message) => {
    toast.error(message)
  },
  success: (message, options) => {
    toast.success(message, options?.action ? { action: options.action } : undefined)
  },
}

export function PanelNotifierProvider({ children }: { children: ReactNode }): JSX.Element {
  return <PanelNotifierContext.Provider value={ENGINE_NOTIFIER}>{children}</PanelNotifierContext.Provider>
}
