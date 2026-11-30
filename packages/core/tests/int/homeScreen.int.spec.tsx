// core/packages/core/tests/int/homeScreen.int.spec.tsx — the panel's home screen, rendered with fixed data
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { emptyHome, fullHome, memberHome, webDisconnected, webOk, webOkNoPrevious, webUnavailable } from '../../src/panel/data/fixtures.js'
import type { HomeData, WebFigures } from '../../src/panel/data/types.js'
import { fill, type PanelLocale, panelStrings } from '../../src/panel/i18n/strings.js'
import { HomeScreen } from '../../src/panel/screens/HomeScreen.js'
import { WebFiguresBlock } from '../../src/panel/screens/WebFiguresBlock.js'

const ca = panelStrings.ca
/** Three days after contact 1 arrived. */
const NOW = '2026-01-15T09:00:00.000Z'

afterEach(cleanup)

/** The direct children of every list that are not list items: a list holds list items only (a separator included). */
const notListItems = (root: ParentNode) =>
  [...root.querySelectorAll('[role="list"]')].flatMap((list) =>
    [...list.children].filter((child) => child.getAttribute('role') !== 'listitem').map((child) => child.outerHTML.slice(0, 80)),
  )

const show = (data: HomeData = fullHome, locale: PanelLocale = 'ca') =>
  render(<HomeScreen data={data} locale={locale} now={NOW} strings={panelStrings[locale]} />)
const showWeb = (web: WebFigures, locale: PanelLocale = 'ca') => render(<WebFiguresBlock locale={locale} strings={panelStrings[locale]} web={web} />)
const hrefs = (root: HTMLElement) => within(root).getAllByRole('link').map((link) => link.getAttribute('href'))
const card = (id: string) => within(screen.getByTestId(id))

/** The charts load lazily: wait until no placeholder is left. */
const chartsLoaded = () => waitFor(() => expect(screen.queryAllByTestId('chart-loading')).toHaveLength(0))

