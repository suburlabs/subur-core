// core/packages/core/tests/int/contactsScreen.int.spec.tsx — the contacts agenda, rendered with fixed data and mocked actions
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { type ContactActions, PanelActionError } from '../../src/panel/client/actions.js'
import { emptyContacts, fullBoard, fullCalendar, fullContacts, fullSummary } from '../../src/panel/data/fixtures.js'
import type { ContactDetail, ContactsData, ContactsTab } from '../../src/panel/data/types.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import type { AgendaView } from '../../src/panel/screens/contactFormat.js'
import { ContactsScreen } from '../../src/panel/screens/ContactsScreen.js'

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/contacts', useRouter: () => router }))

const ca = panelStrings.ca
/** Three days after contact 1 arrived, a day and a half after contact 3 was contacted. */
const NOW = '2026-01-15T09:00:00.000Z'

type MockActions = { [K in keyof ContactActions]: Mock<ContactActions[K]> }
let mock: MockActions
let onChanged: Mock<() => void>

beforeEach(() => {
  mock = {
    addNote: vi.fn<ContactActions['addNote']>().mockResolvedValue(undefined),
    create: vi.fn<ContactActions['create']>().mockResolvedValue({ id: 99 }),
    remove: vi.fn<ContactActions['remove']>().mockResolvedValue(undefined),
    setAssignee: vi.fn<ContactActions['setAssignee']>().mockResolvedValue(undefined),
    setFollowUp: vi.fn<ContactActions['setFollowUp']>().mockResolvedValue(undefined),
    setStatus: vi.fn<ContactActions['setStatus']>().mockResolvedValue(undefined),
    setSubject: vi.fn<ContactActions['setSubject']>().mockResolvedValue(undefined),
  }
  onChanged = vi.fn<() => void>()
  router.push.mockClear()
  router.refresh.mockClear()
})

afterEach(cleanup)

const show = (data: ContactsData = fullContacts) =>
  render(<ContactsScreen actions={mock} data={data} locale="ca" now={NOW} onChanged={onChanged} strings={ca} view="list" />)

const selected = fullContacts.selected as ContactDetail
const withSelected = (rest: Partial<ContactDetail>): ContactsData => ({ ...fullContacts, selected: { ...selected, ...rest } })
const withMessage = (message: string) => withSelected({ message })
const row = (id: number) => screen.getByTestId(`contact-row-${id}`)
const advanceName = new RegExp(`^${ca.contactAdvance}`)

/** The direct children of every list that are not list items: a list holds list items only (a separator included). */
const notListItems = (root: ParentNode) =>
  [...root.querySelectorAll('[role="list"]')].flatMap((list) =>
    [...list.children].filter((child) => child.getAttribute('role') !== 'listitem').map((child) => child.outerHTML.slice(0, 80)),
  )

