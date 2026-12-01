'use client'
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react'
import { type ComponentProps, createContext, type JSX, useCallback, useContext, useState, useSyncExternalStore } from 'react'

import { cn } from '../../utilities/ui.js'
import { Sidebar, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, useSidebar } from '../ui/sidebar.js'
import { SIDEBAR_COOKIE } from './sidebarCookie.js'

/*
 * The sidebar folds to its icon rail with the stock sidebar's own state and styling: the provider's `open`, its
 * `data-state` and `data-collapsible="icon"` (which every stock part reads to fold), and the menu buttons' tooltips. Two
 * differences: the sidebar sits in the engine's navigation column, so its root stays the stock static one and carries the
 * folding attributes itself (the column narrows in `panel-engine.css`); and only the button folds it. The provider's
 * own keyboard shortcut (Ctrl/Cmd + B) is the editor's bold, so the provider is controlled and its changes ignored.
 */

// The engine's phone breakpoint: there the column is a full-width drawer and nothing folds.
const PHONE = '(max-width: 768px)'
const subscribePhone = (onChange: () => void) => {
  const query = window.matchMedia(PHONE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
const isPhone = () => window.matchMedia(PHONE).matches
const notPhone = () => false

const SetExpanded = createContext<(expanded: boolean) => void>(() => {})
const ignore = () => {}

export function PanelSidebarProvider({ expanded: initial, ...props }: ComponentProps<typeof SidebarProvider> & { expanded: boolean }): JSX.Element {
  const [expanded, setExpanded] = useState(initial)
  const change = useCallback((next: boolean) => {
    setExpanded(next)
    document.cookie = `${SIDEBAR_COOKIE}=${next ? 'expanded' : 'collapsed'}; path=/; max-age=31536000; samesite=lax`
  }, [])
  return (
    <SetExpanded.Provider value={change}>
      <SidebarProvider {...props} onOpenChange={ignore} open={expanded} />
    </SetExpanded.Provider>
  )
}

/** The stock static sidebar, carrying the stock folding attributes: folded when the provider is closed, except on a phone. */
export function PanelSidebarRoot({ className, ...props }: Omit<ComponentProps<typeof Sidebar>, 'collapsible'>): JSX.Element {
  const { state } = useSidebar()
  const phone = useSyncExternalStore(subscribePhone, isPhone, notPhone)
  const folded = state === 'collapsed' && !phone
  return <Sidebar {...props} className={cn('group', className)} collapsible="none" data-collapsible={folded ? 'icon' : ''} data-state={folded ? 'collapsed' : 'expanded'} />
}

/** The button that folds the sidebar to its icons and unfolds it, named after what it does. Not on a phone. */
export function SidebarCollapseButton({ collapse, expand }: { collapse: string; expand: string }): JSX.Element {
  const { open } = useSidebar()
  const setExpanded = useContext(SetExpanded)
  const label = open ? collapse : expand
  const Icon = open ? PanelLeftCloseIcon : PanelLeftOpenIcon
  return (
    <SidebarMenu className="max-[768px]:hidden">
      <SidebarMenuItem>
        <SidebarMenuButton data-testid="sidebar-collapse" onClick={() => setExpanded(!open)} tooltip={label}>
          <Icon />
          <span>{label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
