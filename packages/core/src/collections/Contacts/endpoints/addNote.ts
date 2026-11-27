import { sql } from '@payloadcms/db-postgres'
import {
  commitTransaction,
  type Endpoint,
  Forbidden,
  initTransaction,
  killTransaction,
  NotFound,
  type PayloadRequest,
} from 'payload'

import { isTeamUser } from '../../../access/roles.js'
import { stringsFor } from '../../../panel/i18n/strings.js'

type TransactionalDb = { execute: (query: unknown) => Promise<unknown> }
type DrizzleAdapter = {
  drizzle: TransactionalDb
  sessions: Record<number | string, { db: TransactionalDb } | undefined>
}

/**
 * Locks the contact's row for the rest of the transaction, so two notes added at the same time are written one after
 * the other: each update rewrites the whole list, and without the lock the second would drop the first. The session is
 * resolved as in `protectLastSuperAdmin.ts`.
 */
export const lockContact = async (req: PayloadRequest, id: number): Promise<void> => {
  const adapter = req.payload.db as unknown as DrizzleAdapter
  const transactionID = await req.transactionID
  const db = (transactionID !== undefined && adapter.sessions[transactionID]?.db) || adapter.drizzle
  await db.execute(sql`SELECT id FROM contacts WHERE id = ${id} FOR UPDATE`)
}

/** The largest id the contacts' integer key holds. */
const MAX_ID = 2_147_483_647

/** The route's id as the contacts' key, or null when it cannot be one (letters, a fraction, past the key's range). */
const contactIdOf = (raw: unknown): number | null => {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null
  const id = Number(raw)
  return id <= MAX_ID ? id : null
}

const bodyOf = async (req: PayloadRequest): Promise<unknown> => {
  try {
    const parsed: unknown = await req.json?.()
    return typeof parsed === 'object' && parsed !== null && 'body' in parsed ? parsed.body : undefined
  } catch {
    return undefined
  }
}

/**
 * `POST /api/contacts/:id/notes` with `{ body }` adds a note and answers `{ id }`, the id of the new note. Only someone
 * on the team who can read the contact adds notes; the body must be a non-empty string once trimmed. The author is
 * always the caller: `stampNotes` signs the note with the request's user and nothing in the request can change it.
 */
export const addNote: Endpoint = {
  handler: async (req) => {
    if (!isTeamUser(req.user)) throw new Forbidden(req.t)

    const body = await bodyOf(req)
    if (typeof body !== 'string' || body.trim() === '') {
      // Answered here, in the engine's error shape, rather than thrown: a client mistake is not logged as an error.
      return Response.json({ errors: [{ message: stringsFor(req.i18n.language).contactNoteEmpty }] }, { status: 400 })
    }

    // An id that cannot be a contact's answers as one that does not exist, not with the database's type error.
    const id = contactIdOf(req.routeParams?.id)
    if (id === null) throw new NotFound(req.t)

    const shouldCommit = await initTransaction(req)
    try {
      const contact = await req.payload.findByID({
        collection: 'contacts',
        depth: 0,
        id,
        overrideAccess: false,
        req,
      })
      await lockContact(req, contact.id)
      const updated = await req.payload.update({
        collection: 'contacts',
        data: { notes: [{ body: body.trim() }] },
        depth: 0,
        id: contact.id,
        req,
      })
      if (shouldCommit) await commitTransaction(req)
      return Response.json({ id: updated.notes?.at(-1)?.id })
    } catch (error) {
      await killTransaction(req)
      throw error
    }
  },
  method: 'post',
  path: '/:id/notes',
}
