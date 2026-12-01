// core/packages/core/tests/int/agendaBoardView.int.spec.tsx — the agenda's board: a column per status, moves that show at
// once, «Desfés» in the toast, and the card back in place when the server refuses. Dragging is the browser's (e2e); here
// the move goes through the card's «Mou a…» menu, which does the same.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { type ContactActions, PanelActionError } from '../../src/panel/client/actions.js'
import { BOARD_LIMIT } from '../../src/panel/data/constants.js'
import { fullBoard } from '../../src/panel/data/fixtures.js'
import type { BoardData, ContactStatus } from '../../src/panel/data/types.js'
import { fill } from '../../src/panel/i18n/fill.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import { AgendaBoardView } from '../../src/panel/screens/AgendaBoardView.js'
import { agendaHref, type AgendaNav, type AgendaState } from '../../src/panel/screens/contactFormat.js'
import { type PanelNotifier, PanelNotifierContext } from '../../src/panel/screens/notify.js'

const ca = panelStrings.ca
const NOW = '2026-01-15T09:00:00.000Z'
const STATE: AgendaState = { id: null, month: null, page: 1, query: '', tab: 'all', view: 'board' }

type MockActions = { [K in keyof ContactActions]: Mock<ContactActions[K]> }
let mock: MockActions
let onChanged: Mock<() => void>
let notify: { error: Mock<PanelNotifier['error']>; success: Mock<PanelNotifier['success']> }
let nav: AgendaNav & { go: Mock<AgendaNav['go']> }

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
  notify = { error: vi.fn<PanelNotifier['error']>(), success: vi.fn<PanelNotifier['success']>() }
  const href = (change: Partial<AgendaState>) => agendaHref('/admin/contacts', { ...STATE, ...change })
  nav = { follow: () => () => {}, go: vi.fn<AgendaNav['go']>(), href, selectedId: null }
})

afterEach(cleanup)

const view = (board: BoardData) => (
  <AgendaBoardView actions={mock} board={board} locale="ca" nav={nav} now={NOW} onChanged={onChanged} strings={ca} />
)
const withNotifier = (children: ReactNode) => <PanelNotifierContext.Provider value={notify}>{children}</PanelNotifierContext.Provider>
const show = (board: BoardData = fullBoard) => render(withNotifier(view(board)))

const column = (status: ContactStatus) => screen.getByTestId(`board-column-${status}`)
const count = (status: ContactStatus) => within(column(status)).getByTestId('board-count').textContent
const inColumn = (status: ContactStatus, id: number) => within(column(status)).queryByTestId(`board-card-${id}`)

/** Opens card `id`'s «Mou a…» menu from the keyboard and picks `label`. */
async function moveThroughMenu(id: number, name: string, label: string) {
  const trigger = within(screen.getByTestId(`board-card-${id}`)).getByRole('button', { name: fill(ca.boardMoveOf, { name }) })
  fireEvent.keyDown(trigger, { key: 'ArrowDown' })
  fireEvent.click(await screen.findByRole('menuitem', { name: label }))
}

