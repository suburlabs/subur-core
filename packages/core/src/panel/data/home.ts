import type { Where } from 'payload'

import type { PanelContext } from '../views/context.js'
import { TAB_STATUSES, toRow } from './contacts.js'
import { canSeeService, getServiceData } from './service.js'
import { callerOf, readPeople } from './team.js'
import { endOfDayStored, PANEL_TIMEZONE, todayIn } from './today.js'
import type { HomeData } from './types.js'

const DAY_MS = 24 * 60 * 60 * 1000
const LATEST = 5
/** The most contacts the «to do today» list shows; the help's figures guide states it. */
export const TODAY_LIMIT = 50

/**
 * The home screen. Contacts and pages are read with the caller's access; only the `service` block opens
 * `subscription` (closed to clients), and only for owners and superadmins.
 */
export async function getHomeData(ctx: PanelContext, o: { supportEmail: string }): Promise<HomeData> {
  const access = { overrideAccess: false, user: callerOf(ctx) } as const
  const dueBy = endOfDayStored(todayIn(PANEL_TIMEZONE, ctx.now))
  const dueToday: Where = {
    or: [
      { status: { equals: 'new' } },
      { and: [{ status: { in: TAB_STATUSES.active } }, { followUpOn: { less_than_equal: dueBy } }] },
    ],
  }
  const countWhere = (where: Where) => ctx.payload.count({ collection: 'contacts', where, ...access })
  const adminRoute = ctx.payload.config.routes.admin
  const adminBase = adminRoute === '/' ? '' : adminRoute

  const [people, today, latest, received7d, todo, active, pages, service] = await Promise.all([
    readPeople(ctx.payload),
    ctx.payload.find({
      collection: 'contacts',
      depth: 0,
      limit: TODAY_LIMIT,
      sort: ['createdAt', 'id'],
      where: dueToday,
      ...access,
    }),
    ctx.payload.find({ collection: 'contacts', depth: 0, limit: LATEST, sort: ['-createdAt', '-id'], ...access }),
    countWhere({ createdAt: { greater_than_equal: new Date(ctx.now.getTime() - 7 * DAY_MS).toISOString() } }),
    countWhere({ status: { equals: 'new' } }),
    countWhere({ status: { in: TAB_STATUSES.active } }),
    ctx.payload.find({ collection: 'pages', depth: 0, limit: LATEST, sort: '-updatedAt', ...access }),
    canSeeService(ctx) ? getServiceData(ctx, o) : null,
  ])

  return {
    figures: { active: active.totalDocs, received7d: received7d.totalDocs, todo: todo.totalDocs, visits: { connected: false } },
    latestContacts: latest.docs.map((doc) => toRow(doc, people)),
    recentPages: pages.docs.map((page) => ({
      href: `${adminBase}/collections/pages/${page.id}`,
      id: page.id,
      title: page.title,
      updatedAt: page.updatedAt,
    })),
    service: service && { activeLocales: service.activeLocales, plan: service.plan, supportEmail: service.supportEmail },
    today: today.docs.map((doc) => toRow(doc, people)),
    userName: ctx.user.name?.trim() || '',
  }
}
