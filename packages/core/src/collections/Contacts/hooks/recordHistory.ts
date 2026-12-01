import type { CollectionBeforeChangeHook } from 'payload'

import type { Contact } from '../../../types/subur-types.js'

type HistoryRow = NonNullable<Contact['history']>[number]

/** How long after a move its exact reverse, by the same person, undoes it instead of adding a line. */
export const REVERT_WINDOW_MS = 2 * 60_000

/**
 * The history is written here and only here: the field's access keeps every client out, and this hook replaces
 * whatever else arrives (the local API skips field access) with the stored rows.
 *
 * Creating a contact records `{ from: null, to: status }`; every later change of `status` appends `{ from, to }`. `by`
 * is the user behind the request, and nobody for a contact opened by a form submission.
 *
 * One exception: a change that exactly reverses the last line (`A -> B`, now `B -> A`), made by the same user within
 * REVERT_WINDOW_MS of it, removes that line instead, so a move undone at once (a mis-drag and «Desfés», or a quick
 * correction in the list) leaves the history as it was. The first line, the arrival, is never removed.
 */
export const recordHistory: CollectionBeforeChangeHook<Contact> = ({ data, operation, originalDoc, req }) => {
  const at = new Date().toISOString()
  const by = req.user?.id ?? null

  if (operation === 'create') {
    data.history = [{ at, by: data.submission ? null : by, from: null, to: data.status ?? 'new' }]
    return data
  }

  const previous: HistoryRow[] = (originalDoc?.history ?? []).map((row) => ({
    ...row,
    by: typeof row.by === 'object' && row.by !== null ? row.by.id : row.by,
  }))
  const from = originalDoc?.status
  const to = data.status ?? from
  if (!to || to === from) {
    data.history = previous
    return data
  }
  const last = previous.at(-1)
  const reverts =
    previous.length > 1 &&
    by !== null &&
    last?.by === by &&
    last.from === to &&
    last.to === from &&
    Date.parse(at) - Date.parse(last.at) <= REVERT_WINDOW_MS
  data.history = reverts ? previous.slice(0, -1) : [...previous, { at, by, from, to }]
  return data
}
