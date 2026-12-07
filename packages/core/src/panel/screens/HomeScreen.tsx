import { ArrowRightIcon, CalendarCheckIcon, FileTextIcon, type LucideIcon, UsersIcon } from 'lucide-react'
import Link from 'next/link'
import type { JSX, ReactNode } from 'react'

import { PANEL_TIMEZONE } from '../data/today.js'
import type { ContactRow, HomeData } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelLocale, PanelStrings } from '../i18n/strings.js'
import { Badge } from '../reui/badge.js'
import { Button } from '../ui/button.js'
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '../ui/card.js'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty.js'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from '../ui/item.js'
import { cn } from '../../utilities/ui.js'
import { ActivityList } from './ActivityList.js'
import { BlockTitle } from './BlockTitle.js'
import { StatusRingChart } from './charts/lazy.js'
import { agendaHref, type AgendaState, type ContactFormat, contactFormatOf, TAB_OF_STATUS } from './contactFormat.js'
import { numberText } from './figureFormat.js'
import { GridCell } from './GridCell.js'
import { StatCard } from './StatCard.js'
import { StatusPill } from './StatusPill.js'
import { WebFiguresBlock } from './WebFiguresBlock.js'

export type HomeScreenProps = {
  data: HomeData
  locale: PanelLocale
  /** The request's time (ISO): today's date and the waiting times. */
  now: string
  strings: PanelStrings
}

/**
 * From 1024 px, the most rows «Per fer avui» draws beside the chart (compact rows: name and status, then the wait): as
 * many whole rows as fit the chart card's height at 1440 px with the «i N més» line and the link (measured: two; a
 * third makes the card taller than the chart). The rest are counted in that line.
 */
export const TODAY_BESIDE_CHART = 2
/** From 1024 px, the most rows the wide «Per fer avui» draws (full rows, two columns), so it never outgrows its row. */
export const TODAY_WIDE = 6

/** The panel's routes, as the sidebar's registry writes them. */
const AGENDA = '/admin/contacts'
const PAGES = '/admin/collections/pages'

const AGENDA_START: AgendaState = { id: null, month: null, page: 1, query: '', tab: 'todo', view: 'list' }

/** The address of one contact in the agenda: opened under the tab that lists it. */
const contactHref = (row: ContactRow) => agendaHref(AGENDA, { ...AGENDA_START, id: row.id, tab: TAB_OF_STATUS[row.status] })

/**
 * The panel's home, the general summary of the website: the visits and the contacts received in the last 28 days, what
 * to answer today, the pages edited recently, the contacts by status and the latest activity. Rendered on the server:
 * only its leaves that need the browser (the visits block, the ring, the activity) are client components.
 *
 * With figures, the visits lead: nine columns over two rows, and the contacts, then today (compact), in the last three.
 * Without, what is useful leads: today, wide, and beside it the contacts with the visits notice under them. The last row
 * (pages, ring, activity) is the same in both, and the page reads in the order it is drawn.
 */
