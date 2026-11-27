import { useCallback, useEffect, useRef } from 'react'

/**
 * Keeps the focus through a write that disables its own button. A focused button that becomes disabled drops the focus
 * to the page (the browser's focus fixup), so a keyboard user would start over from the top. Call the returned function
 * as the write starts; once `busy` is over, the element that had the focus (or the one given) gets it back, if it is still
 * on the page and nothing else took the focus meanwhile.
 */
export function useKeepFocus(busy: boolean): (target?: HTMLElement | null) => void {
  const focused = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const element = focused.current
    if (busy || !element) return
    focused.current = null
    const active = document.activeElement
    if (element.isConnected && (active === null || active === document.body)) element.focus()
  }, [busy])

  return useCallback((target?: HTMLElement | null) => {
    const active = document.activeElement
    focused.current = target !== undefined ? target : active instanceof HTMLElement && active !== document.body ? active : null
  }, [])
}
