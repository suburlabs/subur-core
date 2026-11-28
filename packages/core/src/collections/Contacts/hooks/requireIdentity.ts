import { APIError, type CollectionBeforeChangeHook } from 'payload'

import { stringsFor } from '../../../panel/i18n/strings.js'
import type { Contact } from '../../../types/subur-types.js'

const filled = (value: unknown): boolean => typeof value === 'string' && value.trim() !== ''

/**
 * A contact someone on the team opens by hand (a phone call, a WhatsApp) needs a name, an email or a phone. A contact
 * opened by a form submission is exempt: the form decides what it asks. Only the system sets `submission` (clients have
 * no access to the field, so the engine drops it before this hook), which is how the two are told apart.
 */
export const requireIdentity: CollectionBeforeChangeHook<Contact> = ({ data, operation, req }) => {
  if (operation !== 'create' || !req.user || data.submission) return data
  if (![data.name, data.email, data.phone].some(filled)) {
    throw new APIError(stringsFor(req.i18n.language).contactNeedsIdentity, 400)
  }
  return data
}
