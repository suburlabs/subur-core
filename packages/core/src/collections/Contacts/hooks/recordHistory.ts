import type { CollectionBeforeChangeHook } from 'payload'

import type { Contact } from '../../../types/subur-types.js'

type HistoryRow = NonNullable<Contact['history']>[number]

/**
 * The history is written here and only here: the field's access keeps every client out, and this hook replaces
 * whatever else arrives (the local API skips field access) with the stored rows.
 *
 * Creating a contact records `{ from: null, to: status }`; every later change of `status` appends `{ from, to }`. `by`
 * is the user behind the request, and nobody for a contact opened by a form submission.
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
  data.history = to && to !== from ? [...previous, { at, by, from, to }] : previous
  return data
}
