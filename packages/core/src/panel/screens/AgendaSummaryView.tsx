'use client'

import { CircleCheckIcon, ClockIcon, InboxIcon, MailIcon, TimerIcon } from 'lucide-react'
import { type JSX, lazy, type ReactNode, Suspense } from 'react'

import { SANKEY_MIN } from '../data/constants.js'
import type { AgendaSummary } from '../data/types.js'
import { fill, type PanelLocale, type PanelStrings } from '../i18n/strings.js'
import { IconTile } from '../reui/icon-tile.js'
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '../ui/card.js'
import { Progress } from '../ui/progress.js'
import { Skeleton } from '../ui/skeleton.js'
import { cn } from '../../utilities/ui.js'
import { ActivityList } from './ActivityList.js'
import { BlockTitle } from './BlockTitle.js'
import { ChartCard } from './ChartCard.js'
import { CHANNELS, FUNNEL_STAGES } from './charts/palette.js'
import { channelLabel, contactFormatOf } from './contactFormat.js'
import { percentText, shareText, TREND_PERCENT_MIN_BASE, trendText } from './figureFormat.js'
import { StatCard } from './StatCard.js'
import { CONTACT_STATUSES, statusLabel } from './StatusPill.js'

// The chart library loads only when a chart is drawn, never with the panel's first load.
const AreaTrendChart = lazy(() => import('./charts/AreaTrendChart.js').then((m) => ({ default: m.AreaTrendChart })))
const FlowChart = lazy(() => import('./charts/FlowChart.js').then((m) => ({ default: m.FlowChart })))
const StageFunnel = lazy(() => import('./charts/StageFunnel.js').then((m) => ({ default: m.StageFunnel })))

/** A placeholder the size of the chart it waits for, so nothing moves when the chart arrives. */
function Lazy({ children, height }: { children: ReactNode; height: string }): JSX.Element {
  return <Suspense fallback={<Skeleton className={cn('w-full', height)} data-testid="chart-loading" />}>{children}</Suspense>
}

/** A grid cell that stretches its card to the row's height. */
function Cell({ children, className }: { children: ReactNode; className: string }): JSX.Element {
  return <div className={cn('grid min-w-0 grid-cols-1', className)}>{children}</div>
}

/** `YYYY-MM-DD` (a calendar day) → «21 de set.». */
const dayLabel = (locale: PanelLocale) => {
  const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return (day: string) => format.format(new Date(`${day}T00:00:00.000Z`))
}

/**
 * A duration in hours as a number and its unit, apart: minutes under an hour, hours (one decimal) under two days, days
 * after. The unit is chosen on the rounded value, so 59.7 minutes is «1 hora», never «60 minuts».
 */
function durationParts(hours: number, locale: PanelLocale): { unit: string; value: string } {
  const minutes = Math.round(hours * 60)
  const tenthsOfHour = Math.round(hours * 10) / 10
  const [amount, unit]: [number, 'day' | 'hour' | 'minute'] =
    minutes < 60 ? [minutes, 'minute'] : tenthsOfHour < 48 ? [hours, 'hour'] : [hours / 24, 'day']
  const parts = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, style: 'unit', unit, unitDisplay: 'long' }).formatToParts(amount)
  const of = (unitPart: boolean) =>
    parts
      .filter((part) => (part.type === 'unit') === unitPart && part.type !== 'literal')
      .map((part) => part.value)
      .join('')
  return { unit: of(true), value: of(false) }
}

/**
 * The agenda's summary view: four figures, the contacts by week, the funnel, the channels, the time to a first answer,
 * the recent activity and the flow from channel to status. Every figure names its period; every chart has its table.
 */
