import type { CollectionAfterDeleteHook } from 'payload'

import type { Contact } from '../../../types/subur-types.js'

/** Deleting a contact deletes the form submission it came from, in the same transaction: no copy of the data stays. */
export const deleteSubmission: CollectionAfterDeleteHook<Contact> = async ({ doc, req }) => {
  const id = typeof doc.submission === 'object' && doc.submission !== null ? doc.submission.id : doc.submission
  if (id !== null && id !== undefined) await req.payload.delete({ collection: 'form-submissions', id, req })
  return doc
}
