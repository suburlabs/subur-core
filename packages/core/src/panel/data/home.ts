import type { Where } from 'payload'

import type { PanelContext } from '../views/context.js'
import { activityOf, countByStatus, readSummaryContacts } from './agenda.js'
import { TAB_STATUSES, toRow } from './contacts.js'
import { callerOf, readPeople } from './team.js'
import { addDays, endOfDayStored, PANEL_TIMEZONE, startOfDay, todayIn } from './today.js'
import type { HomeData } from './types.js'
import { getWebFigures } from './web.js'

const RECENT_PAGES = 5
/** The most contacts the «to do today» list shows; the help's figures guide states it. */
export const TODAY_LIMIT = 50
/** The contacts read, most recently modified first, to find the latest activity. */
const ACTIVITY_READ = 25

/** The home screen. Everything is read with the caller's access. */
export async function getHomeData(ctx: PanelContext): Promise<HomeData> {
  const access = { overrideAccess: false, user: callerOf(ctx) } as const
  const dueBy = endOfDayStored(todayIn(PANEL_TIMEZONE, ctx.now))
  const dueToday: Where = {
    or: [
      { status: { equals: 'new' } },
      { and: [{ status: { in: TAB_STATUSES.active } }, { followUpOn: { less_than_equal: dueBy } }] },
    ],
  }
  // The 28 Madrid calendar days ending today, as the web figures' daily series.
  const since = startOfDay(PANEL_TIMEZONE, addDays(todayIn(PANEL_TIMEZONE, ctx.now), -27)).toISOString()
  const countWhere = (where: Where) => ctx.payload.count({ collection: 'contacts', where, ...access })
  const adminRoute = ctx.payload.config.routes.admin
  const adminBase = adminRoute === '/' ? '' : adminRoute

  // Read once, for the rows of today and the names in the activity.
  const peopleRead = readPeople(ctx.payload)
  const [people, today, byStatus, received28d, viaForm28d, recent, pages, web] = await Promise.all([
    peopleRead,
    ctx.payload.find({
      collection: 'contacts',
      depth: 0,
      limit: TODAY_LIMIT,
      sort: ['createdAt', 'id'],
      where: dueToday,
      ...access,
    }),
    countByStatus(ctx),
    countWhere({ createdAt: { greater_than_equal: since } }),
    countWhere({ and: [{ createdAt: { greater_than_equal: since } }, { channel: { equals: 'form' } }] }),
    readSummaryContacts(ctx, {}, ACTIVITY_READ, '-updatedAt', peopleRead),
    ctx.payload.find({ collection: 'pages', depth: 0, limit: RECENT_PAGES, sort: '-updatedAt', ...access }),
    getWebFigures(ctx),
  ])

  return {
    activity: activityOf(recent),
    byStatus,
    contacts: { received28d: received28d.totalDocs, todo: byStatus.new, viaForm28d: viaForm28d.totalDocs },
    recentPages: pages.docs.map((page) => ({
      href: `${adminBase}/collections/pages/${page.id}`,
      id: page.id,
      title: page.title,
      updatedAt: page.updatedAt,
    })),
    today: today.docs.map((doc) => toRow(doc, people)),
    todayTotal: today.totalDocs,
    userName: ctx.user.name?.trim() || '',
    web,
  }
}
