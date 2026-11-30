// @vitest-environment node
// core/packages/core/tests/int/panelBoard.int.spec.ts — the agenda's board data (decision P), read with the caller's access.
import config from '../fixtures/app/src/payload.config.js'
import { getPayload, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { BOARD_LIMIT, getBoardData } from '../../src/panel/data/board.js'
import type { BoardData, ContactStatus } from '../../src/panel/data/types.js'
import { panelUserOf, type PanelContext } from '../../src/panel/views/context.js'
import type { Contact, User } from '../../src/types/subur-types.js'

const PREFIX = 't4-board-'
const DAY = 24 * 60 * 60 * 1000

let payload: Payload
let member: User
let sequence = 0
const contactIds: number[] = []

const ctxOf = (user: User, now = new Date()): PanelContext => ({ now, payload, user: panelUserOf({ ...user, collection: 'users' }) })

/** A contact created (and so with its first history line, written by the collection's hook) at `when`. */
const makeContactAt = async (when: Date, data: Partial<Pick<Contact, 'followUpOn' | 'status'>> = {}): Promise<Contact> => {
  sequence += 1
  vi.useFakeTimers({ now: when, toFake: ['Date'] })
  try {
    const doc = await payload.create({
      collection: 'contacts',
      data: { channel: 'phone', name: `${PREFIX}c${sequence}`, ...data } as never,
      depth: 0,
    })
    contactIds.push(doc.id)
    return doc
  } finally {
    vi.useRealTimers()
  }
}

/** A contact created now, in real time: several can be created at once. */
const makeContact = async (): Promise<Contact> => {
  sequence += 1
  const doc = await payload.create({ collection: 'contacts', data: { channel: 'phone', name: `${PREFIX}c${sequence}` } as never, depth: 0 })
  contactIds.push(doc.id)
  return doc
}

const cardIds = (board: BoardData, status: ContactStatus) => board.columns[status].map((card) => card.id)
const allCardIds = (board: BoardData) => Object.values(board.columns).flatMap((cards) => cards.map((card) => card.id))

beforeAll(async () => {
  payload = await getPayload({ config })
  member = await payload.create({
    collection: 'users',
    data: { email: `${PREFIX}member@subur.dev`, name: 'Marc Exemple', password: 'panel-board-password', role: 'member' },
  })
})

afterEach(async () => {
  for (const id of contactIds.splice(0)) await payload.delete({ collection: 'contacts', id }).catch(() => undefined)
})

afterAll(async () => {
  await payload.delete({ collection: 'users', where: { email: { like: PREFIX } } })
})

describe('board data', () => {
  it('keeps open contacts and only recently closed ones', async () => {
    const now = new Date()
    const wonRecently = await makeContactAt(new Date(now.getTime() - 10 * DAY), { status: 'won' })
    const lostRecently = await makeContactAt(new Date(now.getTime() - 30 * DAY), { status: 'lost' })
    const wonLongAgo = await makeContactAt(new Date(now.getTime() - 120 * DAY), { status: 'won' })
    // Touched today (a new subject), but closed long ago by its history: still out of the board.
    const touched = await makeContactAt(new Date(now.getTime() - 120 * DAY), { status: 'lost' })
    await payload.update({ collection: 'contacts', data: { subject: 'Revisat avui' }, id: touched.id })
    const oldOpen = await makeContactAt(new Date(now.getTime() - 400 * DAY), { status: 'quoted' })
    const fresh = await makeContactAt(now, { status: 'new' })

    const board = await getBoardData(ctxOf(member, now))

    expect(cardIds(board, 'won')).toContain(wonRecently.id)
    expect(cardIds(board, 'lost')).toContain(lostRecently.id)
    expect(allCardIds(board)).not.toContain(wonLongAgo.id)
    expect(allCardIds(board)).not.toContain(touched.id)
    expect(cardIds(board, 'quoted')).toContain(oldOpen.id)
    expect(cardIds(board, 'new')).toContain(fresh.id)
    expect(board.closedWindowDays).toBe(90)
    expect(board.truncated).toBe(false)
    // The cards are the list's rows, the newest first in each column, and the team comes along for the assignee.
    const quoted = board.columns.quoted.find((card) => card.id === oldOpen.id)
    expect(quoted).toMatchObject({ followUpOn: null, name: oldOpen.name, status: 'quoted' })
    const createdOrder = board.columns.new.map((card) => Date.parse(card.createdAt))
    expect(createdOrder).toEqual([...createdOrder].sort((a, b) => b - a))
    expect(board.team.map((person) => person.name)).toContain('Marc Exemple')
    expect(JSON.stringify(board.team)).not.toContain('@')
  })

  it('counts the 90 days in Madrid days, today included', async () => {
    const now = new Date('2027-03-01T10:00:00Z')
    // 89 days before today in Madrid is the first day of the window; 90 days before is outside it.
    const firstDay = await makeContactAt(new Date('2026-12-02T08:00:00Z'), { status: 'won' })
    const dayBefore = await makeContactAt(new Date('2026-12-01T08:00:00Z'), { status: 'won' })
    const board = await getBoardData(ctxOf(member, now))
    expect(cardIds(board, 'won')).toContain(firstDay.id)
    expect(cardIds(board, 'won')).not.toContain(dayBefore.id)
  })

  it('flags a truncated board', { timeout: 120_000 }, async () => {
    for (let made = 0; made < BOARD_LIMIT; made += 20) {
      await Promise.all(Array.from({ length: Math.min(20, BOARD_LIMIT - made) }, () => makeContact()))
    }
    const newest = await makeContact()
    const board = await getBoardData(ctxOf(member, new Date()))
    expect(board.truncated).toBe(true)
    expect(allCardIds(board)).toHaveLength(BOARD_LIMIT)
    // The most recent are the ones kept.
    expect(cardIds(board, 'new')[0]).toBe(newest.id)
  })

  it('reads with the caller\'s access: a caller without access to contacts gets nothing', async () => {
    const stranger = { ...ctxOf(member), user: { ...ctxOf(member).user, role: 'visitor' as never } }
    await expect(getBoardData(stranger)).rejects.toThrow()
  })
})
