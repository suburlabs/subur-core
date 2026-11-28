import { type CollectionBeforeChangeHook, ValidationError } from 'payload'

import { isOwnerUser } from '../../../access/roles.js'
import { adminLabel } from '../../../i18n/adminLabel.js'
import { stringsFor } from '../../../panel/i18n/strings.js'
import type { Contact } from '../../../types/subur-types.js'

/** The field's label, shared with the collection so the error names the field as the form does. */
export const assigneeLabel = adminLabel({ ca: 'Responsable', en: 'Assignee', es: 'Responsable' })

/** The largest id a `serial` column holds: a larger number would fail in the database instead of here. */
const MAX_ID = 2_147_483_647

const idOf = (value: unknown): unknown =>
  typeof value === 'object' && value !== null && 'id' in value ? (value as { id: unknown }).id : value

/** A user id as the database stores it, or null for anything that cannot be one. */
const toId = (value: unknown): null | number => {
  const id = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  return typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= MAX_ID ? id : null
}

const isEmpty = (value: unknown): boolean => value === null || value === ''

/**
 * The assignee is someone on the site's team: an owner (`admin`) or a member, or nobody. Whenever a user is behind
 * the operation, whatever API it comes from, a new assignee that is not one of them is rejected. A superadmin's id,
 * an id nobody has and a malformed id all get the same validation error, so the answer never tells a superadmin's
 * account from a missing one (owners and members cannot read superadmins).
 *
 * Only a new value is checked: a contact keeps working if its assignee later leaves the team or becomes a superadmin,
 * and resending the stored assignee (the engine's form sends the whole document) passes. The local API without a user
 * (seed, migration) is not limited, as for the rest of the collection's guards; the form-submission hook never sets an
 * assignee.
 */
export const requireTeamAssignee: CollectionBeforeChangeHook<Contact> = async ({ data, originalDoc, req }) => {
  if (!req.user || data.assignee === undefined || isEmpty(data.assignee)) return data
  if (originalDoc && String(idOf(data.assignee)) === String(idOf(originalDoc.assignee))) return data

  const id = toId(idOf(data.assignee))
  const user = id
    ? await req.payload.findByID({ collection: 'users', depth: 0, disableErrors: true, id, overrideAccess: true, req })
    : null
  if (user && (isOwnerUser(user) || user.role === 'member')) return data

  throw new ValidationError(
    {
      collection: 'contacts',
      errors: [{ label: assigneeLabel, message: stringsFor(req.i18n.language).contactAssigneeNotTeam, path: 'assignee' }],
      req,
    },
    req.t,
  )
}
