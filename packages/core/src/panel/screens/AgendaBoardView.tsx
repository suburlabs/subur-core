'use client'

import type { Announcements, ScreenReaderInstructions } from '@dnd-kit/core'
import { CircleCheckIcon, CircleDotIcon, CircleIcon, CircleXIcon, FileTextIcon, InfoIcon, type LucideIcon } from 'lucide-react'
import { type JSX, useCallback, useMemo, useState, useSyncExternalStore } from 'react'

import type { ContactActions } from '../client/actions.js'
import { BOARD_LIMIT } from '../data/constants.js'
import type { BoardData, ContactRow, ContactStatus } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelLocale, PanelStrings } from '../i18n/strings.js'
import { Badge } from '../reui/badge.js'
import { Frame, FrameDescription, FrameHeader, FrameTitle } from '../reui/frame.js'
import { Kanban, KanbanBoard, KanbanColumn, KanbanColumnContent, KanbanItem, KanbanItemHandle, KanbanOverlay } from '../reui/kanban.js'
import { Alert, AlertDescription } from '../ui/alert.js'
import { Skeleton } from '../ui/skeleton.js'
import { BoardCard, BoardCardPreview } from './BoardCard.js'
import { type AgendaNav, contactFormatOf } from './contactFormat.js'
import { CONTACT_STATUSES, statusLabel } from './StatusPill.js'
import { useUndoableMove } from './useUndoableMove.js'

type Columns = Record<ContactStatus, ContactRow[]>

const STATUS_ICONS: Record<ContactStatus, LucideIcon> = {
  contacted: CircleDotIcon,
  lost: CircleXIcon,
  new: CircleIcon,
  quoted: FileTextIcon,
  won: CircleCheckIcon,
}

const CLOSED: readonly ContactStatus[] = ['won', 'lost']

/** Newest first, as the data layer sorts them: a moved card lands where the next reload will put it. */
const newestFirst = (a: ContactRow, b: ContactRow) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id

/** The columns with card `id` moved to `to` (wherever it is now: a drag's preview may have moved it already). */
function moveCard(columns: Columns, id: number, to: ContactStatus): Columns {
  const card = Object.values(columns)
    .flat()
    .find((row) => row.id === id)
  if (!card) return columns
  const next = Object.fromEntries(CONTACT_STATUSES.map((status) => [status, columns[status].filter((row) => row.id !== id)])) as Columns
  next[to] = [...next[to], { ...card, status: to }].sort(newestFirst)
  return next
}

const statusOf = (columns: Columns, id: number): ContactStatus | undefined =>
  CONTACT_STATUSES.find((status) => columns[status].some((row) => row.id === id))

// The drag is the pointer's; the keyboard moves a card with its menu, and the toast says where it went. The drag library's
// own announcements and instructions (in English) stay silent.
const SILENT: Announcements = { onDragCancel: () => undefined, onDragEnd: () => undefined, onDragOver: () => undefined, onDragStart: () => undefined }
const NO_INSTRUCTIONS: ScreenReaderInstructions = { draggable: '' }
const ACCESSIBILITY = { announcements: SILENT, screenReaderInstructions: NO_INSTRUCTIONS }

/** The item's sortable attributes make it a button with a drag description; here it is a list item with a link and a menu. */
const AS_LIST_ITEM = {
  'aria-describedby': undefined,
  'aria-disabled': undefined,
  'aria-pressed': undefined,
  'aria-roledescription': undefined,
  role: 'listitem',
  tabIndex: undefined,
}

// The drag library numbers its elements from a counter of its own, which the server and the browser do not share: the
// board is drawn after hydration, with its outline in the meantime.
const subscribeToNothing = () => () => {}
const inBrowser = () => true
const onServer = () => false

function BoardSkeleton(): JSX.Element {
  return (
    <div className="flex gap-4 overflow-hidden" data-testid="board-loading">
      {CONTACT_STATUSES.map((status) => (
        <Skeleton className="h-72 min-w-48 flex-1 basis-0 rounded-xl" key={status} />
      ))}
    </div>
  )
}

/**
 * The agenda's board: a framed column per status with its count, the open contacts and the recently closed ones (decision
 * P). Dragging a card to another column, or choosing a status in its menu, changes its status at once; the toast offers
 * «Desfés», and a refusal puts the card back.
 */
