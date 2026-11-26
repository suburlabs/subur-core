import { type CollectionBeforeOperationHook, Forbidden } from 'payload'

import { isOwnerUser, isSuperAdminUser } from '../../../access/roles.js'

/**
 * Server-side team rules for creating users and writing roles. It runs in `beforeOperation`, before access control
 * and before field access can silently drop a `role` value, so a forbidden write fails instead of being ignored.
 *
 * Creating users over HTTP needs an owner or a superadmin. The engine's "first user" endpoint calls `create` with
 * `overrideAccess: true`, so neither the collection's `access.create` nor the field access apply there; this guard
 * looks at where the request comes from instead. `req.payloadAPI` is set by the engine: `'REST'`/`'GraphQL'` when it
 * builds the request and `'local'` only when none came in (`dist/utilities/createLocalReq.js` and
 * `dist/utilities/createPayloadRequest.js` of the installed package). The "first user" endpoint passes its own REST
 * request on to `create`, so the value does not degrade to `'local'`.
 *
 * Then, whenever the operation carries a user who is not a superadmin, whatever API it comes from:
 * - nobody but a superadmin writes the `superadmin` role;
 * - a member creates nobody and writes no role but its own, unchanged (the account form sends it back);
 * - an owner does not change its own role (the last-owner rule aside, the role field is read-only on one's own
 *   account page).
 *
 * The local API without a user (boot with `ensureSuperAdmin`, the seed, the CLI, tests) passes: nobody outside is
 * behind it. Which documents can be touched at all is decided by the collection's access functions (`../access.ts`).
 */
export const guardTeamChanges: CollectionBeforeOperationHook = ({ args, operation, req }) => {
  if (operation !== 'create' && operation !== 'update') return args

  const actor = req.user
  const canManageTeam = isOwnerUser(actor) || isSuperAdminUser(actor)

  if (operation === 'create' && req.payloadAPI !== 'local' && !canManageTeam) throw new Forbidden(req.t)
  if (!actor || isSuperAdminUser(actor)) return args
  if (operation === 'create' && !isOwnerUser(actor)) throw new Forbidden(req.t)

  // The engine types `args` as the union of every operation's arguments; create and update carry these two.
  const { data, id } = args as { data?: { role?: unknown }; id?: number | string }
  const role = data?.role
  if (role === undefined) return args
  if (role === 'superadmin') throw new Forbidden(req.t)

  if (operation === 'update') {
    const targetsSelf = id !== undefined && String(id) === String(actor.id)
    const ownRoleChange = targetsSelf && role !== actor.role
    const memberWritesRole = !isOwnerUser(actor) && (!targetsSelf || role !== actor.role)
    if (ownRoleChange || memberWritesRole) throw new Forbidden(req.t)
  }

  // The engine expects the operation's arguments back, untouched.
  return args
}
