import type { PanelKey } from './i18n/strings.js'

export type PanelRole = 'admin' | 'member' | 'superadmin'
export type PanelGroup = 'main' | 'content' | 'clients' | 'service' | 'operator' | 'account'

export type PanelSection = {
  badge?: 'newContacts'
  group: PanelGroup
  href: string
  icon: string
  id: string
  labelKey: PanelKey
  /** Module that must be active for the section to be usable. */
  module?: string
  roles: readonly PanelRole[]
  /** Without the module: `hidden` (default) removes the section, `locked` shows it disabled. */
  whenMissing?: 'hidden' | 'locked'
}

export type ResolvedSection = PanelSection & { locked: boolean }

const ALL: readonly PanelRole[] = ['admin', 'member', 'superadmin']
const MANAGERS: readonly PanelRole[] = ['admin', 'superadmin']
const OPERATOR: readonly PanelRole[] = ['superadmin']
const TEAM: readonly PanelRole[] = ['admin', 'member']

/** «El meu compte», the panel's own account screen, for owners and members. */
export const OWN_ACCOUNT_HREF = '/admin/me'
/** The engine's account screen, which the superadmin keeps. */
export const ENGINE_ACCOUNT_HREF = '/admin/account'

export const BASE_SECTIONS: readonly PanelSection[] = [
  { group: 'main', href: '/admin', icon: 'home', id: 'home', labelKey: 'navHome', roles: ALL },
  { group: 'content', href: '/admin/collections/pages', icon: 'file-text', id: 'pages', labelKey: 'navPages', roles: ALL },
  { group: 'content', href: '/admin/collections/media', icon: 'image', id: 'media', labelKey: 'navMedia', roles: ALL },
  { group: 'content', href: '/admin/site', icon: 'globe', id: 'site', labelKey: 'navSite', roles: ALL },
  { badge: 'newContacts', group: 'clients', href: '/admin/contacts', icon: 'users', id: 'contacts', labelKey: 'navContacts', roles: ALL },
  { group: 'service', href: '/admin/service', icon: 'layers', id: 'service', labelKey: 'navService', roles: MANAGERS },
  { group: 'service', href: '/admin/help', icon: 'life-buoy', id: 'help', labelKey: 'navHelp', roles: ALL },
  { group: 'operator', href: '/admin/collections/users', icon: 'user-cog', id: 'users', labelKey: 'navUsers', roles: OPERATOR },
  { group: 'operator', href: '/admin/globals/subscription', icon: 'credit-card', id: 'subscription', labelKey: 'navSubscription', roles: OPERATOR },
  { group: 'operator', href: '/admin/collections/redirects', icon: 'corner-up-right', id: 'redirects', labelKey: 'navRedirects', roles: OPERATOR },
  { group: 'operator', href: '/admin/collections/form-submissions', icon: 'inbox', id: 'submissions', labelKey: 'navSubmissions', roles: OPERATOR },
  // One `account` per role: owners and members get the own screen, the superadmin the engine's.
  { group: 'account', href: OWN_ACCOUNT_HREF, icon: 'user', id: 'account', labelKey: 'navAccount', roles: TEAM },
  { group: 'account', href: ENGINE_ACCOUNT_HREF, icon: 'user', id: 'account', labelKey: 'navAccount', roles: OPERATOR },
  { group: 'account', href: '/admin/team', icon: 'users-round', id: 'team', labelKey: 'navTeam', roles: MANAGERS },
]

/** The sections a role sees, in registry order; sections of an inactive module are removed or marked locked. */
export function resolveSections({
  moduleIds,
  role,
  sections = BASE_SECTIONS,
}: {
  moduleIds: readonly string[]
  role: PanelRole
  sections?: readonly PanelSection[]
}): ResolvedSection[] {
  const out: ResolvedSection[] = []
  for (const section of sections) {
    if (!section.roles.includes(role)) continue
    const missing = section.module !== undefined && !moduleIds.includes(section.module)
    if (missing && section.whenMissing !== 'locked') continue
    out.push({ ...section, locked: missing })
  }
  return out
}