export function HomeScreen({ data, locale, now, strings }: HomeScreenProps): JSX.Element {
  const format = contactFormatOf(locale, now, strings)
  const today = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: PANEL_TIMEZONE, weekday: 'long' }).format(new Date(now))
  const visits = data.web.state === 'ok'
  const todo = data.contacts.todo

  const contacts = (
    <StatCard
      aside={
        todo > 0 ? (
          <Badge asChild className="self-center tabular-nums hover:underline" size="lg" variant="warning-light">
            <Link href={agendaHref(AGENDA, AGENDA_START)}>{fill(strings.homeContactsTodo, { count: numberText(todo, locale) })}</Link>
          </Badge>
        ) : (
          <Badge className="self-center" size="lg" variant="outline">
            {strings.homeContactsNoneTodo}
          </Badge>
        )
      }
      caption={fill(strings.homeContactsViaForm, { count: numberText(data.contacts.viaForm28d, locale) })}
      icon={<UsersIcon />}
      label={strings.homeFigureReceived}
      testId="home-contacts"
      tone="ok"
      value={numberText(data.contacts.received28d, locale)}
    />
  )
  const todayCard = <TodayCard format={format} layout={visits ? 'beside' : 'wide'} locale={locale} rows={data.today} strings={strings} total={data.todayTotal} />
  const web = <WebFiguresBlock locale={locale} strings={strings} web={data.web} />

  return (
    <div className="@container flex flex-col gap-6 px-(--gutter-h) pt-2 pb-12 text-base text-foreground" data-testid="home-screen">
      <header className="flex flex-col gap-1">
        <h1 className="font-serif text-4xl leading-tight font-normal tracking-tight">
          {data.userName ? fill(strings.homeGreeting, { name: data.userName }) : strings.homeGreetingNoName}
        </h1>
        <p className="text-muted-foreground first-letter:uppercase">{today}</p>
      </header>

      <div className="grid grid-cols-1 gap-4 @min-[560px]:grid-cols-2 @min-[1024px]:grid-cols-12">
        {visits ? (
          <>
            {web}
            <GridCell className="@min-[560px]:col-span-2 @min-[1024px]:col-span-3">{contacts}</GridCell>
            <GridCell className="@min-[560px]:col-span-2 @min-[1024px]:col-span-3">{todayCard}</GridCell>
          </>
        ) : (
          <>
            <GridCell className="@min-[560px]:col-span-2 @min-[1024px]:col-span-9">{todayCard}</GridCell>
            <div className="flex min-w-0 flex-col gap-4 @min-[560px]:col-span-2 @min-[1024px]:col-span-3">
              {contacts}
              {web}
            </div>
          </>
        )}

        <GridCell className="@min-[1024px]:col-span-4">
          <Card data-testid="home-pages">
            <CardHeader>
              <BlockTitle>{strings.homePagesTitle}</BlockTitle>
              <CardDescription>{strings.homePagesLead}</CardDescription>
            </CardHeader>
            <CardContent className="px-2">
              {data.recentPages.length === 0 ? (
                <BlockEmpty hint={strings.homePagesEmptyHint} icon={FileTextIcon} title={strings.homePagesEmpty} />
              ) : (
                <LinkList
                  items={data.recentPages.map((page) => ({
                    content: (
                      <>
                        <ItemMedia variant="icon">
                          <FileTextIcon />
                        </ItemMedia>
                        <ItemContent className="min-w-0">
                          <ItemTitle className="w-full min-w-0">
                            <span className="truncate">{page.title}</span>
                          </ItemTitle>
                          <ItemDescription>{fill(strings.homePageEdited, { date: format.dateTime(page.updatedAt) })}</ItemDescription>
                        </ItemContent>
                      </>
                    ),
                    href: page.href,
                    key: page.id,
                  }))}
                />
              )}
            </CardContent>
            <CardLinkFooter href={PAGES} label={strings.homePagesAll} />
          </Card>
        </GridCell>

        <GridCell className="@min-[1024px]:col-span-4">
          <Card data-testid="home-ring">
            <CardHeader>
              <BlockTitle>{strings.ringLabel}</BlockTitle>
              <CardDescription>{strings.homeRingLead}</CardDescription>
            </CardHeader>
            <CardContent>
              <StatusRingChart counts={data.byStatus} locale={locale} strings={strings} />
            </CardContent>
            <CardLinkFooter href={agendaHref(AGENDA, { ...AGENDA_START, view: 'summary' })} label={strings.homeRingLink} />
          </Card>
        </GridCell>

        <GridCell className="@min-[560px]:col-span-2 @min-[1024px]:col-span-4">
          <Card data-testid="home-activity">
            <CardHeader>
              <BlockTitle>{strings.summaryActivityTitle}</BlockTitle>
              <CardDescription>{strings.summaryActivityLead}</CardDescription>
            </CardHeader>
            <CardContent>
              {data.activity.length > 0 ? (
                <ActivityList items={data.activity} locale={locale} now={now} strings={strings} />
              ) : (
                <p className="text-sm text-muted-foreground">{strings.summaryActivityEmpty}</p>
              )}
            </CardContent>
            <CardLinkFooter href={agendaHref(AGENDA, { ...AGENDA_START, view: 'board' })} label={strings.homeActivityLink} />
          </Card>
        </GridCell>
      </div>
    </div>
  )
}

/**
 * «Per fer avui». Below 1024 px every row, in full. From 1024 px, `beside` (next to the chart) draws at most
 * TODAY_BESIDE_CHART compact rows (the subject line goes), and `wide` at most TODAY_WIDE full rows in two columns. The
 * badge counts every contact due (`total`; the reader sends at most TODAY_LIMIT rows), and the contacts not drawn at the
 * current width are counted in one line above the footer link. Only whole rows: nothing scrolls inside the card.
 */