export function AgendaSummaryView({ locale, now, strings, summary }: { locale: PanelLocale; now: string; strings: PanelStrings; summary: AgendaSummary }): JSX.Element {
  const format = contactFormatOf(locale, now, strings)
  const day = dayLabel(locale)
  const { figures, funnel, response, weekly } = summary

  const weeklyTotal = weekly.reduce((sum, week) => sum + week.count, 0)
  const current = weekly.at(-1)
  const inProgress = current?.inProgress ? fill(strings.summaryWeekInProgress, { date: day(current.weekStart) }) : undefined

  const channelTotal = CHANNELS.reduce((sum, channel) => sum + summary.byChannel[channel], 0)
  const channels = [...CHANNELS].sort((a, b) => summary.byChannel[b] - summary.byChannel[a])
  const withShare = channelTotal >= TREND_PERCENT_MIN_BASE

  return (
    // The screen's view region names it; this is its layout.
    <div className="@container" data-testid="agenda-summary">
      <div className="grid grid-cols-1 gap-4 @min-[560px]:grid-cols-2 @min-[1024px]:grid-cols-12">
        <Cell className="@min-[1024px]:col-span-3">
          <StatCard
            caption={figures.oldestTodoDay ? fill(strings.summaryTodoOldest, { date: day(figures.oldestTodoDay) }) : strings.summaryTodoNone}
            icon={<InboxIcon />}
            label={strings.summaryTodoLabel}
            testId="summary-todo"
            tone="warm"
            value={String(figures.todo)}
          />
        </Cell>
        <Cell className="@min-[1024px]:col-span-3">
          <StatCard
            caption={strings.summaryActiveHint}
            icon={<ClockIcon />}
            label={strings.summaryActiveLabel}
            testId="summary-active"
            value={String(figures.active)}
          />
        </Cell>
        <Cell className="@min-[1024px]:col-span-3">
          <StatCard
            caption={figures.received7d.previous === null ? strings.summaryReceivedNoCompare : strings.summaryReceivedCompare}
            icon={<MailIcon />}
            label={strings.summaryReceivedLabel}
            testId="summary-received"
            tone="muted"
            trend={trendText(figures.received7d, { locale })}
            value={String(figures.received7d.current)}
          />
        </Cell>
        <Cell className="@min-[1024px]:col-span-3">
          <StatCard
            caption={strings.summaryWonHint}
            icon={<CircleCheckIcon />}
            label={strings.summaryWonLabel}
            testId="summary-won"
            tone="ok"
            value={String(figures.won90d.won)}
            valueNote={fill(strings.summaryWonOf, { count: figures.won90d.closed })}
          />
        </Cell>

        <Cell className="@min-[560px]:col-span-2 @min-[1024px]:col-span-7">
          <ChartCard
            chart={
              <div className="flex flex-col gap-2">
                <Lazy height="h-56">
                  <AreaTrendChart
                    data={weekly.map((week) => ({ label: day(week.weekStart), value: week.count }))}
                    inProgressLabel={inProgress}
                    seriesLabel={strings.summaryContacts}
                  />
                </Lazy>
                {current?.inProgress && (
                  <p className="text-xs text-muted-foreground">{fill(strings.summaryWeeklyInProgress, { date: day(current.weekStart) })}</p>
                )}
              </div>
            }
            lead={fill(strings.summaryWeeklyLead, { total: weeklyTotal })}
            strings={strings}
            table={{
              foot: [strings.summaryTotal, weeklyTotal],
              head: [strings.summaryWeek, strings.summaryContacts],
              rows: weekly.map((week) => [week.inProgress ? fill(strings.summaryWeekInProgress, { date: day(week.weekStart) }) : day(week.weekStart), week.count]),
            }}
            testId="summary-weekly"
            title={strings.summaryWeeklyTitle}
          />
        </Cell>
        <Cell className="@min-[560px]:col-span-2 @min-[1024px]:col-span-5">
          <ChartCard
            chart={
              <Lazy height="h-52">
                <StageFunnel funnel={funnel} locale={locale} strings={strings} />
              </Lazy>
            }
            lead={strings.summaryFunnelLead}
            strings={strings}
            table={{
              foot: [strings.summaryFunnelOverall, funnel.won, shareText(funnel.won, funnel.received, strings, locale) ?? '—'],
              head: [strings.summaryStage, strings.summaryContacts, strings.summaryFromPrevious],
              rows: FUNNEL_STAGES.map(({ key, label }, index) => {
                const before = FUNNEL_STAGES[index - 1]
                return [strings[label], funnel[key], (before && shareText(funnel[key], funnel[before.key], strings, locale)) ?? '—']
              }),
            }}
            testId="summary-funnel"
            title={strings.summaryFunnelTitle}
          />
        </Cell>

        <Cell className="@min-[1024px]:col-span-4">
          <ChartCard
            chart={
              <ul className="flex flex-col gap-3" data-testid="summary-channels">
                {channels.map((channel) => {
                  const count = summary.byChannel[channel]
                  return (
                    <li className="grid grid-cols-[minmax(0,7rem)_minmax(2rem,1fr)_2rem] items-center gap-3 text-sm" data-channel={channel} key={channel}>
                      <span className="truncate">{channelLabel(channel, strings)}</span>
                      <span aria-hidden className="h-2 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-chart-1" style={{ width: `${channelTotal > 0 ? (count / channelTotal) * 100 : 0}%` }} />
                      </span>
                      <span className="text-right font-medium tabular-nums">{count}</span>
                    </li>
                  )
                })}
              </ul>
            }
            lead={strings.summaryChannelsLead}
            strings={strings}
            table={{
              foot: withShare ? [strings.summaryTotal, channelTotal, percentText(100, locale)] : [strings.summaryTotal, channelTotal],
              head: withShare ? [strings.contactChannel, strings.summaryContacts, strings.summaryShare] : [strings.contactChannel, strings.summaryContacts],
              rows: channels.map((channel) => {
                const count = summary.byChannel[channel]
                return withShare ? [channelLabel(channel, strings), count, shareText(count, channelTotal, strings, locale) ?? '—'] : [channelLabel(channel, strings), count]
              }),
            }}
            title={strings.summaryChannelsTitle}
          />
        </Cell>
        <Cell className="@min-[1024px]:col-span-4">
          <ResponseCard locale={locale} response={response} strings={strings} />
        </Cell>
        <Cell className="@min-[560px]:col-span-2 @min-[1024px]:col-span-4">
          <Card data-testid="summary-activity">
            <CardHeader>
              <BlockTitle>{strings.summaryActivityTitle}</BlockTitle>
              <CardDescription>{strings.summaryActivityLead}</CardDescription>
            </CardHeader>
            <CardContent>
              {summary.activity.length > 0 ? (
                <ActivityList items={summary.activity} locale={locale} now={now} strings={strings} />
              ) : (
                <p className="text-sm text-muted-foreground">{strings.summaryActivityEmpty}</p>
              )}
            </CardContent>
          </Card>
        </Cell>

        <Cell className="@min-[560px]:col-span-2 @min-[1024px]:col-span-12">
          {summary.flows ? (
            <ChartCard
              chart={
                <Lazy height="h-64">
                  <FlowChart flows={summary.flows} strings={strings} title={strings.summaryFlowTitle} />
                </Lazy>
              }
              lead={strings.summaryFlowLead}
              strings={strings}
              table={{
                foot: [strings.summaryTotal, '', summary.flows.reduce((sum, flow) => sum + flow.count, 0)],
                head: [strings.contactChannel, strings.summaryStatus, strings.summaryContacts],
                rows: [...summary.flows]
                  .sort((a, b) => CHANNELS.indexOf(a.channel) - CHANNELS.indexOf(b.channel) || CONTACT_STATUSES.indexOf(a.status) - CONTACT_STATUSES.indexOf(b.status))
                  .map((flow) => [format.channel(flow.channel), statusLabel(flow.status, strings), flow.count]),
              }}
              testId="summary-flow"
              title={strings.summaryFlowTitle}
            />
          ) : (
            <Card data-testid="summary-flow">
              <CardHeader>
                <BlockTitle>{strings.summaryFlowTitle}</BlockTitle>
                <CardDescription>{strings.summaryFlowLead}</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{fill(strings.summaryFlowThreshold, { count: funnel.received, min: SANKEY_MIN })}</p>
              </CardContent>
            </Card>
          )}
        </Cell>
      </div>
    </div>
  )
}

