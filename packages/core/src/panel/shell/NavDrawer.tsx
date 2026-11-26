'use client'
import { useNav } from '@payloadcms/ui'
import { XIcon } from 'lucide-react'
import { type ReactNode, useLayoutEffect } from 'react'

import { cn } from '../../utilities/ui.js'
import { Button } from '../ui/button.js'

// The engine's breakpoints (its window-info provider): `s` is the phone, `l` the widest it treats as a laptop.
const PHONE = '(max-width: 768px)'
const LAPTOP = '(max-width: 1440px)'
/** Whether the sidebar has had its first screen in this browser tab (the engine's navigation state outlives each screen). */
let openedOnce = false

/**
 * The navigation column of the engine's default template, holding our sidebar. Open and closed is the engine's own state
 * (`useNav`), toggled by the template's menu buttons; there is no second toggle. The <aside> carries the engine's `nav`
 * class because the template's grid shows and hides the column by it.
 *
 * One departure from the engine's defaults: the engine starts the navigation closed up to 1440px wide; the panel opens it
 * down to the phone breakpoint, where it folds into a full-width panel opened from the header's menu button.
 */
export function NavDrawer({ children, closeLabel }: { children: ReactNode; closeLabel: string }) {
  const { hydrated, navOpen, navRef, setNavOpen, shouldAnimate } = useNav()

  // The engine closes the navigation up to 1440px wide: on its first screen in the browser (on the sign-in page too) and
  // while its provider settles the breakpoints on a load, which ends when it turns animations on. The panel reopens it
  // then, before paint. Otherwise open and closed are the user's, through the engine's toggles, across screens.
  useLayoutEffect(() => {
    if (!hydrated) return
    const firstScreen = !openedOnce
    openedOnce = true
    if (navOpen || (shouldAnimate && !firstScreen)) return
    if (window.matchMedia(LAPTOP).matches && !window.matchMedia(PHONE).matches) setNavOpen(true)
  }, [hydrated, navOpen, setNavOpen, shouldAnimate])

  return (
    <aside
      className={cn('nav border-r border-sidebar-border', navOpen ? 'opacity-100' : 'opacity-0', shouldAnimate && 'transition-opacity')}
      data-panel=""
      inert={!navOpen}
    >
      <div className="relative h-full" ref={navRef}>
        <Button
          aria-label={closeLabel}
          className="absolute top-2 right-2 z-10 min-[769px]:hidden"
          onClick={() => setNavOpen(false)}
          size="icon"
          variant="ghost"
        >
          <XIcon />
        </Button>
        {children}
      </div>
    </aside>
  )
}