export function AgendaBoardView({
  actions,
  board,
  locale,
  nav,
  now,
  onChanged,
  strings,
}: {
  actions: ContactActions
  board: BoardData
  locale: PanelLocale
  nav: AgendaNav
  now: string
  onChanged: () => void
  strings: PanelStrings
}): JSX.Element {
  const mounted = useSyncExternalStore(subscribeToNothing, inBrowser, onServer)
  const format = useMemo(() => contactFormatOf(locale, now, strings), [locale, now, strings])
  const [columns, setColumns] = useState<Columns>(board.columns)
  // The board follows the server's whenever it reloads; moves in between are this screen's.
  const [source, setSource] = useState(board)
  if (source !== board) {
    setSource(board)
    setColumns(board.columns)
  }
  /** The card whose menu takes the focus after a move from it. */
  const [focusId, setFocusId] = useState<number | null>(null)
  const clearFocus = useCallback(() => setFocusId(null), [])

  const move = useUndoableMove<number, ContactStatus>({
    apply: (id, to) => {
      // The keyboard stays with a card that moves while it holds it (a refusal moves it back).
      const card = document.querySelector(`[data-testid="board-card-${id}"]`)
      if (card?.contains(document.activeElement)) setFocusId(id)
      setColumns((current) => moveCard(current, id, to))
    },
    message: (to) => fill(strings.boardMovedTo, { status: statusLabel(to, strings) }),
    onChanged,
    save: (id, to) => actions.setStatus(id, to),
    strings,
  })

  const moveFromMenu = (id: number, to: ContactStatus) => {
    const from = statusOf(columns, id)
    if (!from || from === to) return
    setFocusId(id)
    void move(id, from, to)
  }

  const cards = useMemo(() => new Map(Object.values(columns).flatMap((list) => list.map((card) => [String(card.id), card]))), [columns])

  return (
    <div className="flex flex-col gap-4" data-testid="agenda-board">
      {board.truncated && (
        <Alert data-testid="board-truncated">
          <InfoIcon />
          <AlertDescription>
            <p>
              {fill(strings.boardTruncated, { count: BOARD_LIMIT })}{' '}
              <a className="font-medium text-panel-link underline-offset-4 hover:underline" href={nav.href({ id: null, page: 1, view: 'list' })} onClick={nav.follow({ id: null, page: 1, view: 'list' })}>
                {strings.boardOpenList}
              </a>
            </p>
          </AlertDescription>
        </Alert>
      )}

      {mounted ? (
        <Kanban
          accessibility={ACCESSIBILITY}
          getItemValue={(card: ContactRow) => String(card.id)}
          onValueChange={(value) => setColumns(value as Columns)}
          onValueCommit={(_, meta) => {
            const from = meta.activeContainer as ContactStatus
            const to = meta.overContainer as ContactStatus
            // Within a column the order is the data's (newest first): only a move to another column means something.
            if (meta.kind !== 'item' || from === to) {
              setColumns(meta.previousValue as Columns)
              return
            }
            void move(Number(meta.event.active.id), from, to)
          }}
          restoreOnCancel
          value={columns}
        >
          {/* Five columns side by side; narrower than that, the board scrolls sideways inside itself (on a phone, a column
              and the edge of the next). Two shared rows, so every column's header is as tall as the tallest one (the
              closed columns say more) and the cards line up. */}
          {/* A named region the keyboard can stop on, so its sideways scroll is reachable with the arrow keys too. */}
          <KanbanBoard
            aria-label={fill(strings.chartScrollLabel, { title: strings.agendaViewBoard })}
            className="grid auto-cols-[minmax(12rem,1fr)] grid-flow-col grid-rows-[auto_1fr] gap-x-4 gap-y-0 overflow-x-auto rounded-md pb-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:grid-cols-none @max-[640px]:auto-cols-[80%]"
            data-testid="board-scroll"
            role="region"
            tabIndex={0}
          >
            {CONTACT_STATUSES.map((status) => {
              const Icon = STATUS_ICONS[status]
              const titleId = `board-title-${status}`
              const list = columns[status]
              return (
                <KanbanColumn aria-labelledby={titleId} className="row-span-2 grid min-w-0 grid-rows-subgrid" data-testid={`board-column-${status}`} key={status} role="group" value={status}>
                  <Frame className="row-span-2 grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-subgrid" spacing="sm">
                    <FrameHeader>
                      <div className="flex items-center gap-2">
                        <Icon aria-hidden className="size-4 text-muted-foreground" />
                        <FrameTitle aria-level={2} id={titleId} role="heading">
                          {statusLabel(status, strings)}
                        </FrameTitle>
                        <Badge className="ms-auto tabular-nums" data-testid="board-count" variant="outline">
                          {list.length}
                        </Badge>
                      </div>
                      {CLOSED.includes(status) && (
                        <FrameDescription className="text-xs">
                          {fill(strings.boardClosedWindow, { days: board.closedWindowDays })} ·{' '}
                          <a
                            aria-label={status === 'won' ? strings.boardClosedAllWon : strings.boardClosedAllLost}
                            className="font-medium text-panel-link underline-offset-4 hover:underline"
                            href={nav.href({ id: null, page: 1, query: '', tab: 'closed', view: 'list' })}
                            onClick={nav.follow({ id: null, page: 1, query: '', tab: 'closed', view: 'list' })}
                          >
                            {strings.boardClosedAll}
                          </a>
                        </FrameDescription>
                      )}
                    </FrameHeader>
                    <KanbanColumnContent className="min-h-16 min-w-0" role="list" value={status}>
                      {list.map((card) => (
                        <KanbanItem key={card.id} value={String(card.id)} {...AS_LIST_ITEM}>
                          <KanbanItemHandle asChild>
                            <BoardCard
                              card={card}
                              format={format}
                              nav={nav}
                              onFocused={clearFocus}
                              onMove={(to) => moveFromMenu(card.id, to)}
                              strings={strings}
                              takeFocus={focusId === card.id}
                            />
                          </KanbanItemHandle>
                        </KanbanItem>
                      ))}
                      {list.length === 0 && (
                        <p className="flex min-h-16 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">{strings.boardEmptyColumn}</p>
                      )}
                    </KanbanColumnContent>
                  </Frame>
                </KanbanColumn>
              )
            })}
          </KanbanBoard>
          <KanbanOverlay>
            {({ value }) => {
              const card = cards.get(String(value))
              return card ? <BoardCardPreview card={card} format={format} strings={strings} /> : null
            }}
          </KanbanOverlay>
        </Kanban>
      ) : (
        <BoardSkeleton />
      )}

      <p className="text-sm text-muted-foreground">{strings.boardHint}</p>
    </div>
  )
}
