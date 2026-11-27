// core/packages/core/tests/int/homeScreen.int.spec.tsx — the panel's home screen, rendered with fixed data
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { emptyHome, fullHome, memberHome } from '../../src/panel/data/fixtures.js'
import type { HomeData } from '../../src/panel/data/types.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import { HomeScreen } from '../../src/panel/screens/HomeScreen.js'

const ca = panelStrings.ca
/** Three days after contact 1 arrived. */
const NOW = '2026-01-15T09:00:00.000Z'

afterEach(cleanup)

/** The direct children of every list that are not list items: a list holds list items only (a separator included). */
const notListItems = (root: ParentNode) =>
  [...root.querySelectorAll('[role="list"]')].flatMap((list) =>
    [...list.children].filter((child) => child.getAttribute('role') !== 'listitem').map((child) => child.outerHTML.slice(0, 80)),
  )

const show = (data: HomeData = fullHome) => render(<HomeScreen data={data} locale="ca" now={NOW} strings={ca} />)
const hrefs = (root: HTMLElement) => within(root).getAllByRole('link').map((link) => link.getAttribute('href'))

describe('home screen', () => {
  it('greets the user by name, and without one when the name is empty', () => {
    show()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hola, Ada Prova')
    cleanup()
    show({ ...fullHome, userName: '' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(ca.homeGreetingNoName)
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

  it('every list holds list items only, the separators inside them', () => {
    const { container } = show()
    expect(notListItems(container)).toEqual([])
  })

  it('says so when there is nothing to do today', () => {
    show(emptyHome)
    expect(screen.getByText(ca.todayNothing)).toBeTruthy()
  })

  it('never shows a number for visits when the source is not connected', () => {
    for (const data of [fullHome, emptyHome]) {
      show(data)
      const tile = screen.getByTestId('figure-visits')
      expect(tile.textContent).toContain(ca.sourceNotConnected)
      expect(tile.textContent).not.toMatch(/\d/)
      cleanup()
    }
  })

  it('every figure states its period', () => {
    show()
    for (const id of ['figure-received', 'figure-todo', 'figure-active'])
      expect(screen.getByTestId(id).textContent).toMatch(new RegExp(`${ca.periodLast7Days}|${ca.periodNow}`))
    expect(screen.getByTestId('figure-received').textContent).toContain('6')
    expect(screen.getByTestId('figure-received').textContent).toContain(ca.periodLast7Days)
    expect(screen.getByTestId('figure-todo').textContent).toContain(ca.periodNow)
    expect(screen.getByTestId('figure-active').textContent).toContain(ca.periodNow)
  })

  it('shows the latest contacts with the day they arrived, linking to the agenda', () => {
    show()
    const latest = screen.getByTestId('home-latest')
    expect(within(latest).getAllByRole('listitem')).toHaveLength(5)
    expect(within(latest).getAllByText('Va arribar el 12 de gen.')).toHaveLength(5)
    expect(within(latest).getByText(ca.contactNoName)).toBeTruthy()
    expect(hrefs(latest)).toContain('/admin/contacts?tab=closed&id=5')
  })

  it('shows the recently edited pages with their date, linking to the editor', () => {
    show()
    const pages = screen.getByTestId('home-pages')
    expect(within(pages).getByText('Inici')).toBeTruthy()
    expect(within(pages).getByText('Editada el 14 de gen., 10:00')).toBeTruthy()
    expect(hrefs(pages)).toEqual(['/admin/collections/pages/1', '/admin/collections/pages/2'])
  })

  it('says so when there are no contacts or pages yet', () => {
    show(emptyHome)
    expect(within(screen.getByTestId('home-latest')).getByText(ca.contactsEmptyAll)).toBeTruthy()
    expect(within(screen.getByTestId('home-pages')).getByText(ca.homePagesEmpty)).toBeTruthy()
  })

  it('shows the service to an owner, linking to the service screen', () => {
    show()
    const service = screen.getByTestId('home-service')
    expect(service.textContent).toContain('Business')
    expect(hrefs(service)).toEqual(['/admin/service', 'mailto:suport@prova.example'])
  })

  it('lists the active languages, each named in its own language, in the order given', () => {
    show()
    const languages = within(screen.getByTestId('home-service')).getByTestId('home-languages')
    expect(languages.textContent).toContain(ca.homeServiceLanguages)
    expect(languages.textContent).toContain('Català, Español, English')
    expect([...languages.querySelectorAll('[lang]')].map((el) => el.getAttribute('lang'))).toEqual(['ca', 'es', 'en'])
    cleanup()
    show({ ...fullHome, service: { ...fullHome.service!, activeLocales: ['en', 'xx'] } })
    expect(screen.getByTestId('home-languages').textContent).toContain('English, XX')
  })

  it('hides the service block from a member', () => {
    show(memberHome)
    expect(screen.queryByTestId('home-service')).toBeNull()
    expect(screen.queryByTestId('home-languages')).toBeNull()
    expect(screen.queryByText(ca.homeServiceLanguages)).toBeNull()
  })

  it('keeps the heading order: one h1, then a h2 per block', () => {
    show()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      ca.homeTodayTitle,
      ca.homeLatestTitle,
      ca.homePagesTitle,
      ca.navService,
    ])
  })
})
