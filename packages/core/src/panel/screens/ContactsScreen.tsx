'use client'

import { ChevronLeftIcon, ChevronRightIcon, InboxIcon, SearchIcon, SearchXIcon } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { type FormEvent, type JSX, lazy, type MouseEvent, Suspense, useEffect, useMemo, useRef, useState, useTransition } from 'react'

import { type ContactActions, createRestActions, messageOf } from '../client/actions.js'
import type { AgendaSummary, BoardData, CalendarData, ContactRow, ContactsData, ContactsTab, ContactStatus } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelKey, PanelLocale, PanelStrings } from '../i18n/strings.js'
import { Alert, AlertDescription } from '../ui/alert.js'
import { Badge } from '../ui/badge.js'
import { Button } from '../ui/button.js'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty.js'
import { InputGroup, InputGroupAddon, InputGroupInput } from '../ui/input-group.js'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemSeparator, ItemTitle } from '../ui/item.js'
import { Pagination, PaginationContent, PaginationItem, PaginationLink } from '../ui/pagination.js'
import { Skeleton } from '../ui/skeleton.js'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs.js'
import { TooltipProvider } from '../ui/tooltip.js'
import { cn } from '../../utilities/ui.js'
import { AgendaViewTabs } from './AgendaViewTabs.js'
import { ContactDetailPanel } from './ContactDetailPanel.js'
import { agendaHref, type AgendaNav, type AgendaState, type AgendaView, type ContactFormat, contactFormatOf, TAB_OF_STATUS } from './contactFormat.js'
import { FigureCard } from './FigureCard.js'
import { NewContactDialog } from './NewContactDialog.js'
import { ScreenHeader } from './ScreenHeader.js'
import { StatusControls, StatusPill } from './StatusPill.js'
import { useKeepFocus } from './useKeepFocus.js'

// Each view but the list loads only when it is open, never with the panel's first load: the summary with the chart library,
// the board with the drag library, the calendar with the date library and its locales.
const AgendaSummaryView = lazy(() => import('./AgendaSummaryView.js').then((m) => ({ default: m.AgendaSummaryView })))
const AgendaBoardView = lazy(() => import('./AgendaBoardView.js').then((m) => ({ default: m.AgendaBoardView })))
const AgendaCalendarView = lazy(() => import('./AgendaCalendarView.js').then((m) => ({ default: m.AgendaCalendarView })))

export type ContactsScreenProps = {
  /** The writes; the browser's REST client by default. */
  actions?: ContactActions
  /** The board view's data, loaded only for that view. */
  board?: BoardData
  /** The calendar view's data, loaded only for that view. */
  calendar?: CalendarData
  data: ContactsData
  locale: PanelLocale
  /** The request's time (ISO): relative times come out the same on the server and in the browser. */
  now: string
  /** After a successful write; reloads the server data by default. */
  onChanged?: () => void
  strings: PanelStrings
  /** The summary view's data, loaded only for that view. */
  summary?: AgendaSummary
  /** The view in the address. A view whose data did not come shows the list. */
  view: AgendaView
}

const VIEW_LABELS: Record<AgendaView, PanelKey> = {
  board: 'agendaViewBoard',
  calendar: 'agendaViewCalendar',
  list: 'agendaViewList',
  summary: 'agendaViewSummary',
}

const TABS: readonly { empty: PanelKey; emptyHint: PanelKey; label: PanelKey; tab: ContactsTab }[] = [
  { empty: 'contactsEmptyTodo', emptyHint: 'contactsEmptyTodoHint', label: 'contactsTabTodo', tab: 'todo' },
  { empty: 'contactsEmptyActive', emptyHint: 'contactsEmptyActiveHint', label: 'contactsTabActive', tab: 'active' },
  { empty: 'contactsEmptyClosed', emptyHint: 'contactsEmptyClosedHint', label: 'contactsTabClosed', tab: 'closed' },
  { empty: 'contactsEmptyAll', emptyHint: 'contactsEmptyAllHint', label: 'contactsTabAll', tab: 'all' },
]

/** The three figures: what is open now and what is closed in total. */
const FIGURES: readonly { hint: PanelKey; label: PanelKey; tab: Exclude<ContactsTab, 'all'> }[] = [
  { hint: 'contactsTodoHint', label: 'contactsTabTodo', tab: 'todo' },
  { hint: 'contactsActiveHint', label: 'contactsTabActive', tab: 'active' },
  { hint: 'contactsClosedHint', label: 'contactsTabClosed', tab: 'closed' },
]

