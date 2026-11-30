'use client'

import { messageOf } from '../client/actions.js'
import type { PanelStrings } from '../i18n/strings.js'
import { useNotify } from './notify.js'

/**
 * A move that shows at once and is saved behind it (the board's status, the calendar's day). `apply` puts the item where
 * it goes on screen; `save` writes it. Once saved, a toast says so (`message`) with «Desfés», which moves it back the
 * same way; refused, the item goes back to where it was and the toast gives the server's reason.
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

  async function move(key: K, from: V, to: V, undoable = true): Promise<void> {
    apply(key, to)
    try {
      await save(key, to)
    } catch (failure) {
      apply(key, from)
      notify.error(messageOf(failure, strings.contactActionFailed))
      return
    }
    // Undoing is a move like any other, without a second «Desfés».
    notify.success(message(to), undoable ? { action: { label: strings.agendaUndo, onClick: () => void move(key, to, from, false) } } : undefined)
    onChanged()
  }

  return (key, from, to) => move(key, from, to)
}
