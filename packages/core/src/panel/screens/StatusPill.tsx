'use client'

import { ArrowRightIcon, EllipsisIcon } from 'lucide-react'
import type { JSX } from 'react'

import type { ContactStatus } from '../data/types.js'
import { fill, type PanelKey, type PanelStrings } from '../i18n/strings.js'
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

/** The advance button (when the status has a next step) and the menu that sets any status. */
export function StatusControls({
  busy,
  onChange,
  status,
  strings,
}: {
  busy: boolean
  onChange: (status: ContactStatus) => void
  status: ContactStatus
  strings: PanelStrings
}): JSX.Element {
  const next = NEXT[status]
  return (
    <>
      {next && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button data-testid="contact-advance" disabled={busy} onClick={() => onChange(next)} size="sm" variant="outline">
              {strings.contactAdvance}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{fill(strings.contactAdvanceTo, { status: statusLabel(next, strings) })}</TooltipContent>
        </Tooltip>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button aria-label={strings.contactChangeStatus} disabled={busy} size="icon-sm" variant="ghost">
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
              if (chosen && chosen !== status) onChange(chosen)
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
