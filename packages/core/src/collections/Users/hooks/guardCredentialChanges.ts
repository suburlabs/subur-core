import { type CollectionBeforeOperationHook, Forbidden, LockedAuth, ValidationError } from 'payload'

import { isSuperAdminUser } from '../../../access/roles.js'
import { PASSWORD_MIN_LENGTH } from '../../../panel/data/constants.js'
import { fill } from '../../../panel/i18n/fill.js'
import { stringsFor } from '../../../panel/i18n/strings.js'

type CredentialArgs = { data?: Record<string, unknown>; id?: number | string }

const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''

/**
 * Server-side rules for the two things a person signs in with: the email and the password. Like `guardTeamChanges` it
 * runs in `beforeOperation`, so a forbidden write fails whole instead of being dropped field by field.
 *
 * - A new password has at least `PASSWORD_MIN_LENGTH` characters, whoever sets it and however: an update, a creation or
 *   the link of an invitation (`resetPassword`). The engine's own minimum is 3.
 * - Nobody but a superadmin writes another person's email or password, one by one or in bulk: with either, an owner
 *   could sign in as that person. An owner still renames people and changes their role.
 * - A person changing their own email or password says their current password (`currentPassword`, which is not a field
 *   and is taken out here): an open session alone must not be enough to take the account over. It is checked with the
 *   engine's own sign-in, so wrong guesses count towards its lockout exactly as they do on the sign-in screen. That
 *   sign-in also opens a session nobody holds the token of; it expires on its own, like any other.
 *
 * A superadmin is bound by the minimum only: the agency works from the engine's own screens, which ask for no current
 * password. The local API without a user (boot with `ensureSuperAdmin`, the seed, the CLI, tests) passes untouched.
 */
export const guardCredentialChanges: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  if (operation !== 'create' && operation !== 'update' && operation !== 'resetPassword') return args

  const actor = req.user
  if (!actor && req.payloadAPI === 'local') return args

  // The engine types `args` as the union of every operation's arguments; these three carry `data`.
  const { data: sent, id } = args as CredentialArgs
  if (!sent) return args
  // Never a field: taken out on every path, so no later hook, log or adapter is handed a password in the clear.
  const { currentPassword, ...data } = sent
  const cleaned = currentPassword === undefined ? args : { ...args, data }

  const strings = stringsFor(req.i18n.language)
  const refuse = (path: string, message: string) => new ValidationError({ collection: 'users', errors: [{ message, path }] }, req.t)

  const writesPassword = isText(data.password)
  if (writesPassword && (data.password as string).length < PASSWORD_MIN_LENGTH) {
    throw refuse('password', fill(strings.accountPasswordTooShort, { min: PASSWORD_MIN_LENGTH }))
  }

  if (operation !== 'update' || !actor || isSuperAdminUser(actor)) return cleaned

  const targetsSelf = id !== undefined && String(id) === String(actor.id)
  if (!targetsSelf) {
    if (writesPassword || data.email !== undefined) throw new Forbidden(req.t)
    return cleaned
  }

  // The engine stores emails trimmed and in lower case: the account form sends the email back with every save, and
  // only a different address is a change.
  const writesEmail = typeof data.email === 'string' && data.email.trim().toLowerCase() !== String(actor.email).toLowerCase()
  if (writesPassword || writesEmail) {
    if (!isText(currentPassword)) throw refuse('currentPassword', strings.accountCurrentPasswordNeeded)
    try {
      // Without `req`: its own request and transaction, so the attempt is counted even though this write is refused.
      await req.payload.login({ collection: 'users', data: { email: String(actor.email), password: currentPassword } })
    } catch (failure) {
      if (failure instanceof LockedAuth) throw new LockedAuth(req.t)
      throw refuse('currentPassword', strings.accountCurrentPasswordWrong)
    }
  }

  return cleaned
}