/**
 * The contacts agenda: its views (summary, list, board, calendar) and the open contact beside any of them. The list has
 * figures, tabs by state, search and pages. Its state lives in the URL.
 */
export function ContactsScreen({
  actions: given,
  board,
  calendar,
  data,
  locale,
  now,
  onChanged: givenOnChanged,
  strings,
  summary,
  view,
}: ContactsScreenProps): JSX.Element {
  const router = useRouter()
  const pathname = usePathname()
  const [navigating, startNavigation] = useTransition()
  const [busyId, setBusyId] = useState<number | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  const [query, setQuery] = useState(data.query)
  // The box follows the URL's search whenever it changes (a new contact, Back, Forward); typing is kept until then.
  const [urlQuery, setUrlQuery] = useState(data.query)
  if (urlQuery !== data.query) {
    setUrlQuery(data.query)
    setQuery(data.query)
  }
  const actions = useMemo(() => given ?? createRestActions().contacts, [given])
  const onChanged = givenOnChanged ?? (() => router.refresh())
  const detailRef = useRef<HTMLDivElement>(null)
  /** Where the focus goes when what had it goes away: a row moved out of the tab, the deleted contact. */
  const listRef = useRef<HTMLElement>(null)
  /** The open view's region, whichever view it is: the focus falls back to it when the view has no list of its own. */
  const viewRef = useRef<HTMLDivElement>(null)
  const keepFocus = useKeepFocus(busyId !== null)
  const selectedId = data.selected?.id ?? null

  const format = useMemo(() => contactFormatOf(locale, now, strings), [locale, now, strings])

  const current: AgendaState = { id: selectedId, month: calendar?.month ?? null, page: data.page, query: data.query, tab: data.tab, view }
  const hrefWith = (change: Partial<AgendaState>) => agendaHref(pathname, { ...current, ...change })
  const navigate = (change: Partial<AgendaState>) => {
    setListError(null)
    startNavigation(() => router.push(hrefWith(change)))
  }
  /** A real link (it opens in a new tab too); a plain click navigates inside the app. */
  const follow = (change: Partial<AgendaState>) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    navigate(change)
  }

  // On a phone the open contact sits below the list: bring it into view when one is chosen.
  useEffect(() => {
    if (selectedId === null || !window.matchMedia?.('(max-width: 1023px)').matches) return
    detailRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [selectedId])

  async function changeStatus(id: number, status: ContactStatus, focusTarget?: HTMLElement | null) {
    keepFocus(focusTarget)
    setBusyId(id)
    setListError(null)
    try {
      await actions.setStatus(id, status)
      // A row that leaves the open tab takes its buttons with it: the focus moves to the list instead of being lost.
      if (data.tab !== 'all' && TAB_OF_STATUS[status] !== data.tab) listRef.current?.focus()
      onChanged()
    } catch (failure) {
      setListError(messageOf(failure, strings.contactActionFailed))
    } finally {
      setBusyId(null)
    }
  }

  const nav: AgendaNav = { follow, go: navigate, href: hrefWith, selectedId }

  const search = (event: FormEvent) => {
    event.preventDefault()
    navigate({ id: null, page: 1, query: query.trim() })
  }

  /** The view drawn: the one in the address when its data came, the list otherwise. */
  const shown: AgendaView =
    (view === 'summary' && summary) || (view === 'board' && board) || (view === 'calendar' && calendar) ? view : 'list'
  const viewLoading = <Skeleton className="h-[40rem] w-full rounded-xl" data-testid="view-loading" />
  const active = TABS.find((t) => t.tab === data.tab) ?? (TABS[0] as (typeof TABS)[number])
  const searching = data.query !== ''
  /** An empty page beyond the first is not an empty list: the data layer avoids it, and the screen never calls it "nothing here". */
  const pastEnd = data.rows.length === 0 && data.page > 1

  return (
    <TooltipProvider>
      <div className="@container flex flex-col gap-6 px-(--gutter-h) pt-2 pb-12 text-base text-foreground" data-testid="contacts-screen">
        <ScreenHeader
          action={
            <div className="flex flex-wrap items-center gap-2">
              <AgendaViewTabs state={current} strings={strings} />
              <NewContactDialog
                create={actions.create}
                onCreated={(id) => {
                  onChanged()
                  // A new contact waits to be attended to: it opens in that list.
                  navigate({ id, page: 1, query: '', tab: 'todo', view: 'list' })
                }}
                strings={strings}
              />
            </div>
          }
          lead={strings.contactsLead}
          title={strings.contactsTitle}
        />

        {shown === 'list' && (
          <section aria-label={strings.contactsFiguresLabel} className="grid grid-cols-3 gap-2 @min-[560px]:gap-3" role="region">
            {FIGURES.map((figure) => (
              <FigureCard key={figure.tab} label={strings[figure.label]} note={strings[figure.hint]} value={data.counts[figure.tab]} />
            ))}
          </section>
        )}

        <div
          className={cn(
            'grid items-start gap-6',
            data.selected && '@min-[880px]:grid-cols-[minmax(0,1fr)_380px] @min-[1100px]:grid-cols-[minmax(0,1fr)_440px]',
          )}
        >
          <div
            aria-label={strings[VIEW_LABELS[shown]]}
            className="min-w-0 rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            data-testid="agenda-view"
            ref={viewRef}
            role="region"
            tabIndex={-1}
          >
            {shown === 'summary' && summary ? (
              <Suspense fallback={viewLoading}>
                <AgendaSummaryView locale={locale} now={now} strings={strings} summary={summary} />
              </Suspense>
            ) : shown === 'board' && board ? (
              <Suspense fallback={viewLoading}>
                <AgendaBoardView actions={actions} board={board} locale={locale} nav={nav} now={now} onChanged={onChanged} strings={strings} />
              </Suspense>
            ) : shown === 'calendar' && calendar ? (
              <Suspense fallback={viewLoading}>
                <AgendaCalendarView actions={actions} calendar={calendar} locale={locale} nav={nav} now={now} onChanged={onChanged} strings={strings} />
              </Suspense>
            ) : (
              <section
                aria-label={strings.contactsListLabel}
                className="flex min-w-0 flex-col gap-4 rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                ref={listRef}
                tabIndex={-1}
              >
                <Tabs activationMode="manual" onValueChange={(tab) => navigate({ id: null, page: 1, tab: tab as ContactsTab })} value={data.tab}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <TabsList aria-label={strings.contactsTabsLabel} className="max-w-full" variant="line">
                      {TABS.map((t) => (
                        // A deliberate colour override on a stock component, for WCAG AA: the stock trigger dims inactive tabs to
                        // 60% of the text colour, 3.53:1 on the panel's light background; the muted text token (5.9:1) is what
                        // the stock trigger already uses in the dark theme.
                        <TabsTrigger className="text-muted-foreground" data-testid={`contacts-tab-${t.tab}`} key={t.tab} value={t.tab}>
                          {strings[t.label]}
                          <Badge className="hidden @min-[480px]:inline-flex" variant="secondary">
                            {data.counts[t.tab]}
                          </Badge>
                        </TabsTrigger>
                      ))}
                    </TabsList>
                    <form className="w-full @min-[640px]:w-80" onSubmit={search} role="search">
                      <InputGroup>
                        <InputGroupInput
                          aria-label={strings.contactsSearch}
                          onChange={(event) => setQuery(event.target.value)}
                          placeholder={strings.contactsSearch}
                          type="search"
                          value={query}
                        />
                        <InputGroupAddon>
                          <SearchIcon />
                        </InputGroupAddon>
                      </InputGroup>
                    </form>
                  </div>

                  {/* The stock panel is a tab stop with no visible focus; what it holds (the rows) takes the focus itself. */}
                  <TabsContent aria-busy={navigating} className={cn('flex flex-col gap-4', navigating && 'opacity-60')} tabIndex={-1} value={data.tab}>
                    {listError && (
                      <Alert data-testid="contacts-list-error" variant="destructive">
                        <AlertDescription>{listError}</AlertDescription>
                      </Alert>
                    )}

                    {pastEnd ? (
                      <Empty className="border">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <InboxIcon />
                          </EmptyMedia>
                          <EmptyTitle>{strings.contactsPastEnd}</EmptyTitle>
                        </EmptyHeader>
                        <EmptyContent>
                          <Button asChild variant="outline">
                            <a href={hrefWith({ id: null, page: 1 })} onClick={follow({ id: null, page: 1 })}>
                              {strings.contactsFirstPage}
                            </a>
                          </Button>
                        </EmptyContent>
                      </Empty>
                    ) : data.rows.length === 0 ? (
                      <Empty className="border">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">{searching ? <SearchXIcon /> : <InboxIcon />}</EmptyMedia>
                          <EmptyTitle>{strings[searching ? 'contactsEmptySearch' : active.empty]}</EmptyTitle>
                          <EmptyDescription>{strings[searching ? 'contactsEmptySearchHint' : active.emptyHint]}</EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    ) : (
                      <ItemGroup className="rounded-xl border bg-card">
                        {data.rows.map((row, index) => (
                          <ContactListRow
                            busy={busyId === row.id}
                            first={index === 0}
                            format={format}
                            href={hrefWith({ id: row.id })}
                            key={row.id}
                            onChangeStatus={(status, focusTarget) => void changeStatus(row.id, status, focusTarget)}
                            onOpen={follow({ id: row.id })}
                            row={row}
                            selected={row.id === selectedId}
                            strings={strings}
                          />
                        ))}
                      </ItemGroup>
                    )}

                    {data.totalPages > 1 && !pastEnd && (
                      <Pagination aria-label={strings.contactsPagination}>
                        <PaginationContent>
                          {data.page > 1 && (
                            <PaginationItem>
                              <PaginationLink href={hrefWith({ id: null, page: data.page - 1 })} onClick={follow({ id: null, page: data.page - 1 })} size="default">
                                <ChevronLeftIcon data-icon="inline-start" />
                                {strings.contactsPreviousPage}
                              </PaginationLink>
                            </PaginationItem>
                          )}
                          <PaginationItem>
                            <span className="px-2 text-sm text-muted-foreground">{fill(strings.contactsPageOf, { page: data.page, total: data.totalPages })}</span>
                          </PaginationItem>
                          {data.page < data.totalPages && (
                            <PaginationItem>
                              <PaginationLink href={hrefWith({ id: null, page: data.page + 1 })} onClick={follow({ id: null, page: data.page + 1 })} size="default">
                                {strings.contactsNextPage}
                                <ChevronRightIcon data-icon="inline-end" />
                              </PaginationLink>
                            </PaginationItem>
                          )}
                        </PaginationContent>
                      </Pagination>
                    )}
                  </TabsContent>
                </Tabs>
              </section>
            )}
          </div>

          {data.selected && (
            <div className="min-w-0 scroll-mt-4" ref={detailRef}>
              <ContactDetailPanel
                actions={actions}
                contact={data.selected}
                format={format}
                key={data.selected.id}
                onChanged={onChanged}
                onClose={() => navigate({ id: null })}
                onDeleted={() => {
                  // The list when the view has one, otherwise the view itself: never the page.
                  const target = listRef.current ?? viewRef.current
                  target?.focus()
                  navigate({ id: null })
                }}
                strings={strings}
                team={data.team}
              />
            </div>
          )}
        </div>
      </div>
    </TooltipProvider>
  )
}

