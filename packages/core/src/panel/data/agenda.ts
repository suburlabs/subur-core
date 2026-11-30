import type { Where } from 'payload'

import type { PanelContext } from '../views/context.js'
import { callerOf, readPeople } from './team.js'
import { addDays, dayOfStored, PANEL_TIMEZONE, todayIn, weekStartOf } from './today.js'
import type { ActivityItem, AgendaSummary, ContactChannel, ContactStatus, StatusCounts } from './types.js'

/** The weeks the summary covers, the current one included. */
export const SUMMARY_WEEKS = 12
/** Below this many contacts in the period the channel-to-outcome flows say nothing, so they are not given. */
export const SANKEY_MIN = 10
export const ACTIVITY_LIMIT = 5
/** The most contacts one summary reads. */
export const SUMMARY_READ_LIMIT = 2000

const STATUSES: ContactStatus[] = ['new', 'contacted', 'quoted', 'won', 'lost']
const CHANNELS: ContactChannel[] = ['form', 'phone', 'whatsapp', 'email', 'other']
/** The stages of the funnel, in order. `lost` is not one: it stops a contact at the stage it was in. */
const STAGE: Partial<Record<ContactStatus, number>> = { contacted: 1, new: 0, quoted: 2, won: 3 }
const RESPONSE_DAYS = 90
const WON_DAYS = 90
const HOUR_MS = 60 * 60 * 1000

export type SummaryContact = {
  channel: ContactChannel
  createdAt: string
  followUpOn: string | null
  history: { at: string; by: string | null; from: ContactStatus | null; to: ContactStatus }[]
  id: number
  name: string | null
  status: ContactStatus
}

const dayOf = (iso: string): string => todayIn(PANEL_TIMEZONE, new Date(iso))

const zeroCounts = (): StatusCounts => ({ contacted: 0, lost: 0, new: 0, quoted: 0, won: 0 })

/** The most advanced stage a contact reached; a lost contact stops where it was before being lost. */
function furthestStage(contact: SummaryContact): number {
  let furthest = STAGE[contact.status] ?? 0
  for (const line of contact.history) {
    furthest = Math.max(furthest, STAGE[line.to] ?? 0, line.from ? (STAGE[line.from] ?? 0) : 0)
  }
  return furthest
}

const medianOf = (sorted: number[]): number | null => {
  if (sorted.length === 0) return null
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2
}

/** The latest things that happened to the contacts: arrivals and status changes, newest first. */
export function activityOf(contacts: SummaryContact[]): ActivityItem[] {
  const items: ActivityItem[] = []
  for (const contact of contacts) {
    items.push({ at: contact.createdAt, by: null, channel: contact.channel, contactId: contact.id, contactName: contact.name, kind: 'arrived' })
    for (const line of contact.history) {
      if (line.from === null || line.from === line.to) continue // the first line is the arrival
      items.push({ at: line.at, by: line.by, contactId: contact.id, contactName: contact.name, from: line.from, kind: 'moved', to: line.to })
    }
  }
  return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, ACTIVITY_LIMIT)
}

/**
 * The agenda's summary view, from plain contacts and the per-status counts. Pure: no database. Days and weeks (Monday
 * to Sunday) are the Madrid ones.
 */