function TodayCard({
  format,
  layout,
  locale,
  rows,
  strings,
  total,
}: {
  format: ContactFormat
  layout: 'beside' | 'wide'
  locale: PanelLocale
  rows: ContactRow[]
  strings: PanelStrings
  total: number
}): JSX.Element {
  const cap = layout === 'beside' ? TODAY_BESIDE_CHART : TODAY_WIDE
  // Not drawn from 1024 px (past the cap) and below it (past the rows the reader sent).
  const moreWide = total - Math.min(rows.length, cap)
  const moreNarrow = total - rows.length
  const moreLine = (count: number, className: string | undefined, testId: string) => (
    <p className={cn('text-sm text-muted-foreground', className)} data-testid={testId}>
      {fill(strings.homeTodayMore, { count: numberText(count, locale) })}
    </p>
  )
  return (
    <Card data-testid="home-today">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <BlockTitle>{strings.homeTodayTitle}</BlockTitle>
          {total > 0 && (
            <Badge className="tabular-nums" size="lg" variant="warning-light">
              {numberText(total, locale)}
            </Badge>
          )}
        </div>
        <CardDescription>{strings.homeTodayLead}</CardDescription>
      </CardHeader>
      <CardContent className="px-2">
        {rows.length === 0 ? (
          <BlockEmpty hint={strings.homeTodayNothingHint} icon={CalendarCheckIcon} title={strings.todayNothing} />
        ) : (
          <LinkList
            columns={layout === 'wide' ? 2 : 1}
            items={rows.map((row, index) => ({
              content: (
                <ItemContent className="min-w-0 gap-1.5">
                  <ItemTitle className="w-full min-w-0">
                    <span className="truncate">{row.name || strings.contactNoName}</span>
                    <StatusPill status={row.status} strings={strings} />
                  </ItemTitle>
                  <ItemDescription
                    className={cn('line-clamp-1', layout === 'beside' && '@min-[1024px]:hidden')}
                    data-compact-hidden={layout === 'beside' || undefined}
                  >
                    {[row.subject, format.channel(row.channel)].filter(Boolean).join(' · ')}
                  </ItemDescription>
                  <ItemDescription className={cn(layout === 'beside' && '@min-[1024px]:text-xs')}>{format.waiting(row)}</ItemDescription>
                </ItemContent>
              ),
              href: contactHref(row),
              key: row.id,
              pastCap: index >= cap,
            }))}
          />
        )}
      </CardContent>
      <CardLinkFooter
        href={agendaHref(AGENDA, AGENDA_START)}
        label={strings.homeOpenAgenda}
        note={
          moreWide === moreNarrow ? (
            moreWide > 0 ? moreLine(moreWide, undefined, 'today-more') : undefined
          ) : (
            <>
              {moreNarrow > 0 && moreLine(moreNarrow, '@min-[1024px]:hidden', 'today-more-narrow')}
              {moreWide > 0 && moreLine(moreWide, 'hidden @min-[1024px]:block', 'today-more')}
            </>
          )
        }
      />
    </Card>
  )
}

/** A card's way on, pinned to the card's bottom whatever its content; `note` is one line above the link. */
function CardLinkFooter({ href, label, note }: { href: string; label: string; note?: ReactNode }): JSX.Element {
  return (
    <CardFooter className="mt-auto flex-col items-start gap-3">
      {note}
      <Button asChild size="sm" variant="outline">
        <Link href={href}>
          {label}
          <ArrowRightIcon data-icon="inline-end" />
        </Link>
      </Button>
    </CardFooter>
  )
}

function BlockEmpty({ hint, icon: Icon, title }: { hint: string; icon: LucideIcon; title: string }): JSX.Element {
  return (
    <Empty className="p-6 md:p-6">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{hint}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

/**
 * A list whose every row is a link. `columns: 2` lays the rows out in two columns from 1024 px, a separator above each
 * row but those of the first line. A row with `pastCap` is not drawn from 1024 px.
 */
function LinkList({
  columns = 1,
  items,
}: {
  columns?: 1 | 2
  items: { content: ReactNode; href: string; key: number; pastCap?: boolean }[]
}): JSX.Element {
  return (
    <ItemGroup className={cn(columns === 2 && '@min-[1024px]:grid @min-[1024px]:grid-cols-2 @min-[1024px]:gap-x-4')}>
      {items.map((item, index) => (
        // The separator sits inside the list item: a list holds list items only.
        <div className={cn(item.pastCap && '@min-[1024px]:hidden')} data-past-cap={item.pastCap || undefined} key={item.key} role="listitem">
          {index > 0 && <ItemSeparator className={cn(columns === 2 && index < columns && '@min-[1024px]:hidden')} />}
          <Item asChild size="sm">
            <Link href={item.href}>{item.content}</Link>
          </Item>
        </div>
      ))}
    </ItemGroup>
  )
}
