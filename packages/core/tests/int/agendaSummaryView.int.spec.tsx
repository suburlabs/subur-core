// core/packages/core/tests/int/agendaSummaryView.int.spec.tsx — the agenda's summary view, the status ring and the activity list
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { SANKEY_MIN } from '../../src/panel/data/constants.js'
import { emptySummary, fullSummary } from '../../src/panel/data/fixtures.js'
import type { ActivityItem, AgendaSummary } from '../../src/panel/data/types.js'
import { fill } from '../../src/panel/i18n/fill.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import { ActivityList } from '../../src/panel/screens/ActivityList.js'
import { AgendaSummaryView } from '../../src/panel/screens/AgendaSummaryView.js'
import { StatusRing } from '../../src/panel/screens/charts/StatusRing.js'
import { StatCard } from '../../src/panel/screens/StatCard.js'

const ca = panelStrings.ca
const NOW = '2026-01-15T09:00:00.000Z'

afterEach(cleanup)

const show = (summary: AgendaSummary = fullSummary) =>
  render(<AgendaSummaryView locale="ca" now={NOW} strings={ca} summary={summary} />)

/** The charts load lazily: wait until no placeholder is left. */
const chartsLoaded = () => waitFor(() => expect(screen.queryAllByTestId('chart-loading')).toHaveLength(0))

