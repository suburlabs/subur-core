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
import { fill, panelStrings } from '../../src/panel/i18n/strings.js'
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
const show = (calendar: CalendarData = fullCalendar) =>
  render(withNotifier(<AgendaCalendarView actions={mock} calendar={calendar} locale="ca" nav={nav} now={NOW} onChanged={onChanged} strings={ca} />))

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
    // A follow-up is a day: all-day, from midnight to midnight in Madrid, with no time on its chip.
    expect(eventOf(3)).toMatchObject({ allDay: true, title: 'Contacte 3' })
    expect(eventOf(3).start.getTime()).toBe(startOfDay(MADRID, '2026-01-15').getTime())
    expect(eventOf(3).end.getTime()).toBe(startOfDay(MADRID, '2026-01-16').getTime())
    expect(screen.getByRole('button', { name: /^Contacte 3/ }).textContent).toBe('Contacte 3')
    expect(screen.getByText(fill(ca.calendarCount, { count: 1 }))).toBeTruthy()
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
    show({ ...fullCalendar, undated: [] })
    expect(within(screen.getByTestId('calendar-undated')).getByText(ca.calendarUndatedEmpty)).toBeTruthy()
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
    expect(onChanged).not.toHaveBeenCalled()
  })
})
