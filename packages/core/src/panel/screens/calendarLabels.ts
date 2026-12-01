import type { Locale } from 'date-fns'
import { ca } from 'date-fns/locale/ca'
import { enGB } from 'date-fns/locale/en-GB'
import { es } from 'date-fns/locale/es'

import { PANEL_TIMEZONE } from '../data/today.js'
import { fill } from '../i18n/fill.js'
import type { PanelLocale, PanelStrings } from '../i18n/strings.js'
import type { EventCalendarI18nOverrides } from '../reui/event-calendar/event-calendar-i18n.js'

/** The calendar's date library locale for each panel language: its weekday and month names. British English: Monday first. */
export const DATE_LOCALES: Record<PanelLocale, Locale> = { ca, en: enGB, es }

/** A day's long header («dijous 4 de desembre»), in each language's order: the stock one is English («Thursday, December 4»). */
const DAY_HEADER: Record<PanelLocale, string> = { ca: 'EEEE d MMMM', en: 'EEEE d MMMM', es: "EEEE d 'de' MMMM" }

/** «Desembre del 2026»: the month and year in the panel's language, capitalised as a title. */
export function monthTitleOf(locale: PanelLocale, date: Date): string {
  const title = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: PANEL_TIMEZONE, year: 'numeric' }).format(date)
  return title.charAt(0).toLocaleUpperCase(locale) + title.slice(1)
}

/**
 * The stock calendar's labels, formats and formatters in the panel's language, for what its month view shows or announces
 * (the only view the panel renders; its own header replaces the stock navigation). A follow-up is a day, so its "time" is
 * the day itself (the chip shows none; its name and the drop announcement say the day). At phone width the panel lists the month itself (`CalendarDayList`).
 */
export function calendarI18nOf(locale: PanelLocale, strings: PanelStrings): EventCalendarI18nOverrides {
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: PANEL_TIMEZONE })
  return {
    formats: {
      moreDayHeader: DAY_HEADER[locale],
      monthCellAriaLabel: 'PPPP',
      monthDayHeader: 'EEE',
      monthDayHeaderNarrow: 'EEEEE',
    },
    functions: {
      // Every event is a follow-up, a whole day (given as a day-long timed event): its "time" is its day.
      formatEventTime: (start) => day.format(start),
      formatTitle: (_, { date }) => monthTitleOf(locale, date),
    },
    labels: {
      dropNotAllowed: strings.calendarDropNotAllowed,
      more: (count) => fill(strings.calendarMore, { count }),
    },
  }
}
