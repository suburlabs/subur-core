'use client'

import { ChevronLeftIcon, ChevronRightIcon, InboxIcon, SearchIcon, SearchXIcon } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { type FormEvent, type JSX, type MouseEvent, useEffect, useMemo, useRef, useState, useTransition } from 'react'

import { type ContactActions, createRestActions, PanelActionError } from '../client/actions.js'
import { PANEL_TIMEZONE } from '../data/today.js'
import type { ContactChannel, ContactRow, ContactsData, ContactsTab, ContactStatus } from '../data/types.js'
import { fill, type PanelKey, type PanelLocale, type PanelStrings } from '../i18n/strings.js'
import { Alert, AlertDescription } from '../ui/alert.js'
import { Badge } from '../ui/badge.js'
import { Button } from '../ui/button.js'
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '../ui/card.js'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty.js'
import { InputGroup, InputGroupAddon, InputGroupInput } from '../ui/input-group.js'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemSeparator, ItemTitle } from '../ui/item.js'
import { Pagination, PaginationContent, PaginationItem, PaginationLink } from '../ui/pagination.js'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs.js'
import { TooltipProvider } from '../ui/tooltip.js'
import { cn } from '../../utilities/ui.js'
import { ContactDetailPanel, type ContactFormat } from './ContactDetailPanel.js'
import { NewContactDialog } from './NewContactDialog.js'
import { StatusControls, StatusPill } from './StatusPill.js'

