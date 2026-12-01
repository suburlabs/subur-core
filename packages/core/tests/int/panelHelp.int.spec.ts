// core/packages/core/tests/int/panelHelp.int.spec.ts — the Help screen: seven short guides in every language, true to the
// screens they describe, and the page that explains how every figure in the panel is counted.
import { ca as engineCa } from '@payloadcms/translations/languages/ca'
import { en as engineEn } from '@payloadcms/translations/languages/en'
import { es as engineEs } from '@payloadcms/translations/languages/es'
import { cleanup, render, screen, within } from '@testing-library/react'
import path from 'node:path'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { Media } from '../../src/collections/Media.js'
import { buildSuburConfig } from '../../src/config/index.js'
import { createPages } from '../../src/config/pages.js'
import { adminTranslations } from '../../src/i18n/adminTranslations.js'
import { BOARD_CLOSED_DAYS, SUMMARY_WEEKS, UNDATED_LIMIT } from '../../src/panel/data/constants.js'
import { TODAY_LIMIT } from '../../src/panel/data/home.js'
import { ENGINE_LABEL_KEYS, GUIDE_SLUGS, type Guide, guides, SCREEN_LABELS } from '../../src/panel/help/guides.js'
import { fill } from '../../src/panel/i18n/fill.js'
import { type PanelKey, type PanelLocale, panelStrings } from '../../src/panel/i18n/strings.js'
import { HelpScreen } from '../../src/panel/screens/HelpScreen.js'
import { guideOfSegments } from '../../src/panel/views/HelpView.js'
import { siteConfig } from '../fixtures/app/src/site/site.config.js'

const LOCALES = ['ca', 'es', 'en'] as const
const textOf = (guide: Guide) => [guide.title, guide.intro, ...guide.steps].join('\n')
const guide = (locale: PanelLocale, slug: (typeof GUIDE_SLUGS)[number]) => guides[locale].find((g) => g.slug === slug)!

afterEach(cleanup)

