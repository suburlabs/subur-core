// core/packages/core/tests/int/homeScreen.int.spec.tsx — the panel's home screen, rendered with fixed data
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { emptyHome, fullHome } from '../../src/panel/data/fixtures.js'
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

  it('every figure states its period', () => {
    show()
    expect(screen.getByTestId('figure-received').textContent).toContain('6')
    expect(screen.getByTestId('figure-received').textContent).toContain(ca.periodLast28Days)
    expect(screen.getByTestId('figure-todo').textContent).toContain('2')
    expect(screen.getByTestId('figure-todo').textContent).toContain(ca.periodNow)
  })

  it('has no block for the latest contacts, the service or the visits any more', () => {
    show()
    for (const id of ['home-latest', 'home-service', 'home-languages', 'figure-visits']) expect(screen.queryByTestId(id)).toBeNull()
  })

  it('shows the recently edited pages with their date, linking to the editor', () => {
    show()
    const pages = screen.getByTestId('home-pages')
    expect(within(pages).getByText('Inici')).toBeTruthy()
    expect(within(pages).getByText('Editada el 14 de gen., 10:00')).toBeTruthy()
    expect(hrefs(pages)).toEqual(['/admin/collections/pages/1', '/admin/collections/pages/2'])
  })

  it('says so when there are no pages yet', () => {
    show(emptyHome)
    expect(within(screen.getByTestId('home-pages')).getByText(ca.homePagesEmpty)).toBeTruthy()
  })

  it('keeps the heading order: one h1, then a h2 per block', () => {
    show()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      ca.homeTodayTitle,
      ca.homePagesTitle,
    ])
  })
})
