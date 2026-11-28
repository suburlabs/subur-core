import type { CollectionBeforeChangeHook } from 'payload'

import type { Contact } from '../../../types/subur-types.js'

type NoteRow = NonNullable<Contact['notes']>[number]

/**
 * Notes only grow, and each one is signed by whoever adds it. The field's access keeps every client out; the notes
 * endpoint (`../endpoints/addNote.ts`) and server code write through the local API. Whatever arrives, the stored notes
 * stay as they were, and every row without a stored id is a new note: it keeps its body and gets the request's user as
 * `author` and the current time as `createdAt`.
 */
export const stampNotes: CollectionBeforeChangeHook<Contact> = ({ data, originalDoc, req }) => {
  const previous: NoteRow[] = (originalDoc?.notes ?? []).map((note) => ({
    ...note,
    author: typeof note.author === 'object' && note.author !== null ? note.author.id : note.author,
  }))
  const stored = new Set(previous.map((note) => note.id))
  const createdAt = new Date().toISOString()
  const added: NoteRow[] = (data.notes ?? [])
    .filter((note) => !note.id || !stored.has(note.id))
    .map((note) => ({ author: req.user?.id ?? null, body: note.body, createdAt }))

  data.notes = [...previous, ...added]
  return data
}
