'use client'

import { ArrowRightIcon, CalendarCheckIcon, FileTextIcon, type LucideIcon, UsersIcon } from 'lucide-react'
import Link from 'next/link'
import type { JSX, ReactNode } from 'react'

import { PANEL_TIMEZONE } from '../data/today.js'
import type { ContactRow, HomeData } from '../data/types.js'
import { fill, type PanelLocale, type PanelStrings } from '../i18n/strings.js'
import { Badge } from '../reui/badge.js'
import { Button } from '../ui/button.js'
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '../ui/card.js'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty.js'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from '../ui/item.js'
import { cn } from '../../utilities/ui.js'
import { ActivityList } from './ActivityList.js'
import { BlockTitle } from './BlockTitle.js'
import { ChartSlot, StatusRing } from './charts/lazy.js'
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

/** The panel's routes, as the sidebar's registry writes them. */
const AGENDA = '/admin/contacts'
const PAGES = '/admin/collections/pages'

const AGENDA_START: AgendaState = { id: null, month: null, page: 1, query: '', tab: 'todo', view: 'list' }

/** The address of one contact in the agenda: opened under the tab that lists it. */
const contactHref = (row: ContactRow) => agendaHref(AGENDA, { ...AGENDA_START, id: row.id, tab: TAB_OF_STATUS[row.status] })

/**
 * The panel's home, the general summary of the website: the visits and the contacts received in the last 28 days, what
 * to answer today, the pages edited recently, the contacts by status and the latest activity. Without a source of
 * visits the rest stays as it is, in a layout of its own. A client module, as the agenda's views are: its charts load
 * lazily, and the activity names the statuses with the client's labels.
 */
export function HomeScreen({ data, locale, now, strings }: HomeScreenProps): JSX.Element {
  const format = contactFormatOf(locale, now, strings)
  const today = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: PANEL_TIMEZONE, weekday: 'long' }).format(new Date(now))
  // With figures, the visits take nine columns over two rows, and the contacts, then today, the last three: today takes
  // the chart's height and scrolls inside it. Without, the notice and the contacts make one row, today the next one at
  // its own height. The last row is the same in both.
  const visits = data.web.state === 'ok'

  return (
    <div className="@container flex flex-col gap-6 px-(--gutter-h) pt-2 pb-12 text-base text-foreground" data-testid="home-screen">
      <header className="flex flex-col gap-1">
        <h1 className="font-serif text-4xl leading-tight font-normal tracking-tight">
          {data.userName ? fill(strings.homeGreeting, { name: data.userName }) : strings.homeGreetingNoName}
        </h1>
        <p className="text-muted-foreground first-letter:uppercase">{today}</p>
      </header>

      <div className="grid grid-cols-1 gap-4 @min-[560px]:grid-cols-2 @min-[1024px]:grid-cols-12">
        <WebFiguresBlock locale={locale} strings={strings} web={data.web} />

        <GridCell className="@min-[560px]:col-span-2 @min-[1024px]:col-span-3">
          <StatCard
            aside={
              <Badge asChild className="self-center tabular-nums hover:underline" size="lg" variant="warning-light">
                <Link href={agendaHref(AGENDA, AGENDA_START)}>{fill(strings.homeContactsTodo, { count: numberText(data.contacts.todo, locale) })}</Link>
              </Badge>
            }
            caption={fill(strings.homeContactsViaForm, { count: numberText(data.contacts.viaForm28d, locale) })}
            icon={<UsersIcon />}
            label={strings.homeFigureReceived}
            testId="home-contacts"
            tone="ok"
            value={numberText(data.contacts.received28d, locale)}
          />
        </GridCell>

        <GridCell className={cn('@min-[560px]:col-span-2', visits ? '@min-[1024px]:col-span-3' : '@min-[1024px]:col-span-12')}>
          <Card data-testid="home-today">
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <BlockTitle>{strings.homeTodayTitle}</BlockTitle>
                {data.today.length > 0 && (
                  <Badge className="tabular-nums" size="lg" variant="warning-light">
                    {numberText(data.today.length, locale)}
                  </Badge>
                )}
              </div>
              <CardDescription>{strings.homeTodayLead}</CardDescription>
            </CardHeader>
            {/* Beside the chart, the list takes the card's height and scrolls inside it: a long day never stretches the chart. */}
            <CardContent className={cn('px-2', visits && '@min-[1024px]:relative @min-[1024px]:min-h-40 @min-[1024px]:flex-1')}>
              <div className={cn(visits && '@min-[1024px]:absolute @min-[1024px]:inset-0 @min-[1024px]:scroll-shade @min-[1024px]:overflow-y-auto')}>
                {data.today.length === 0 ? (
                  <BlockEmpty hint={strings.homeTodayNothingHint} icon={CalendarCheckIcon} title={strings.todayNothing} />
                ) : (
                  <ContactList detail={format.waiting} format={format} rows={data.today} strings={strings} />
                )}
              </div>
            </CardContent>
            <FooterLink href={agendaHref(AGENDA, AGENDA_START)}>{strings.homeOpenAgenda}</FooterLink>
          </Card>
        </GridCell>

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
            <FooterLink href={PAGES}>{strings.homePagesAll}</FooterLink>
          </Card>
        </GridCell>

        <GridCell className="@min-[1024px]:col-span-4">
          <Card data-testid="home-ring">
            <CardHeader>
              <BlockTitle>{strings.ringLabel}</BlockTitle>
              <CardDescription>{strings.homeRingLead}</CardDescription>
            </CardHeader>
            <CardContent>
              <ChartSlot height="h-40">
                <StatusRing counts={data.byStatus} strings={strings} />
              </ChartSlot>
            </CardContent>
            <FooterLink href={agendaHref(AGENDA, { ...AGENDA_START, view: 'summary' })}>{strings.homeRingLink}</FooterLink>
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
            <FooterLink href={agendaHref(AGENDA, { ...AGENDA_START, view: 'board' })}>{strings.homeActivityLink}</FooterLink>
          </Card>
        </GridCell>
      </div>
    </div>
  )
}

