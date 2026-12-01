import type { AdminViewServerProps } from 'payload'
import type { JSX } from 'react'

import { getAgendaSummary } from '../data/agenda.js'
import { getBoardData } from '../data/board.js'
import { getCalendarData } from '../data/calendar.js'
import { getContactsData } from '../data/contacts.js'
import { readPeople } from '../data/team.js'
import type { ContactsTab } from '../data/types.js'
import { panelLocaleOf, stringsFor } from '../i18n/strings.js'
import { AGENDA_VIEWS, type AgendaView } from '../screens/contactFormat.js'
import { ContactsScreen } from '../screens/ContactsScreen.js'
import { PanelFrame } from '../shell/PanelFrame.js'
import { panelContextOf } from './context.js'

const TABS: readonly ContactsTab[] = ['todo', 'active', 'closed', 'all']

const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? (value[0] ?? '') : (value ?? ''))
const positiveInt = (value: string): number | undefined => (/^\d+$/.test(value) && Number(value) > 0 ? Number(value) : undefined)

/**
 * The agenda's state, read from its address: `/admin/contacts?tab=todo&view=summary&month=2026-12&q=&page=1&id=12`.
 * `view` picks the view (the list by default); `tab` is the list's status filter. Anything unknown takes the default.
 */
export function contactsQueryOf(searchParams: AdminViewServerProps['searchParams']): {
  month: string | null
  page: number
  query: string
  selectedId?: number
  tab: ContactsTab
  view: AgendaView
} {
  const month = first(searchParams?.month)
  return {
    month: /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null,
    page: positiveInt(first(searchParams?.page)) ?? 1,
    query: first(searchParams?.q).trim(),
    selectedId: positiveInt(first(searchParams?.id)),
    tab: TABS.find((t) => t === first(searchParams?.tab)) ?? 'todo',
    view: AGENDA_VIEWS.find((v) => v === first(searchParams?.view)) ?? 'list',
  }
}

/**
 * The engine's view at `/admin/contacts` (`admin.components.views.contacts`): the agenda inside the panel's frame. The list
 * data always loads (it carries the open contact, the team and the counts); a view loads its own data on top of it.
 */
export async function ContactsView(view: AdminViewServerProps): Promise<JSX.Element> {
  const ctx = panelContextOf(view)
  const language = view.initPageResult.req.i18n.language
  const query = contactsQueryOf(view.searchParams)
  // The team's names, read once for the list and the view on top of it.
  const people = readPeople(ctx.payload)
  const [data, summary, board, calendar] = await Promise.all([
    getContactsData(ctx, query, people),
    query.view === 'summary' ? getAgendaSummary(ctx, people) : undefined,
    query.view === 'board' ? getBoardData(ctx, people) : undefined,
    query.view === 'calendar' ? getCalendarData(ctx, query.month, people) : undefined,
  ])
  return (
    <PanelFrame view={view}>
      <ContactsScreen
        board={board}
        calendar={calendar}
        data={data}
        locale={panelLocaleOf(language)}
        now={ctx.now.toISOString()}
        strings={stringsFor(language)}
        summary={summary}
        view={query.view}
      />
    </PanelFrame>
  )
}
