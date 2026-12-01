// core/packages/core/tests/int/homeScreen.int.spec.tsx — the panel's home screen, rendered with fixed data
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { emptyHome, fullHome, memberHome, webDisconnected, webOk, webOkNoPrevious, webUnavailable } from '../../src/panel/data/fixtures.js'
import type { ContactRow, HomeData, WebFigures } from '../../src/panel/data/types.js'
import { fill } from '../../src/panel/i18n/fill.js'
import { type PanelLocale, panelStrings } from '../../src/panel/i18n/strings.js'
import { HomeScreen, TODAY_BESIDE_CHART } from '../../src/panel/screens/HomeScreen.js'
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
/** True when `a` comes before `b` in the document. */
const before = (a: HTMLElement, b: HTMLElement) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
/** `count` contacts due today, all new, the oldest first. */
const todayOf = (count: number): ContactRow[] =>
  Array.from({ length: count }, (_, i) => ({ ...(fullHome.today[0] as ContactRow), id: 10 + i, name: `Contacte ${10 + i}` }))
/** The day labels of the daily visitors' table. */
const dailyTable = () => {
  fireEvent.click(card('web-daily').getByRole('radio', { name: ca.chartViewTable }))
  return within(card('web-daily').getByRole('table'))
}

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

  it('marks the last day as in progress only when the data says it is today', async () => {
    showWeb(webOk)
    expect(webOk.lastDayInProgress).toBe(true)
    expect(screen.getByTestId('web-daily-chart').dataset.inProgress).toBe('true')
    expect(card('web-daily').getByText(ca.homeVisitsInProgress)).toBeTruthy()
    await chartsLoaded()
    expect(dailyTable().getByText(fill(ca.chartInProgress, { date: '15 de gen.' }))).toBeTruthy()
    cleanup()

    // A series that ends yesterday: nothing is in progress, and the panel says nothing of the kind.
    showWeb({ ...webOk, lastDayInProgress: false })
    expect(screen.getByTestId('web-daily-chart').dataset.inProgress).toBe('false')
    expect(card('web-daily').queryByText(ca.homeVisitsInProgress)).toBeNull()
    expect(card('web-daily').getByText(ca.homeVisitsConsent)).toBeTruthy()
    await chartsLoaded()
    expect(dailyTable().queryByText(/en curs/)).toBeNull()
    cleanup()

    // One day only: there is no segment to dash, so no note either.
    showWeb({ ...webOk, daily: webOk.daily.slice(-1), lastDayInProgress: true })
    expect(screen.getByTestId('web-daily-chart').dataset.inProgress).toBe('false')
    expect(card('web-daily').queryByText(ca.homeVisitsInProgress)).toBeNull()
    expect(card('web-daily').getByText(ca.homeVisitsConsent)).toBeTruthy()
    await chartsLoaded()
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
    expect(card('web-daily').getByText(ca.homeSample)).toBeTruthy()
    expect([ca.homeSample, panelStrings.es.homeSample, panelStrings.en.homeSample]).toEqual(["Dades d'exemple", 'Datos de ejemplo', 'Sample data'])
    // Each figure carries the short mark too, beside its name: on a phone the chart is a screen away.
    for (const id of ['web-visitors', 'web-pageviews', 'web-bounce']) expect(card(id).getByText(ca.homeSampleShort)).toBeTruthy()
    expect([ca.homeSampleShort, panelStrings.es.homeSampleShort, panelStrings.en.homeSampleShort]).toEqual(['Exemple', 'Ejemplo', 'Sample'])
    await chartsLoaded()
    cleanup()
    showWeb(webOk)
    expect(screen.queryByText(ca.homeSampleShort)).toBeNull()
    await chartsLoaded()
  })

  it('never shows a number for a source that is not connected', () => {
    show({ ...fullHome, web: webDisconnected })
    const web = screen.getByTestId('home-web')
    expect(screen.getAllByText(ca.sourceNotConnected)).toHaveLength(1)
    expect(within(web).getByText(ca.sourceNotConnected)).toBeTruthy()
    for (const id of ['web-visitors', 'web-pageviews', 'web-bounce', 'web-daily']) expect(screen.queryByTestId(id)).toBeNull()
    expect(web.textContent).not.toMatch(/\d/)
    expect([ca.sourceNotConnected, panelStrings.es.sourceNotConnected, panelStrings.en.sourceNotConnected]).toEqual([
      'Les visites encara no estan connectades',
      'Las visitas todavía no están conectadas',
      'Visits are not connected yet',
    ])
    expect(within(web).getByText(ca.homeWebDisconnectedHint)).toBeTruthy()
    expect(ca.homeWebDisconnectedHint).toMatch(/^No vol dir zero visites/)
    // The rest of the home is still there, and it leads: today and the contacts first, the notice after them.
    for (const id of ['home-contacts', 'home-today', 'home-pages', 'home-ring', 'home-activity']) expect(screen.getByTestId(id)).toBeTruthy()
    const [today, contacts, pages] = ['home-today', 'home-contacts', 'home-pages'].map((id) => screen.getByTestId(id)) as [HTMLElement, HTMLElement, HTMLElement]
    expect(before(today, contacts)).toBe(true)
    expect(before(contacts, web)).toBe(true)
    expect(before(web, pages)).toBe(true)
  })

  it('with figures, the visits lead and today sits beside the chart', () => {
    show()
    const [web, contacts, today] = ['home-web', 'home-contacts', 'home-today'].map((id) => screen.getByTestId(id)) as [HTMLElement, HTMLElement, HTMLElement]
    expect(before(web, contacts)).toBe(true)
    expect(before(contacts, today)).toBe(true)
  })

  it('says the figures could not be read when the source does not answer', () => {
    showWeb(webUnavailable)
    const web = screen.getByTestId('home-web')
    expect(within(web).getByText(ca.sourceUnavailable)).toBeTruthy()
    expect(within(web).queryByText(ca.sourceNotConnected)).toBeNull()
    expect(ca.sourceUnavailable).toBe('Ara no hem pogut llegir les visites')
    expect(within(web).getByText(ca.homeWebUnavailableHint)).toBeTruthy()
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
    expect(todo.className).toMatch(/warning/)
  })

  it('says there is nothing to attend to, without the warning tone, when nobody waits', () => {
    show({ ...fullHome, contacts: { ...fullHome.contacts, todo: 0 } })
    const none = card('home-contacts').getByText(ca.homeContactsNoneTodo)
    expect(none.closest('[data-slot="badge"]')?.className).not.toMatch(/warning/)
    expect(card('home-contacts').queryByText(fill(ca.homeContactsTodo, { count: 0 }))).toBeNull()
    expect([ca.homeContactsNoneTodo, panelStrings.es.homeContactsNoneTodo, panelStrings.en.homeContactsNoneTodo]).toEqual([
      'Res per atendre',
      'Nada por atender',
      'Nothing to attend to',
    ])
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

  it('beside the chart, today lists whole compact rows up to its cap and says how many more wait', () => {
    expect(TODAY_BESIDE_CHART).toBeGreaterThanOrEqual(2)
    const waiting = TODAY_BESIDE_CHART + 2
    show({ ...fullHome, today: todayOf(waiting), todayTotal: waiting })
    const today = screen.getByTestId('home-today')
    const rows = [...today.querySelectorAll('[role="listitem"]')]
    expect(rows).toHaveLength(waiting)
    // From 1024 px the rows past the cap are not drawn, and every row drops its subject line.
    expect(rows.filter((row) => row.hasAttribute('data-past-cap'))).toHaveLength(2)
    expect(rows.slice(0, TODAY_BESIDE_CHART).every((row) => !row.hasAttribute('data-past-cap'))).toBe(true)
    expect(today.querySelectorAll('[data-compact-hidden]')).toHaveLength(waiting)
    expect(within(today).getByTestId('today-more').textContent).toBe(fill(ca.homeTodayMore, { count: 2 }))
    expect([ca.homeTodayMore, panelStrings.es.homeTodayMore, panelStrings.en.homeTodayMore]).toEqual([
      "i {count} més a l'agenda",
      'y {count} más en la agenda',
      'and {count} more in the agenda',
    ])
    cleanup()

    show({ ...fullHome, today: todayOf(TODAY_BESIDE_CHART), todayTotal: TODAY_BESIDE_CHART })
    expect(within(screen.getByTestId('home-today')).queryByTestId('today-more')).toBeNull()
    expect(screen.getByTestId('home-today').querySelectorAll('[data-past-cap]')).toHaveLength(0)
  })

  it('counts every contact due, not only the rows the reader sent', () => {
    // The reader sends at most its limit of rows; the badge and the «more» lines count from the true total.
    show({ ...fullHome, today: todayOf(4), todayTotal: 80 })
    const today = screen.getByTestId('home-today')
    expect(today.querySelectorAll('[role="listitem"]')).toHaveLength(4)
    expect(within(today).getByText('80')).toBeTruthy()
    // From 1024 px the card draws TODAY_BESIDE_CHART rows; below, every row the reader sent.
    expect(within(today).getByTestId('today-more').textContent).toBe(fill(ca.homeTodayMore, { count: 80 - TODAY_BESIDE_CHART }))
    expect(within(today).getByTestId('today-more-narrow').textContent).toBe(fill(ca.homeTodayMore, { count: 76 }))
    cleanup()

    // Wide, the four rows fit: one line, at every width.
    show({ ...fullHome, today: todayOf(4), todayTotal: 80, web: webDisconnected })
    const wide = screen.getByTestId('home-today')
    expect(within(wide).getByText('80')).toBeTruthy()
    expect(within(wide).getByTestId('today-more').textContent).toBe(fill(ca.homeTodayMore, { count: 76 }))
    expect(within(wide).getByTestId('today-more').className).not.toContain('hidden')
    expect(within(wide).queryByTestId('today-more-narrow')).toBeNull()
  })

  it('without visits, today is wide and keeps its full rows', () => {
    show({ ...fullHome, today: todayOf(4), todayTotal: 4, web: webDisconnected })
    const today = screen.getByTestId('home-today')
    expect(today.querySelectorAll('[role="listitem"]')).toHaveLength(4)
    expect(today.querySelectorAll('[data-compact-hidden]')).toHaveLength(0)
    expect(within(today).queryByTestId('today-more')).toBeNull()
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