describe('agenda summary view', () => {
  it('shows the four figures with their periods', async () => {
    show()
    const card = (id: string) => within(screen.getByTestId(id))
    expect(card('summary-todo').getByText(ca.summaryTodoLabel)).toBeTruthy()
    expect(card('summary-todo').getByText('6')).toBeTruthy()
    expect(card('summary-todo').getByText(/^El més antic, del 9 /)).toBeTruthy()

    expect(card('summary-active').getByText(ca.summaryActiveLabel)).toBeTruthy()
    expect(card('summary-active').getByText('8')).toBeTruthy()

    expect(card('summary-received').getByText(ca.summaryReceivedLabel)).toBeTruthy()
    expect(card('summary-received').getByText('6')).toBeTruthy()
    // 4 the week before: a small base, so the change is absolute.
    expect(card('summary-received').getByText('+2')).toBeTruthy()
    expect(card('summary-received').getByText(ca.summaryReceivedCompare)).toBeTruthy()

    expect(card('summary-won').getByText(ca.summaryWonLabel)).toBeTruthy()
    expect(card('summary-won').getByText('10')).toBeTruthy()
    expect(card('summary-won').getByText(fill(ca.summaryWonOf, { count: 14 }))).toBeTruthy()

    // Every label names its period: «ara», 7 days or 90 days.
    for (const label of [ca.summaryTodoLabel, ca.summaryActiveLabel]) expect(label).toMatch(/ara$/)
    expect(ca.summaryReceivedLabel).toMatch(/7 dies/)
    expect(ca.summaryWonLabel).toMatch(/90 dies/)
    await chartsLoaded()
  })

  it('switches a chart to its table and back', async () => {
    show()
    await chartsLoaded()
    const weekly = within(screen.getByTestId('summary-weekly'))
    expect(weekly.queryByRole('table')).toBeNull()
    expect(screen.getByTestId('summary-weekly').querySelector('[data-slot="chart"]')).not.toBeNull()

    fireEvent.click(weekly.getByRole('radio', { name: ca.chartViewTable }))
    const table = weekly.getByRole('table')
    // The table takes the chart's place.
    expect(screen.getByTestId('summary-weekly').querySelector('[data-slot="chart"]')).toBeNull()
    const head = within(table).getAllByRole('columnheader').map((cell) => cell.textContent)
    expect(head).toEqual([ca.summaryWeek, ca.summaryContacts])
    const rows = within(table).getAllByRole('row')
    // A header row, twelve weeks and a total row.
    expect(rows).toHaveLength(14)
    const total = rows.at(-1) as HTMLElement
    expect(total.closest('tfoot')).not.toBeNull()
    expect([...total.querySelectorAll('td')].map((cell) => cell.textContent)).toEqual([ca.summaryTotal, '28'])
    // Numbers sit on the right, in tabular figures.
    const count = within(rows[1] as HTMLElement).getAllByRole('cell')[1] as HTMLElement
    expect(count.className).toMatch(/text-right/)
    expect(count.className).toMatch(/tabular-nums/)
    // The week still in progress says so in the table too.
    expect(within(rows[12] as HTMLElement).getAllByRole('cell')[0]?.textContent).toMatch(/en curs/)

    fireEvent.click(weekly.getByRole('radio', { name: ca.chartViewChart }))
    expect(weekly.queryByRole('table')).toBeNull()
    await chartsLoaded()
    expect(screen.getByTestId('summary-weekly').querySelector('[data-slot="chart"]')).not.toBeNull()
  })

  it('shows the funnel with counts, never a share on a small base', async () => {
    show({ ...fullSummary, funnel: { contacted: 3, quoted: 2, received: 4, won: 1 } })
    await chartsLoaded()
    const funnel = within(screen.getByTestId('summary-funnel'))
    for (const name of [ca.summaryStageReceived, ca.summaryStageContacted, ca.summaryStageQuoted, ca.summaryStageWon]) {
      expect(funnel.getByText(name)).toBeTruthy()
    }
    expect(funnel.getByText('3 de 4')).toBeTruthy()
    expect(funnel.getByText('2 de 3')).toBeTruthy()
    expect(funnel.getByText('1 de 2')).toBeTruthy()
    expect(screen.getByTestId('summary-funnel').textContent).not.toContain('%')
  })

  it('shows a share as a percentage from a base of 20', async () => {
    show()
    await chartsLoaded()
    const funnel = within(screen.getByTestId('summary-funnel'))
    // 20 of 28 received were contacted; 13 of 20 got a quote; 10 of 13 were won (a base under 20: counts).
    expect(funnel.getByText('71 %')).toBeTruthy()
    expect(funnel.getByText('65 %')).toBeTruthy()
    expect(funnel.getByText('10 de 13')).toBeTruthy()
  })

  it('shows the contacts by channel, the largest first', () => {
    show()
    const channels = screen.getByTestId('summary-channels')
    const rows = [...channels.querySelectorAll('[data-channel]')].map((row) => row.getAttribute('data-channel'))
    expect(rows).toEqual(['form', 'phone', 'whatsapp', 'email', 'other'])
    expect(within(channels).getByText(ca.contactChannelForm)).toBeTruthy()
    expect(within(channels).getByText('14')).toBeTruthy()
  })

  it('says the median response time, how many within a day and how many are unanswered', () => {
    show()
    const response = within(screen.getByTestId('summary-response'))
    expect(response.getByText('5,5')).toBeTruthy()
    expect(response.getByText('hores')).toBeTruthy()
    expect(response.getByText(fill(ca.summaryResponseWithinDay, { share: '9 de 11' }))).toBeTruthy()
    expect(response.getByRole('progressbar')).toBeTruthy()
    expect(response.getByText(fill(ca.summaryResponseUnanswered, { count: 3 }))).toBeTruthy()
  })

  it('draws the flow chart from the threshold up', async () => {
    show()
    const flow = await screen.findByTestId('flow-chart')
    expect(within(screen.getByTestId('summary-flow')).queryByText(fill(ca.summaryFlowThreshold, { count: 28, min: SANKEY_MIN }))).toBeNull()
    // Each node carries its name and count: 6 + 5 + 3 by the form.
    expect(within(flow).getByText(`${ca.contactChannelForm} · 14`)).toBeTruthy()
    expect(within(flow).getByText(`${ca.contactStatusWon} · 10`)).toBeTruthy()
  })

  it('explains the missing flow chart below the threshold', async () => {
    show({ ...fullSummary, flows: null, funnel: { contacted: 3, quoted: 2, received: 4, won: 1 } })
    await chartsLoaded()
    const flow = screen.getByTestId('summary-flow')
    expect(within(flow).getByText(fill(ca.summaryFlowThreshold, { count: 4, min: SANKEY_MIN }))).toBeTruthy()
    expect(screen.queryByTestId('flow-chart')).toBeNull()
    expect(flow.querySelector('svg')).toBeNull()
    // No chart, so no table to switch to either.
    expect(within(flow).queryByRole('radio')).toBeNull()
  })

  it('renders whole on an empty site', async () => {
    show(emptySummary)
    await chartsLoaded()
    const text = screen.getByTestId('agenda-summary').textContent ?? ''
    expect(text).not.toMatch(/NaN|undefined|Infinity|null/)
    const response = within(screen.getByTestId('summary-response'))
    expect(response.getByText('—')).toBeTruthy()
    expect(response.queryByText('0')).toBeNull()
    expect(response.queryByRole('progressbar')).toBeNull()
    expect(within(screen.getByTestId('summary-todo')).getByText(ca.summaryTodoNone)).toBeTruthy()
    expect(within(screen.getByTestId('summary-activity')).getByText(ca.summaryActivityEmpty)).toBeTruthy()
    // An empty funnel has no shares to give.
    expect(screen.getByTestId('summary-funnel').textContent).not.toContain(' de 0')
  })

  it('without a previous week, the received figure has no change and no comparison', () => {
    show({ ...fullSummary, figures: { ...fullSummary.figures, received7d: { current: 6, previous: null } } })
    const received = screen.getByTestId('summary-received')
    expect(within(received).getByText(ca.summaryReceivedNoCompare)).toBeTruthy()
    expect(within(received).queryByText(ca.summaryReceivedCompare)).toBeNull()
    expect(received.querySelector('[data-slot="badge"]')).toBeNull()
  })

  it('names every chart switch and table after its chart, and the funnel list', async () => {
    show()
    await chartsLoaded()
    const titles = [ca.summaryWeeklyTitle, ca.summaryFunnelTitle, ca.summaryChannelsTitle, ca.summaryFlowTitle]
    const switches = screen.getAllByRole('radiogroup').map((group) => group.getAttribute('aria-label'))
    expect(switches).toEqual(titles.map((title) => fill(ca.chartViewLabel, { title })))
    expect(new Set(switches).size).toBe(titles.length)
    for (const title of titles) {
      fireEvent.click(within(screen.getByRole('radiogroup', { name: fill(ca.chartViewLabel, { title }) })).getByRole('radio', { name: ca.chartViewTable }))
      expect(screen.getByRole('table', { name: fill(ca.chartTableLabel, { title }) })).toBeTruthy()
    }
    cleanup()
    show()
    await chartsLoaded()
    expect(within(screen.getByTestId('summary-funnel')).getByRole('list', { name: ca.summaryFunnelTitle })).toBeTruthy()
  })

  it("the response card's title is a heading like the other cards'", () => {
    show()
    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    expect(headings).toContain(ca.summaryResponseTitle)
    expect(headings).toContain(ca.summaryActivityTitle)
  })

  it('a median just under an hour reads as one hour, never 60 minutes', () => {
    const median = (medianHours: number) => {
      cleanup()
      show({ ...fullSummary, response: { ...fullSummary.response, medianHours } })
      return screen.getByTestId('summary-response').textContent ?? ''
    }
    expect(median(0.5)).toContain('30minuts')
    expect(median(0.996)).toContain('1hora')
    expect(median(0.996)).not.toContain('60')
    expect(median(5.5)).toContain('5,5hores')
    expect(median(47.99)).toContain('2dies')
  })

  it('the flow chart scrolls inside a named region the keyboard reaches, wide enough for every label', async () => {
    show()
    await screen.findByTestId('flow-chart')
    const region = screen.getByRole('region', { name: fill(ca.chartScrollLabel, { title: ca.summaryFlowTitle }) })
    expect(region.getAttribute('tabindex')).toBe('0')
    expect(region.className).toMatch(/overflow-x-auto/)
    expect(region.className).toMatch(/focus-visible:ring/)
    expect((region.firstElementChild as HTMLElement).className).toMatch(/min-w-\[640px\]/)
  })
})

