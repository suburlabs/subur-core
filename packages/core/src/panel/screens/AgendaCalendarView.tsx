'use client'

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { type JSX, useMemo, useState, useSyncExternalStore } from 'react'

import type { ContactActions } from '../client/actions.js'
import { addDays, noonStored, PANEL_TIMEZONE, startOfDay, todayIn } from '../data/today.js'
import type { CalendarData, ContactRow } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelLocale, PanelStrings } from '../i18n/strings.js'
import { Badge } from '../reui/badge.js'
import { EventCalendar, type EventCalendarRenderEventProps } from '../reui/event-calendar/event-calendar.js'
import { EventCalendarContent } from '../reui/event-calendar/event-calendar-content.js'
import type { CalendarEvent, CalendarView, EventCalendarInteractions } from '../reui/event-calendar/event-calendar-types.js'
import { Frame, FrameDescription, FrameHeader, FramePanel } from '../reui/frame.js'
import { Button } from '../ui/button.js'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemSeparator, ItemTitle } from '../ui/item.js'
import { cn } from '../../utilities/ui.js'
import { BlockTitle } from './BlockTitle.js'
import { CalendarDayList } from './CalendarDayList.js'
import { calendarI18nOf, DATE_LOCALES, monthTitleOf } from './calendarLabels.js'
import { type AgendaNav, contactFormatOf } from './contactFormat.js'
import { StatusPill } from './StatusPill.js'
import { useUndoableMove } from './useUndoableMove.js'

/** A follow-up is moved, never resized or drawn on an empty day. */
const INTERACTIONS: Partial<EventCalendarInteractions> = { drag: true, resize: false, selectSlot: false }
const VIEWS: CalendarView[] = ['month']

