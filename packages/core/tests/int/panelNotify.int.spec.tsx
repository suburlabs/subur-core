// core/packages/core/tests/int/panelNotify.int.spec.tsx — one toast system in the panel: our screens raise toasts through the
// engine's own toast function (`useNotify`), and that function feeds the container the engine mounts on every admin page.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'

import { type PanelNotifier, useNotify } from '../../src/panel/screens/notify.js'
import { PanelContent } from '../../src/panel/shell/PanelContent.js'

const engineToast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }))
vi.mock('@payloadcms/ui', () => ({ toast: engineToast }))

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const occurrences = (text: string, needle: string) => text.split(needle).length - 1

/** Renders a screen and hands back the notifier it sees. */
async function notifierOf(wrap: (screen: React.ReactNode) => React.ReactNode) {
  let notify: PanelNotifier | null = null
  function Screen() {
    notify = useNotify()
    return null
  }
  const root = createRoot(document.createElement('div'))
  await act(async () => root.render(wrap(<Screen />)))
  await act(async () => root.unmount())
  return notify!
}

describe('panel notifier', () => {
  it('engine-toast: the engine\'s toast function and the container its root provider mounts are one copy of the toast library', () => {
    // The engine's client entry is one bundle: it exports `toast` and `RootProvider`, carries the toast library inside it
    // (one copy, no import of the package) and its root provider's container is that copy's toaster. So a toast raised through
    // the exported function lands in the container on every admin page (checked in the browser at the visual gate).
    const bundle = readFileSync(createRequire(path.join(PKG, 'package.json')).resolve('@payloadcms/ui'), 'utf8')
    expect(bundle).toMatch(/\bas toast\b/)
    expect(bundle).toMatch(/\bas RootProvider\b/)
    expect(bundle).not.toMatch(/from\s*["']sonner["']/)
    // The library's own stylesheet and its toaster element are written once per copy.
    expect(occurrences(bundle, ':where([data-sonner-toaster][dir="ltr"])')).toBe(1)
    expect(occurrences(bundle, '"data-sonner-toaster"')).toBe(1)
    expect(occurrences(bundle, 'className:"payload-toast-container"')).toBe(1)
    // The engine's toasts are unstyled by the library and carry the engine's class names; the action is the library's
    // `[data-button]`. panel-engine.css styles all of them (a success in the panel's colours, an action that never wraps).
    expect(bundle).toMatch(/classNames:\{closeButton:"payload-toast-close-button"[^}]*success:"toast-success"[^}]*toast:"payload-toast-item"[^}]*\},unstyled:!0/)
    expect(bundle).toContain('"data-button":!0')
  })

  it('our screens\' toasts go through the engine\'s function, with the action', async () => {
    const notify = await notifierOf((screen) => <PanelContent>{screen}</PanelContent>)
    const undo = vi.fn()
    notify.success('Contacte arxivat', { action: { label: 'Desfés', onClick: undo } })
    expect(engineToast.success).toHaveBeenCalledWith('Contacte arxivat', { action: { label: 'Desfés', onClick: undo } })
    notify.success('Desat')
    expect(engineToast.success).toHaveBeenLastCalledWith('Desat', undefined)
    notify.error('No s\'ha pogut desar')
    expect(engineToast.error).toHaveBeenCalledWith('No s\'ha pogut desar')
  })

  it('outside the panel\'s frame the notifier is a no-op, never a crash', async () => {
    engineToast.success.mockClear()
    const notify = await notifierOf((screen) => screen)
    expect(() => notify.success('x')).not.toThrow()
    expect(() => notify.error('x')).not.toThrow()
    expect(engineToast.success).not.toHaveBeenCalled()
  })
})
