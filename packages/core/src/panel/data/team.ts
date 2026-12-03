import type { BasePayload } from 'payload'

import { isSuperAdminUser } from '../../access/roles.js'
import { hasOutgoingEmail } from '../../email/adapter.js'
import { canSeeService } from './service.js'
import type { PanelContext } from '../views/context.js'
import type { TeamData, TeamRef } from './types.js'

/** What the screens show for a superadmin who acted on a contact: the agency, never a personal name. */
export const AGENCY_NAME = 'Subur'

/** The user in the shape the engine's local API takes as the caller. */
export const callerOf = (ctx: PanelContext) => ({ ...ctx.user, collection: 'users' as const })

/**
 * The people a contact's screens name. Owners and members cannot read each other (members) or superadmins (everyone
 * else), yet every team user must see who handles a contact, who wrote a note and who changed a status. So this one
 * place reads users with access overridden, and only ever takes `id` and `name` of owners and members, plus the bare
 * ids of superadmins to tell them apart. No email and no other field leaves it. A user without a name has the empty
 * name: the screen shows a placeholder.
 */
export type People = {
  /** A person of the team by id, or null when the id is a superadmin, a stranger or empty. */
  teamRef(id: unknown): TeamRef | null
  /** The name shown for whoever wrote a note or changed a status: the team member's, the agency's for a superadmin. */
  actorName(id: unknown): string | null
  team: TeamRef[]
}

const idOf = (value: unknown): number | null => {
  const raw = typeof value === 'object' && value !== null && 'id' in value ? (value as { id: unknown }).id : value
  const id = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw
  return typeof id === 'number' ? id : null
}

export async function readPeople(payload: BasePayload): Promise<People> {
  const [teamUsers, superadmins] = await Promise.all([
    payload.find({
      collection: 'users',
      depth: 0,
      limit: 0,
      overrideAccess: true,
      pagination: false,
      select: { name: true },
      sort: 'id',
      where: { role: { in: ['admin', 'member'] } },
    }),
    payload.find({
      collection: 'users',
      depth: 0,
      limit: 0,
      overrideAccess: true,
      pagination: false,
      select: { role: true },
      where: { role: { equals: 'superadmin' } },
    }),
  ])
  const team: TeamRef[] = teamUsers.docs.map((doc) => ({ id: Number(doc.id), name: doc.name ?? '' }))
  const byId = new Map(team.map((person) => [person.id, person]))
  const agency = new Set(superadmins.docs.map((doc) => Number(doc.id)))

  return {
    actorName(value) {
      const id = idOf(value)
      if (id === null) return null
      if (agency.has(id)) return AGENCY_NAME
      return byId.get(id)?.name ?? null
    },
    team,
    teamRef(value) {
      const id = idOf(value)
      return id === null ? null : (byId.get(id) ?? null)
    },
  }
}

/** The owners and members (never a superadmin) the caller may read, and whether the agency has an account to maintain the site. */
export async function getTeamData(ctx: PanelContext): Promise<TeamData> {
  if (!canSeeService(ctx)) throw new Error('The team data is for owners only.')
  const [users, superadmins] = await Promise.all([
    ctx.payload.find({
      collection: 'users',
      depth: 0,
      limit: 0,
      overrideAccess: false,
      pagination: false,
      sort: 'id',
      user: callerOf(ctx),
      where: { role: { in: ['admin', 'member'] } },
    }),
    // Only a count: the number says whether the agency has access, and no superadmin's data is read.
    ctx.payload.count({ collection: 'users', overrideAccess: true, where: { role: { equals: 'superadmin' } } }),
  ])
  return {
    canResend: hasOutgoingEmail() || isSuperAdminUser(ctx.user),
    hasMaintenanceAccess: superadmins.totalDocs > 0,
    members: users.docs.map((doc) => ({
      email: doc.email,
      id: Number(doc.id),
      isSelf: Number(doc.id) === ctx.user.id,
      name: doc.name ?? '',
      role: doc.role === 'admin' ? 'admin' : 'member',
    })),
  }
}
