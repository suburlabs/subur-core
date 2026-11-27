// @vitest-environment node
// Signing in issues a JWT: under jsdom the token library rejects the claims object, because jsdom's globals come from
// another realm.
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

// Package internals, through the workspace source path (rule of the demo's tests, Task 16; D56)
import { dayOfStored, PANEL_TIMEZONE, todayIn } from '../../../../packages/core/src/panel/data/today.js'
import config from '../../src/payload.config'
import { demoContacts, demoUsers, seedPanel } from '../../src/site/seed/panel'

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
    expect(docs).toHaveLength(12)

    for (const status of ['new', 'contacted', 'quoted', 'won', 'lost'] as const) {
      expect(docs.filter((doc) => doc.status === status).length, status).toBeGreaterThanOrEqual(2)
    }
    const today = todayIn(PANEL_TIMEZONE, new Date())
    expect(docs.some((doc) => doc.status !== 'new' && dayOfStored(doc.followUpOn) === today)).toBe(true)
    expect(docs.some((doc) => dayOfStored(doc.followUpOn) !== null && dayOfStored(doc.followUpOn)! < today)).toBe(true)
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
