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
 * Moves of one item are ordered: each one is numbered per key, and only the latest counts. A refusal puts the item back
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

  async function move(key: K, from: V, to: V, undoable = true): Promise<void> {
    const number = (latest.current.get(key) ?? 0) + 1
    latest.current.set(key, number)
    const isLatest = () => latest.current.get(key) === number
    apply(key, to)
    try {
      await save(key, to)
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