describe('help guides', () => {
  it('every language has the seven guides, in the same order', () => {
    expect(GUIDE_SLUGS).toHaveLength(7)
    for (const l of LOCALES) expect(guides[l].map((g) => g.slug)).toEqual([...GUIDE_SLUGS])
  })

  it('every guide has an intro and between three and six steps; the figures guide, a list of definitions, up to eight', () => {
    for (const l of LOCALES)
      for (const g of guides[l]) {
        expect(g.title.trim(), `${l}/${g.slug}`).not.toBe('')
        expect(g.intro.trim(), `${l}/${g.slug}`).not.toBe('')
        expect(g.steps.length, `${l}/${g.slug}`).toBeGreaterThanOrEqual(3)
        expect(g.steps.length, `${l}/${g.slug}`).toBeLessThanOrEqual(g.slug === 'how-figures-are-counted' ? 8 : 6)
        for (const step of g.steps) expect(step.trim(), `${l}/${g.slug}`).not.toBe('')
      }
  })

  it('the figures guide defines every figure of the home and of the summary, in every language', () => {
    const figures: PanelKey[] = [
      // The home: the visits, the contacts and what to do today.
      'homeVisitors',
      'homePageviews',
      'homeBounce',
      'homeVisitsConsent',
      'sourceNotConnected',
      'homeFigureReceived',
      'homeTodayTitle',
      'contactsTabTodo',
      'contactsTabActive',
      'contactsTabClosed',
      // The agenda's summary.
      'agendaViewSummary',
      'summaryTodoLabel',
      'summaryActiveLabel',
      'summaryReceivedLabel',
      'summaryResponseTitle',
      'summaryWonLabel',
    ]
    /** The dashed line of the day or week still in progress (decision F), in each language's own word. */
    const dashed = { ca: 'discontínua', en: 'dashed', es: 'discontinua' }
    for (const l of LOCALES) {
      const text = textOf(guide(l, 'how-figures-are-counted'))
      for (const k of figures) expect(text, `${l}.${k}`).toContain(panelStrings[l][k])
      // The contacts that came through the form, as the home's line writes them.
      expect(text, l).toContain(fill(panelStrings[l].homeContactsViaForm, { count: 'N' }))
      expect(text, l).toContain(dashed[l])
      expect(text, l).toContain(String(TODAY_LIMIT))
      expect(text, l).toContain(String(SUMMARY_WEEKS))
      for (const days of ['7', '28', '90']) expect(text, `${l}: ${days} days`).toContain(days)
      expect(text, l).toContain('Madrid')
      expect(text, l).toContain('WhatsApp')
    }
  })

  it('the visits definition names its period, the 28 days the home counts', () => {
    const period = { ca: 'últims 28 dies', en: 'last 28 days', es: 'últimos 28 días' }
    for (const l of LOCALES) {
      const visits = guide(l, 'how-figures-are-counted').steps.find((step) => step.includes(panelStrings[l].homeVisitors))
      expect(visits, l).toBeDefined()
      expect(visits, l).toContain(period[l])
    }
  })

  it('the board and calendar guide names their controls and says where the closed contacts and the undo are', () => {
    const named: PanelKey[] = ['navContacts', 'agendaViewBoard', 'agendaViewCalendar', 'boardMoveTo', 'contactStatusWon', 'contactStatusLost', 'calendarUndatedTitle', 'contactFollowUp', 'agendaUndo']
    for (const l of LOCALES) {
      const text = textOf(guide(l, 'use-the-board-and-calendar'))
      for (const k of named) expect(text, `${l}.${k}`).toContain(panelStrings[l][k])
      expect(text, l).toContain(String(BOARD_CLOSED_DAYS))
      expect(text, l).toContain(String(UNDATED_LIMIT))
    }
  })

  it('the guides name the buttons of the panel’s own screens with the screens’ own strings', () => {
    const named: Partial<Record<(typeof GUIDE_SLUGS)[number], PanelKey[]>> = {
      'answer-a-contact': ['navContacts', 'contactsTabTodo', 'contactAdvance', 'contactStatusContacted', 'contactNoteLabel', 'contactNoteAdd', 'contactFollowUp', 'contactSave'],
      // The own account screen («El meu compte»), where the language is under the preferences.
      'change-panel-language': ['navAccount', 'accountPreferences', 'accountLanguage'],
      'edit-a-page': ['navPages'],
      'invite-someone': ['navTeam', 'teamInvite', 'teamRoleMember', 'teamRoleAdmin', 'teamInviteSend', 'teamCopy'],
      'upload-an-image': ['navMedia'],
    }
    for (const l of LOCALES)
      for (const [slug, keys] of Object.entries(named))
        for (const k of keys!) expect(textOf(guide(l, slug as (typeof GUIDE_SLUGS)[number])), `${l}/${slug}: ${k}`).toContain(panelStrings[l][k])
  })

  it('the guides name the labels of the engine’s screens as the engine shows them', () => {
    const named: Partial<Record<(typeof GUIDE_SLUGS)[number], (keyof (typeof SCREEN_LABELS)['ca'])[]>> = {
      'edit-a-page': ['content', 'locale', 'publishChanges'],
      'upload-an-image': ['createNew', 'selectFile', 'altText', 'save'],
    }
    for (const l of LOCALES)
      for (const [slug, keys] of Object.entries(named))
        for (const k of keys!) expect(textOf(guide(l, slug as (typeof GUIDE_SLUGS)[number])), `${l}/${slug}: ${k}`).toContain(SCREEN_LABELS[l][k])
  })

  it('every engine label the guides use is still in the installed engine translations', () => {
    const engine = { ca: engineCa, en: engineEn, es: engineEs }
    for (const l of LOCALES)
      for (const [label, key] of Object.entries(ENGINE_LABEL_KEYS)) {
        const [namespace, name] = key.split(':') as [string, string]
        const translations = engine[l].translations as Record<string, Record<string, string>>
        expect(translations[namespace]?.[name], `${l} ${key}`).toBe(SCREEN_LABELS[l][label as keyof typeof ENGINE_LABEL_KEYS])
      }
  })

  it('the project’s own labels on the engine’s screens match the config', () => {
    const alt = Media.fields.find((field) => 'name' in field && field.name === 'alt') as { label: Record<PanelLocale, string> }
    const pages = createPages(siteConfig)
    const tabs = pages.fields.find((field) => field.type === 'tabs') as { tabs: { label: Record<PanelLocale, string> }[] }
    for (const l of LOCALES) {
      expect(SCREEN_LABELS[l].altText, l).toBe(alt.label[l])
      expect(SCREEN_LABELS[l].content, l).toBe(tabs.tabs[0]!.label[l])
    }
  })

  it('the language guide leads to the own account screen, not to the engine’s settings', () => {
    for (const l of LOCALES) {
      const text = textOf(guide(l, 'change-panel-language'))
      expect(text, l).not.toContain(adminTranslations[l].general.payloadSettings)
      // The steps quote the screen's own strings, in the order the screen shows them.
      const s = panelStrings[l]
      expect(text.indexOf(s.navAccount), l).toBeLessThan(text.indexOf(s.accountPreferences))
      expect(text.indexOf(s.accountPreferences), l).toBeLessThan(text.indexOf(s.accountLanguage))
    }
  })

  it('no guide uses jargon or names the engine', () => {
    for (const l of LOCALES) for (const g of guides[l]) expect(textOf(g), `${l}/${g.slug}`).not.toMatch(/payload|\bcms\b|slug|document/i)
  })
})