describe('stat card', () => {
  const card = (direction: 'up' | 'down', trendGood?: 'up' | 'down') => {
    cleanup()
    render(
      <StatCard
        caption="—"
        icon={null}
        label="Figure"
        trend={{ direction, text: direction === 'up' ? '+2' : '−2' }}
        trendGood={trendGood}
        value="5"
      />,
    )
    return screen.getByText(direction === 'up' ? '+2' : '−2').closest('[data-slot="badge"]') as HTMLElement
  }

  it('a rise is good by default: the positive tone', () => {
    expect(card('up').className).toMatch(/text-success/)
    expect(card('up').hasAttribute('data-good')).toBe(true)
    expect(card('down').className).not.toMatch(/success/)
    expect(card('down').hasAttribute('data-good')).toBe(false)
  })

  it('where down is good, a fall takes the positive tone and a rise never does', () => {
    expect(card('down', 'down').className).toMatch(/text-success/)
    expect(card('up', 'down').className).not.toMatch(/success/)
    expect(card('up', 'down').hasAttribute('data-good')).toBe(false)
  })
})

describe('status ring', () => {
  it('shows the open contacts in the centre and a legend with every status and its count', async () => {
    render(<StatusRing counts={fullSummary.byStatus} strings={ca} />)
    // Open: 6 new, 5 contacted and 3 quoted.
    const centre = screen.getByTestId('status-ring-open')
    expect(centre.textContent).toContain('14')
    expect(centre.textContent).toContain(ca.ringOpen)
    const legend = within(screen.getByRole('list', { name: ca.ringLabel }))
    const items = legend.getAllByRole('listitem').map((item) => item.textContent)
    expect(items).toEqual([
      `${ca.contactStatusNew}6`,
      `${ca.contactStatusContacted}5`,
      `${ca.contactStatusQuoted}3`,
      `${ca.contactStatusWon}10`,
      `${ca.contactStatusLost}4`,
    ])
  })

  it('with no contacts says zero open and draws no NaN', () => {
    const { container } = render(<StatusRing counts={emptySummary.byStatus} strings={ca} />)
    expect(screen.getByTestId('status-ring-open').textContent).toContain('0')
    expect(container.innerHTML).not.toMatch(/NaN/)
  })
})

