'use client'

import type { JSX } from 'react'

import type { ActivityItem } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelLocale, PanelStrings } from '../i18n/strings.js'
import { Timeline, TimelineContent, TimelineHeader, TimelineIndicator, TimelineItem, TimelineSeparator, TimelineTitle } from '../reui/timeline.js'
import { contactFormatOf } from './contactFormat.js'
import { statusLabel } from './StatusPill.js'

/**
 * The latest things that happened in the agenda, newest first: a contact that arrived (and by which channel) or one that
 * changed status (and who changed it). `now` is the request's time, so «fa 2 hores» reads the same on server and client.
 * A client module, as the status labels it uses are.
 */
export function ActivityList({ items, locale, now, strings }: { items: ActivityItem[]; locale: PanelLocale; now: string; strings: PanelStrings }): JSX.Element {
  const format = contactFormatOf(locale, now, strings)
  return (
    // Every step is in the past: all of them are drawn as done.
    <Timeline value={items.length}>
      {items.map((item, index) => {
        const name = item.contactName ?? strings.contactNoName
        const title =
          item.kind === 'arrived'
            ? fill(strings.activityArrived, { name })
            : fill(strings.activityMoved, { from: statusLabel(item.from, strings), name, to: statusLabel(item.to, strings) })
        const detail = item.kind === 'arrived' ? format.channel(item.channel) : item.by
        return (
          <TimelineItem data-testid="activity-item" key={`${item.contactId}-${item.at}-${item.kind}`} step={index + 1}>
            <TimelineHeader>
              <TimelineSeparator />
              <TimelineTitle className="text-foreground">{title}</TimelineTitle>
              <TimelineIndicator />
            </TimelineHeader>
            <TimelineContent className="flex flex-wrap gap-x-2">
              <time dateTime={item.at} title={format.dateTime(item.at)}>
                {format.ago(item.at)}
              </time>
              {detail && (
                <>
                  <span aria-hidden>·</span>
                  <span>{detail}</span>
                </>
              )}
            </TimelineContent>
          </TimelineItem>
        )
      })}
    </Timeline>
  )
}
