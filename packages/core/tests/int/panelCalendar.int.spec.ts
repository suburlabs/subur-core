// @vitest-environment node
// core/packages/core/tests/int/panelCalendar.int.spec.ts — the agenda's calendar data (decision P), read with the caller's access.
import config from '../fixtures/app/src/payload.config.js'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { getCalendarData } from '../../src/panel/data/calendar.js'
import { UNDATED_LIMIT } from '../../src/panel/data/constants.js'
import { noonStored } from '../../src/panel/data/today.js'
import { panelUserOf, type PanelContext } from '../../src/panel/views/context.js'
import type { Contact, User } from '../../src/types/subur-types.js'

const PREFIX = 't4-calendar-'

let payload: Payload
let member: User
let sequence = 0
const contactIds: number[] = []

const ctxOf = (user: User, now = new Date()): PanelContext => ({ now, payload, user: panelUserOf({ ...user, collection: 'users' }) })

const makeContact = async (data: Partial<Pick<Contact, 'followUpOn' | 'status'>> = {}): Promise<Contact> => {
  sequence += 1
  const doc = await payload.create({
    collection: 'contacts',
    data: { channel: 'phone', name: `${PREFIX}c${sequence}`, ...data } as never,
    depth: 0,
  })
  contactIds.push(doc.id)
  return doc
}

beforeAll(async () => {
  payload = await getPayload({ config })
  member = await payload.create({
    collection: 'users',
    data: { email: `${PREFIX}member@subur.dev`, name: 'Marc Exemple', password: 'panel-calendar-password', role: 'member' },
  })
})

afterAll(async () => {
  for (const id of contactIds) await payload.delete({ collection: 'contacts', id }).catch(() => undefined)
  await payload.delete({ collection: 'users', where: { email: { like: PREFIX } } })
})

describe('calendar data', () => {
  it('lists follow-ups of open contacts in the visible month', async () => {
    // April 2027 is drawn Monday 29 March to Sunday 9 May: six weeks.
    const inMonth = await makeContact({ followUpOn: noonStored('2027-04-10'), status: 'contacted' })
    // A bare day sent through REST is stored at midnight UTC: the same calendar day.
    const midnight = await makeContact({ followUpOn: '2027-04-30T00:00:00.000Z', status: 'quoted' })
    const gridStart = await makeContact({ followUpOn: noonStored('2027-03-29'), status: 'new' })
    const gridEnd = await makeContact({ followUpOn: noonStored('2027-05-09'), status: 'contacted' })
    const beforeGrid = await makeContact({ followUpOn: noonStored('2027-03-28'), status: 'contacted' })
    const afterGrid = await makeContact({ followUpOn: noonStored('2027-05-10'), status: 'contacted' })
    const won = await makeContact({ followUpOn: noonStored('2027-04-10'), status: 'won' })
    const lostUndated = await makeContact({ status: 'lost' })
    const undated = await makeContact({ status: 'quoted' })

    const calendar = await getCalendarData(ctxOf(member), '2027-04')
    const eventIds = calendar.events.map((row) => row.id)
    const undatedIds = calendar.undated.map((row) => row.id)

    expect(calendar.month).toBe('2027-04')
    expect(eventIds).toEqual(expect.arrayContaining([inMonth.id, midnight.id, gridStart.id, gridEnd.id]))
    for (const outside of [beforeGrid, afterGrid, won, undated, lostUndated]) expect(eventIds).not.toContain(outside.id)
    expect(undatedIds).toContain(undated.id)
    for (const dated of [inMonth, won, lostUndated]) expect(undatedIds).not.toContain(dated.id)
    expect(calendar.events.find((row) => row.id === midnight.id)?.followUpOn).toBe('2027-04-30')
    expect(calendar.events.find((row) => row.id === inMonth.id)).toMatchObject({ name: inMonth.name, status: 'contacted' })
  })

  it('lists at most UNDATED_LIMIT contacts without a follow-up, the most recent, and counts them all', async () => {
    const before = await getCalendarData(ctxOf(member), '2027-04')
    expect(before.undatedTotal).toBeGreaterThanOrEqual(before.undated.length)
    const added = Math.max(0, UNDATED_LIMIT - before.undatedTotal) + 2
    const created: Contact[] = []
    for (let i = 0; i < added; i++) created.push(await makeContact({ status: i % 2 === 0 ? 'new' : 'contacted' }))
    const calendar = await getCalendarData(ctxOf(member), '2027-04')
    expect(calendar.undated).toHaveLength(UNDATED_LIMIT)
    expect(calendar.undatedTotal).toBe(before.undatedTotal + added)
    expect(calendar.undated[0]?.id).toBe(created.at(-1)?.id)
  })

  it('defaults to the current month in Madrid', async () => {
    // 23:30 UTC on 30 November is already 1 December in Madrid.
    expect((await getCalendarData(ctxOf(member, new Date('2026-11-30T23:30:00Z')), null)).month).toBe('2026-12')
    expect((await getCalendarData(ctxOf(member, new Date('2026-11-30T22:30:00Z')), null)).month).toBe('2026-11')
  })

  it('reads with the caller\'s access: a caller without access to contacts gets nothing', async () => {
    const stranger = { ...ctxOf(member), user: { ...ctxOf(member).user, role: 'visitor' as never } }
    await expect(getCalendarData(stranger, '2027-04')).rejects.toThrow()
  })
})