describe('contacts screen', () => {
  it('renders rows with name, status pill and waiting time', () => {
    show()
    const first = within(row(1))
    expect(first.getByText('Carla Mostra')).toBeTruthy()
    expect(first.getByText(ca.contactStatusNew)).toBeTruthy()
    expect(first.getByText('Espera des de fa 3 dies')).toBeTruthy()
    expect(first.getByText(ca.contactUnassigned)).toBeTruthy()

    const third = within(row(3))
    expect(third.getByText('Contacte 3')).toBeTruthy()
    expect(third.getByText(ca.contactStatusContacted)).toBeTruthy()
    expect(third.getByText('Espera des de fa 1 dia')).toBeTruthy()
    expect(third.getByText('Ada Prova')).toBeTruthy()
    // A closed contact says when it closed, not how long it waits.
    expect(within(row(5)).getByText(/^Tancat el /)).toBeTruthy()
  })

  it('shows «Sense nom» for a contact without a name', () => {
    show()
    expect(screen.getByText(ca.contactNoName)).toBeTruthy()
    expect(within(row(2)).getByText(ca.contactNoName)).toBeTruthy()
  })

  it('shows the three figures and the tab counts it is given', () => {
    show()
    const figures = within(screen.getByRole('region', { name: ca.contactsFiguresLabel }))
    expect(figures.getByText(ca.contactsTodoHint)).toBeTruthy()
    expect(within(screen.getByRole('tablist')).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      `${ca.contactsTabTodo}2`,
      `${ca.contactsTabActive}2`,
      `${ca.contactsTabClosed}2`,
      `${ca.contactsTabAll}6`,
    ])
  })

  it('the advance button moves new to contacted and then refreshes', async () => {
    show()
    fireEvent.click(screen.getAllByRole('button', { name: advanceName })[0] as HTMLElement)
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(mock.setStatus).toHaveBeenCalledWith(1, 'contacted')
  })

  it('a quoted, won or lost contact has no advance button in its row', () => {
    show()
    for (const id of [4, 5, 6]) expect(within(row(id)).queryByRole('button', { name: advanceName })).toBeNull()
    expect(within(row(3)).getByRole('button', { name: advanceName })).toBeTruthy()
  })

  it('the list holds list items only, the separators inside them', () => {
    const { container } = show()
    expect(notListItems(container)).toEqual([])
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(fullContacts.rows.length)
  })

  it('the tab panel is no tab stop of its own: the keyboard goes from the tabs to the rows', () => {
    show()
    expect(screen.getByRole('tabpanel').getAttribute('tabindex')).toBe('-1')
  })

  it("each row's status buttons name the contact they act on", () => {
    show()
    const first = within(row(1))
    expect(first.getByTestId('contact-advance').getAttribute('aria-label')).toBe('Següent pas per a Carla Mostra')
    expect(first.getByRole('button', { name: "Canvia l'estat de Carla Mostra" })).toBeTruthy()
    // A contact without a name is named as the row shows it.
    expect(within(row(2)).getByRole('button', { name: `Canvia l'estat de ${ca.contactNoName}` })).toBeTruthy()
  })

  it('a row moved out of the open tab leaves the focus on the list, not on the page', async () => {
    show({ ...fullContacts, tab: 'todo' })
    const advance = within(row(1)).getByTestId('contact-advance')
    advance.focus()
    fireEvent.click(advance)
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(document.activeElement).toBe(screen.getByRole('region', { name: ca.contactsListLabel }))
  })

  it('a member sees no delete button', () => {
    show(withSelected({ canDelete: false }))
    expect(screen.queryByRole('button', { name: ca.contactDelete })).toBeNull()
  })

  it('an owner deletes after confirming, and the contact closes', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: ca.contactDelete }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(ca.contactDeleteTitle)).toBeTruthy()
    expect(mock.remove).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: ca.contactDelete }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(mock.remove).toHaveBeenCalledWith(3)
    expect(router.push).toHaveBeenCalledWith('/admin/contacts?tab=all')
    // The open contact goes away with its delete button: the focus lands on the list.
    expect(document.activeElement).toBe(screen.getByRole('region', { name: ca.contactsListLabel }))
  })

  it('a delete that fails keeps the contact open and brings the focus back to the delete button', async () => {
    mock.remove.mockRejectedValue(new PanelActionError('No es pot esborrar', 403))
    show()
    const trigger = screen.getByRole('button', { name: ca.contactDelete })
    fireEvent.click(trigger)
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: ca.contactDelete }))
    expect(await screen.findByText('No es pot esborrar')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
    expect(router.push).not.toHaveBeenCalled()
  })

  it('a failing action shows the server message and does not refresh', async () => {
    mock.setStatus.mockRejectedValue(new PanelActionError('A la demo no es desa', 403))
    show()
    fireEvent.click(screen.getAllByRole('button', { name: advanceName })[0] as HTMLElement)
    expect(await screen.findByText('A la demo no es desa')).toBeTruthy()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('a failure without a server message shows the generic one', async () => {
    mock.addNote.mockRejectedValue(new TypeError('Failed to fetch'))
    show()
    fireEvent.change(screen.getByLabelText(ca.contactNoteLabel), { target: { value: 'Truco demà' } })
    fireEvent.click(screen.getByRole('button', { name: ca.contactNoteAdd }))
    expect(await screen.findByText(ca.contactActionFailed)).toBeTruthy()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('adds a note to the open contact', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: ca.contactNoteAdd }))
    expect(await screen.findByText(ca.contactNoteEmpty)).toBeTruthy()
    expect(mock.addNote).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText(ca.contactNoteLabel), { target: { value: '  Truco demà  ' } })
    fireEvent.click(screen.getByRole('button', { name: ca.contactNoteAdd }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(mock.addNote).toHaveBeenCalledWith(3, 'Truco demà')
  })

  it('shows the notes, with the agency by name and a missing author as such, and the history', () => {
    show(withSelected({ notes: [...selected.notes, { author: null, body: 'Nota sense autor', createdAt: NOW, id: 'n3' }] }))
    const detail = within(screen.getByTestId('contact-detail'))
    expect(detail.getByText('Trucada feta, demana pressupost.')).toBeTruthy()
    expect(detail.getByText(/^Subur/)).toBeTruthy()
    expect(detail.getByText(new RegExp(`^${ca.contactNoteAuthorless}`))).toBeTruthy()
    expect(detail.getByText('per Ada Prova')).toBeTruthy()
  })

  it('an imported history line says so, with its date, in place of "came in as"', () => {
    const at = '2025-11-03T10:00:00.000Z'
    show(withSelected({ history: [{ at, by: null, from: null, imported: true, to: 'contacted' }] }))
    const detail = within(screen.getByTestId('contact-detail'))
    const line = detail.getByText(ca.contactHistoryImported).closest('li') as HTMLElement
    expect(line.querySelector('time')?.getAttribute('dateTime')).toBe(at)
    expect(detail.queryByText(ca.contactHistoryCreated)).toBeNull()
  })

  it('a line that came in by hand or by the form keeps "came in as"', () => {
    show()
    const detail = within(screen.getByTestId('contact-detail'))
    expect(detail.getByText(ca.contactHistoryCreated)).toBeTruthy()
    expect(detail.queryByText(ca.contactHistoryImported)).toBeNull()
  })

  it('opens with the shared screen header at the base text size, the new contact button beside the title', () => {
    show()
    const root = screen.getByTestId('contacts-screen')
    expect(root.className.split(' ')).toContain('text-base')
    const header = root.querySelector(':scope > header') as HTMLElement
    expect(within(header).getByRole('heading', { level: 1, name: ca.contactsTitle })).toBeTruthy()
    expect(within(header).getByText(ca.contactsLead)).toBeTruthy()
    expect(within(header).getByRole('button', { name: ca.contactNew })).toBeTruthy()
  })

  it('the search box follows the search in the URL: after a new contact, Back or Forward', () => {
    const view = show({ ...fullContacts, query: 'ada' })
    const box = () => screen.getByRole('searchbox') as HTMLInputElement
    expect(box().value).toBe('ada')
    fireEvent.change(box(), { target: { value: 'ad' } })
    expect(box().value).toBe('ad')
    // A navigation without a search (a contact just created, or Back to the plain list) clears the box.
    view.rerender(<ContactsScreen actions={mock} data={{ ...fullContacts, query: '' }} locale="ca" now={NOW} onChanged={onChanged} strings={ca} view="list" />)
    expect(box().value).toBe('')
    // Forward to the search brings its term back.
    view.rerender(<ContactsScreen actions={mock} data={{ ...fullContacts, query: 'ada' }} locale="ca" now={NOW} onChanged={onChanged} strings={ca} view="list" />)
    expect(box().value).toBe('ada')
    // Typing is kept while the URL does not change.
    fireEvent.change(box(), { target: { value: 'adam' } })
    view.rerender(<ContactsScreen actions={mock} data={{ ...fullContacts, query: 'ada' }} locale="ca" now={NOW} onChanged={onChanged} strings={ca} view="list" />)
    expect(box().value).toBe('adam')
  })

  it('renders a hostile message as text', () => {
    show(withMessage('<img src=x onerror=alert(1)>' + 'a'.repeat(5000)))
    expect(document.querySelector('img')).toBeNull()
    expect(screen.getByTestId('contact-message').textContent).toContain('<img src=x')
  })

  it('an empty tab explains itself', () => {
    show(emptyContacts)
    expect(screen.getByText(ca.contactsEmptyTodo)).toBeTruthy()
    expect(screen.getByText(ca.contactsEmptyTodoHint)).toBeTruthy()
    expect(screen.queryByTestId(/^contact-row-/)).toBeNull()
  })

  it('every tab has its own empty state, and a search with no result says so', () => {
    const cases: [ContactsTab, string][] = [
      ['active', ca.contactsEmptyActive],
      ['closed', ca.contactsEmptyClosed],
      ['all', ca.contactsEmptyAll],
    ]
    for (const [tab, text] of cases) {
      show({ ...emptyContacts, tab })
      expect(screen.getByText(text)).toBeTruthy()
      cleanup()
    }
    show({ ...emptyContacts, query: 'zzz', tab: 'all' })
    expect(screen.getByText(ca.contactsEmptySearch)).toBeTruthy()
  })

  it('an empty page past the end of a tab with contacts offers the first page, not "nothing here"', () => {
    show({ ...fullContacts, page: 3, rows: [], selected: null, totalPages: 2 })
    expect(screen.queryByText(ca.contactsEmptyAll)).toBeNull()
    expect(screen.queryByText(/Pàgina 3 de 2/)).toBeNull()
    const back = screen.getByRole('link', { name: ca.contactsFirstPage })
    expect(back.getAttribute('href')).toBe('/admin/contacts?tab=all')
    fireEvent.click(back)
    expect(router.push).toHaveBeenLastCalledWith('/admin/contacts?tab=all')
  })

  it('the state lives in the URL: tabs, search and opening a contact navigate', () => {
    show()
    fireEvent.mouseDown(screen.getByRole('tab', { name: new RegExp(`^${ca.contactsTabActive}`) }))
    expect(router.push).toHaveBeenLastCalledWith('/admin/contacts?tab=active')

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'carla' } })
    fireEvent.submit(screen.getByRole('search'))
    expect(router.push).toHaveBeenLastCalledWith('/admin/contacts?tab=all&q=carla')

    fireEvent.click(within(row(1)).getByRole('link', { name: 'Carla Mostra' }))
    expect(router.push).toHaveBeenLastCalledWith('/admin/contacts?tab=all&id=1')
  })

  it('creates a contact by hand, asking first for a name, an email or a phone', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: ca.contactNew }))
    const dialog = await screen.findByRole('dialog', { name: ca.contactNew })
    fireEvent.click(within(dialog).getByRole('button', { name: ca.contactCreate }))
    const error = await within(dialog).findByText(ca.contactNeedsIdentity)
    expect(mock.create).not.toHaveBeenCalled()
    // The one message belongs to the three fields: each of them points to it.
    for (const label of [ca.contactName, ca.contactEmail, ca.contactPhone]) {
      const input = within(dialog).getByLabelText(label)
      expect(input.getAttribute('aria-invalid')).toBe('true')
      expect(input.getAttribute('aria-describedby')).toBe(error.id)
    }
    expect(error.id).not.toBe('')

    fireEvent.change(within(dialog).getByLabelText(ca.contactName), { target: { value: 'Dani Inventat' } })
    fireEvent.click(within(dialog).getByRole('button', { name: ca.contactCreate }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(mock.create).toHaveBeenCalledWith({ channel: 'phone', name: 'Dani Inventat' })
    expect(router.push).toHaveBeenLastCalledWith('/admin/contacts?tab=todo&id=99')
  })
})

