// core/packages/core/tests/int/siteScreen.int.spec.tsx — the site settings screen: four cards to the engine's editors
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { panelStrings } from '../../src/panel/i18n/strings.js'
import { SiteScreen, type SiteCard } from '../../src/panel/screens/SiteScreen.js'
import { siteCardsOf } from '../../src/panel/views/SiteView.js'

const ca = panelStrings.ca

afterEach(cleanup)

const CARDS: SiteCard[] = [
  { href: '/admin/globals/header', id: 'header' },
  { href: '/admin/globals/footer', id: 'footer' },
  { href: '/admin/globals/site-settings', id: 'business' },
  { href: '/admin/collections/forms', id: 'forms' },
]

describe('site settings screen', () => {
  it('leads to the four editors, each card named and explained', () => {
    render(<SiteScreen cards={CARDS} strings={ca} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(ca.siteTitle)
    const expected: [string, string, string][] = [
      ['header', ca.siteHeader, '/admin/globals/header'],
      ['footer', ca.siteFooter, '/admin/globals/footer'],
      ['business', ca.siteBusiness, '/admin/globals/site-settings'],
      ['forms', ca.siteForms, '/admin/collections/forms'],
    ]
    for (const [id, title, href] of expected) {
      const link = screen.getByTestId(`site-card-${id}`)
      expect(link.getAttribute('href')).toBe(href)
      expect(link.textContent).toContain(title)
    }
    expect(screen.getAllByRole('link')).toHaveLength(4)
  })

  it("the view's cards point at the real slugs under the admin route", () => {
    expect(siteCardsOf('/admin')).toEqual(CARDS)
    expect(siteCardsOf('/panell').map((card) => card.href)).toEqual(CARDS.map((card) => card.href.replace('/admin', '/panell')))
  })
})