// Below this width the month's grid has no room for names: the month's follow-ups are listed day by day instead (our own
// list: the stock agenda view writes its dates in English order).
const PHONE = '(max-width: 767px)'
const subscribePhone = (onChange: () => void) => {
  const query = window.matchMedia(PHONE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
const isPhone = () => window.matchMedia(PHONE).matches
const notPhone = () => false

/**
 * A follow-up's chip: the dot and the name, as the stock chip draws an all-day event. A follow-up is a whole day but is
 * given to the calendar as a day-long timed event (see `events` below), whose stock chip would add its start time.
 */
function FollowUpChip({ occurrence }: EventCalendarRenderEventProps<ContactRow>): JSX.Element {
  return (
    <>
      <span aria-hidden className="-me-0.5 size-1.5 shrink-0 rounded-full bg-(--ec-event-color)" data-slot="event-calendar-event-dot" />
      <span className="truncate font-medium">{occurrence.event.title}</span>
    </>
  )
}
const renderFollowUp = (props: EventCalendarRenderEventProps<ContactRow>) => <FollowUpChip {...props} />

/** The month `delta` months after `month` (`YYYY-MM`). */
function monthAfter(month: string, delta: number): string {
  const [year, index] = month.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(year, index - 1 + delta, 1)).toISOString().slice(0, 7)
}

/**
 * The agenda's calendar: the month of the address, Monday to Sunday, with the open contacts' follow-ups as whole days and,
 * beside it, the open contacts without one. Dragging a follow-up to another day changes its date at once; the toast offers
 * «Desfés», and a refusal puts it back. Previous, next and today are addresses; a follow-up opens its contact beside.
 */
export function AgendaCalendarView({
  actions,
  calendar,
  locale,
  nav,
  now,
  onChanged,
  strings,
}: {
  actions: ContactActions
  calendar: CalendarData
  locale: PanelLocale
  nav: AgendaNav
  now: string
  onChanged: () => void
  strings: PanelStrings
}): JSX.Element {
  const phone = useSyncExternalStore(subscribePhone, isPhone, notPhone)
  const format = useMemo(() => contactFormatOf(locale, now, strings), [locale, now, strings])
  const i18n = useMemo(() => calendarI18nOf(locale, strings), [locale, strings])
  const { month } = calendar

  const [rows, setRows] = useState<ContactRow[]>(calendar.events)
  // The calendar follows the server's whenever it reloads; moves in between are this screen's.
  const [source, setSource] = useState(calendar)
  if (source !== calendar) {
    setSource(calendar)
    setRows(calendar.events)
  }

  const move = useUndoableMove<number, string>({
    apply: (id, day) => setRows((current) => current.map((row) => (row.id === id ? { ...row, followUpOn: day } : row))),
    message: (day) => fill(strings.calendarMovedTo, { date: format.date(noonStored(day)) }),
    onChanged,
    save: (id, day) => actions.setFollowUp(id, day),
    strings,
  })

  // Each follow-up spans its whole day, Madrid midnight to midnight, but is not flagged all-day: the stock month view draws
  // all-day events in an overlay inside the week's `row`, outside every `gridcell`, which assistive technology cannot place
  // in the grid (axe: aria-required-children). A day-long timed event is drawn inside its day's cell, and its chip
  // (`renderFollowUp`) and its label (`calendarI18nOf`) say the day, never a time.
  const events = useMemo(
    () =>
      rows.flatMap((row): CalendarEvent<ContactRow>[] =>
        row.followUpOn === null
          ? []
          : [
              {
                allDay: false,
                data: row,
                end: startOfDay(PANEL_TIMEZONE, addDays(row.followUpOn, 1)),
                id: String(row.id),
                start: startOfDay(PANEL_TIMEZONE, row.followUpOn),
                title: row.name || strings.contactNoName,
              },
            ],
      ),
    [rows, strings],
  )
  const date = useMemo(() => startOfDay(PANEL_TIMEZONE, `${month}-01`), [month])
  const inMonth = rows.filter((row) => row.followUpOn?.startsWith(month)).length
  const thisMonth = todayIn(PANEL_TIMEZONE, new Date(now)).slice(0, 7)
  const monthLink = (target: string) => ({ href: nav.href({ month: target }), onClick: nav.follow({ month: target }) })

  return (
    <div className="@container" data-testid="agenda-calendar">
      <div className="grid grid-cols-1 items-start gap-4 @min-[1024px]:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Frame>
            <FrameHeader>
              <nav aria-label={strings.calendarMonths} className="flex flex-wrap items-center gap-2">
                <Button asChild size="sm" variant="outline">
                  <a {...monthLink(thisMonth)}>{strings.calendarToday}</a>
                </Button>
                <Button asChild size="icon-sm" variant="outline">
                  <a aria-label={strings.calendarPrevious} {...monthLink(monthAfter(month, -1))}>
                    <ChevronLeftIcon />
                  </a>
                </Button>
                <Button asChild size="icon-sm" variant="outline">
                  <a aria-label={strings.calendarNext} {...monthLink(monthAfter(month, 1))}>
                    <ChevronRightIcon />
                  </a>
                </Button>
                <h2 className="ms-1 text-base font-semibold">{monthTitleOf(locale, new Date(noonStored(`${month}-15`)))}</h2>
                <span className="ms-auto text-sm text-muted-foreground">{fill(strings.calendarCount, { count: inMonth })}</span>
              </nav>
            </FrameHeader>
            <FramePanel className="min-w-0">
              {phone ? (
                <CalendarDayList locale={locale} month={month} nav={nav} rows={rows} strings={strings} today={todayIn(PANEL_TIMEZONE, new Date(now))} />
              ) : (
                <EventCalendar<ContactRow>
                  className="h-[36rem]"
                  date={date}
                  enableShortcuts={false}
                  events={events}
                  i18n={i18n}
                  interactions={INTERACTIONS}
                  locale={DATE_LOCALES[locale]}
                  onEventClick={(occurrence) => nav.go({ id: Number(occurrence.eventId) })}
                  renderEvent={renderFollowUp}
                  onEventUpdate={(update) => {
                    const id = Number(update.event.id)
                    const from = rows.find((row) => row.id === id)?.followUpOn
                    const to = todayIn(PANEL_TIMEZONE, update.start)
                    if (!from || from === to) return false
                    void move(id, from, to)
                  }}
                  timeZone={PANEL_TIMEZONE}
                  view="month"
                  views={VIEWS}
                  weekStartsOn={1}
                >
                  <EventCalendarContent />
                </EventCalendar>
              )}
            </FramePanel>
          </Frame>
          <p className="text-sm text-muted-foreground">{phone ? strings.calendarHintPhone : strings.calendarHint}</p>
        </div>

        <Frame data-testid="calendar-undated">
          <FrameHeader>
            <div className="flex items-center gap-2">
              <BlockTitle>{strings.calendarUndatedTitle}</BlockTitle>
              <Badge className="tabular-nums" variant="outline">
                {calendar.undatedTotal}
              </Badge>
            </div>
            <FrameDescription>{strings.calendarUndatedLead}</FrameDescription>
            {calendar.undatedTotal > calendar.undated.length && (
              <FrameDescription className="text-xs" data-testid="calendar-undated-capped">
                {fill(strings.calendarUndatedCapped, { count: calendar.undated.length })} ·{' '}
                <a
                  aria-label={strings.calendarUndatedAll}
                  className="font-medium text-panel-link underline-offset-4 hover:underline"
                  href={nav.href({ id: null, month: null, page: 1, query: '', tab: 'all', view: 'list' })}
                  onClick={nav.follow({ id: null, month: null, page: 1, query: '', tab: 'all', view: 'list' })}
                >
                  {strings.boardClosedAll}
                </a>
              </FrameDescription>
            )}
          </FrameHeader>
          <FramePanel>
            {calendar.undated.length === 0 ? (
              <p className="text-sm text-muted-foreground">{strings.calendarUndatedEmpty}</p>
            ) : (
              <ItemGroup>
                {calendar.undated.map((row, index) => {
                  const name = row.name || strings.contactNoName
                  return (
                    <div key={row.id} role="listitem">
                      {index > 0 && <ItemSeparator />}
                      <Item className={cn('relative px-0 has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring/50', nav.selectedId === row.id && 'bg-accent')} size="sm">
                        <ItemContent className="min-w-0">
                          <ItemTitle className="w-full min-w-0">
                            <a
                              aria-current={nav.selectedId === row.id || undefined}
                              className="min-w-0 truncate outline-none after:absolute after:inset-0 focus-visible:underline"
                              href={nav.href({ id: row.id })}
                              onClick={nav.follow({ id: row.id })}
                            >
                              {name}
                            </a>
                          </ItemTitle>
                          {row.subject && <ItemDescription className="line-clamp-1">{row.subject}</ItemDescription>}
                        </ItemContent>
                        <ItemActions>
                          <StatusPill status={row.status} strings={strings} />
                        </ItemActions>
                      </Item>
                    </div>
                  )
                })}
              </ItemGroup>
            )}
          </FramePanel>
        </Frame>
      </div>
    </div>
  )
}
