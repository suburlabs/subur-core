// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { getWebFigures, withDayInProgress } from '../../src/panel/data/web.js'
import { sampleWebFigures } from '../../src/panel/data/webSample.js'
import { PANEL_TIMEZONE, todayIn } from '../../src/panel/data/today.js'
import type { PanelContext } from '../../src/panel/views/context.js'

/** getWebFigures reads only the options of the config and the time: no database is needed. */
const ctxOf = (demo: boolean | undefined, now: Date): PanelContext =>
  ({
    now,
    payload: { config: { custom: { subur: demo === undefined ? {} : { demo } } } },
    user: { email: 'x@prova.example', id: 1, role: 'admin' },
  }) as unknown as PanelContext

const at10 = new Date('2026-06-10T08:00:00Z')
const at18 = new Date('2026-06-10T16:00:00Z')

describe('web figures', () => {
  it('a real site has no source', async () => {
    expect(await getWebFigures(ctxOf(undefined, at10))).toEqual({ state: 'disconnected' })
    expect(await getWebFigures(ctxOf(false, at10))).toEqual({ state: 'disconnected' })
  })

  it('the demo gets the sample, marked as such', async () => {
    const web = await getWebFigures(ctxOf(true, at10))
    expect(web).toEqual({ ...sampleWebFigures(at10), lastDayInProgress: true })
    if (web.state !== 'ok') throw new Error('expected the sample')
    expect(web.sample).toBe(true)
    expect(web.periodDays).toBe(28)
    expect(web.daily).toHaveLength(28)
    expect(web.daily.at(-1)?.day).toBe(todayIn(PANEL_TIMEZONE, at10))
    expect(web.daily[0]?.day).toBe('2026-05-14')
  })
})

describe('the day in progress', () => {
  const series = (lastDay: string) => ({ ...sampleWebFigures(at10), daily: [{ day: '2026-06-09', visitors: 3 }, { day: lastDay, visitors: 5 }] })

  it('is the last day of the series only when that day is today in Madrid', () => {
    expect(withDayInProgress(series('2026-06-10'), at10).lastDayInProgress).toBe(true)
    // A source that answers up to yesterday: nothing is in progress.
    expect(withDayInProgress(series('2026-06-09'), at10).lastDayInProgress).toBe(false)
  })

  it('follows the Madrid day, not the UTC one', () => {
    const lateUtc = new Date('2026-06-10T23:30:00Z') // 01:30 on the 11th in Madrid
    expect(withDayInProgress(series('2026-06-10'), lateUtc).lastDayInProgress).toBe(false)
    expect(withDayInProgress(series('2026-06-11'), lateUtc).lastDayInProgress).toBe(true)
  })

  it('is never set on an empty series', () => {
    expect(withDayInProgress({ ...series('2026-06-10'), daily: [] }, at10).lastDayInProgress).toBe(false)
  })
})

describe('the sample', () => {
  it('is stable within a day', () => {
    expect(sampleWebFigures(at10)).toEqual(sampleWebFigures(at18))
  })

  it('changes from one day to the next', () => {
    expect(sampleWebFigures(new Date('2026-06-11T08:00:00Z'))).not.toEqual(sampleWebFigures(at10))
  })

  it('uses the Madrid day', () => {
    const lateUtc = new Date('2026-06-10T22:30:00Z') // already the 11th in Madrid
    expect(sampleWebFigures(lateUtc).daily.at(-1)?.day).toBe('2026-06-11')
  })

  it('has coherent figures: the visitors add up and every trend has a previous period', () => {
    const sample = sampleWebFigures(at10)
    expect(sample.visitors.current).toBe(sample.daily.reduce((sum, d) => sum + d.visitors, 0))
    expect(sample.pageviews.current).toBeGreaterThanOrEqual(sample.visitors.current)
    expect(sample.bounceRate.current).toBeGreaterThan(0)
    expect(sample.bounceRate.current).toBeLessThan(100)
    for (const trend of [sample.visitors, sample.pageviews, sample.bounceRate]) expect(trend.previous).not.toBeNull()
  })
})
