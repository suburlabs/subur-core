import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type PayloadRequest,
} from 'payload'

import { stringsFor } from '../../../panel/i18n/strings.js'

import { lockUsersWithRole } from './protectLastSuperAdmin.js'

/** Request-wide set of owners this request has already demoted or deleted (or is about to). */
const LEAVING = 'subur:ownersLeaving'

type Id = number | string

/**
 * Rejects the change when no other owner would be left.
 *
 * Across requests, the owners' rows are locked before counting, as for the last superadmin (`protectLastSuperAdmin`):
 * of two simultaneous demotions, the second waits and then sees the first one committed.
 *
 * Within one request the lock does not help: a bulk update or delete by `where` runs every document in parallel inside
 * the same transaction, and each count could run before any write. So every owner that leaves is first recorded in the
 * request context and excluded from the count of the others. If the guard rejects, the owner stays and is removed
 * from the set again.
 */
const ensureAnotherOwner = async (req: PayloadRequest, id: Id): Promise<void> => {
  const leaving = (req.context[LEAVING] ??= new Set<Id>()) as Set<Id>
  leaving.add(id)
  await lockUsersWithRole(req, 'admin')
  const { totalDocs } = await req.payload.count({
    collection: 'users',
    req,
    where: { and: [{ role: { equals: 'admin' } }, { id: { not_in: [...leaving] } }] },
  })
  if (totalDocs === 0) {
    leaving.delete(id)
    throw new APIError(stringsFor(req.i18n.language).lastOwner, 400)
  }
}

/**
 * Nobody leaves the site without an owner: demoting or deleting the last `admin` fails, for any user, superadmins
 * included. The local API without a user (seed, boot) is not limited, as for the rest of the team rules: it must be
 * able to reset the users.
 */
export const protectLastOwnerOnChange: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  const leaves =
    operation === 'update' && originalDoc?.role === 'admin' && data.role !== undefined && data.role !== 'admin'

  if (leaves && req.user) await ensureAnotherOwner(req, originalDoc.id)

  return data
}

// As with the last superadmin: a delete by `where` does not reject; the error ends up in `result.errors[]`.
export const protectLastOwnerOnDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  if (!req.user) return

  const doc = await req.payload.findByID({ collection: 'users', depth: 0, id, req })

  if (doc.role === 'admin') await ensureAnotherOwner(req, doc.id)
}
