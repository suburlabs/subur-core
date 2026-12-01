'use client'

import {
  CalendarIcon,
  EllipsisIcon,
  EllipsisVerticalIcon,
  FileTextIcon,
  InboxIcon,
  type LucideIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
} from 'lucide-react'
import { type HTMLAttributes, type JSX, useEffect, useRef } from 'react'

import { noonStored } from '../data/today.js'
import type { ContactChannel, ContactRow, ContactStatus } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelStrings } from '../i18n/strings.js'
import { Badge } from '../reui/badge.js'
import { FramePanel } from '../reui/frame.js'
import { Avatar, AvatarFallback } from '../ui/avatar.js'
import { Button } from '../ui/button.js'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '../ui/dropdown-menu.js'
import { cn } from '../../utilities/ui.js'
import type { AgendaNav, ContactFormat } from './contactFormat.js'
import { CONTACT_STATUSES, statusLabel } from './StatusPill.js'

const CHANNEL_ICONS: Record<ContactChannel, LucideIcon> = {
  email: MailIcon,
  form: FileTextIcon,
  other: EllipsisIcon,
  phone: PhoneIcon,
  whatsapp: MessageCircleIcon,
}

const OPEN: readonly ContactStatus[] = ['new', 'contacted', 'quoted']

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('')

/** Who handles the contact: their initials (their name on hover and for a screen reader), or a dashed ring for nobody. */
function Assignee({ card, strings }: { card: ContactRow; strings: PanelStrings }): JSX.Element {
  const name = card.assignee ? card.assignee.name || strings.contactNoName : null
  return (
    <Avatar className="relative" size="sm" title={name ?? strings.contactUnassigned}>
      <AvatarFallback aria-hidden className={cn(!name && 'border border-dashed border-border bg-transparent')}>
        {name ? initials(name) : ''}
      </AvatarFallback>
      <span className="sr-only">{`${strings.contactAssignee}: ${name ?? strings.contactUnassigned}`}</span>
    </Avatar>
  )
}

/** The card's facts: subject, channel, and the follow-up (open) or the day it arrived (closed, or open without one). */
function CardFacts({ card, format, strings }: { card: ContactRow; format: ContactFormat; strings: PanelStrings }): JSX.Element {
  const ChannelIcon = CHANNEL_ICONS[card.channel]
  const followUp = OPEN.includes(card.status) && card.followUpOn !== null ? format.date(noonStored(card.followUpOn)) : null
  const date = followUp ?? format.date(card.createdAt)
  return (
    <>
      {card.subject && <p className="line-clamp-2 text-sm text-muted-foreground">{card.subject}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <Badge className="min-w-0" variant="outline">
          <ChannelIcon aria-hidden />
          <span className="truncate">{format.channel(card.channel)}</span>
        </Badge>
        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
          {followUp ? <CalendarIcon aria-hidden className="size-3" /> : <InboxIcon aria-hidden className="size-3" />}
          <span aria-hidden>{date}</span>
          <span className="sr-only">{fill(followUp ? strings.agendaFollowUpOn : strings.contactReceived, { date })}</span>
        </span>
      </div>
    </>
  )
}

/**
 * A contact on the board: its name opens the contact beside the board, the menu «Mou a…» moves it to another status (the
 * keyboard's way of dragging it), and the rest says what it is about. The whole card is what the pointer drags: the
 * board's drag handle passes its listeners in, and they land on the card's panel.
 */
export function BoardCard({
  card,
  className,
  format,
  nav,
  onFocused,
  onMove,
  strings,
  takeFocus,
  ...handle
}: HTMLAttributes<HTMLDivElement> & {
  card: ContactRow
  format: ContactFormat
  nav: AgendaNav
  /** Called once the card took the focus it was asked to take. */
  onFocused: () => void
  onMove: (to: ContactStatus) => void
  strings: PanelStrings
  /** The card was just moved from its menu: the focus goes to its menu again, now in its new column. */
  takeFocus: boolean
}): JSX.Element {
  const name = card.name || strings.contactNoName
  const selected = nav.selectedId === card.id
  const menuRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!takeFocus) return
    menuRef.current?.focus()
    onFocused()
  }, [takeFocus, onFocused])

  return (
    <FramePanel
      {...handle}
      className={cn(
        'flex flex-col gap-2 transition-colors hover:bg-accent/50 has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring/50',
        selected && 'bg-accent',
        className,
      )}
      data-selected={selected || undefined}
      data-testid={`board-card-${card.id}`}
      fit
    >
      <div className="flex items-center gap-2">
        <a
          aria-current={selected || undefined}
          className="min-w-0 flex-1 truncate text-sm font-medium outline-none after:absolute after:inset-0"
          // A link drags as a link: the card's own drag would never start.
          draggable={false}
          href={nav.href({ id: card.id })}
          onClick={nav.follow({ id: card.id })}
        >
          {name}
        </a>
        <Assignee card={card} strings={strings} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button aria-label={fill(strings.boardMoveOf, { name })} className="relative -me-1.5" ref={menuRef} size="icon-xs" variant="ghost">
              <EllipsisVerticalIcon />
            </Button>
          </DropdownMenuTrigger>
          {/* The trigger leaves with the card when it moves: the card takes the focus back itself. */}
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={(event) => {
              if (!menuRef.current?.isConnected) event.preventDefault()
            }}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel>{strings.boardMoveTo}</DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {CONTACT_STATUSES.filter((status) => status !== card.status).map((status) => (
              <DropdownMenuItem key={status} onSelect={() => onMove(status)}>
                {statusLabel(status, strings)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <CardFacts card={card} format={format} strings={strings} />
    </FramePanel>
  )
}

/** The card under the pointer while it is dragged: what it is, without its controls. */
export function BoardCardPreview({ card, format, strings }: { card: ContactRow; format: ContactFormat; strings: PanelStrings }): JSX.Element {
  return (
    <FramePanel className="flex cursor-grabbing flex-col gap-2 shadow-lg" fit>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{card.name || strings.contactNoName}</span>
        <Assignee card={card} strings={strings} />
      </div>
      <CardFacts card={card} format={format} strings={strings} />
    </FramePanel>
  )
}
