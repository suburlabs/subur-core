'use client'

import { ArrowRightIcon, EllipsisIcon } from 'lucide-react'
import { type JSX, useEffect, useRef } from 'react'

import type { ContactStatus } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelKey, PanelStrings } from '../i18n/strings.js'
import { Badge } from '../ui/badge.js'
import { Button } from '../ui/button.js'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu.js'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip.js'

export const CONTACT_STATUSES: readonly ContactStatus[] = ['new', 'contacted', 'quoted', 'won', 'lost']

const LABEL_KEYS: Record<ContactStatus, PanelKey> = {
  contacted: 'contactStatusContacted',
  lost: 'contactStatusLost',
  new: 'contactStatusNew',
  quoted: 'contactStatusQuoted',
  won: 'contactStatusWon',
}

/** The one place a status gets its colour: new needs attention, contacted and quoted are in progress, won is done, lost is muted. */
const TONES: Record<ContactStatus, string> = {
  contacted: 'bg-panel-brand-soft text-panel-link',
  lost: 'bg-muted text-muted-foreground',
  new: 'bg-panel-warm-soft text-panel-warm',
  quoted: 'bg-panel-brand-soft text-panel-link',
  won: 'bg-panel-ok-soft text-panel-ok',
}

/** The advance button's path: new → contacted → quoted. Won and lost are chosen from the menu. */
const NEXT: Partial<Record<ContactStatus, ContactStatus>> = { contacted: 'quoted', new: 'contacted' }

export const statusLabel = (status: ContactStatus, strings: PanelStrings): string => strings[LABEL_KEYS[status]]

export function StatusPill({ status, strings }: { status: ContactStatus; strings: PanelStrings }): JSX.Element {
  return (
    <Badge className={TONES[status]} data-status={status} variant="secondary">
      {statusLabel(status, strings)}
    </Badge>
  )
}

/**
 * The advance button (when the status has a next step) and the menu that sets any status. Both name the contact they act
 * on, so a list of rows does not read as a column of identical «next step» buttons.
 */
export function StatusControls({
  busy,
  name,
  onChange,
  status,
  strings,
}: {
  busy: boolean
  /** The contact's name as the screen shows it. */
  name: string
  /** `focusTarget`: where the focus goes back once the write is done, when the control that started it is gone (the menu's item). */
  onChange: (status: ContactStatus, focusTarget?: HTMLElement | null) => void
  status: ContactStatus
  strings: PanelStrings
}): JSX.Element {
  const next = NEXT[status]
  const menuRef = useRef<HTMLButtonElement>(null)
  /** Set by the advance button: when the new status has no next step, the button goes away and the focus moves to the menu. */
  const advanced = useRef(false)
  useEffect(() => {
    const fromAdvance = advanced.current
    advanced.current = false
    const active = document.activeElement
    if (!next && fromAdvance && (active === null || active === document.body)) menuRef.current?.focus()
  }, [next])
  return (
    <>
      {next && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              aria-label={fill(strings.contactAdvanceFor, { name })}
              data-testid="contact-advance"
              disabled={busy}
              onClick={() => {
                advanced.current = true
                onChange(next)
              }}
              size="sm"
              variant="outline"
            >
              {strings.contactAdvance}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{fill(strings.contactAdvanceTo, { status: statusLabel(next, strings) })}</TooltipContent>
        </Tooltip>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={fill(strings.contactChangeStatusOf, { name })}
            disabled={busy}
            ref={menuRef}
            size="icon-sm"
            variant="ghost"
          >
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{strings.contactChangeStatus}</DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup
            onValueChange={(value) => {
              const chosen = CONTACT_STATUSES.find((s) => s === value)
              // The item goes away with the menu, and the trigger is disabled while the write runs: focus returns to the trigger.
              if (chosen && chosen !== status) onChange(chosen, menuRef.current)
            }}
            value={status}
          >
            {CONTACT_STATUSES.map((option) => (
              <DropdownMenuRadioItem key={option} value={option}>
                {statusLabel(option, strings)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
