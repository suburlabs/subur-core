import type { MouseEvent } from 'react'

import { PANEL_TIMEZONE } from '../data/today.js'
import type { ContactChannel, ContactRow, ContactsTab, ContactStatus } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelKey, PanelLocale, PanelStrings } from '../i18n/strings.js'

/** How the screens write a contact's channel, dates and waiting time, in the panel's time zone. */
export type ContactFormat = {
  /** «fa 2 hores»: how long ago, in the same units as `waiting`. */
  ago: (iso: string) => string
  channel: (channel: ContactChannel) => string
  date: (iso: string) => string
  dateTime: (iso: string) => string
  /** «Waiting for 3 days» while open; «Closed on 18 Nov» once won or lost. */
  waiting: (row: ContactRow) => string
}

const CHANNEL_KEYS: Record<ContactChannel, PanelKey> = {
  email: 'contactChannelEmail',
  form: 'contactChannelForm',
  other: 'contactChannelOther',
  phone: 'contactChannelPhone',
  whatsapp: 'contactChannelWhatsapp',
}

/** A channel's name in the panel's language. */
export const channelLabel = (channel: ContactChannel, strings: PanelStrings): string => strings[CHANNEL_KEYS[channel]]

const CLOSED: readonly ContactStatus[] = ['won', 'lost']

/** The time from `from` to `now` in its largest whole unit (minutes under an hour, hours under a day, then days), at least a minute. */
function elapsed(from: string, now: string): [number, 'day' | 'hour' | 'minute'] {
  const minutes = Math.max(1, Math.floor((Date.parse(now) - Date.parse(from)) / 60_000))
  return minutes < 60 ? [minutes, 'minute'] : minutes < 24 * 60 ? [Math.floor(minutes / 60), 'hour'] : [Math.floor(minutes / (24 * 60)), 'day']
}

/** `now` is the request's time (ISO), so relative times come out the same on the server and in the browser. */
export function contactFormatOf(locale: PanelLocale, now: string, strings: PanelStrings): ContactFormat {
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: PANEL_TIMEZONE })
  const dateTime = new Intl.DateTimeFormat(locale, { day: 'numeric', hour: '2-digit', minute: '2-digit', month: 'short', timeZone: PANEL_TIMEZONE })
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  /** «3 days». */
  const waitedFor = (from: string) => {
    const [value, unit] = elapsed(from, now)
    return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(value)
  }
  return {
    ago: (iso) => {
      const [value, unit] = elapsed(iso, now)
      return relative.format(-value, unit)
    },
    channel: (channel) => channelLabel(channel, strings),
    date: (iso) => date.format(new Date(iso)),
    dateTime: (iso) => dateTime.format(new Date(iso)),
    waiting: (row) =>
      CLOSED.includes(row.status)
        ? fill(strings.contactClosedOn, { date: date.format(new Date(row.waitingSince)) })
        : fill(strings.contactWaiting, { time: waitedFor(row.waitingSince) }),
  }
}

/** The agenda's views. The list is the default; `tab` stays the list's status filter in every view. */
export type AgendaView = 'summary' | 'list' | 'board' | 'calendar'
export const AGENDA_VIEWS: readonly AgendaView[] = ['summary', 'list', 'board', 'calendar']

/** `month`: the calendar's month, `YYYY-MM`; null for the current one. */
export type AgendaState = { id: number | null; month: string | null; page: number; query: string; tab: ContactsTab; view: AgendaView }

/** The agenda's address: `?tab=todo&view=summary&month=2026-12&q=…&page=2&id=12`, leaving out what is at its default. */
export function agendaHref(pathname: string, state: AgendaState): string {
  const params = new URLSearchParams({ tab: state.tab })
  if (state.view !== 'list') params.set('view', state.view)
  if (state.month !== null) params.set('month', state.month)
  if (state.query !== '') params.set('q', state.query)
  if (state.page > 1) params.set('page', String(state.page))
  if (state.id !== null) params.set('id', String(state.id))
  return `${pathname}?${params.toString()}`
}

/**
 * How a view moves around the agenda without knowing its whole state: the address of a change (`href`), a link's click
 * that follows it inside the app (`follow`), a navigation from code (`go`), and the contact open beside the view.
 */
export type AgendaNav = {
  follow: (change: Partial<AgendaState>) => (event: MouseEvent<HTMLAnchorElement>) => void
  go: (change: Partial<AgendaState>) => void
  href: (change: Partial<AgendaState>) => string
  selectedId: number | null
}

/** The agenda tab a contact of this status is listed under. */
export const TAB_OF_STATUS: Record<ContactStatus, Exclude<ContactsTab, 'all'>> = {
  contacted: 'active',
  lost: 'closed',
  new: 'todo',
  quoted: 'active',
  won: 'closed',
}