describe('help screen', () => {
  const ca = panelStrings.ca
  const show = (current: Guide | null) =>
    render(createElement(HelpScreen, { current, guides: guides.ca, strings: ca, supportEmail: 'hola@example.com' }))

  it('lists every guide as a link to its own page, and tells how to reach support', () => {
    show(null)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(ca.navHelp)
    const list = screen.getByRole('list', { name: ca.helpGuidesLabel })
    const links = within(list).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual(GUIDE_SLUGS.map((slug) => `/admin/help/${slug}`))
    expect(links[0]!.textContent).toContain(guides.ca[0]!.title)
    expect(screen.getByRole('link', { name: 'hola@example.com' }).getAttribute('href')).toBe('mailto:hola@example.com')
    expect(screen.queryByRole('list', { name: ca.helpSteps })).toBeNull()
  })

  it('shows a guide with its steps as an ordered list and a way back to every guide', () => {
    const current = guide('ca', 'answer-a-contact')
    show(current)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(current.title)
    expect(screen.getByText(current.intro)).toBeTruthy()
    const steps = screen.getByRole('list', { name: ca.helpSteps })
    expect(steps.tagName).toBe('OL')
    expect(within(steps).getAllByRole('listitem').map((li) => li.textContent)).toEqual(current.steps)
    expect(screen.getByRole('link', { name: ca.helpBack }).getAttribute('href')).toBe('/admin/help')
    expect(screen.getByRole('link', { name: 'hola@example.com' })).toBeTruthy()
  })

  it('takes the guides under another admin route', () => {
    render(createElement(HelpScreen, { current: null, guides: guides.ca, helpHref: '/panell/help', strings: ca, supportEmail: 'hola@example.com' }))
    expect(screen.getAllByRole('link')[0]!.getAttribute('href')).toBe(`/panell/help/${GUIDE_SLUGS[0]}`)
  })
})

describe('help view', () => {
  it('picks the guide from the address; an unknown or missing one shows the list', () => {
    expect(guideOfSegments(['help', 'edit-a-page'], guides.es)?.title).toBe(guides.es[0]!.title)
    expect(guideOfSegments(['help', 'no-such-guide'], guides.es)).toBeNull()
    expect(guideOfSegments(['help'], guides.es)).toBeNull()
    expect(guideOfSegments(undefined, guides.es)).toBeNull()
  })

  it('is registered at /help and /help/:slug', async () => {
    const config = await buildSuburConfig(siteConfig, { baseDir: path.resolve('tests/fixtures/app/src') })
    const views = config.admin.components.views as Record<string, { Component: string; exact?: boolean; path: string }>
    expect(views.help).toEqual({ Component: '@suburlabs/core/admin#HelpView', exact: true, path: '/help' })
    expect(views.helpGuide).toEqual({ Component: '@suburlabs/core/admin#HelpView', path: '/help/:slug' })
  })
})