/** A card's way on, pinned to the card's bottom whatever its content. */
function FooterLink({ children, href }: { children: ReactNode; href: string }): JSX.Element {
  return (
    <CardFooter className="mt-auto">
      <Button asChild size="sm" variant="outline">
        <Link href={href}>
          {children}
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

/** A list whose every row is a link. */
function LinkList({ items }: { items: { content: ReactNode; href: string; key: number }[] }): JSX.Element {
  return (
    <ItemGroup>
      {items.map((item, index) => (
        // The separator sits inside the list item: a list holds list items only.
        <div key={item.key} role="listitem">
          {index > 0 && <ItemSeparator />}
          <Item asChild size="sm">
            <Link href={item.href}>{item.content}</Link>
          </Item>
        </div>
      ))}
    </ItemGroup>
  )
}

/** Contacts as rows that open them in the agenda: name, status, subject and channel, and one line of detail. */
function ContactList({
  detail,
  format,
  rows,
  strings,
}: {
  detail: (row: ContactRow) => string
  format: ContactFormat
  rows: ContactRow[]
  strings: PanelStrings
}): JSX.Element {
  return (
    <LinkList
      items={rows.map((row) => ({
        content: (
          <ItemContent className="min-w-0 gap-1.5">
            <ItemTitle className="w-full min-w-0">
              <span className="truncate">{row.name || strings.contactNoName}</span>
              <StatusPill status={row.status} strings={strings} />
            </ItemTitle>
            <ItemDescription className="line-clamp-1">{[row.subject, format.channel(row.channel)].filter(Boolean).join(' · ')}</ItemDescription>
            <ItemDescription>{detail(row)}</ItemDescription>
          </ItemContent>
        ),
        href: contactHref(row),
        key: row.id,
      }))}
    />
  )
}
