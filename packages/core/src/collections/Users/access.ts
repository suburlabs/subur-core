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
 * The `role` field, on create: a superadmin or an owner. Without access the engine drops the value and shows the field
 * read-only. Which values may be written (never `superadmin`, never one's own role) is enforced, with an explicit error,
 * by `guardTeamChanges`.
 */
export const canCreateRole: FieldAccess = ({ req: { user } }) => isSuperAdminUser(user) || isOwnerUser(user)

/**
 * The `role` field, on update: a superadmin always; an owner only on a known document that is not its own. The engine
 * names the document by `id` on a write, but its document permissions (the account and document views) pass no `id` to
 * field access, only the document as `doc`: so `id`, else `doc.id`. Neither, and a non-superadmin gets `false`.
 */
export const canUpdateRole: FieldAccess = ({ id, doc, req: { user } }) => {
  if (isSuperAdminUser(user)) return true
  const target = id ?? (doc as { id?: number | string } | undefined)?.id
  return isOwnerUser(user) && target !== undefined && String(target) !== String(user?.id)
}