describe('agenda views', () => {
  const showView = (view: AgendaView, data: ContactsData = fullContacts) =>
    render(
      <ContactsScreen
        actions={mock}
        board={view === 'board' ? fullBoard : undefined}
        calendar={view === 'calendar' ? fullCalendar : undefined}
        data={data}
        locale="ca"
        now={NOW}
        onChanged={onChanged}
        strings={ca}
        summary={fullSummary}
        view={view}
      />,
    )
  const views = () => within(screen.getByRole('navigation', { name: ca.agendaViewsLabel }))

  it('offers the four views and marks the current one', async () => {
    showView('summary', { ...fullContacts, selected: null, tab: 'active' })
    await screen.findByTestId('agenda-summary')
    const links = views().getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([ca.agendaViewSummary, ca.agendaViewList, ca.agendaViewBoard, ca.agendaViewCalendar])
    const current = links.filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current.map((link) => link.textContent)).toEqual([ca.agendaViewSummary])
    // The list's filter travels with the views; the list itself is written without `view`, its default.
    expect(views().getByRole('link', { name: ca.agendaViewList }).getAttribute('href')).toBe('/admin/contacts?tab=active')
    expect(views().getByRole('link', { name: ca.agendaViewBoard }).getAttribute('href')).toBe('/admin/contacts?tab=active&view=board')
    // The views sit in the screen's header, beside the new contact button.
    const header = screen.getByTestId('contacts-screen').querySelector(':scope > header') as HTMLElement
    expect(within(header).getByRole('navigation', { name: ca.agendaViewsLabel })).toBeTruthy()
  })

  it('the summary replaces the list, and the list is the default view', async () => {
    showView('summary')
    expect(await screen.findByTestId('agenda-summary')).toBeTruthy()
    expect(screen.queryByRole('region', { name: ca.contactsListLabel })).toBeNull()
    expect(screen.queryByTestId('contact-row-1')).toBeNull()
    cleanup()

    showView('list')
    expect(screen.queryByTestId('agenda-summary')).toBeNull()
    expect(screen.getByTestId('contact-row-1')).toBeTruthy()
    expect(views().getByRole('link', { name: ca.agendaViewList }).getAttribute('aria-current')).toBe('page')
  })

  it('the board and the calendar replace the list and its figures, each in its own region', async () => {
    for (const [view, testId] of [
      ['board', 'agenda-board'],
      ['calendar', 'agenda-calendar'],
    ] as const) {
      showView(view)
      // The view's code loads on demand; the calendar's is large.
      expect(await screen.findByTestId(testId, {}, { timeout: 10_000 })).toBeTruthy()
      expect(screen.queryByRole('region', { name: ca.contactsListLabel })).toBeNull()
      expect(screen.queryByRole('region', { name: ca.contactsFiguresLabel })).toBeNull()
      expect(screen.getByRole('region', { name: view === 'board' ? ca.agendaViewBoard : ca.agendaViewCalendar })).toBeTruthy()
      // The open contact stays open beside the view.
      expect(screen.getByTestId('contact-detail')).toBeTruthy()
      cleanup()
    }
  })

  it('a view whose data did not come shows the list', () => {
    render(<ContactsScreen actions={mock} data={fullContacts} locale="ca" now={NOW} onChanged={onChanged} strings={ca} view="board" />)
    expect(screen.getByTestId('contact-row-1')).toBeTruthy()
    expect(screen.getByRole('region', { name: ca.agendaViewList })).toBeTruthy()
  })

  it('a card on the board opens its contact, and the calendar keeps its month in every address', async () => {
    showView('board', { ...fullContacts, selected: null })
    fireEvent.click(within(await screen.findByTestId('board-card-4', {}, { timeout: 10_000 })).getByRole('link', { name: 'Contacte 4' }))
    expect(router.push).toHaveBeenCalledWith('/admin/contacts?tab=all&view=board&id=4')
    cleanup()

    showView('calendar', { ...fullContacts, selected: null })
    await screen.findByTestId('agenda-calendar', {}, { timeout: 10_000 })
    expect(views().getByRole('link', { name: ca.agendaViewBoard }).getAttribute('href')).toBe('/admin/contacts?tab=all&view=board&month=2026-01')
    fireEvent.click(within(screen.getByTestId('calendar-undated')).getByRole('link', { name: 'Contacte 4' }))
    expect(router.push).toHaveBeenLastCalledWith('/admin/contacts?tab=all&view=calendar&month=2026-01&id=4')
  })

  it('deleting the open contact from the board leaves the focus on the view, not on the page', async () => {
    showView('board')
    await screen.findByTestId('agenda-board', {}, { timeout: 10_000 })
    fireEvent.click(screen.getByRole('button', { name: ca.contactDelete }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: ca.contactDelete }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(document.activeElement).toBe(screen.getByRole('region', { name: ca.agendaViewBoard }))
  })

  it('the open contact shows beside the summary too', async () => {
    showView('summary')
    expect(await screen.findByTestId('agenda-summary')).toBeTruthy()
    expect(screen.getByTestId('contact-detail')).toBeTruthy()
  })

  it('deleting the open contact from the summary leaves the focus on the view, not on the page', async () => {
    showView('summary')
    await screen.findByTestId('agenda-summary')
    fireEvent.click(screen.getByRole('button', { name: ca.contactDelete }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: ca.contactDelete }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(mock.remove).toHaveBeenCalledWith(3)
    expect(router.push).toHaveBeenCalledWith('/admin/contacts?tab=all&view=summary')
    // No list in this view: the focus falls back to the view's own region, named after the view.
    expect(document.activeElement).toBe(screen.getByRole('region', { name: ca.agendaViewSummary }))
    expect(document.activeElement).not.toBe(document.body)
  })
})
