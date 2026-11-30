import type { Trend } from '../data/types.js'
import { fill, type PanelLocale, type PanelStrings } from '../i18n/strings.js'

/** Below this many units in the base, a change or a share is written as a count, never as a percentage (decision C). */
export const TREND_PERCENT_MIN_BASE = 20

/** A figure's change as the badge beside it writes it; null when there is nothing to compare with. */
export type TrendText = { direction: 'down' | 'flat' | 'up'; text: string } | null

const MINUS = '−'

/** «12 %» in Catalan and Spanish (and when no language is given), «12%» in English. */
export const percentText = (value: number | string, locale?: PanelLocale): string => `${value}${locale === 'en' ? '%' : ' %'}`

const signed = (value: number, write: (magnitude: number) => string = String): TrendText => ({
  direction: value > 0 ? 'up' : value < 0 ? 'down' : 'flat',
  text: `${value > 0 ? '+' : value < 0 ? MINUS : ''}${write(Math.abs(value))}`,
})

/**
 * The change from the previous period: an absolute difference on a base under TREND_PERCENT_MIN_BASE («+2», «−1», «0»),
 * a rounded percentage from it («+12 %», «+12%» in English). `unit: 'points'` (a rate that is already a percentage)
 * always gives the difference in whole points followed by `pointsWord` («−3 punts»; «pp» when no word is given),
 * whatever the base. Never Infinity or NaN.
 */
export function trendText(trend: Trend, o: { locale?: PanelLocale; pointsWord?: string; unit?: 'count' | 'points' } = {}): TrendText {
  const { current, previous } = trend
  if (previous === null || !Number.isFinite(current) || !Number.isFinite(previous)) return null
  const difference = Math.round(current - previous)
  if (o.unit === 'points') return signed(difference, (n) => `${n} ${o.pointsWord ?? 'pp'}`)
  if (previous < TREND_PERCENT_MIN_BASE) return signed(difference)
  return signed(Math.round(((current - previous) / previous) * 100), (n) => percentText(n, o.locale))
}

/** «3 de 5» on a base under TREND_PERCENT_MIN_BASE, «71 %» («71%» in English) from it; null on an empty base. */
export function shareText(part: number, base: number, strings: PanelStrings, locale?: PanelLocale): string | null {
  if (!(base > 0) || !Number.isFinite(part)) return null
  return base < TREND_PERCENT_MIN_BASE ? fill(strings.summaryShareOf, { base, part }) : percentText(Math.round((part / base) * 100), locale)
}
