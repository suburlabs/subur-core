// core/packages/core/tests/int/agendaCalendarView.int.spec.tsx — the agenda's calendar: the month of the address, Monday
// first, in the panel's language; follow-ups as days; a drop on a day saves that day, shows at once and goes back if the
// server refuses. Dragging is the browser's (e2e): here the drop reaches the view through the calendar's own update
// callback, exactly as the calendar's drag engine calls it.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { type ContactActions, PanelActionError } from '../../src/panel/client/actions.js'
import { fullCalendar } from '../../src/panel/data/fixtures.js'
import { startOfDay } from '../../src/panel/data/today.js'
import type { CalendarData } from '../../src/panel/data/types.js'
import { fill } from '../../src/panel/i18n/fill.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import type { CalendarEvent, EventCalendarProposedUpdate } from '../../src/panel/reui/event-calendar/event-calendar-types.js'
import { AgendaCalendarView } from '../../src/panel/screens/AgendaCalendarView.js'
import { agendaHref, type AgendaNav, type AgendaState } from '../../src/panel/screens/contactFormat.js'
import { type PanelNotifier, PanelNotifierContext } from '../../src/panel/screens/notify.js'

type CalendarProps = {
  events: CalendarEvent[]
  onEventClick: (occurrence: { eventId: string }, event: unknown) => void
  onEventUpdate: (update: EventCalendarProposedUpdate) => unknown
  view: string
  weekStartsOn: number
}
/** The props the view hands the stock calendar, which renders as it is. */
const calendarProps = vi.hoisted(() => ({ current: null as CalendarProps | null }))
vi.mock('../../src/panel/reui/event-calendar/event-calendar.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/panel/reui/event-calendar/event-calendar.js')>()
  function EventCalendar(props: Parameters<typeof original.EventCalendar>[0]) {
    calendarProps.current = props as unknown as CalendarProps
    return createElement(original.EventCalendar, props)
  }
  return { ...original, EventCalendar }
})

const ca = panelStrings.ca
const NOW = '2026-01-15T09:00:00.000Z'
const MADRID = 'Europe/Madrid'
const STATE: AgendaState = { id: null, month: '2026-01', page: 1, query: '', tab: 'all', view: 'calendar' }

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
  calendarProps.current = null
})

afterEach(cleanup)

const withNotifier = (children: ReactNode) => <PanelNotifierContext.Provider value={notify}>{children}</PanelNotifierContext.Provider>
const show = (calendar: CalendarData = fullCalendar, locale: 'ca' | 'es' = 'ca') =>
  render(
    withNotifier(
      <AgendaCalendarView actions={mock} calendar={calendar} locale={locale} nav={nav} now={NOW} onChanged={onChanged} strings={panelStrings[locale]} />,
    ),
  )

/** A phone: the media query the calendar asks about matches. */
function onPhone(): () => void {
  const original = window.matchMedia
  window.matchMedia = ((query: string) =>
    ({ ...original(query), addEventListener() {}, matches: query.includes('max-width'), removeEventListener() {} }) as MediaQueryList) as typeof window.matchMedia
  return () => {
    window.matchMedia = original
  }
}

const props = () => calendarProps.current as CalendarProps
const eventOf = (id: number) => props().events.find((event) => event.id === String(id)) as CalendarEvent
/** The calendar's drop of contact `id` on the cell of `day`: an all-day move to that day's midnight in Madrid. */
const drop = (id: number, day: string) =>
  act(async () => {
    props().onEventUpdate({
      allDay: true,
      end: startOfDay(MADRID, new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)),
      event: eventOf(id),
      occurrence: null,
      source: 'drag',
      start: startOfDay(MADRID, day),
    })
  })
const dayOfEvent = (id: number) => new Intl.DateTimeFormat('en-CA', { timeZone: MADRID }).format(eventOf(id).start)