export function summarize(contacts: SummaryContact[], byStatus: StatusCounts, now: Date): AgendaSummary {
  const today = todayIn(PANEL_TIMEZONE, now)
  const thisWeek = weekStartOf(today)
  const firstWeek = addDays(thisWeek, -7 * (SUMMARY_WEEKS - 1))
  const weekly = Array.from({ length: SUMMARY_WEEKS }, (_, i) => ({
    count: 0,
    inProgress: i === SUMMARY_WEEKS - 1,
    weekStart: addDays(firstWeek, 7 * i),
  }))

  const byChannel = Object.fromEntries(CHANNELS.map((channel) => [channel, 0])) as Record<ContactChannel, number>
  const flowCounts = new Map<string, { channel: ContactChannel; count: number; status: ContactStatus }>()
  const funnel = { contacted: 0, quoted: 0, received: 0, won: 0 }
  const hours: number[] = []
  let unanswered = 0
  let received7d = 0
  let received7dBefore = 0
  let dueToday = 0
  let oldestTodoDay: string | null = null
  let closed = 0
  let won = 0
  let inPeriod = 0

  const sevenDaysAgo = addDays(today, -6)
  const fourteenDaysAgo = addDays(today, -13)
  const responseSince = addDays(today, -(RESPONSE_DAYS - 1))
  const wonSince = addDays(today, -(WON_DAYS - 1))

  for (const contact of contacts) {
    const created = dayOf(contact.createdAt)

    if (created >= firstWeek) {
      inPeriod += 1
      const week = weekly.find((w) => w.weekStart === weekStartOf(created))
      if (week) week.count += 1
      byChannel[contact.channel] += 1
      const key = `${contact.channel}/${contact.status}`
      const flow = flowCounts.get(key) ?? { channel: contact.channel, count: 0, status: contact.status }
      flow.count += 1
      flowCounts.set(key, flow)
      const stage = furthestStage(contact)
      funnel.received += 1
      if (stage >= 1) funnel.contacted += 1
      if (stage >= 2) funnel.quoted += 1
      if (stage >= 3) funnel.won += 1
    }

    if (created >= sevenDaysAgo) received7d += 1
    else if (created >= fourteenDaysAgo) received7dBefore += 1

    // A contact whose first line is not `-> new` (one the upgrade backfilled) has no response time to measure: it is
    // neither answered nor unanswered.
    const ordered = [...contact.history].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    if (contact.channel === 'form' && created >= responseSince && ordered[0]?.to === 'new') {
      const first = ordered.find((line) => line.from !== null && line.from !== line.to)
      if (first) hours.push(Math.max(0, Date.parse(first.at) - Date.parse(contact.createdAt)) / HOUR_MS)
      else unanswered += 1
    }

    // A contact counts once, as closed, when it is closed now and its latest move into that status is in the window.
    if (contact.status === 'won' || contact.status === 'lost') {
      const closing = ordered.filter((line) => line.to === contact.status).at(-1)
      if (closing && dayOf(closing.at) >= wonSince) {
        closed += 1
        if (contact.status === 'won') won += 1
      }
    }

    if (contact.status === 'new') {
      dueToday += 1
      if (oldestTodoDay === null || created < oldestTodoDay) oldestTodoDay = created
    } else if ((contact.status === 'contacted' || contact.status === 'quoted') && contact.followUpOn !== null && contact.followUpOn <= today) {
      dueToday += 1
    }
  }

  hours.sort((a, b) => a - b)

  return {
    activity: activityOf(contacts),
    byChannel,
    byStatus,
    figures: {
      active: byStatus.contacted + byStatus.quoted,
      dueToday,
      oldestTodoDay,
      received7d: { current: received7d, previous: received7dBefore },
      todo: byStatus.new,
      won90d: { closed, won },
    },
    flows: inPeriod < SANKEY_MIN ? null : [...flowCounts.values()],
    response: {
      answered: hours.length,
      medianHours: medianOf(hours),
      unanswered,
      withinDay: hours.filter((h) => h <= 24).length,
    },
    funnel,
    weekly,
  }
}

/** One count per status, with the caller's access. */
export async function countByStatus(ctx: PanelContext): Promise<StatusCounts> {
  const access = { overrideAccess: false, user: callerOf(ctx) } as const
  const counts = await Promise.all(
    STATUSES.map((status) => ctx.payload.count({ collection: 'contacts', where: { status: { equals: status } }, ...access })),
  )
  return Object.fromEntries(STATUSES.map((status, i) => [status, counts[i]?.totalDocs ?? 0])) as StatusCounts
}

/** Plain contacts for the summary, with the people's names resolved (never their emails). */
export async function readSummaryContacts(
  ctx: PanelContext,
  where: Where,
  limit: number,
  sort: string = '-createdAt',
): Promise<SummaryContact[]> {
  const access = { overrideAccess: false, user: callerOf(ctx) } as const
  const [people, found] = await Promise.all([
    readPeople(ctx.payload),
    ctx.payload.find({
      collection: 'contacts',
      depth: 0,
      limit,
      sort: [sort, '-id'],
      where,
      ...access,
    }),
  ])
  return found.docs.map((doc) => ({
    channel: doc.channel as ContactChannel,
    createdAt: doc.createdAt,
    followUpOn: dayOfStored(doc.followUpOn),
    history: (doc.history ?? []).map((line) => ({
      at: line.at,
      by: people.actorName(line.by) || null,
      from: (line.from as ContactStatus | null | undefined) ?? null,
      to: line.to as ContactStatus,
    })),
    id: doc.id,
    name: doc.name || null,
    status: doc.status as ContactStatus,
  }))
}

/**
 * The agenda's summary, read with the caller's access: one count per status, then up to SUMMARY_READ_LIMIT contacts,
 * the newest first, among those created in the last SUMMARY_WEEKS weeks (plus a day of margin), modified in the last 90
 * days or still open. `summarize` narrows them down to the exact periods.
 */
export async function getAgendaSummary(ctx: PanelContext): Promise<AgendaSummary> {
  const today = todayIn(PANEL_TIMEZONE, ctx.now)
  const createdSince = `${addDays(weekStartOf(today), -7 * (SUMMARY_WEEKS - 1) - 1)}T00:00:00.000Z`
  const updatedSince = `${addDays(today, -RESPONSE_DAYS - 1)}T00:00:00.000Z`
  const [byStatus, contacts] = await Promise.all([
    countByStatus(ctx),
    readSummaryContacts(
      ctx,
      {
        or: [
          { createdAt: { greater_than_equal: createdSince } },
          { updatedAt: { greater_than_equal: updatedSince } },
          { status: { in: ['new', 'contacted', 'quoted'] } },
        ],
      },
      SUMMARY_READ_LIMIT,
    ),
  ])
  return summarize(contacts, byStatus, ctx.now)
}
