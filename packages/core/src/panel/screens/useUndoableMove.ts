'use client'

import { useRef } from 'react'

import { messageOf } from '../client/actions.js'
import type { PanelStrings } from '../i18n/strings.js'
import { useNotify } from './notify.js'

/**
 * A move that shows at once and is saved behind it (the board's status, the calendar's day). `apply` puts the item where
 * it goes on screen; `save` writes it. Once saved, a toast says so (`message`) with «Desfés», which moves it back the
 * same way; refused, the toast gives the server's reason and the data reloads (`onChanged`), so the server's state wins.
 *
 * Moves of one item are ordered: each one is numbered per key, and only the latest counts. Their saves go one after the
 * other: a move's save is sent once the previous save of the same item has settled, so the server ends with the latest
 * even when an earlier request would have landed after it. A refusal puts the item back
 * on screen only while its move is still the latest (a newer move has already put it elsewhere), and «Desfés» on the toast
 * of a move that is no longer the latest does nothing but reload: it would undo a status or a day the user has changed
 * since.
 */
export function useUndoableMove<K, V>({
  apply,
  message,
  onChanged,
  save,
  strings,
}: {
  apply: (key: K, to: V) => void
  message: (to: V) => string
  onChanged: () => void
  save: (key: K, to: V) => Promise<void>
  strings: PanelStrings
}): (key: K, from: V, to: V) => Promise<void> {
  const notify = useNotify()
  /** The number of the latest move of each item. */
  const latest = useRef(new Map<K, number>())
  /** The last save queued for each item, settled either way; the next save of that item waits for it. */
  const queue = useRef(new Map<K, Promise<void>>())

  function saveInTurn(key: K, to: V): Promise<void> {
    const saving = (queue.current.get(key) ?? Promise.resolve()).then(() => save(key, to))
    const settled = saving.then(
      () => undefined,
      () => undefined,
    )
    queue.current.set(key, settled)
    void settled.then(() => {
      if (queue.current.get(key) === settled) queue.current.delete(key)
    })
    return saving
  }

  async function move(key: K, from: V, to: V, undoable = true): Promise<void> {
    const number = (latest.current.get(key) ?? 0) + 1
    latest.current.set(key, number)
    const isLatest = () => latest.current.get(key) === number
    apply(key, to)
    try {
      await saveInTurn(key, to)
    } catch (failure) {
      if (isLatest()) apply(key, from)
      notify.error(messageOf(failure, strings.contactActionFailed))
      onChanged()
      return
    }
    const undo = () => {
      if (isLatest()) void move(key, to, from, false)
      else onChanged()
    }
    // Undoing is a move like any other, without a second «Desfés».
    notify.success(message(to), undoable ? { action: { label: strings.agendaUndo, onClick: undo } } : undefined)
    onChanged()
  }

  return (key, from, to) => move(key, from, to)
}
