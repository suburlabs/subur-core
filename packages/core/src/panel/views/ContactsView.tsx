import type { AdminViewServerProps } from 'payload'
import type { JSX } from 'react'

import { getContactsData } from '../data/contacts.js'
import type { ContactsTab } from '../data/types.js'
import { panelLocaleOf, stringsFor } from '../i18n/strings.js'
import { ContactsScreen } from '../screens/ContactsScreen.js'
import { PanelFrame } from '../shell/PanelFrame.js'
import { panelContextOf } from './context.js'

const TABS: readonly ContactsTab[] = ['todo', 'active', 'closed', 'all']

const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? (value[0] ?? '') : (value ?? ''))
const positiveInt = (value: string): number | undefined => (/^\d+$/.test(value) && Number(value) > 0 ? Number(value) : undefined)

/** The agenda's state, read from its address: `/admin/contacts?tab=todo&q=&page=1&id=12`. Anything unknown takes the default. */
export function contactsQueryOf(searchParams: AdminViewServerProps['searchParams']) {
  const tab = TABS.find((t) => t === first(searchParams?.tab)) ?? 'todo'
  return {
    page: positiveInt(first(searchParams?.page)) ?? 1,
    query: first(searchParams?.q).trim(),
    selectedId: positiveInt(first(searchParams?.id)),
    tab,
  }
}

/** The engine's view at `/admin/contacts` (`admin.components.views.contacts`): the agenda inside the panel's frame. */
export async function ContactsView(view: AdminViewServerProps): Promise<JSX.Element> {
  const ctx = panelContextOf(view)
  const language = view.initPageResult.req.i18n.language
  const data = await getContactsData(ctx, contactsQueryOf(view.searchParams))
  return (
    <PanelFrame view={view}>
      <ContactsScreen data={data} locale={panelLocaleOf(language)} now={ctx.now.toISOString()} strings={stringsFor(language)} />
    </PanelFrame>
  )
}
