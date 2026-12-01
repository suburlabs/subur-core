import type { JSX } from 'react'

import { noonStored } from '../data/today.js'
import type { ContactRow } from '../data/types.js'
import type { PanelLocale, PanelStrings } from '../i18n/strings.js'
import { Badge } from '../reui/badge.js'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '../ui/item.js'
import { cn } from '../../utilities/ui.js'
import type { AgendaNav } from './contactFormat.js'
import { StatusPill } from './StatusPill.js'

/** The language's own order for a day: «dissabte, 28 de novembre», «sábado, 28 de noviembre», "Saturday 28 November". */
const DAY_LOCALES: Record<PanelLocale, string> = { ca: 'ca', en: 'en-GB', es: 'es' }

/**
 * The calendar at phone width, where the month's grid has no room for names: the month's follow-ups day by day, each day
 * named in the panel's language, today marked, each contact opening beside. Its date is changed in the contact's detail.
 */
export function CalendarDayList({
  locale,
  month,
  nav,
  rows,
  strings,
  today,
}: {
  locale: PanelLocale
  /** `YYYY-MM`: only this month's follow-ups are listed. */
  month: string
  nav: AgendaNav
  rows: ContactRow[]
  strings: PanelStrings
  /** `YYYY-MM-DD` in Madrid. */
  today: string
}): JSX.Element {
  const dayName = new Intl.DateTimeFormat(DAY_LOCALES[locale], { day: 'numeric', month: 'long', timeZone: 'UTC', weekday: 'long' })
  const days = new Map<string, ContactRow[]>()
  for (const row of rows) {
    if (!row.followUpOn?.startsWith(month)) continue
    days.set(row.followUpOn, [...(days.get(row.followUpOn) ?? []), row])
  }
  const sorted = [...days].sort(([a], [b]) => a.localeCompare(b))

  if (sorted.length === 0) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="calendar-day-list">
        {strings.calendarNoEvents}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-4" data-testid="calendar-day-list">
      {sorted.map(([day, contacts]) => (
        <section aria-current={day === today ? 'date' : undefined} className="flex flex-col gap-2" key={day}>
          <div className="flex items-center gap-2">
            <h3 className={cn('text-sm font-semibold', day === today && 'text-primary')}>{dayName.format(new Date(noonStored(day)))}</h3>
            {day === today && <Badge variant="primary-light">{strings.calendarToday}</Badge>}
          </div>
          <ItemGroup>
            {contacts.map((row) => (
              <div key={row.id} role="listitem">
                <Item className={cn('relative px-0 has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring/50', nav.selectedId === row.id && 'bg-accent')} size="sm">
                  <ItemContent className="min-w-0">
                    <ItemTitle className="w-full min-w-0">
                      <a
                        aria-current={nav.selectedId === row.id || undefined}
                        className="min-w-0 truncate outline-none after:absolute after:inset-0 focus-visible:underline"
                        href={nav.href({ id: row.id })}
                        onClick={nav.follow({ id: row.id })}
                      >
                        {row.name || strings.contactNoName}
                      </a>
                    </ItemTitle>
                    {row.subject && <ItemDescription className="line-clamp-1">{row.subject}</ItemDescription>}
                  </ItemContent>
                  <ItemActions>
                    <StatusPill status={row.status} strings={strings} />
                  </ItemActions>
                </Item>
              </div>
            ))}
          </ItemGroup>
        </section>
      ))}
    </div>
  )
}
