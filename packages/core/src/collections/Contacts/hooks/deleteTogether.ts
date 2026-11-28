import type { CollectionAfterDeleteHook, CollectionBeforeDeleteHook, RequestContext } from 'payload'

import type { Contact } from '../../../types/subur-types.js'

/**
 * A contact and the form submission it came from hold the same personal data, so they are deleted together, whichever
 * one is deleted, in the same request and transaction. Each hook marks the pair (by the submission's id) in the
 * context of the delete it starts, so the other side's hook does not start the first delete again. The mark names one
 * pair only: in a bulk delete every other pair is still handled.
 */
const pairMark = (submissionId: number | string): string => `deletingContactPair:${submissionId}`

const isMarked = (context: RequestContext, submissionId: number | string): boolean =>
  context[pairMark(submissionId)] === true

/** Deleting a contact deletes the submission it came from. */
export const deleteSubmission: CollectionAfterDeleteHook<Contact> = async ({ context, doc, req }) => {
  const id = typeof doc.submission === 'object' && doc.submission !== null ? doc.submission.id : doc.submission
  if (id === null || id === undefined || isMarked(context, id)) return doc
  await req.payload.delete({ collection: 'form-submissions', context: { [pairMark(id)]: true }, id, req })
  return doc
}

/**
 * Deleting a submission deletes its contact. Before the delete: the foreign key clears the contact's link as soon as
 * the submission's row goes, and the contact could no longer be found.
 */
export const deleteContact: CollectionBeforeDeleteHook = async ({ context, id, req }) => {
  if (isMarked(context, id)) return
  const { docs } = await req.payload.find({
    collection: 'contacts',
    depth: 0,
    limit: 1,
    pagination: false,
    req,
    where: { submission: { equals: id } },
  })
  const contact = docs[0]
  if (contact) await req.payload.delete({ collection: 'contacts', context: { [pairMark(id)]: true }, id: contact.id, req })
}