describe('agenda calendar view', () => {
  it('shows the month of the address, Monday first, in the panel language, with the follow-ups as whole days', () => {
    show()
    expect(screen.getByRole('heading', { name: 'Gener del 2026' })).toBeTruthy()
    const headers = screen.getAllByRole('columnheader').map((cell) => cell.textContent)
    expect(headers[0]).toMatch(/^dl/)
    expect(headers[6]).toMatch(/^dg/)
    expect(props().weekStartsOn).toBe(1)
    expect(props().view).toBe('month')
    // A follow-up is a day, from midnight to midnight in Madrid, with no time on its chip. It is not flagged all-day: the
    // stock month view draws all-day events outside the grid's cells, where assistive technology cannot place them.
    expect(eventOf(3)).toMatchObject({ allDay: false, title: 'Contacte 3' })
    expect(eventOf(3).start.getTime()).toBe(startOfDay(MADRID, '2026-01-15').getTime())
    expect(eventOf(3).end.getTime()).toBe(startOfDay(MADRID, '2026-01-16').getTime())
    const chip = screen.getByRole('button', { name: /^Contacte 3/ })
    expect(chip.textContent).toBe('Contacte 3')
    // Its label says the day, never a time, and it sits in its day's cell.
    expect(chip.getAttribute('aria-label')).toBe('Contacte 3, 15 de gen.')
    expect(chip.closest('[role="gridcell"]')).not.toBeNull()
    expect(screen.getByText(fill(ca.calendarCount, { count: 1 }))).toBeTruthy()
    // The hint under the grid says how to move a follow-up.
    expect(screen.getByText(ca.calendarHint)).toBeTruthy()
  })

  it('on a phone lists the month day by day, each day named in the panel language and in its order', () => {
    const restore = onPhone()
    try {
      show()
      // The stock grid is not drawn at this width.
      expect(calendarProps.current).toBeNull()
      const list = within(screen.getByTestId('calendar-day-list'))
      // Contacte 3 on Thursday 15 January; contact 7's day (29 December) is drawn on the grid but is not in the month.
      expect(list.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['dijous, 15 de gener'])
      expect(list.getByRole('link', { name: 'Contacte 3' }).getAttribute('href')).toBe('/admin/contacts?tab=all&view=calendar&month=2026-01&id=3')
      expect(list.queryByRole('link', { name: 'Dídac Exemple' })).toBeNull()
      // Today is marked.
      const today = list.getByRole('heading', { name: 'dijous, 15 de gener' }).closest('[aria-current]')
      expect(today?.getAttribute('aria-current')).toBe('date')
      expect(within(today as HTMLElement).getByText(ca.calendarToday)).toBeTruthy()
      // The open contacts without a date stay below.
      expect(screen.getByTestId('calendar-undated')).toBeTruthy()
      // Nothing is dragged in the list: the hint sends to the contact's detail and never says to drag.
      expect(screen.getByText(ca.calendarHintPhone)).toBeTruthy()
      expect(screen.queryByText(ca.calendarHint)).toBeNull()
      expect(ca.calendarHintPhone).not.toMatch(/arrossega/i)
      cleanup()

      show(fullCalendar, 'es')
      expect(within(screen.getByTestId('calendar-day-list')).getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
        'jueves, 15 de enero',
      ])
      cleanup()

      show({ ...fullCalendar, events: [] })
      expect(within(screen.getByTestId('calendar-day-list')).getByText(ca.calendarNoEvents)).toBeTruthy()
    } finally {
      restore()
    }
  })

  it('changes month through the address', () => {
    show()
    const months = within(screen.getByRole('navigation', { name: ca.calendarMonths }))
    expect(months.getByRole('link', { name: ca.calendarPrevious }).getAttribute('href')).toBe('/admin/contacts?tab=all&view=calendar&month=2025-12')
    expect(months.getByRole('link', { name: ca.calendarNext }).getAttribute('href')).toBe('/admin/contacts?tab=all&view=calendar&month=2026-02')
    expect(months.getByRole('link', { name: ca.calendarToday }).getAttribute('href')).toBe('/admin/contacts?tab=all&view=calendar&month=2026-01')
  })

  it('lists the open contacts without a follow-up beside the month, each opening its card', () => {
    show()
    const undated = within(screen.getByTestId('calendar-undated'))
    expect(undated.getByRole('heading', { name: ca.calendarUndatedTitle })).toBeTruthy()
    expect(undated.getByRole('link', { name: 'Contacte 4' }).getAttribute('href')).toBe('/admin/contacts?tab=all&view=calendar&month=2026-01&id=4')
    cleanup()
    show({ ...fullCalendar, undated: [], undatedTotal: 0 })
    expect(within(screen.getByTestId('calendar-undated')).getByText(ca.calendarUndatedEmpty)).toBeTruthy()
  })

  it('counts every contact without a follow-up, and says so with a link to the List when the list is cut', () => {
    show()
    expect(within(screen.getByTestId('calendar-undated')).queryByTestId('calendar-undated-capped')).toBeNull()
    cleanup()

    show({ ...fullCalendar, undatedTotal: 120 })
    const undated = within(screen.getByTestId('calendar-undated'))
    expect(undated.getByText('120')).toBeTruthy()
    const note = within(undated.getByTestId('calendar-undated-capped'))
    expect(note.getByText(fill(ca.calendarUndatedCapped, { count: 1 }), { exact: false })).toBeTruthy()
    const link = note.getByRole('link', { name: ca.calendarUndatedAll })
    expect(link.textContent).toBe(ca.boardClosedAll)
    expect(link.getAttribute('href')).toBe('/admin/contacts?tab=all')
    expect([ca.calendarUndatedCapped, panelStrings.es.calendarUndatedCapped, panelStrings.en.calendarUndatedCapped]).toEqual([
      'Els {count} més recents',
      'Los {count} más recientes',
      'The {count} most recent',
    ])
  })

  it('opens the contact of a follow-up that is clicked', () => {
    show()
    act(() => props().onEventClick({ eventId: '3' }, {}))
    expect(nav.go).toHaveBeenCalledWith({ id: 3 })
  })

  it('saves the day of the cell', async () => {
    show()
    await drop(3, '2026-01-20')
    expect(mock.setFollowUp).toHaveBeenCalledTimes(1)
    expect(mock.setFollowUp).toHaveBeenCalledWith(3, '2026-01-20')
    expect(dayOfEvent(3)).toBe('2026-01-20')
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
    expect(notify.success).toHaveBeenCalledWith(fill(ca.calendarMovedTo, { date: '20 de gen.' }), {
      action: { label: ca.agendaUndo, onClick: expect.any(Function) },
    })

    // «Desfés» puts the follow-up back on its day through the same action.
    await act(async () => notify.success.mock.calls[0]?.[1]?.action?.onClick())
    expect(mock.setFollowUp).toHaveBeenLastCalledWith(3, '2026-01-15')
    expect(dayOfEvent(3)).toBe('2026-01-15')
  })

  it('a refusal that arrives after a newer drop of the same follow-up leaves the newer day in place', async () => {
    let refuse: (reason: unknown) => void = () => {}
    mock.setFollowUp.mockReturnValueOnce(new Promise((_, reject) => (refuse = reject))).mockResolvedValueOnce(undefined)
    show()
    await drop(3, '2026-01-20')
    await drop(3, '2026-01-22')
    // The second drop shows at once and is sent once the first save has settled.
    expect(dayOfEvent(3)).toBe('2026-01-22')
    expect(mock.setFollowUp).toHaveBeenCalledTimes(1)
    await act(async () => refuse(new PanelActionError('No permès', 403)))
    expect(dayOfEvent(3)).toBe('2026-01-22')
    await waitFor(() => expect(mock.setFollowUp).toHaveBeenCalledTimes(2))
    expect(mock.setFollowUp.mock.calls.at(-1)?.[1]).toBe('2026-01-22')
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2))
    expect(dayOfEvent(3)).toBe('2026-01-22')
  })

  it('a drop on the same day saves nothing', async () => {
    show()
    await drop(3, '2026-01-15')
    expect(mock.setFollowUp).not.toHaveBeenCalled()
  })

  it('puts the follow-up back when the server refuses', async () => {
    let refuse: (reason: unknown) => void = () => {}
    mock.setFollowUp.mockReturnValue(new Promise((_, reject) => (refuse = reject)))
    show()
    await drop(3, '2026-01-20')
    // At once, before the server answers.
    expect(dayOfEvent(3)).toBe('2026-01-20')
    await act(async () => refuse(new PanelActionError('No permès', 403)))
    expect(dayOfEvent(3)).toBe('2026-01-15')
    expect(notify.error).toHaveBeenCalledWith('No permès')
    expect(notify.success).not.toHaveBeenCalled()
    // The server's state wins: the calendar reloads.
    expect(onChanged).toHaveBeenCalledTimes(1)
  })
})
