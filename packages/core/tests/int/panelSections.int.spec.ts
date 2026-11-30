import { describe, expect, it } from 'vitest'

import { BASE_SECTIONS, resolveSections, type PanelRole, type PanelSection } from '../../src/panel/sections.js'

/** The address of a section as one role resolves it (each role gets one entry per id). */
const hrefOf = (id: string, role: PanelRole): string | undefined => {
  const found = resolveSections({ moduleIds: [], role }).filter((section) => section.id === id)
  expect(found.length, `${id} for ${role}`).toBeLessThanOrEqual(1)
  return found[0]?.href
}

const extra: PanelSection[] = [
  { id: 'x-hidden', group: 'service', labelKey: 'navHelp', icon: 'box', href: '/admin/x', roles: ['admin'], module: 'fixture-module' },
  { id: 'x-locked', group: 'service', labelKey: 'navHelp', icon: 'box', href: '/admin/y', roles: ['admin'], module: 'fixture-module', whenMissing: 'locked' },
]

describe('panel section registry', () => {
  it('a member does not get service, team or operator sections', () => {
    const ids = resolveSections({ role: 'member', moduleIds: [] }).map((s) => s.id)
    expect(ids).toEqual(['home', 'pages', 'media', 'site', 'contacts', 'help', 'account'])
  })
  it('an admin gets service and team but no operator sections', () => {
    const ids = resolveSections({ role: 'admin', moduleIds: [] }).map((s) => s.id)
    expect(ids).toEqual(['home', 'pages', 'media', 'site', 'contacts', 'service', 'help', 'account', 'team'])
  })
  it('a superadmin gets everything, with one account entry', () => {
    expect(resolveSections({ role: 'superadmin', moduleIds: [] })).toHaveLength(13)
    // The account has one entry for owners and members and another for the superadmin.
    expect(BASE_SECTIONS).toHaveLength(14)
  })
  it('points the account entry by role', () => {
    expect(hrefOf('account', 'member')).toBe('/admin/me')
    expect(hrefOf('account', 'admin')).toBe('/admin/me')
    expect(hrefOf('account', 'superadmin')).toBe('/admin/account')
  })
  it('without the module: hidden section is gone, locked section stays locked', () => {
    const out = resolveSections({ role: 'admin', moduleIds: [], sections: extra })
    expect(out.map((s) => [s.id, s.locked])).toEqual([['x-locked', true]])
  })
  it('with the module both show unlocked', () => {
    const out = resolveSections({ role: 'admin', moduleIds: ['fixture-module'], sections: extra })
    expect(out.map((s) => [s.id, s.locked])).toEqual([['x-hidden', false], ['x-locked', false]])
  })
})
