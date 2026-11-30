import { addDays, PANEL_TIMEZONE, todayIn } from './today.js'
import type { WebFigures } from './types.js'

/** Visit figures that only the demo shows: invented, never measured. */
const DAYS = 28

/** A number in [0, 1) that depends only on `seed`. */
function unit(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  h ^= h >>> 15
  h = Math.imul(h, 2246822519)
  h ^= h >>> 13
  return (h >>> 0) / 4294967296
}

const visitorsOn = (day: string): number => {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay()
  const base = weekday === 0 || weekday === 6 ? 45 : 70
  return Math.round(base * (0.7 + 0.6 * unit(`visitors:${day}`)))
}

/**
 * Generated visit figures for the demo: the 28 days ending on today's Madrid day, plus the 28 before for the comparison.
 * Each day's value depends only on that day, so two calls the same day agree.
 */
export function sampleWebFigures(now: Date): Extract<WebFigures, { state: 'ok' }> {
  const today = todayIn(PANEL_TIMEZONE, now)
  const days = Array.from({ length: DAYS * 2 }, (_, i) => addDays(today, i - (DAYS * 2 - 1)))
  const earlier = days.slice(0, DAYS)
  const daily = days.slice(DAYS).map((day) => ({ day, visitors: visitorsOn(day) }))
  const sum = (list: number[]) => list.reduce((total, n) => total + n, 0)
  const pagesOn = (day: string) => Math.round(visitorsOn(day) * (1.8 + 0.8 * unit(`pages:${day}`)))
  const bounceOn = (list: string[]) => Math.round((sum(list.map((day) => 35 + 20 * unit(`bounce:${day}`))) / list.length) * 10) / 10

  return {
    bounceRate: { current: bounceOn(days.slice(DAYS)), previous: bounceOn(earlier) },
    daily,
    pageviews: { current: sum(days.slice(DAYS).map(pagesOn)), previous: sum(earlier.map(pagesOn)) },
    periodDays: DAYS,
    sample: true,
    state: 'ok',
    visitors: { current: sum(daily.map((d) => d.visitors)), previous: sum(earlier.map(visitorsOn)) },
  }
}
