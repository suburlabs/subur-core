// core/packages/core/tests/int/useKeepFocus.int.spec.tsx — the focus kept through a write that disables its own control
import { act, cleanup, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { useKeepFocus } from '../../src/panel/screens/useKeepFocus.js'

afterEach(cleanup)

/** A control that starts a write, a trigger to return to, and somewhere else focus could go meanwhile. */
function Harness({ onReady }: { onReady: (api: { finish: () => void; start: (target?: HTMLElement | null) => void }) => void }) {
  const [busy, setBusy] = useState(false)
  const keepFocus = useKeepFocus(busy)
  onReady({
    finish: () => setBusy(false),
    start: (target) => {
      keepFocus(target)
      setBusy(true)
    },
  })
  return (
    <>
      <button disabled={busy} type="button">
        trigger
      </button>
      <button type="button">item</button>
      <button type="button">elsewhere</button>
    </>
  )
}

function mount() {
  let api!: { finish: () => void; start: (target?: HTMLElement | null) => void }
  render(<Harness onReady={(given) => (api = given)} />)
  return { api, button: (name: string) => screen.getByRole('button', { name }) }
}

/** What the browser does to a focused control that goes away or becomes disabled (jsdom does not). */
const dropFocus = () => (document.activeElement as HTMLElement | null)?.blur()

describe('useKeepFocus', () => {
  it('gives the focus back to the element that had it once the write is over', () => {
    const { api, button } = mount()
    button('trigger').focus()
    act(() => api.start())
    dropFocus()
    act(() => api.finish())
    expect(document.activeElement).toBe(button('trigger'))
  })

  it('sends the focus to the given target when the control that started the write is gone (a popover item)', () => {
    const { api, button } = mount()
    button('item').focus()
    act(() => api.start(button('trigger')))
    dropFocus()
    act(() => api.finish())
    expect(document.activeElement).toBe(button('trigger'))
  })

  it('never takes the focus from where the person moved meanwhile', () => {
    const { api, button } = mount()
    button('trigger').focus()
    act(() => api.start())
    button('elsewhere').focus()
    act(() => api.finish())
    expect(document.activeElement).toBe(button('elsewhere'))
  })
})