describe('activity list', () => {
  const items: ActivityItem[] = [
    { at: '2026-01-15T07:00:00.000Z', by: null, channel: 'whatsapp', contactId: 1, contactName: 'Carla Mostra', kind: 'arrived' },
    { at: '2026-01-12T10:30:00.000Z', by: 'Ada Prova', contactId: 3, contactName: null, from: 'new', kind: 'moved', to: 'contacted' },
  ]

  it('says what happened, to whom and by whom, newest first', () => {
    render(<ActivityList items={items} locale="ca" now={NOW} strings={ca} />)
    const entries = screen.getAllByTestId('activity-item')
    expect(entries).toHaveLength(2)
    expect(entries[0]?.textContent).toContain(fill(ca.activityArrived, { name: 'Carla Mostra' }))
    expect(entries[0]?.textContent).toContain(ca.contactChannelWhatsapp)
    expect(entries[0]?.textContent).toContain('fa 2 hores')
    expect(entries[1]?.textContent).toContain(
      fill(ca.activityMoved, { from: ca.contactStatusNew, name: ca.contactNoName, to: ca.contactStatusContacted }),
    )
    expect(entries[1]?.textContent).toContain('Ada Prova')
    expect(entries[1]?.querySelector('time')?.getAttribute('datetime')).toBe(items[1]?.at)
  })
})