describe('agenda board view', () => {
  it('draws a column per status with its count, and a card with name, subject, channel, date and assignee', () => {
    show()
    const titles = (['new', 'contacted', 'quoted', 'won', 'lost'] as const).map((status) => within(column(status)).getByRole('heading').textContent)
    expect(titles).toEqual([ca.contactStatusNew, ca.contactStatusContacted, ca.contactStatusQuoted, ca.contactStatusWon, ca.contactStatusLost])
    expect([count('new'), count('contacted'), count('quoted'), count('won'), count('lost')]).toEqual(['2', '1', '1', '1', '1'])

    const open = within(screen.getByTestId('board-card-3'))
    expect(open.getByRole('link', { name: 'Contacte 3' }).getAttribute('href')).toBe('/admin/contacts?tab=all&view=board&id=3')
    expect(open.getByText('Visita al local')).toBeTruthy()
    expect(open.getByText(ca.contactChannelWhatsapp)).toBeTruthy()
    // An open contact shows its follow-up; the others the day they arrived.
    expect(open.getByText(fill(ca.agendaFollowUpOn, { date: '15 de gen.' }))).toBeTruthy()
    expect(open.getByTitle('Ada Prova')).toBeTruthy()
    expect(within(screen.getByTestId('board-card-1')).getByText(fill(ca.contactReceived, { date: '12 de gen.' }))).toBeTruthy()
    expect(within(screen.getByTestId('board-card-2')).getByRole('link', { name: ca.contactNoName })).toBeTruthy()
  })

  it('is a named region the keyboard stops on, so its sideways scroll can be reached', () => {
    show()
    const region = screen.getByRole('region', { name: fill(ca.chartScrollLabel, { title: ca.agendaViewBoard }) })
    expect(region.getAttribute('tabindex')).toBe('0')
    for (const status of ['new', 'contacted', 'quoted', 'won', 'lost'] as const) expect(region.contains(column(status))).toBe(true)
  })

  it('says the closed columns hold the last 90 days and links them to the list', () => {
    show()
    for (const [status, name] of [
      ['won', ca.boardClosedAllWon],
      ['lost', ca.boardClosedAllLost],
    ] as const) {
      expect(within(column(status)).getByText(fill(ca.boardClosedWindow, { days: 90 }), { exact: false })).toBeTruthy()
      // A short visible label, «Veure'ls tots», and a name that starts with it and says where it goes.
      const link = within(column(status)).getByRole('link', { name })
      expect(link.textContent).toBe(ca.boardClosedAll)
      expect(name.startsWith(ca.boardClosedAll)).toBe(true)
      expect(link.getAttribute('href')).toBe('/admin/contacts?tab=closed')
    }
    expect(within(column('new')).queryByRole('link', { name: /Llista/ })).toBeNull()
  })

  it('warns when the board holds only the most recent cards', () => {
    show({ ...fullBoard, truncated: true })
    const notice = screen.getByTestId('board-truncated')
    expect(notice.textContent).toContain(fill(ca.boardTruncated, { count: BOARD_LIMIT }))
    expect(within(notice).getByRole('link', { name: ca.boardOpenList }).getAttribute('href')).toBe('/admin/contacts?tab=all')
    cleanup()
    show()
    expect(screen.queryByTestId('board-truncated')).toBeNull()
  })

  it('moves a card through the menu', async () => {
    show()
    await moveThroughMenu(1, 'Carla Mostra', ca.contactStatusQuoted)
    // At once, before the server answers.
    expect(inColumn('quoted', 1)).not.toBeNull()
    expect(inColumn('new', 1)).toBeNull()
    expect([count('new'), count('quoted')]).toEqual(['1', '2'])
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
    expect(mock.setStatus).toHaveBeenCalledTimes(1)
    expect(mock.setStatus).toHaveBeenCalledWith(1, 'quoted')
    expect(notify.success).toHaveBeenCalledWith(fill(ca.boardMovedTo, { status: ca.contactStatusQuoted }), {
      action: { label: ca.agendaUndo, onClick: expect.any(Function) },
    })
    // The keyboard stays on the card it moved, now in its new column.
    expect(document.activeElement).toBe(within(column('quoted')).getByRole('button', { name: fill(ca.boardMoveOf, { name: 'Carla Mostra' }) }))
  })

  it('offers only the other statuses in the menu', async () => {
    show()
    const trigger = within(screen.getByTestId('board-card-4')).getByRole('button', { name: fill(ca.boardMoveOf, { name: 'Contacte 4' }) })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const items = await screen.findAllByRole('menuitem')
    expect(items.map((item) => item.textContent)).toEqual([ca.contactStatusNew, ca.contactStatusContacted, ca.contactStatusWon, ca.contactStatusLost])
  })

  it('offers to undo a move', async () => {
    show()
    await moveThroughMenu(1, 'Carla Mostra', ca.contactStatusQuoted)
    await waitFor(() => expect(notify.success).toHaveBeenCalledTimes(1))
    const options = notify.success.mock.calls[0]?.[1]
    await act(async () => options?.action?.onClick())
    expect(mock.setStatus).toHaveBeenCalledTimes(2)
    expect(mock.setStatus).toHaveBeenLastCalledWith(1, 'new')
    expect(inColumn('new', 1)).not.toBeNull()
    expect(inColumn('quoted', 1)).toBeNull()
    expect([count('new'), count('quoted')]).toEqual(['2', '1'])
    // Undone, it says so, with no second «Desfés».
    expect(notify.success).toHaveBeenLastCalledWith(fill(ca.boardMovedTo, { status: ca.contactStatusNew }), undefined)
    expect(onChanged).toHaveBeenCalledTimes(2)
  })

  it('puts the card back when the server refuses', async () => {
    let refuse: (reason: unknown) => void = () => {}
    mock.setStatus.mockReturnValue(new Promise((_, reject) => (refuse = reject)))
    show()
    expect([count('new'), count('quoted')]).toEqual(['2', '1'])
    await moveThroughMenu(1, 'Carla Mostra', ca.contactStatusQuoted)
    expect(inColumn('quoted', 1)).not.toBeNull()
    expect([count('new'), count('quoted')]).toEqual(['1', '2'])

    await act(async () => refuse(new PanelActionError('No permès', 403)))
    expect(inColumn('new', 1)).not.toBeNull()
    expect(inColumn('quoted', 1)).toBeNull()
    expect([count('new'), count('quoted')]).toEqual(['2', '1'])
    expect(notify.error).toHaveBeenCalledWith('No permès')
    expect(notify.success).not.toHaveBeenCalled()
    // The server's state wins: the board reloads (a contact deleted elsewhere does not stay on screen).
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('a second move of the same card is sent only once the first has been saved, so the server keeps the latest', async () => {
    let finish: () => void = () => {}
    mock.setStatus.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve))).mockResolvedValue(undefined)
    show()
    // First move: still saving.
    await moveThroughMenu(1, 'Carla Mostra', ca.contactStatusQuoted)
    // Second move of the same card shows at once, but waits for the first save; another card does not wait.
    await moveThroughMenu(1, 'Carla Mostra', ca.contactStatusWon)
    expect(inColumn('won', 1)).not.toBeNull()
    await moveThroughMenu(4, 'Contacte 4', ca.contactStatusLost)
    await waitFor(() => expect(mock.setStatus.mock.calls).toEqual([
      [1, 'quoted'],
      [4, 'lost'],
    ]))
    // The first save lands late: only then is the second sent.
    await act(async () => finish())
    await waitFor(() => expect(mock.setStatus).toHaveBeenLastCalledWith(1, 'won'))
    expect(mock.setStatus).toHaveBeenCalledTimes(3)
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(3))
    expect(inColumn('won', 1)).not.toBeNull()
  })

  it('a refusal that arrives after a newer move of the same card leaves the newer move in place', async () => {
    let refuse: (reason: unknown) => void = () => {}
    mock.setStatus.mockReturnValueOnce(new Promise((_, reject) => (refuse = reject))).mockResolvedValueOnce(undefined)
    show()
    // First move: still saving.
    await moveThroughMenu(1, 'Carla Mostra', ca.contactStatusQuoted)
    expect(inColumn('quoted', 1)).not.toBeNull()
    // Second move of the same card: shown, and queued behind the first.
    await moveThroughMenu(1, 'Carla Mostra', ca.contactStatusWon)
    expect(mock.setStatus.mock.calls).toEqual([[1, 'quoted']])
    // Then the first one is refused: it is no longer the latest, so the card stays where the latest put it, which is
    // then sent and saved.
    await act(async () => refuse(new PanelActionError('No permès', 403)))
    expect(inColumn('won', 1)).not.toBeNull()
    expect(inColumn('new', 1)).toBeNull()
    expect(notify.error).toHaveBeenCalledWith('No permès')
    await waitFor(() => expect(mock.setStatus.mock.calls).toEqual([
      [1, 'quoted'],
      [1, 'won'],
    ]))
    // And the board reloads after each, so the server's state is the one shown.
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2))
    expect(inColumn('won', 1)).not.toBeNull()
  })

  it('«Desfés» on an older toast of a card moved again since does nothing but reload', async () => {
    show()
    await moveThroughMenu(1, 'Carla Mostra', ca.contactStatusQuoted)
    await waitFor(() => expect(notify.success).toHaveBeenCalledTimes(1))
    await moveThroughMenu(1, 'Carla Mostra', ca.contactStatusWon)
    await waitFor(() => expect(notify.success).toHaveBeenCalledTimes(2))
    expect(onChanged).toHaveBeenCalledTimes(2)

    await act(async () => notify.success.mock.calls[0]?.[1]?.action?.onClick())
    expect(mock.setStatus).toHaveBeenCalledTimes(2)
    expect(inColumn('won', 1)).not.toBeNull()
    expect(onChanged).toHaveBeenCalledTimes(3)
    expect(notify.success).toHaveBeenCalledTimes(2)

    // The latest toast's «Desfés» still undoes.
    await act(async () => notify.success.mock.calls[1]?.[1]?.action?.onClick())
    expect(mock.setStatus).toHaveBeenLastCalledWith(1, 'quoted')
    expect(inColumn('quoted', 1)).not.toBeNull()
  })

  it('a refusal without a server message gives the generic one', async () => {
    mock.setStatus.mockRejectedValue(new TypeError('Failed to fetch'))
    show()
    await moveThroughMenu(4, 'Contacte 4', ca.contactStatusWon)
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith(ca.contactActionFailed))
    expect(inColumn('quoted', 4)).not.toBeNull()
  })

  it('follows the board it is given after a reload', () => {
    const { rerender } = show()
    const moved: BoardData = { ...fullBoard, columns: { ...fullBoard.columns, new: [], won: [...fullBoard.columns.won, ...fullBoard.columns.new] } }
    rerender(withNotifier(view(moved)))
    expect([count('new'), count('won')]).toEqual(['0', '3'])
    expect(within(column('new')).getByText(ca.boardEmptyColumn)).toBeTruthy()
  })

  it('marks the open contact', () => {
    nav.selectedId = 3
    show()
    expect(screen.getByTestId('board-card-3').getAttribute('data-selected')).toBe('true')
    expect(within(screen.getByTestId('board-card-3')).getByRole('link', { name: 'Contacte 3' }).getAttribute('aria-current')).toBe('true')
    expect(screen.getByTestId('board-card-1').getAttribute('data-selected')).toBeNull()
  })

  it('renders on the server as a placeholder: the drag library mounts in the browser only', () => {
    const html = renderToString(withNotifier(view(fullBoard)))
    expect(html).toContain('data-testid="board-loading"')
    expect(html).not.toContain('board-card-')
    expect(html).not.toContain('DndDescribedBy')
  })
})
