// core/packages/core/tests/int/panelSidebar.int.spec.ts — the panel sidebar, rendered without the engine
import { cleanup, fireEvent, render as renderInDom, screen } from '@testing-library/react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AdminLogo } from '../../src/components/brand/AdminLogo.js'
import { stringsFor } from '../../src/panel/i18n/strings.js'
import { type PanelSection, resolveSections } from '../../src/panel/sections.js'
import { DemoNotice } from '../../src/panel/shell/DemoNotice.js'
import { Sidebar, type SidebarProps } from '../../src/panel/shell/Sidebar.js'
import { SIDEBAR_COOKIE } from '../../src/panel/shell/sidebarCookie.js'
import { ThemeToggle } from '../../src/panel/shell/ThemeToggle.js'
import { TooltipProvider } from '../../src/panel/ui/tooltip.js'

const engineTheme = vi.hoisted(() => ({ setTheme: vi.fn(), theme: 'light' as 'dark' | 'light' }))
vi.mock('@payloadcms/ui', () => ({ useTheme: () => engineTheme }))

afterEach(cleanup)

// The tooltips place themselves with a resize observer, which jsdom lacks.
globalThis.ResizeObserver ??= class {
  disconnect() {}
  observe() {}
  unobserve() {}
}

const strings = stringsFor('ca')
const LOCKED: PanelSection = { group: 'service', href: '/admin/y', icon: 'layers', id: 'y', labelKey: 'navService', module: 'y', roles: ['admin'], whenMissing: 'locked' }

const props = (over: Partial<SidebarProps> = {}): SidebarProps => ({
  logoutHref: '/panel/sign-out',
  newContacts: 3,
  sections: resolveSections({ moduleIds: [], role: 'admin' }),
  site: { logoMark: '/site/logo-mark.svg', name: 'Reformes Exemple' },
  strings,
  suburMark: true,
  user: { name: 'Marta Ribas' },
  ...over,
})
const render = (over: Partial<SidebarProps> = {}) => renderToStaticMarkup(Sidebar(props(over)))

describe('panel sidebar', () => {
  it('shows the client name, the sections and the new contacts badge', () => {
    const html = render()
    expect(html).toContain('Reformes Exemple')
    expect(html).toContain('href="/admin/contacts"')
    expect(html).toContain('>3<')
  })

  it('hides the badge when there are no new contacts', () => {
    expect(render({ newContacts: 0 })).not.toMatch(/>0</)
  })

  it('renders a locked section as not navigable, with the locked label', () => {
    const html = render({ sections: resolveSections({ moduleIds: [], role: 'admin', sections: [LOCKED] }) })
    expect(html).toContain(strings.navService)
    expect(html).not.toContain('href="/admin/y"')
    expect(html).toContain(strings.locked)
  })

  it('labels the groups and leads the user block to the own account, the superadmin to the engine’s', () => {
    const html = render()
    expect(html).toContain(strings.groupContent)
    expect(html).toContain(strings.groupClients)
    expect(html).toContain('Marta Ribas')
    expect(html).toContain('href="/admin/me"')
    expect(html).not.toContain('href="/admin/account"')
    expect(render({ sections: resolveSections({ moduleIds: [], role: 'member' }) })).toContain('href="/admin/me"')
    const operator = render({ sections: resolveSections({ moduleIds: [], role: 'superadmin' }) })
    expect(operator).toContain('href="/admin/account"')
    expect(operator).not.toContain('href="/admin/me"')
  })

  it('offers sign-out at the href it is given', () => {
    const html = render()
    expect(html).toContain('href="/panel/sign-out"')
    expect(html).toContain(strings.navLogout)
  })

  it('carries the Subur mark and the client panel label by default', () => {
    const html = render()
    expect(html).toContain('Subur')
    expect(html).toContain(strings.clientPanel)
  })

  it('drops the Subur mark when the option is off', () => {
    const html = render({ suburMark: false })
    expect(html).toContain('Reformes Exemple')
    expect(html).not.toContain('Subur')
    expect(html).not.toContain(strings.clientPanel)
  })

  it('never carries the demo notice: it sits above every screen instead, so it shows only once', () => {
    expect(render()).not.toContain(strings.demoNotice)
  })

  it('has a test id for the end-to-end checks and renders the theme control it is given', () => {
    const html = renderToStaticMarkup(Sidebar({ ...props(), themeToggle: 'THEME-SLOT' }))
    expect(html).toContain('data-testid="panel-sidebar"')
    expect(html).toContain('THEME-SLOT')
  })

  it('the sign-in logo drops the Subur wordmark when the option is off', () => {
    expect(renderToStaticMarkup(AdminLogo({}))).toContain('Subur')
    expect(renderToStaticMarkup(AdminLogo({ suburMark: false }))).not.toContain('Subur')
    expect(renderToStaticMarkup(AdminLogo({ suburMark: false }))).toContain('Web de Prova')
  })
})

