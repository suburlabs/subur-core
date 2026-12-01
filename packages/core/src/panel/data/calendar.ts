import type { PanelContext } from '../views/context.js'
import { UNDATED_LIMIT } from './constants.js'
import { toRow } from './contacts.js'
import { callerOf, type People, readPeople } from './team.js'
import { addDays, endOfDayStored, PANEL_TIMEZONE, todayIn, weekStartOf } from './today.js'
import type { CalendarData, ContactStatus } from './types.js'

const OPEN: ContactStatus[] = ['new', 'contacted', 'quoted']

/** The month the calendar shows: the one asked for (`YYYY-MM`), or the current one in Madrid. */
export const calendarMonthOf = (month: string | null, now: Date): string => month ?? todayIn(PANEL_TIMEZONE, now).slice(0, 7)

/** The days a month's grid draws: six weeks, Monday to Sunday, from the Monday of the week of the 1st. */
export function monthGridOf(month: string): { first: string; last: string } {
  const first = weekStartOf(`${month}-01`)
  return { first, last: addDays(first, 41) }
}

/**
 * The agenda's calendar for `month` (`YYYY-MM`; null is the current month in Madrid), read with the caller's access: the
 * open contacts with a follow-up inside the month's grid, and the most recent UNDATED_LIMIT open contacts without a
 * follow-up, with how many there are in all. A follow-up is a day
 * stored as a timestamp whose UTC date is the day (see `today.ts`), so the grid is compared by UTC dates.
 */
export async function getCalendarData(
  ctx: PanelContext,
  month: string | null,
  peopleRead: Promise<People> = readPeople(ctx.payload),
): Promise<CalendarData> {
  const shown = calendarMonthOf(month, ctx.now)
  const { first, last } = monthGridOf(shown)
  const access = { overrideAccess: false, user: callerOf(ctx) } as const
  const [people, dated, undated] = await Promise.all([
    peopleRead,
    ctx.payload.find({
      collection: 'contacts',
      depth: 0,
      pagination: false,
      sort: ['followUpOn', 'id'],
      where: {
        and: [
          { status: { in: OPEN } },
          { followUpOn: { greater_than_equal: `${first}T00:00:00.000Z` } },
          { followUpOn: { less_than_equal: endOfDayStored(last) } },
        ],
      },
      ...access,
    }),
    ctx.payload.find({
      collection: 'contacts',
      depth: 0,
      limit: UNDATED_LIMIT,
      sort: ['-createdAt', '-id'],
      where: { and: [{ status: { in: OPEN } }, { followUpOn: { exists: false } }] },
      ...access,
    }),
  ])
  return {
    events: dated.docs.map((doc) => toRow(doc, people)),
    month: shown,
    undated: undated.docs.map((doc) => toRow(doc, people)),
    undatedTotal: undated.totalDocs,
  }
}
