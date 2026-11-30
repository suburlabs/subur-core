export const PANEL_TIMEZONE = 'Europe/Madrid'

/** The calendar day (`YYYY-MM-DD`) it is in `timeZone` at `now`. */
export function todayIn(timeZone: string, now: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', { day: '2-digit', month: '2-digit', timeZone, year: 'numeric' }).formatToParts(now)
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

/*
 * `followUpOn` is a date field with a day-only picker, but the engine stores a timestamp. The admin's picker stores
 * noon UTC of the chosen day; a bare `YYYY-MM-DD` sent through REST is stored as midnight UTC. Both hold the intended
 * calendar day in their UTC date, so the day is always read from the UTC date and written as noon UTC.
 */

/** The calendar day (`YYYY-MM-DD`) a stored `followUpOn` timestamp stands for. */
export function dayOfStored(value: string | null | undefined): string | null {
  if (!value) return null
  const time = new Date(value)
  return Number.isNaN(time.getTime()) ? null : time.toISOString().slice(0, 10)
}

/** The timestamp the panel stores for a day: noon UTC, as the admin's day picker does. */
export function noonStored(day: string): string {
  return `${day}T12:00:00.000Z`
}

/** The last stored instant that still stands for `day`: `followUpOn <= endOfDayStored(today)` means due today or earlier. */
export function endOfDayStored(day: string): string {
  return `${day}T23:59:59.999Z`
}

const DAY_MS = 24 * 60 * 60 * 1000

/** The calendar day `days` after `day` (before it when negative). Calendar arithmetic in UTC: no clock change touches it. */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

/** The Monday of the week `day` is in. */
export function weekStartOf(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay() // 0 is Sunday
  return addDays(day, -((weekday + 6) % 7))
}

/** The first instant of calendar day `day` in `timeZone`. */
export function startOfDay(timeZone: string, day: string): Date {
  const utc = Date.parse(`${day}T00:00:00Z`)
  // Offsets of the zones the panel uses are within a day of UTC: the first instant that is already `day` is the start.
  for (let hours = -14; hours <= 14; hours += 1) {
    const candidate = new Date(utc + hours * 3_600_000)
    if (todayIn(timeZone, candidate) === day && todayIn(timeZone, new Date(candidate.getTime() - 1)) !== day) return candidate
  }
  return new Date(utc)
}
