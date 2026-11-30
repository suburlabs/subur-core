// summarize is pure: no database, no engine.
import { describe, expect, it } from 'vitest'

import { ACTIVITY_LIMIT, SANKEY_MIN, SUMMARY_WEEKS, summarize, type SummaryContact } from '../../src/panel/data/agenda.js'
import type { StatusCounts } from '../../src/panel/data/types.js'

const NOW = new Date('2026-11-30T10:00:00Z') // Monday 30 Nov 2026, 11:00 in Madrid
const HOUR = 3_600_000
const DAY = 24 * HOUR
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString()

const zero: StatusCounts = { contacted: 0, lost: 0, new: 0, quoted: 0, won: 0 }

let n = 0
const contact = (rest: Partial<SummaryContact> = {}): SummaryContact => {
  n += 1
  const createdAt = rest.createdAt ?? ago(3 * DAY)
  return {
    channel: 'form',
    createdAt,
    followUpOn: null,
    history: [{ at: createdAt, by: null, from: null, to: 'new' }],
    id: n,
    name: `Contacte ${n}`,
    status: 'new',
    ...rest,
  }
}

/** A contact created at `createdAt` that went through `steps`, each `[hours after creation, to]`. */
const moved = (createdAt: string, steps: [number, SummaryContact['status']][], rest: Partial<SummaryContact> = {}): SummaryContact => {
  let from: SummaryContact['status'] = 'new'
  const history: SummaryContact['history'] = [{ at: createdAt, by: null, from: null, to: 'new' }]
  for (const [hours, to] of steps) {
    history.push({ at: new Date(new Date(createdAt).getTime() + hours * HOUR).toISOString(), by: 'Ada Prova', from, to })
    from = to
  }
  return contact({ createdAt, history, status: from, ...rest })
}

describe('summarize: weeks', () => {
  it('buckets by Madrid weeks, Monday first', () => {
    // 2026-11-29T23:30:00Z is Monday 30 Nov 00:30 in Madrid: it belongs to the week that just began
    const summary = summarize([contact({ createdAt: '2026-11-29T23:30:00Z' })], zero, NOW)
    expect(summary.weekly.at(-1)).toEqual({ count: 1, inProgress: true, weekStart: '2026-11-30' })
    expect(summary.weekly).toHaveLength(SUMMARY_WEEKS)
    expect(summary.weekly.slice(0, -1).every((week) => week.count === 0 && !week.inProgress)).toBe(true)
  })

  it('puts Sunday night in the week before and lists the weeks oldest first', () => {
    const summary = summarize([contact({ createdAt: '2026-11-29T22:30:00Z' })], zero, NOW) // Sunday 23:30 in Madrid
    expect(summary.weekly.at(-1)?.count).toBe(0)
    expect(summary.weekly.at(-2)).toEqual({ count: 1, inProgress: false, weekStart: '2026-11-23' })
    expect(summary.weekly[0]?.weekStart).toBe('2026-09-14')
  })

  it('leaves out contacts older than the 12 weeks from every period figure', () => {
    const old = contact({ createdAt: ago(100 * DAY), channel: 'phone' })
    const summary = summarize([old], zero, NOW)
    expect(summary.weekly.reduce((sum, week) => sum + week.count, 0)).toBe(0)
    expect(summary.funnel.received).toBe(0)
    expect(summary.byChannel.phone).toBe(0)
  })
})