describe('home screen', () => {
  it('greets the user by name, and without one when the name is empty', () => {
    show()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hola, Ada Prova')
    cleanup()
    show(memberHome)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hola, Berta Exemple')
    cleanup()
    show({ ...fullHome, userName: '' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(ca.homeGreetingNoName)
  })

  it('shows the web figures when the source answers', async () => {
    showWeb(webOk)
    // 1,621 visitors against 1,480: a base of 20 or more, so the change is a percentage.
    expect(card('web-visitors').getByText(ca.homeVisitors)).toBeTruthy()
    expect(card('web-visitors').getByText('1.621')).toBeTruthy()
    expect(card('web-visitors').getByText('+10 %')).toBeTruthy()
    expect(card('web-visitors').getByText(ca.homeWebCompare)).toBeTruthy()
    expect(card('web-pageviews').getByText(ca.homePageviews)).toBeTruthy()
    expect(card('web-pageviews').getByText('3.120')).toBeTruthy()
    expect(card('web-pageviews').getByText('+9 %')).toBeTruthy()
    // The bounce rate is already a percentage: its change is in points, and falling is the good direction.
    expect(card('web-bounce').getByText(ca.homeBounce)).toBeTruthy()
    expect(card('web-bounce').getByText('41,5 %')).toBeTruthy()
    expect(card('web-bounce').getByText(`−3 ${ca.trendPoints}`).closest('[data-good]')).not.toBeNull()
    expect(card('web-visitors').getByText('+10 %').closest('[data-good]')).not.toBeNull()
    // Every figure states its period, and the chart says who is counted.
    expect(ca.homeWebCompare).toMatch(/28 dies/)
    expect(card('web-daily').getByText(ca.homeVisitsTitle)).toBeTruthy()
    expect(card('web-daily').getByText(ca.homeWebPeriod)).toBeTruthy()
    expect(card('web-daily').getByText(ca.homeVisitsConsent)).toBeTruthy()
    expect(screen.queryByText(ca.homeSample)).toBeNull()
    await chartsLoaded()
    expect(screen.getByTestId('web-daily').querySelector('[data-slot="chart"]')).not.toBeNull()
  })

  it('writes the figures with the grouping of the panel’s language', async () => {
    showWeb(webOk, 'en')
    expect(card('web-visitors').getByText('1,621')).toBeTruthy()
    expect(card('web-bounce').getByText('41.5%')).toBeTruthy()
    expect(card('web-bounce').getByText(`−3 ${panelStrings.en.trendPoints}`)).toBeTruthy()
    await chartsLoaded()
    cleanup()
    // Spanish groups four digits too, as Catalan does.
    showWeb(webOk, 'es')
    expect(card('web-visitors').getByText('1.621')).toBeTruthy()
    await chartsLoaded()
  })

  it('marks sample figures', async () => {
    showWeb({ ...webOk, sample: true })
    expect(screen.getAllByText(ca.homeSample)).toHaveLength(1)
    expect(within(screen.getByTestId('home-web')).getByText(ca.homeSample)).toBeTruthy()
    expect([ca.homeSample, panelStrings.es.homeSample, panelStrings.en.homeSample]).toEqual(["Dades d'exemple", 'Datos de ejemplo', 'Sample data'])
    await chartsLoaded()
  })

  it('never shows a number for a source that is not connected', () => {
    show({ ...fullHome, web: webDisconnected })
    const web = screen.getByTestId('home-web')
    expect(screen.getAllByText(ca.sourceNotConnected)).toHaveLength(1)
    expect(within(web).getByText(ca.sourceNotConnected)).toBeTruthy()
    for (const id of ['web-visitors', 'web-pageviews', 'web-bounce', 'web-daily']) expect(screen.queryByTestId(id)).toBeNull()
    expect(web.textContent).not.toMatch(/\d/)
    // The rest of the home is still there.
    for (const id of ['home-contacts', 'home-today', 'home-pages', 'home-ring', 'home-activity']) expect(screen.getByTestId(id)).toBeTruthy()
  })

  it('says the figures could not be read when the source does not answer', () => {
    showWeb(webUnavailable)
    const web = screen.getByTestId('home-web')
    expect(within(web).getByText(ca.sourceUnavailable)).toBeTruthy()
    expect(within(web).queryByText(ca.sourceNotConnected)).toBeNull()
    expect(ca.sourceUnavailable).not.toBe(ca.sourceNotConnected)
    for (const id of ['web-visitors', 'web-pageviews', 'web-bounce', 'web-daily']) expect(screen.queryByTestId(id)).toBeNull()
    expect(web.textContent).not.toMatch(/\d/)
  })

  it('shows no trend without a previous period', async () => {
    showWeb(webOkNoPrevious)
    expect(card('web-visitors').getByText('1.621')).toBeTruthy()
    expect(card('web-pageviews').getByText('3.120')).toBeTruthy()
    expect(card('web-bounce').getByText('41,5 %')).toBeTruthy()
    for (const id of ['web-visitors', 'web-pageviews', 'web-bounce']) {
      expect(screen.getByTestId(id).querySelector('[data-slot="badge"]')).toBeNull()
      // Neutral: it states the period, not a comparison.
      expect(card(id).getByText(ca.homeWebPeriod)).toBeTruthy()
      expect(card(id).queryByText(ca.homeWebCompare)).toBeNull()
    }
    await chartsLoaded()
  })

  it('tells how many contacts came through the form and never a share of visitors', () => {
    show()
    const contacts = screen.getByTestId('home-contacts')
    expect(card('home-contacts').getByText(ca.homeFigureReceived)).toBeTruthy()
    expect(card('home-contacts').getByText('6')).toBeTruthy()
    expect(card('home-contacts').getByText(fill(ca.homeContactsViaForm, { count: 3 }))).toBeTruthy()
    expect(ca.homeContactsViaForm).toMatch(/28 dies/)
    const todo = card('home-contacts').getByRole('link', { name: fill(ca.homeContactsTodo, { count: 2 }) })
    expect(todo.getAttribute('href')).toBe('/admin/contacts?tab=todo')
    expect(contacts.textContent).not.toContain('%')
  })

  it('lists what to do today, each contact linking to it in the agenda', () => {
    show()
    const today = screen.getByTestId('home-today')
    expect(within(today).getByText('Carla Mostra')).toBeTruthy()
    expect(within(today).getAllByText('Espera des de fa 3 dies')).toHaveLength(2)
    expect(hrefs(today)).toEqual([
      '/admin/contacts?tab=todo&id=1',
      '/admin/contacts?tab=todo&id=2',
      '/admin/contacts?tab=active&id=3',
      '/admin/contacts?tab=todo',
    ])
  })

  it('every list holds list items only, the separators inside them', async () => {
    const { container } = show()
    await chartsLoaded()
    expect(notListItems(container)).toEqual([])
  })

  it('says so when there is nothing to do today', () => {
    show(emptyHome)
    expect(card('home-today').getByText(ca.todayNothing)).toBeTruthy()
  })

  it('keeps the recently edited pages and drops the service card', () => {
    show()
    const pages = screen.getByTestId('home-pages')
    expect(within(pages).getByText('Inici')).toBeTruthy()
    expect(within(pages).getByText('Editada el 14 de gen., 10:00')).toBeTruthy()
    expect(hrefs(pages)).toEqual(['/admin/collections/pages/1', '/admin/collections/pages/2', '/admin/collections/pages'])
    expect(within(pages).getByRole('link', { name: ca.homePagesAll })).toBeTruthy()
    for (const id of ['home-service', 'home-latest', 'home-languages']) expect(screen.queryByTestId(id)).toBeNull()
    expect(document.body.textContent).not.toMatch(/suport@|business|starter/i)
  })

  it('says so when there are no pages yet', () => {
    show(emptyHome)
    expect(card('home-pages').getByText(ca.homePagesEmpty)).toBeTruthy()
  })

  it('shows the contacts by status, linking to the agenda summary', async () => {
    show()
    await chartsLoaded()
    // New, contacted and quoted are open: 2 + 1 + 1.
    expect(card('home-ring').getByTestId('status-ring-open').textContent).toContain('4')
    expect(card('home-ring').getByRole('link', { name: ca.homeRingLink }).getAttribute('href')).toBe('/admin/contacts?tab=todo&view=summary')
  })

  it('shows the recent activity, linking to the board, and says so when there is none', () => {
    show()
    expect(card('home-activity').getAllByTestId('activity-item')).toHaveLength(3)
    expect(card('home-activity').getByRole('link', { name: ca.homeActivityLink }).getAttribute('href')).toBe('/admin/contacts?tab=todo&view=board')
    cleanup()
    show(emptyHome)
    expect(card('home-activity').getByText(ca.summaryActivityEmpty)).toBeTruthy()
  })

  it('keeps the heading order: one h1, then a h2 per block', async () => {
    show()
    await chartsLoaded()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      ca.homeVisitsTitle,
      ca.homeTodayTitle,
      ca.homePagesTitle,
      ca.ringLabel,
      ca.summaryActivityTitle,
    ])
  })
})
