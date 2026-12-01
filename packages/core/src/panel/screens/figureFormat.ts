import type { Trend } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelLocale, PanelStrings } from '../i18n/strings.js'

/** Below this many units in the base, a change or a share is written as a count, never as a percentage (decision C). */
export const TREND_PERCENT_MIN_BASE = 20

/** A figure's change as the badge beside it writes it; null when there is nothing to compare with. */
export type TrendText = { direction: 'down' | 'flat' | 'up'; text: string } | null

const MINUS = '−'

/**
 * Grouping from four digits: Spanish's own rule leaves «1621» ungrouped. The ES2022 library this package compiles
 * against still types `useGrouping` as a boolean; a runtime without the string values reads it as `true`.
 */
const GROUP_ALWAYS = { useGrouping: 'always' } as unknown as Intl.NumberFormatOptions

/**
 * A figure written in the panel's language with its thousands grouped from four digits («1.621» in Catalan and Spanish,
 * «1,621» in English) and at most `fractionDigits` decimals («41,5»).
 */
export const numberText = (value: number, locale: PanelLocale, fractionDigits = 0): string =>
  new Intl.NumberFormat(locale, { ...GROUP_ALWAYS, maximumFractionDigits: fractionDigits }).format(value)

/** `YYYY-MM-DD` (a calendar day) → «21 de set.», as a chart's axis and table name a day or a week. */
export const dayLabel = (locale: PanelLocale): ((day: string) => string) => {
  const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return (day: string) => format.format(new Date(`${day}T00:00:00.000Z`))
}

/** «12 %» in Catalan and Spanish (and when no language is given), «12%» in English. */
export const percentText = (value: number | string, locale?: PanelLocale): string => `${value}${locale === 'en' ? '%' : ' %'}`

const signed = (value: number, write: (magnitude: number) => string = String): TrendText => ({
  direction: value > 0 ? 'up' : value < 0 ? 'down' : 'flat',
  text: `${value > 0 ? '+' : value < 0 ? MINUS : ''}${write(Math.abs(value))}`,
})

/**
 * The change from the previous period: an absolute difference on a base under TREND_PERCENT_MIN_BASE («+2», «−1», «0»),
 * a rounded percentage from it («+12 %», «+12%» in English). `unit: 'points'` (a rate that is already a percentage)
 * always gives the difference in whole points followed by `pointsWord` («−3 punts»; «pp» when no word is given), or by
 * `pointWord` for a single one («−1 punt»), whatever the base. Never Infinity or NaN.
 */
export function trendText(
  trend: Trend,
  o: { locale?: PanelLocale; pointWord?: string; pointsWord?: string; unit?: 'count' | 'points' } = {},
): TrendText {
  const { current, previous } = trend
  if (previous === null || !Number.isFinite(current) || !Number.isFinite(previous)) return null
  const difference = Math.round(current - previous)
  if (o.unit === 'points') return signed(difference, (n) => `${n} ${(n === 1 ? o.pointWord : undefined) ?? o.pointsWord ?? 'pp'}`)
  if (previous < TREND_PERCENT_MIN_BASE) return signed(difference)
  return signed(Math.round(((current - previous) / previous) * 100), (n) => percentText(n, o.locale))
}

/** «3 de 5» on a base under TREND_PERCENT_MIN_BASE, «71 %» («71%» in English) from it; null on an empty base. */
export function shareText(part: number, base: number, strings: PanelStrings, locale?: PanelLocale): string | null {
  if (!(base > 0) || !Number.isFinite(part)) return null
  return base < TREND_PERCENT_MIN_BASE ? fill(strings.summaryShareOf, { base, part }) : percentText(Math.round((part / base) * 100), locale)
}
