import { cookies } from 'next/headers'
import type { ServerProps } from 'payload'
import { siteConfig } from 'subur-site-config'

import { stringsFor } from '../i18n/strings.js'
import { countNewContacts } from '../data/contacts.js'
import { panelOptionsOf } from '../options.js'
import { resolveSections } from '../sections.js'
import { panelRoleOf, panelUserOf } from '../views/context.js'
import { NavDrawer } from './NavDrawer.js'
import { Sidebar } from './Sidebar.js'
import { SIDEBAR_COOKIE } from './sidebarCookie.js'
import { ThemeToggle } from './ThemeToggle.js'

/**
 * The engine's `admin.components.Nav` (`'@suburlabs/core/admin#PanelNav'`): the panel's sidebar on every screen of the
 * engine's default template, ours included. Server component: reads the user, the contracted modules (`subscription`,
 * local API) and the panel options, and renders `Sidebar` inside the engine's navigation column.
 *
 * Replacing the engine's navigation also drops its slots (`beforeNavLinks`, `afterNavLinks`, `settingsMenu`,
 * `logout.Button`): the panel does not render them, and this project configures none. Sign-out is the sidebar's own item.
 */
export async function PanelNav({ i18n, payload, user }: ServerProps) {
  if (!user) return null
  const strings = stringsFor(i18n.language)
  const { suburMark } = panelOptionsOf(payload.config)
  const subscription = await payload.findGlobal({ depth: 0, slug: 'subscription' })
  const moduleIds = (subscription.modules ?? []).filter((id): id is string => typeof id === 'string')
  const newContacts = await countNewContacts({ now: new Date(), payload, user: panelUserOf(user) })
  const adminRoute = payload.config.routes.admin
  const logoutHref = `${adminRoute === '/' ? '' : adminRoute}${payload.config.admin.routes.logout}`
  // Unfolded unless the user folded it: the same on the server's first paint as in the browser.
  const expanded = (await cookies()).get(SIDEBAR_COOKIE)?.value !== 'collapsed'

  return (
    <NavDrawer closeLabel={strings.closeMenu}>
      <Sidebar
        expanded={expanded}
        logoutHref={logoutHref}
        newContacts={newContacts}
        sections={resolveSections({ moduleIds, role: panelRoleOf(user) })}
        site={{ logoMark: siteConfig.assets.logoMark, name: siteConfig.name }}
        strings={strings}
        suburMark={suburMark}
        themeToggle={<ThemeToggle toDark={strings.themeToDark} toLight={strings.themeToLight} />}
        user={{ name: user.name || user.email }}
      />
    </NavDrawer>
  )
}
