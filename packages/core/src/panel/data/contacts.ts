import type { Where } from 'payload'

import type { Contact } from '../../types/subur-types.js'
import type { PanelContext } from '../views/context.js'
import { callerOf, type People, readPeople } from './team.js'
import { dayOfStored } from './today.js'
import type {
  ContactChannel,
  ContactDetail,
  ContactRow,
  ContactsData,
  ContactsTab,
  ContactStatus,
} from './types.js'

export const CONTACTS_PAGE_SIZE = 25

/** The statuses each tab shows; `all` has no filter. */
export const TAB_STATUSES: Record<Exclude<ContactsTab, 'all'>, ContactStatus[]> = {
  active: ['contacted', 'quoted'],
  closed: ['won', 'lost'],
  todo: ['new'],
}

const tabWhere = (tab: ContactsTab): Where => (tab === 'all' ? {} : { status: { in: TAB_STATUSES[tab] } })

/** The query matches as plain text: `%`, `_` and the escape character would otherwise act as `like` wildcards. */
const escapeLike = (text: string): string => text.replace(/[\\%_]/g, (char) => `\\${char}`)

const searchWhere = (query: string): Where => {
  const text = query.trim()
  if (text === '') return {}
  const like = escapeLike(text)
  return { or: [{ name: { contains: like } }, { email: { contains: like } }, { phone: { contains: like } }] }
}

export function toRow(doc: Contact, people: People): ContactRow {
  const lastLine = doc.history?.at(-1)
  return {
    assignee: people.teamRef(doc.assignee),
    channel: doc.channel as ContactChannel,
    createdAt: doc.createdAt,
    email: doc.email ?? null,
    followUpOn: dayOfStored(doc.followUpOn),
    id: doc.id,
    name: doc.name ?? null,
    phone: doc.phone ?? null,
    status: doc.status as ContactStatus,
    subject: doc.subject ?? null,
    waitingSince: lastLine?.at ?? doc.createdAt,
  }
}

type HistoryLine = NonNullable<Contact['history']>[number]

/**
 * Whether a history line is the one `backfillContacts` wrote for a request that arrived before contacts existed. No
 * field says so; the line itself does: a form contact opened by a submission enters as `new`
 * (`createContactFromSubmission`), and one created by hand has the person who created it as the actor. Only the
 * upgrade writes a form contact's first line as `null → contacted` with nobody behind it.
 */
const isImported = (doc: Contact, line: HistoryLine, index: number): boolean =>
  doc.channel === 'form' && index === 0 && !line.from && line.to === 'contacted' && (line.by ?? null) === null

function toDetail(doc: Contact, people: People, canDelete: boolean): ContactDetail {
  return {
    ...toRow(doc, people),
    canDelete,
    history: (doc.history ?? []).map((line, index) => ({
      at: line.at,
      by: people.actorName(line.by),
      from: (line.from as ContactStatus | null | undefined) ?? null,
      ...(isImported(doc, line, index) && { imported: true as const }),
      to: line.to as ContactStatus,
    })),
    message: doc.message ?? null,
    notes: (doc.notes ?? []).map((note, index) => ({
      author: people.actorName(note.author),
      body: note.body,
      createdAt: note.createdAt ?? doc.createdAt,
      id: note.id ?? String(index),
    })),
  }
}

/** Not found and forbidden both mean "nothing to show"; any other failure is a real bug and must surface. */
function nullWhenUnavailable(error: unknown): null {
  const status = typeof error === 'object' && error !== null ? (error as { status?: unknown }).status : undefined
  if (status === 404 || status === 403) return null
  throw error
}

/** The contacts agenda: one tab, a search and a page, the counts of every tab, the team and the open contact. */
export async function getContactsData(
  ctx: PanelContext,
  q: { page: number; query: string; selectedId?: number; tab: ContactsTab },
  peopleRead: Promise<People> = readPeople(ctx.payload),
): Promise<ContactsData> {
  const access = { overrideAccess: false, user: callerOf(ctx) } as const
  const count = async (tab: ContactsTab) =>
    (await ctx.payload.count({ collection: 'contacts', where: tabWhere(tab), ...access })).totalDocs

  const listPage = (page: number) =>
    ctx.payload.find({
      collection: 'contacts',
      depth: 0,
      limit: CONTACTS_PAGE_SIZE,
      page,
      sort: ['-createdAt', '-id'],
      where: { and: [tabWhere(q.tab), searchWhere(q.query)] },
      ...access,
    })

  const [people, requested, todo, active, closed, all, selected] = await Promise.all([
    peopleRead,
    listPage(Math.max(1, Math.floor(q.page) || 1)),
    count('todo'),
    count('active'),
    count('closed'),
    count('all'),
    q.selectedId === undefined
      ? null
      : ctx.payload.findByID({ collection: 'contacts', depth: 0, id: q.selectedId, ...access }).catch(nullWhenUnavailable),
  ])
  // A page past the end (a hand-edited URL, or the last row of the last page deleted or moved on) gives the last page:
  // an empty page must only ever mean an empty list. One more query, only in that case.
  const list = requested.docs.length === 0 && requested.totalDocs > 0 ? await listPage(requested.totalPages) : requested

  return {
    counts: { active, all, closed, todo },
    page: list.totalDocs === 0 ? 1 : (list.page ?? 1),
    query: q.query,
    rows: list.docs.map((doc) => toRow(doc, people)),
    selected: selected ? toDetail(selected, people, ctx.user.role !== 'member') : null,
    tab: q.tab,
    team: people.team,
    totalPages: Math.max(1, list.totalPages),
  }
}

/** The contacts still waiting for a first answer, as the sidebar's badge shows them. */
export async function countNewContacts(ctx: PanelContext): Promise<number> {
  const result = await ctx.payload.count({
    collection: 'contacts',
    overrideAccess: false,
    user: callerOf(ctx),
    where: { status: { equals: 'new' } },
  })
  return result.totalDocs
}