/** One contact in the list: the whole row opens it; the status controls act in place. */
function ContactListRow({
  busy,
  first,
  format,
  href,
  onChangeStatus,
  onOpen,
  row,
  selected,
  strings,
}: {
  busy: boolean
  first: boolean
  format: ContactFormat
  href: string
  onChangeStatus: (status: ContactStatus, focusTarget?: HTMLElement | null) => void
  onOpen: (event: MouseEvent<HTMLAnchorElement>) => void
  row: ContactRow
  selected: boolean
  strings: PanelStrings
}): JSX.Element {
  const assignee = row.assignee ? row.assignee.name || strings.contactNoName : strings.contactUnassigned
  const name = row.name || strings.contactNoName
  return (
    // The separator sits inside the list item: a list holds list items only.
    <div role="listitem">
      {!first && <ItemSeparator />}
      <Item
        className={cn(
          'relative rounded-none hover:bg-accent/50 has-[a:focus-visible]:border-ring has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring/50',
          selected && 'bg-accent',
        )}
        data-testid={`contact-row-${row.id}`}
        size="sm"
      >
        <ItemContent className="min-w-0 flex-[1_1_240px] gap-1.5">
          <ItemTitle className="w-full min-w-0 flex-wrap">
            <a
              aria-current={selected || undefined}
              className="min-w-0 truncate outline-none after:absolute after:inset-0"
              href={href}
              onClick={onOpen}
            >
              {name}
            </a>
            <StatusPill status={row.status} strings={strings} />
          </ItemTitle>
          <ItemDescription className="line-clamp-1">
            {[row.subject, format.channel(row.channel)].filter(Boolean).join(' · ')}
          </ItemDescription>
          <ItemDescription className="flex flex-wrap gap-x-2">
            <span>{format.waiting(row)}</span>
            <span aria-hidden>·</span>
            <span>{assignee}</span>
          </ItemDescription>
        </ItemContent>
        <ItemActions className="relative">
          <StatusControls busy={busy} name={name} onChange={onChangeStatus} status={row.status} strings={strings} />
        </ItemActions>
      </Item>
    </div>
  )
}
