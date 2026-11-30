'use client'

import { CalendarDaysIcon, ChartColumnIcon, ListIcon, type LucideIcon, SquareKanbanIcon } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { JSX } from 'react'

import type { PanelKey, PanelStrings } from '../i18n/strings.js'
import { agendaHref, type AgendaState, type AgendaView } from './contactFormat.js'

const VIEWS: readonly { icon: LucideIcon; label: PanelKey; view: AgendaView }[] = [
  { icon: ChartColumnIcon, label: 'agendaViewSummary', view: 'summary' },
  { icon: ListIcon, label: 'agendaViewList', view: 'list' },
  { icon: SquareKanbanIcon, label: 'agendaViewBoard', view: 'board' },
  { icon: CalendarDaysIcon, label: 'agendaViewCalendar', view: 'calendar' },
]

/**
 * The agenda's views as links (each one an address, so it opens in a new tab and survives a reload), drawn as a segmented
 * control like the stock tabs. The list's filter, search and open contact travel with them; the list page does not.
 */
export function AgendaViewTabs({ state, strings }: { state: AgendaState; strings: PanelStrings }): JSX.Element {
  const pathname = usePathname()
  return (
    <nav aria-label={strings.agendaViewsLabel} className="inline-flex h-9 max-w-full items-center rounded-lg bg-muted p-[3px]">
      {VIEWS.map(({ icon: Icon, label, view }) => (
        <Link
          aria-current={state.view === view ? 'page' : undefined}
          className="inline-flex h-full items-center gap-1.5 rounded-md border border-transparent px-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm dark:aria-[current=page]:border-input dark:aria-[current=page]:bg-input/30"
          href={agendaHref(pathname, { ...state, page: 1, view })}
          key={view}
        >
          <Icon aria-hidden className="hidden size-4 @min-[480px]:block" />
          {strings[label]}
        </Link>
      ))}
    </nav>
  )
}