export type ContactsScreenProps = {
  /** The writes; the browser's REST client by default. */
  actions?: ContactActions
  data: ContactsData
  locale: PanelLocale
  /** The request's time (ISO): relative times come out the same on the server and in the browser. */
  now: string
  /** After a successful write; reloads the server data by default. */
  onChanged?: () => void
  strings: PanelStrings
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

const CHANNEL_KEYS: Record<ContactChannel, PanelKey> = {
  email: 'contactChannelEmail',
  form: 'contactChannelForm',
  other: 'contactChannelOther',
  phone: 'contactChannelPhone',
  whatsapp: 'contactChannelWhatsapp',
}

const CLOSED: readonly ContactStatus[] = ['won', 'lost']

type UrlState = { id: number | null; page: number; query: string; tab: ContactsTab }

/** The agenda's address: `?tab=todo&q=…&page=2&id=12`, leaving out what is at its default. */
function hrefOf(pathname: string, state: UrlState): string {
  const params = new URLSearchParams({ tab: state.tab })
  if (state.query !== '') params.set('q', state.query)
  if (state.page > 1) params.set('page', String(state.page))
  if (state.id !== null) params.set('id', String(state.id))
  return `${pathname}?${params.toString()}`
}

/** «Waiting for 3 days»: the largest whole unit, in minutes, hours or days. */
function waitedFor(locale: PanelLocale, from: string, now: string): string {
  const minutes = Math.max(1, Math.floor((Date.parse(now) - Date.parse(from)) / 60_000))
  const [value, unit]: [number, 'day' | 'hour' | 'minute'] =
    minutes < 60 ? [minutes, 'minute'] : minutes < 24 * 60 ? [Math.floor(minutes / 60), 'hour'] : [Math.floor(minutes / (24 * 60)), 'day']
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(value)
}

/** The contacts agenda: figures, tabs by state, search, the list and the open contact. Its state lives in the URL. */
export function ContactsScreen({ actions: given, data, locale, now, onChanged: givenOnChanged, strings }: ContactsScreenProps): JSX.Element {
  const router = useRouter()
  const pathname = usePathname()
  const [navigating, startNavigation] = useTransition()
  const [busyId, setBusyId] = useState<number | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  const [query, setQuery] = useState(data.query)
  const actions = useMemo(() => given ?? createRestActions().contacts, [given])
  const onChanged = givenOnChanged ?? (() => router.refresh())
  const detailRef = useRef<HTMLDivElement>(null)
  const selectedId = data.selected?.id ?? null

  const format = useMemo<ContactFormat & { waiting: (row: ContactRow) => string }>(() => {
    const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: PANEL_TIMEZONE })
    const dateTime = new Intl.DateTimeFormat(locale, { day: 'numeric', hour: '2-digit', minute: '2-digit', month: 'short', timeZone: PANEL_TIMEZONE })
    return {
      channel: (channel) => strings[CHANNEL_KEYS[channel]],
      date: (iso) => date.format(new Date(iso)),
      dateTime: (iso) => dateTime.format(new Date(iso)),
      waiting: (row) =>
        CLOSED.includes(row.status)
          ? fill(strings.contactClosedOn, { date: date.format(new Date(row.waitingSince)) })
          : fill(strings.contactWaiting, { time: waitedFor(locale, row.waitingSince, now) }),
    }
  }, [locale, now, strings])

  const current: UrlState = { id: selectedId, page: data.page, query: data.query, tab: data.tab }
  const hrefWith = (change: Partial<UrlState>) => hrefOf(pathname, { ...current, ...change })
  const navigate = (change: Partial<UrlState>) => {
    setListError(null)
    startNavigation(() => router.push(hrefWith(change)))
  }
  /** A real link (it opens in a new tab too); a plain click navigates inside the app. */
  const follow = (change: Partial<UrlState>) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    navigate(change)
  }

  // On a phone the open contact sits below the list: bring it into view when one is chosen.
  useEffect(() => {
    if (selectedId === null || !window.matchMedia?.('(max-width: 1023px)').matches) return
    detailRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [selectedId])

  async function changeStatus(id: number, status: ContactStatus) {
    setBusyId(id)
    setListError(null)
    try {
      await actions.setStatus(id, status)
      onChanged()
    } catch (failure) {
      setListError(failure instanceof PanelActionError ? failure.message : strings.contactActionFailed)
    } finally {
      setBusyId(null)
    }
  }

  const search = (event: FormEvent) => {
    event.preventDefault()
    navigate({ id: null, page: 1, query: query.trim() })
  }

  const active = TABS.find((t) => t.tab === data.tab) ?? (TABS[0] as (typeof TABS)[number])
  const searching = data.query !== ''
  /** An empty page beyond the first is not an empty list: the data layer avoids it, and the screen never calls it "nothing here". */
  const pastEnd = data.rows.length === 0 && data.page > 1

  return (
    <TooltipProvider>
      <div className="@container flex flex-col gap-6 px-(--gutter-h) pt-2 pb-12 text-foreground" data-testid="contacts-screen">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="font-serif text-4xl leading-tight font-normal tracking-tight">{strings.contactsTitle}</h1>
            <p className="text-muted-foreground">{strings.contactsLead}</p>
          </div>
          <NewContactDialog
            create={actions.create}
            onCreated={(id) => {
              onChanged()
              navigate({ id, page: 1, query: '', tab: 'todo' })
            }}
            strings={strings}
          />
        </header>

        <section aria-label={strings.contactsFiguresLabel} className="grid grid-cols-3 gap-2 @min-[560px]:gap-3" role="region">
          {FIGURES.map((figure) => (
            <Card className="gap-1 py-3 @min-[560px]:gap-2 @min-[560px]:py-4" key={figure.tab}>
              <CardHeader className="px-3 @min-[560px]:px-4">
                <CardDescription>{strings[figure.label]}</CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums @min-[560px]:text-3xl">{data.counts[figure.tab]}</CardTitle>
              </CardHeader>
              <CardFooter className="px-3 text-xs text-muted-foreground @min-[560px]:px-4 @min-[560px]:text-sm">{strings[figure.hint]}</CardFooter>
            </Card>
          ))}
        </section>

        <div
          className={cn(
            'grid items-start gap-6',
            data.selected && '@min-[880px]:grid-cols-[minmax(0,1fr)_380px] @min-[1100px]:grid-cols-[minmax(0,1fr)_440px]',
          )}
        >
          <section aria-label={strings.contactsListLabel} className="flex min-w-0 flex-col gap-4">
            <Tabs activationMode="manual" onValueChange={(tab) => navigate({ id: null, page: 1, tab: tab as ContactsTab })} value={data.tab}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <TabsList aria-label={strings.contactsTabsLabel} className="max-w-full" variant="line">
                  {TABS.map((t) => (
                    <TabsTrigger data-testid={`contacts-tab-${t.tab}`} key={t.tab} value={t.tab}>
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

              <TabsContent aria-busy={navigating} className={cn('flex flex-col gap-4', navigating && 'opacity-60')} value={data.tab}>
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
                        onChangeStatus={(status) => void changeStatus(row.id, status)}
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

          {data.selected && (
            <div className="min-w-0 scroll-mt-4" ref={detailRef}>
              <ContactDetailPanel
                actions={actions}
                contact={data.selected}
                format={format}
                key={data.selected.id}
                onChanged={onChanged}
                onClose={() => navigate({ id: null })}
                onDeleted={() => navigate({ id: null })}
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
  format: ContactFormat & { waiting: (row: ContactRow) => string }
  href: string
  onChangeStatus: (status: ContactStatus) => void
  onOpen: (event: MouseEvent<HTMLAnchorElement>) => void
  row: ContactRow
  selected: boolean
  strings: PanelStrings
}): JSX.Element {
  const assignee = row.assignee ? row.assignee.name || strings.contactNoName : strings.contactUnassigned
  return (
    <>
      {!first && <ItemSeparator />}
      <Item
        className={cn(
          'relative rounded-none hover:bg-accent/50 has-[a:focus-visible]:border-ring has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring/50',
          selected && 'bg-accent',
        )}
        data-testid={`contact-row-${row.id}`}
        role="listitem"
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
              {row.name || strings.contactNoName}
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
          <StatusControls busy={busy} onChange={onChangeStatus} status={row.status} strings={strings} />
        </ItemActions>
      </Item>
    </>
  )
}