describe('summarize: figures', () => {
  it('counts the last 7 days against the 7 before', () => {
    const contacts = [
      contact({ createdAt: ago(1 * DAY) }),
      contact({ createdAt: ago(6 * DAY) }),
      contact({ createdAt: ago(8 * DAY) }),
      contact({ createdAt: ago(13 * DAY) }),
      contact({ createdAt: ago(20 * DAY) }),
    ]
    expect(summarize(contacts, zero, NOW).figures.received7d).toEqual({ current: 2, previous: 2 })
  })

  it('counts won and lost by the day of the move, not of creation', () => {
    const contacts = [
      moved(ago(200 * DAY), [[1, 'contacted'], [190 * 24, 'won']]), // won 10 days ago
      moved(ago(30 * DAY), [[1, 'lost']]), // lost 30 days ago
      moved(ago(300 * DAY), [[1, 'won']]), // won long before the window
    ]
    expect(summarize(contacts, { ...zero, lost: 1, won: 2 }, NOW).figures.won90d).toEqual({ closed: 2, won: 1 })
  })

  it('counts a contact once, as what it is now: won then lost is one lost', () => {
    const contact = moved(ago(40 * DAY), [[1, 'won'], [24, 'lost']])
    expect(summarize([contact], zero, NOW).figures.won90d).toEqual({ closed: 1, won: 0 })
  })

  it('does not count a contact that was lost and reopened', () => {
    const contact = moved(ago(40 * DAY), [[1, 'lost'], [24, 'contacted']])
    expect(summarize([contact], zero, NOW).figures.won90d).toEqual({ closed: 0, won: 0 })
  })

  it('counts a contact lost, reopened and won once, as won', () => {
    const contact = moved(ago(40 * DAY), [[1, 'lost'], [24, 'contacted'], [48, 'won']])
    expect(summarize([contact], zero, NOW).figures.won90d).toEqual({ closed: 1, won: 1 })
  })

  it('takes active and to-do from the status counts, and the oldest to-do day and the due ones from the contacts', () => {
    const contacts = [
      contact({ createdAt: ago(10 * DAY) }),
      contact({ createdAt: ago(2 * DAY) }),
      contact({ createdAt: ago(5 * DAY), followUpOn: '2026-11-30', status: 'contacted' }),
      contact({ createdAt: ago(5 * DAY), followUpOn: '2026-12-02', status: 'quoted' }),
      contact({ createdAt: ago(5 * DAY), followUpOn: '2026-11-20', status: 'won' }),
    ]
    const { figures } = summarize(contacts, { ...zero, contacted: 1, new: 2, quoted: 1, won: 1 }, NOW)
    expect(figures).toMatchObject({ active: 2, dueToday: 3, oldestTodoDay: '2026-11-20', todo: 2 })
  })

  it('has no oldest to-do day when nothing is new', () => {
    expect(summarize([], zero, NOW).figures.oldestTodoDay).toBeNull()
  })
})

describe('summarize: response time', () => {
  const base = ago(20 * DAY)
  it('medians only answered form contacts and reports the unanswered', () => {
    const contacts = [
      moved(base, [[2, 'contacted']]),
      moved(base, [[6, 'contacted']]),
      moved(base, [[30, 'contacted']]),
      contact({ createdAt: base }), // a form contact never answered
      moved(base, [[1, 'contacted']], { channel: 'phone' }), // not a form contact
    ]
    expect(summarize(contacts, zero, NOW).response).toEqual({ answered: 3, medianHours: 6, unanswered: 1, withinDay: 2 })
  })

  it('averages the two middle values of an even count', () => {
    const contacts = [moved(base, [[2, 'contacted']]), moved(base, [[4, 'contacted']])]
    expect(summarize(contacts, zero, NOW).response.medianHours).toBe(3)
  })

  it('gives no median when nobody was answered', () => {
    const summary = summarize([contact({ createdAt: base })], zero, NOW)
    expect(summary.response).toEqual({ answered: 0, medianHours: null, unanswered: 1, withinDay: 0 })
  })

  it('leaves out a backfilled contact: neither answered nor unanswered', () => {
    const at = ago(20 * DAY)
    const backfilled = contact({ createdAt: at, history: [{ at, by: null, from: null, to: 'contacted' }], status: 'contacted' })
    const summary = summarize([backfilled, moved(at, [[3, 'contacted']])], zero, NOW)
    expect(summary.response).toEqual({ answered: 1, medianHours: 3, unanswered: 0, withinDay: 1 })
  })

  it('ignores form contacts created more than 90 days ago', () => {
    const summary = summarize([moved(ago(95 * DAY), [[2, 'contacted']])], zero, NOW)
    expect(summary.response).toEqual({ answered: 0, medianHours: null, unanswered: 0, withinDay: 0 })
  })
})