describe('collapsible sidebar', () => {
  const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html')

  it('is expanded by default', () => {
    const doc = parse(render())
    expect(doc.querySelector('[data-slot="sidebar"]')?.getAttribute('data-collapsible')).toBe('')
    expect(doc.querySelector('[data-testid="sidebar-collapse"]')?.textContent).toBe(strings.sidebarCollapse)
  })

  it('keeps every link named when collapsed', () => {
    const doc = parse(render({ expanded: false }))
    const root = doc.querySelector('[data-slot="sidebar"]')
    expect(root?.getAttribute('data-collapsible')).toBe('icon')
    expect(root?.getAttribute('data-state')).toBe('collapsed')
    const links = [...doc.querySelectorAll('[data-testid="panel-sidebar"] a')]
    expect(links.length).toBeGreaterThan(6)
    // Folded to its icons, each link still holds its label (clipped, not removed): its accessible name.
    for (const link of links) expect(link.textContent?.trim(), link.getAttribute('href') ?? '').not.toBe('')
    expect(doc.querySelector('a[href="/admin/contacts"]')?.textContent).toBe(strings.navContacts)
    // The new contacts counter stays: the stock badge hides on the rail, its copy on the icon shows there only.
    const contacts = doc.querySelector('a[href="/admin/contacts"]')?.closest('li')
    expect(contacts?.querySelector('[data-sidebar="menu-badge"]')?.className).toContain('group-data-[collapsible=icon]:hidden')
    const railBadge = contacts?.querySelector('[data-testid="sidebar-badge-rail"]')
    expect(railBadge?.textContent).toBe('3')
    expect(railBadge?.className).toContain('group-data-[collapsible=icon]:flex')
    expect(doc.querySelector('[data-testid="sidebar-collapse"]')?.textContent).toBe(strings.sidebarExpand)
  })

  it('shows a link\'s name on hover or focus only when collapsed', async () => {
    renderInDom(Sidebar(props({ expanded: false })))
    fireEvent.focus(screen.getByRole('link', { name: strings.navPages }))
    expect((await screen.findByRole('tooltip')).textContent).toBe(strings.navPages)
    cleanup()

    renderInDom(Sidebar(props()))
    fireEvent.focus(screen.getByRole('link', { name: strings.navPages }))
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('folds and unfolds with its button, and remembers it for the next page', () => {
    renderInDom(Sidebar(props()))
    const root = () => screen.getByTestId('panel-sidebar')
    fireEvent.click(screen.getByRole('button', { name: strings.sidebarCollapse }))
    expect(root().getAttribute('data-collapsible')).toBe('icon')
    expect(document.cookie).toContain(`${SIDEBAR_COOKIE}=collapsed`)
    fireEvent.click(screen.getByRole('button', { name: strings.sidebarExpand }))
    expect(root().getAttribute('data-collapsible')).toBe('')
    expect(document.cookie).toContain(`${SIDEBAR_COOKIE}=expanded`)
  })

  it('ignores the stock keyboard shortcut, which is the editor\'s bold', () => {
    renderInDom(Sidebar(props()))
    fireEvent.keyDown(window, { ctrlKey: true, key: 'b' })
    expect(screen.getByTestId('panel-sidebar').getAttribute('data-collapsible')).toBe('')
  })
})

describe('theme toggle', () => {
  it('is one button that switches to the other theme and says which', () => {
    engineTheme.theme = 'light'
    // In the sidebar, whose provider holds the tooltips' provider.
    const toggle = () => createElement(TooltipProvider, null, createElement(ThemeToggle, { toDark: strings.themeToDark, toLight: strings.themeToLight }))
    const { rerender } = renderInDom(toggle())
    fireEvent.click(screen.getByRole('button', { name: strings.themeToDark }))
    expect(engineTheme.setTheme).toHaveBeenLastCalledWith('dark')

    engineTheme.theme = 'dark'
    rerender(toggle())
    fireEvent.click(screen.getByRole('button', { name: strings.themeToLight }))
    expect(engineTheme.setTheme).toHaveBeenLastCalledWith('light')
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })
})

describe('demo notice', () => {
  const notice = (demo: boolean | undefined, language = 'ca') =>
    renderToStaticMarkup(DemoNotice({ i18n: { language }, payload: { config: { custom: { subur: demo === undefined ? {} : { demo } } } } } as never) ?? '')

  it('shows the notice in demo mode, in the panel language, as a note inside the panel scope', () => {
    const html = notice(true)
    expect(html).toContain(strings.demoNotice)
    expect(html).toContain('role="note"')
    expect(html).toContain('data-testid="demo-notice"')
    expect(html).toContain('data-panel=""')
    expect(notice(true, 'es')).toContain(stringsFor('es').demoNotice)
  })

  it('renders nothing outside demo mode', () => {
    expect(notice(false)).toBe('')
    expect(notice(undefined)).toBe('')
  })
})
