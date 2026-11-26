import { ArrowRightIcon, CalendarCheckIcon, FileTextIcon, InboxIcon, LanguagesIcon, LifeBuoyIcon, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { Fragment, type JSX, type ReactNode } from 'react'

import { PANEL_TIMEZONE } from '../data/today.js'
import type { ContactRow, HomeData } from '../data/types.js'
import { fill, type PanelLocale, type PanelStrings } from '../i18n/strings.js'
import { Button } from '../ui/button.js'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../ui/card.js'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty.js'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from '../ui/item.js'
import { supportedLocales } from '../../i18n/catalog.js'
import { agendaHref, type ContactFormat, contactFormatOf, TAB_OF_STATUS } from './contactFormat.js'
import { FigureCard } from './FigureCard.js'
import { StatusPill } from './StatusPill.js'

export type HomeScreenProps = {
  data: HomeData
  locale: PanelLocale
  /** The request's time (ISO): today's date and the waiting times. */
  now: string
  strings: PanelStrings
}

/** The panel's routes, as the sidebar's registry writes them. */
const AGENDA = '/admin/contacts'
const SERVICE = '/admin/service'

const PLAN_NAMES: Record<NonNullable<HomeData['service']>['plan'], string> = { business: 'Business', starter: 'Starter' }

/** A language as its own speakers write it (the core's catalog, which imports nothing); an unknown code shows itself. */
const languageName = (code: string): string =>
  Object.hasOwn(supportedLocales, code) ? supportedLocales[code as keyof typeof supportedLocales].name : code.toUpperCase()

/** The address of one contact in the agenda: opened under the tab that lists it. */
const contactHref = (row: ContactRow) => agendaHref(AGENDA, { id: row.id, page: 1, query: '', tab: TAB_OF_STATUS[row.status] })

/**
 * The panel's home: the greeting, what to answer today, the figures, the latest contacts, the pages edited recently and,
 * for owners, the service. Read-only and without client state: it renders on the server.
 */
export function HomeScreen({ data, locale, now, strings }: HomeScreenProps): JSX.Element {
  const format = contactFormatOf(locale, now, strings)
  const today = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: PANEL_TIMEZONE, weekday: 'long' }).format(new Date(now))
  const { figures } = data

  return (
    <div className="@container flex flex-col gap-6 px-(--gutter-h) pt-2 pb-12 text-base text-foreground" data-testid="home-screen">
      <header className="flex flex-col gap-1">
        <h1 className="font-serif text-4xl leading-tight font-normal tracking-tight">
          {data.userName ? fill(strings.homeGreeting, { name: data.userName }) : strings.homeGreetingNoName}
        </h1>
        <p className="text-muted-foreground first-letter:uppercase">{today}</p>
      </header>

      <Card data-testid="home-today">
        <CardHeader>
          <BlockTitle>{strings.homeTodayTitle}</BlockTitle>
          <CardDescription>{strings.homeTodayLead}</CardDescription>
        </CardHeader>
        <CardContent className="px-2">
          {data.today.length === 0 ? (
            <BlockEmpty hint={strings.homeTodayNothingHint} icon={CalendarCheckIcon} title={strings.todayNothing} />
          ) : (
            <ContactList detail={format.waiting} format={format} rows={data.today} strings={strings} />
          )}
        </CardContent>
        <CardFooter>
          <Button asChild size="sm" variant="outline">
            <Link href={agendaHref(AGENDA, { id: null, page: 1, query: '', tab: 'todo' })}>
              {strings.homeOpenAgenda}
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </Button>
        </CardFooter>
      </Card>

      <section aria-label={strings.homeFiguresLabel} className="grid grid-cols-2 gap-2 @min-[560px]:gap-3 @min-[880px]:grid-cols-4" role="region">
        <FigureCard label={strings.homeFigureReceived} note={strings.periodLast7Days} testId="figure-received" value={figures.received7d} />
        <FigureCard label={strings.contactsTabTodo} note={strings.periodNow} testId="figure-todo" value={figures.todo} />
        <FigureCard label={strings.contactsTabActive} note={strings.periodNow} testId="figure-active" value={figures.active} />
        {/* No visits source is connected yet: the tile says so and never draws a number. */}
        <FigureCard label={strings.homeFigureVisits} note={strings.sourceNotConnected} testId="figure-visits" value={null} />
      </section>

      <div className="grid items-start gap-6 @min-[880px]:grid-cols-2">
        <Card data-testid="home-latest">
          <CardHeader>
            <BlockTitle>{strings.homeLatestTitle}</BlockTitle>
          </CardHeader>
          <CardContent className="px-2">
            {data.latestContacts.length === 0 ? (
              <BlockEmpty hint={strings.contactsEmptyAllHint} icon={InboxIcon} title={strings.contactsEmptyAll} />
            ) : (
              <ContactList
                detail={(row) => fill(strings.contactReceived, { date: format.date(row.createdAt) })}
                format={format}
                rows={data.latestContacts}
                strings={strings}
              />
            )}
          </CardContent>
        </Card>

        <Card data-testid="home-pages">
          <CardHeader>
            <BlockTitle>{strings.homePagesTitle}</BlockTitle>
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
        </Card>
      </div>

      {data.service && (
        <Card data-testid="home-service">
          <CardHeader>
            <BlockTitle>{strings.navService}</BlockTitle>
            <CardDescription>{fill(strings.homeServicePlan, { plan: PLAN_NAMES[data.service.plan] })}</CardDescription>
            <CardAction>
              <Button asChild size="sm" variant="outline">
                <Link href={SERVICE}>
                  {strings.homeServiceLink}
                  <ArrowRightIcon data-icon="inline-end" />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col px-2">
            <Item data-testid="home-languages" size="sm">
              <ItemMedia variant="icon">
                <LanguagesIcon />
              </ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle>{strings.homeServiceLanguages}</ItemTitle>
                <ItemDescription>
                  {data.service.activeLocales.map((code, index) => (
                    <Fragment key={code}>
                      {index > 0 && ', '}
                      <span lang={code}>{languageName(code)}</span>
                    </Fragment>
                  ))}
                </ItemDescription>
              </ItemContent>
            </Item>
            <Item asChild size="sm">
              <a href={`mailto:${data.service.supportEmail}`}>
                <ItemMedia variant="icon">
                  <LifeBuoyIcon />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle>{strings.homeServiceSupport}</ItemTitle>
                  <ItemDescription className="truncate">{data.service.supportEmail}</ItemDescription>
                </ItemContent>
              </a>
            </Item>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

/** A block's title: a level-2 heading under the greeting. */
function BlockTitle({ children }: { children: ReactNode }): JSX.Element {
  return (
    <CardTitle aria-level={2} role="heading">
      {children}
    </CardTitle>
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
        <Fragment key={item.key}>
          {index > 0 && <ItemSeparator />}
          <div role="listitem">
            <Item asChild size="sm">
              <Link href={item.href}>{item.content}</Link>
            </Item>
          </div>
        </Fragment>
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
