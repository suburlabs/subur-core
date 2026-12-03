'use client'

import { CloudOffIcon, EyeIcon, FileTextIcon, FlaskConicalIcon, LogOutIcon, type LucideIcon, UnplugIcon } from 'lucide-react'
import type { JSX } from 'react'

import type { WebFigures } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelLocale, PanelStrings } from '../i18n/strings.js'
import { Badge } from '../reui/badge.js'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty.js'
import { ChartCard } from './ChartCard.js'
import { AreaTrendChart, ChartSlot } from './charts/lazy.js'
import { dayLabel, numberText, percentText, trendText } from './figureFormat.js'
import { GridCell } from './GridCell.js'
import { StatCard } from './StatCard.js'

type Figures = Extract<WebFigures, { state: 'ok' }>

/**
 * The website's visits on the home. With figures, placed in the home's grid (12 columns from 1024 px): the visitors,
 * the page views and the bounce rate of the period in a row, the visitors per day under them, all in the first nine
 * columns. Without, one compact block that fills the column it is put in and says why there are none, never a number
 * or a zero.
 */
export function WebFiguresBlock({ locale, strings, web }: { locale: PanelLocale; strings: PanelStrings; web: WebFigures }): JSX.Element {
  if (web.state !== 'ok') {
    const [Icon, title, hint]: [LucideIcon, string, string] =
      web.state === 'disconnected'
        ? [UnplugIcon, strings.sourceNotConnected, strings.homeWebDisconnectedHint]
        : [CloudOffIcon, strings.sourceUnavailable, strings.homeWebUnavailableHint]
    return (
      <section aria-label={strings.homeFigureVisits} className="flex min-w-0 flex-1 flex-col" data-state={web.state} data-testid="home-web">
        <Empty className="flex-1 border bg-card p-6 md:p-6">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Icon />
            </EmptyMedia>
            <EmptyTitle>{title}</EmptyTitle>
            <EmptyDescription>{hint}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </section>
    )
  }
  return (
    <section
      aria-label={strings.homeFigureVisits}
      className="grid min-w-0 grid-cols-1 gap-4 @min-[560px]:col-span-2 @min-[560px]:grid-cols-3 @min-[1024px]:col-span-9 @min-[1024px]:row-span-2 @min-[1024px]:grid-cols-subgrid @min-[1024px]:grid-rows-subgrid"
      data-state="ok"
      data-testid="home-web"
    >
      <WebStats locale={locale} strings={strings} web={web} />
      <GridCell className="@min-[560px]:col-span-3 @min-[1024px]:col-span-9">
        <DailyVisitors locale={locale} strings={strings} web={web} />
      </GridCell>
    </section>
  )
}

/** The three figures of the period, each with its change from the period before when there is one. */
function WebStats({ locale, strings, web }: { locale: PanelLocale; strings: PanelStrings; web: Figures }): JSX.Element {
  const counts = { locale }
  // The bounce rate is a percentage already: its change is in points, and falling is the good direction.
  const points = { locale, pointWord: strings.trendPoint, pointsWord: strings.trendPoints, unit: 'points' } as const
  const stats = [
    {
      good: 'up',
      icon: EyeIcon,
      label: strings.homeVisitors,
      options: counts,
      testId: 'web-visitors',
      tone: 'brand',
      trend: web.visitors,
      value: numberText(web.visitors.current, locale),
    },
    {
      good: 'up',
      icon: FileTextIcon,
      label: strings.homePageviews,
      options: counts,
      testId: 'web-pageviews',
      tone: 'muted',
      trend: web.pageviews,
      value: numberText(web.pageviews.current, locale),
    },
    {
      good: 'down',
      icon: LogOutIcon,
      label: strings.homeBounce,
      options: points,
      testId: 'web-bounce',
      tone: 'muted',
      trend: web.bounceRate,
      value: percentText(numberText(web.bounceRate.current, locale, 1), locale),
    },
  ] as const
  return (
    <>
      {stats.map(({ good, icon: Icon, label, options, testId, tone, trend, value }) => (
        <GridCell className="@min-[1024px]:col-span-3" key={testId}>
          <StatCard
            caption={trend.previous === null ? strings.homeWebPeriod : strings.homeWebCompare}
            icon={<Icon />}
            label={label}
            testId={testId}
            // On a phone the chart and its «Dades d'exemple» are a screen below: each figure says it too.
            titleExtra={
              web.sample ? (
                <Badge variant="warning-light">
                  {strings.homeSampleShort}
                </Badge>
              ) : undefined
            }
            tone={tone}
            trend={trendText(trend, options)}
            trendGood={good}
            value={value}
          />
        </GridCell>
      ))}
    </>
  )
}

/**
 * The visitors per day, a line and its area without a dot per day. When the data says the last day is today (and there
 * is a segment before it to dash), that day is still being counted: its segment is dashed (decision F), its label says
 * «en curs» and the note under the chart says so. The note always says who is counted.
 */
function DailyVisitors({ locale, strings, web }: { locale: PanelLocale; strings: PanelStrings; web: Figures }): JSX.Element {
  const day = dayLabel(locale)
  const last = web.daily.length - 1
  const inProgress = web.lastDayInProgress && web.daily.length > 1
  const labelOf = (date: string, index: number) =>
    inProgress && index === last ? fill(strings.chartInProgress, { date: day(date) }) : day(date)
  const total = web.daily.reduce((sum, point) => sum + point.visitors, 0)
  const today = web.daily.at(-1)
  return (
    <ChartCard
      chart={
        <div className="flex flex-col gap-2" data-in-progress={inProgress} data-testid="web-daily-chart">
          <ChartSlot height="h-56">
            <AreaTrendChart
              data={web.daily.map((point) => ({ label: day(point.day), value: point.visitors }))}
              dots={false}
              inProgressLabel={inProgress && today ? labelOf(today.day, last) : undefined}
              locale={locale}
              seriesLabel={strings.homeVisitors}
            />
          </ChartSlot>
          <p className="text-xs text-muted-foreground">
            {inProgress && <span>{strings.homeVisitsInProgress} </span>}
            <span>{strings.homeVisitsConsent}</span>
          </p>
        </div>
      }
      lead={strings.homeWebPeriod}
      strings={strings}
      table={{
        foot: [strings.summaryTotal, numberText(total, locale)],
        head: [strings.homeVisitsDay, strings.homeVisitors],
        rows: web.daily.map((point, index) => [labelOf(point.day, index), numberText(point.visitors, locale)]),
      }}
      testId="web-daily"
      title={strings.homeVisitsTitle}
      titleExtra={
        web.sample ? (
          <Badge data-testid="web-sample" size="lg" variant="warning-light">
            <FlaskConicalIcon aria-hidden />
            {strings.homeSample}
          </Badge>
        ) : undefined
      }
    />
  )
}