/**
 * The median time to a first answer, how many answered contacts got it within a day and how many are still waiting, so
 * that not answering never reads as fast. No answer yet: a dash, never a zero.
 */
function ResponseCard({ locale, response, strings }: { locale: PanelLocale; response: AgendaSummary['response']; strings: PanelStrings }): JSX.Element {
  const median = response.medianHours === null ? null : durationParts(response.medianHours, locale)
  const withinDay = shareText(response.withinDay, response.answered, strings, locale)
  return (
    <Card data-testid="summary-response">
      <CardHeader className="flex items-center gap-2">
        <IconTile className="text-muted-foreground" size="sm" variant="soft">
          <TimerIcon />
        </IconTile>
        <BlockTitle>{strings.summaryResponseTitle}</BlockTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-serif text-4xl leading-none tabular-nums">{median ? median.value : '—'}</span>
          {median && <span className="text-sm text-muted-foreground">{median.unit}</span>}
        </div>
        <CardDescription>{strings.summaryResponseLead}</CardDescription>
      </CardContent>
      <CardContent className="flex flex-col gap-3 text-sm">
        {withinDay ? (
          <div className="flex items-center gap-3">
            <Progress
              aria-label={fill(strings.summaryResponseWithinDay, { share: withinDay })}
              className="flex-1 bg-muted"
              value={(response.withinDay / response.answered) * 100}
            />
            <span className="shrink-0 text-muted-foreground tabular-nums">{fill(strings.summaryResponseWithinDay, { share: withinDay })}</span>
          </div>
        ) : (
          <p className="text-muted-foreground">{strings.summaryResponseNone}</p>
        )}
        {response.unanswered > 0 && <p>{fill(strings.summaryResponseUnanswered, { count: response.unanswered })}</p>}
      </CardContent>
      <CardFooter className="mt-auto text-xs text-muted-foreground">{strings.summaryResponseDefinition}</CardFooter>
    </Card>
  )
}
