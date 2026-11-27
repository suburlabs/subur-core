// core/packages/core/tests/int/panelSidebar.int.spec.ts — the panel sidebar, rendered without the engine
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { AdminLogo } from '../../src/components/brand/AdminLogo.js'
import { stringsFor } from '../../src/panel/i18n/strings.js'
import { type PanelSection, resolveSections } from '../../src/panel/sections.js'
import { DemoNotice } from '../../src/panel/shell/DemoNotice.js'
import { Sidebar, type SidebarProps } from '../../src/panel/shell/Sidebar.js'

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

  it('labels the groups and leads the user block to the account', () => {
    const html = render()
    expect(html).toContain(strings.groupContent)
    expect(html).toContain(strings.groupClients)
    expect(html).toContain('Marta Ribas')
    expect(html).toContain('href="/admin/account"')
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