describe('summarize: channels and flows', () => {
  const batch = (count: number) =>
    Array.from({ length: count }, (_, i) => contact({ channel: i % 2 === 0 ? 'form' : 'phone', status: i < 3 ? 'won' : 'new' }))

  it('hides the flows below the threshold and shows them from it', () => {
    expect(summarize(batch(SANKEY_MIN - 1), zero, NOW).flows).toBeNull()
    const flows = summarize(batch(SANKEY_MIN), zero, NOW).flows
    expect(flows).not.toBeNull()
    expect(flows?.reduce((sum, flow) => sum + flow.count, 0)).toBe(SANKEY_MIN)
    // 10 contacts alternate form/phone; the first 3 are won (form, phone, form), the other 7 new
    expect(flows).toContainEqual({ channel: 'form', count: 2, status: 'won' })
    expect(flows).toContainEqual({ channel: 'phone', count: 1, status: 'won' })
    expect(flows).toContainEqual({ channel: 'form', count: 3, status: 'new' })
    expect(flows).toContainEqual({ channel: 'phone', count: 4, status: 'new' })
    expect(flows?.every((flow) => flow.count > 0)).toBe(true)
  })

  it('counts every channel, with zeros for the ones that sent nothing', () => {
    expect(summarize(batch(4), zero, NOW).byChannel).toEqual({ email: 0, form: 2, other: 0, phone: 2, whatsapp: 0 })
  })
})

describe('summarize: funnel', () => {
  it('counts each contact up to the furthest stage it reached', () => {
    const contacts = [
      contact(), // still new
      moved(ago(5 * DAY), [[1, 'contacted']]),
      moved(ago(5 * DAY), [[1, 'contacted'], [2, 'quoted'], [3, 'lost']]), // quoted, then lost
      moved(ago(5 * DAY), [[1, 'contacted'], [2, 'won']]), // contacted straight to won
    ]
    expect(summarize(contacts, zero, NOW).funnel).toEqual({ contacted: 3, quoted: 2, received: 4, won: 1 })
  })

  it('stops a lost contact at the stage it was in, and keeps the order of the stages', () => {
    const contacts = [
      moved(ago(5 * DAY), [[1, 'lost']]), // lost while new
      moved(ago(5 * DAY), [[1, 'contacted'], [2, 'lost']]),
    ]
    const { funnel } = summarize(contacts, zero, NOW)
    expect(funnel).toEqual({ contacted: 1, quoted: 0, received: 2, won: 0 })
    expect(funnel.received >= funnel.contacted && funnel.contacted >= funnel.quoted && funnel.quoted >= funnel.won).toBe(true)
  })

  it('falls back on the status of a contact without history', () => {
    const summary = summarize([contact({ history: [], status: 'quoted' })], zero, NOW)
    expect(summary.funnel).toEqual({ contacted: 1, quoted: 1, received: 1, won: 0 })
  })
})

describe('summarize: activity', () => {
  it('mixes arrivals and moves, newest first, limited', () => {
    const arrived = contact({ channel: 'whatsapp', createdAt: ago(1 * HOUR), name: 'Carla Mostra' })
    const old = moved(ago(5 * DAY), [[2, 'contacted']], { name: null })
    const summary = summarize([old, arrived], zero, NOW)
    expect(summary.activity).toEqual([
      { at: arrived.createdAt, by: null, channel: 'whatsapp', contactId: arrived.id, contactName: 'Carla Mostra', kind: 'arrived' },
      { at: old.history[1]?.at, by: 'Ada Prova', contactId: old.id, contactName: null, from: 'new', kind: 'moved', to: 'contacted' },
      { at: old.createdAt, by: null, channel: 'form', contactId: old.id, contactName: null, kind: 'arrived' },
    ])
    const many = Array.from({ length: ACTIVITY_LIMIT + 3 }, (_, i) => contact({ createdAt: ago((i + 1) * HOUR) }))
    expect(summarize(many, zero, NOW).activity).toHaveLength(ACTIVITY_LIMIT)
  })
})

describe('summarize: an empty site', () => {
  it('survives it', () => {
    const summary = summarize([], zero, NOW)
    expect(summary.weekly).toHaveLength(SUMMARY_WEEKS)
    expect(summary.weekly.every((week) => week.count === 0)).toBe(true)
    expect(summary.flows).toBeNull()
    expect(summary.activity).toEqual([])
    expect(summary.byStatus).toEqual(zero)
    expect(summary.funnel).toEqual({ contacted: 0, quoted: 0, received: 0, won: 0 })
    expect(summary.response).toEqual({ answered: 0, medianHours: null, unanswered: 0, withinDay: 0 })
    expect(summary.figures).toEqual({
      active: 0,
      dueToday: 0,
      oldestTodoDay: null,
      received7d: { current: 0, previous: 0 },
      todo: 0,
      won90d: { closed: 0, won: 0 },
    })
  })
})
