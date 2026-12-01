// @vitest-environment node
// Signing in issues a JWT: under jsdom the token library rejects the claims object, because jsdom's globals come from
// another realm.
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

// Package internals, through the workspace source path (rule of the demo's tests, Task 16; D56)
import { getAgendaSummary } from '../../../../packages/core/src/panel/data/agenda.js'
import { SANKEY_MIN, SUMMARY_WEEKS } from '../../../../packages/core/src/panel/data/constants.js'
import { addDays, dayOfStored, PANEL_TIMEZONE, todayIn, weekStartOf } from '../../../../packages/core/src/panel/data/today.js'
import { panelUserOf } from '../../../../packages/core/src/panel/views/context.js'
import config from '../../src/payload.config'
import { demoContacts, demoUsers, seedPanel, statusOf } from '../../scripts/panel-seed'

const RESERVED = /@[a-z0-9.-]+\.example$/

let payload: Payload

beforeAll(async () => {
  payload = await getPayload({ config })
  // Twice: the seed starts from scratch every time, so running it again leaves the same panel.
  await seedPanel(payload)
  await seedPanel(payload)
})

describe('demo panel seed', () => {
  it('seeds contacts in every status and one due today', async () => {
    const { docs } = await payload.find({ collection: 'contacts', depth: 0, limit: 0, pagination: false })
    expect(docs).toHaveLength(demoContacts.length)
    expect(docs).toHaveLength(20)
    expect(docs.map((doc) => doc.status).sort()).toEqual(demoContacts.map(statusOf).sort())

    for (const status of ['new', 'contacted', 'quoted', 'won', 'lost'] as const) {
      expect(docs.filter((doc) => doc.status === status).length, status).toBeGreaterThanOrEqual(2)
    }
    const today = todayIn(PANEL_TIMEZONE, new Date())
    expect(docs.some((doc) => doc.status !== 'new' && dayOfStored(doc.followUpOn) === today)).toBe(true)
    expect(docs.some((doc) => dayOfStored(doc.followUpOn) !== null && dayOfStored(doc.followUpOn)! < today)).toBe(true)
  })

  it('spreads the contacts over the last twelve weeks, with histories dated as they happened', async () => {
    const now = Date.now()
    const { docs } = await payload.find({ collection: 'contacts', depth: 0, limit: 0, pagination: false })
    const today = todayIn(PANEL_TIMEZONE, new Date())
    const firstWeek = addDays(weekStartOf(today), -7 * (SUMMARY_WEEKS - 1))
    const dayOf = (iso: string) => todayIn(PANEL_TIMEZONE, new Date(iso))

    // Every contact arrived inside the summary's twelve weeks, on many different weeks, and none in the future.
    const arrivals = docs.map((doc) => doc.createdAt)
    for (const at of arrivals) {
      expect(dayOf(at) >= firstWeek, at).toBe(true)
      expect(Date.parse(at)).toBeLessThanOrEqual(now)
    }
    expect(new Set(arrivals.map((at) => weekStartOf(dayOf(at)))).size).toBeGreaterThanOrEqual(9)
    expect(new Set(docs.map((doc) => doc.channel)).size).toBe(5)

    for (const doc of docs) {
      const history = doc.history ?? []
      // The first line is the arrival; each change comes after the one before, and none is in the future.
      expect(history[0]?.at, doc.name!).toBe(doc.createdAt)
      const times = history.map((line) => Date.parse(line.at))
      expect([...times].sort((a, b) => a - b), doc.name!).toEqual(times)
      expect(Math.max(...times)).toBeLessThanOrEqual(now)
      for (const note of doc.notes ?? []) expect(Date.parse(note.createdAt!)).toBeGreaterThanOrEqual(Date.parse(doc.createdAt))
      expect(Date.parse(doc.updatedAt)).toBe(Math.max(...times, ...(doc.notes ?? []).map((note) => Date.parse(note.createdAt!))))
    }

    // First answers from minutes to a couple of days.
    const firstAnswers = docs.filter((doc) => (doc.history ?? []).length > 1).map((doc) => (Date.parse(doc.history![1]!.at) - Date.parse(doc.createdAt)) / 3_600_000)
    expect(Math.min(...firstAnswers)).toBeLessThan(1)
    expect(Math.max(...firstAnswers)).toBeGreaterThanOrEqual(24)
    expect(Math.max(...firstAnswers)).toBeLessThanOrEqual(48)
    // Some closed weeks ago, and a few open ones that have not moved for weeks.
    const closedAgo = docs.filter((doc) => ['won', 'lost'].includes(doc.status)).map((doc) => (now - Date.parse(doc.history!.at(-1)!.at)) / 86_400_000)
    expect(closedAgo.filter((days) => days > 14).length).toBeGreaterThanOrEqual(4)
    const stale = docs.filter((doc) => ['contacted', 'quoted'].includes(doc.status) && now - Date.parse(doc.history!.at(-1)!.at) > 28 * 86_400_000)
    expect(stale.length).toBeGreaterThanOrEqual(2)
    // Follow-ups on several different days.
    const followUps = new Set(docs.map((doc) => dayOfStored(doc.followUpOn)).filter(Boolean))
    expect(followUps.size).toBeGreaterThanOrEqual(5)
  })

  it('gives the summary a weekly curve, a real median answer time and the channel flows', async () => {
    const users = await payload.find({ collection: 'users', depth: 0, where: { email: { equals: demoUsers[0]!.email } } })
    const summary = await getAgendaSummary({ now: new Date(), payload, user: panelUserOf({ ...users.docs[0]!, collection: 'users' }) })
    expect(summary.weekly.filter((week) => week.count > 0).length).toBeGreaterThanOrEqual(9)
    expect(Math.max(...summary.weekly.map((week) => week.count))).toBeLessThanOrEqual(5)
    expect(summary.response.medianHours).toBeGreaterThan(1)
    expect(summary.response.answered).toBeGreaterThanOrEqual(5)
    expect(summary.response.unanswered).toBeGreaterThanOrEqual(1)
    expect(summary.figures.won90d.won).toBeGreaterThanOrEqual(3)
    expect(summary.figures.won90d.closed).toBeGreaterThan(summary.figures.won90d.won)
    expect(summary.funnel.received).toBeGreaterThanOrEqual(SANKEY_MIN)
    expect(summary.flows).not.toBeNull()
    expect(new Set(summary.activity.map((item) => item.at.slice(0, 10))).size).toBeGreaterThan(1)
  })

  it('signs notes and status changes with the demo accounts and assigns contacts to them', async () => {
    const users = await payload.find({ collection: 'users', depth: 0, where: { email: { in: demoUsers.map((u) => u.email) } } })
    const ids = users.docs.map((user) => user.id)
    expect(users.docs.map(({ email, role }) => ({ email, role })).sort((a, b) => a.email.localeCompare(b.email))).toEqual([
      { email: 'equip@demo.example', role: 'member' },
      { email: 'propietari@demo.example', role: 'admin' },
    ])

    const { docs } = await payload.find({ collection: 'contacts', depth: 0, limit: 0, pagination: false })
    const notes = docs.flatMap((doc) => doc.notes ?? [])
    expect(notes.length).toBeGreaterThan(0)
    for (const note of notes) expect(ids).toContain(note.author)
    expect(new Set(docs.map((doc) => doc.assignee).filter(Boolean))).toEqual(new Set(ids))
    const won = docs.find((doc) => doc.status === 'won')!
    expect(won.history?.map((row) => row.to)).toEqual(['new', 'contacted', 'quoted', 'won'])

    for (const user of demoUsers) {
      const { token } = await payload.login({ collection: 'users', data: { email: user.email, password: user.password } })
      expect(token, user.email).toBeTruthy()
    }
  })

  it('uses only reserved example addresses', () => {
    for (const u of demoUsers) expect(u.email).toMatch(/@demo\.example$/)
    for (const contact of demoContacts) if (contact.email) expect(contact.email).toMatch(RESERVED)
    for (const contact of demoContacts) if (contact.phone) expect(contact.phone).toMatch(/^\+34 600 000 \d{3}$/)
  })
})
