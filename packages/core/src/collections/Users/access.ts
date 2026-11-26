import type { Access, FieldAccess, Where } from 'payload'

import { isOwnerUser, isSuperAdminUser } from '../../access/roles.js'

/**
 * Owners work on every user except superadmins. As a `where` constraint the engine ANDs it with the caller's own
 * query, so a filter on a superadmin's email or role finds nothing rather than revealing that the account exists.
 */
const notSuperAdmin: Where = { role: { not_equals: 'superadmin' } }

/** Read and update: a superadmin, every user; an owner, everyone but superadmins; anyone else, its own document. */
export const readOrUpdateUsers: Access = ({ req: { user } }) => {
  if (!user) return false
  if (isSuperAdminUser(user)) return true
  if (isOwnerUser(user)) return notSuperAdmin
  return { id: { equals: user.id } }
}

/** Delete and unlock: a superadmin, every user; an owner, everyone but superadmins; anyone else, nobody. */
export const manageUsers: Access = ({ req: { user } }) => {
  if (isSuperAdminUser(user)) return true
  if (isOwnerUser(user)) return notSuperAdmin
  return false
}

/**
 * The `role` field: a superadmin always; an owner when creating a user or on someone else's document. Without access
 * the engine drops the value and shows the field read-only. Which values may be written (never `superadmin`, never
 * one's own role) is enforced, with an explicit error, by `guardTeamChanges`.
 */
export const canSetRole: FieldAccess = ({ id, req: { user } }) => {
  if (isSuperAdminUser(user)) return true
  return isOwnerUser(user) && (id === undefined || String(id) !== String(user?.id))
}
