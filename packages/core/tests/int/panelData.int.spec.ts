// @vitest-environment node
// Signing in issues a JWT: under jsdom the token library rejects the claims object (see teamAccess.int.spec.ts).
import config from '../fixtures/app/src/payload.config.js'
import { Forbidden, getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { createRestActions } from '../../src/panel/client/actions.js'
import { countNewContacts, getContactsData } from '../../src/panel/data/contacts.js'
import { emptyContacts, emptyHome, fullContacts, fullHome, serviceFixture, teamFixture } from '../../src/panel/data/fixtures.js'
import { getAgendaSummary } from '../../src/panel/data/agenda.js'
import { getHomeData, TODAY_LIMIT } from '../../src/panel/data/home.js'
import { getServiceData } from '../../src/panel/data/service.js'
import { getTeamData } from '../../src/panel/data/team.js'
import type { ContactStatus, HomeData } from '../../src/panel/data/types.js'
import { panelUserOf, type PanelContext } from '../../src/panel/views/context.js'
import type { Contact, User } from '../../src/types/subur-types.js'

type Role = User['role']

const PASSWORD = 'panel-data-password'
const PREFIX = 't7-data-'
const OPTIONS = { supportEmail: 'suport@prova.example' }
const WINTER_NOON = new Date('2026-01-15T22:30:00Z') // 23:30 in Madrid, still the 15th
const SUMMER_LATE = new Date('2026-07-01T22:30:00Z') // 00:30 in Madrid, already the 2nd

let payload: Payload
let sequence = 0
const contactIds: number[] = []

const make = async (role: Role, tag: string, name: string | null = tag): Promise<User> => {
  sequence += 1
  return payload.create({
    collection: 'users',
    data: { email: `${PREFIX}${tag}-${sequence}@subur.dev`, name: name ?? undefined, password: PASSWORD, role },
  })
}

const ctxOf = (user: User, now = new Date()): PanelContext => ({ now, payload, user: panelUserOf({ ...user, collection: 'users' }) })

const asUser = (doc: User) => ({ ...doc, collection: 'users' as const })

type ContactInput = Partial<Omit<Contact, 'id' | 'createdAt' | 'updatedAt'>>
const makeContact = async (data: ContactInput = {}, actor?: User): Promise<Contact> => {
  sequence += 1
  const doc = await payload.create({
    collection: 'contacts',
    data: { channel: 'phone', name: `${PREFIX}c${sequence}`, ...data } as never,
    depth: 0,
    ...(actor ? { overrideAccess: false, user: asUser(actor) } : {}),
  })
  contactIds.push(doc.id)
  return doc
}

const api = (path: string, init: RequestInit & { token?: string } = {}) => {
  const { token, ...rest } = init
  const headers = new Headers(rest.headers)
  if (token) headers.set('Authorization', `JWT ${token}`)
  if (rest.body) headers.set('Content-Type', 'application/json')
  return handleEndpoints({ config, request: new Request(`http://localhost:3000/api${path}`, { ...rest, headers }) })
}
const tokenOf = async (user: User): Promise<string> => {
  const { token } = await payload.login({ collection: 'users', data: { email: user.email, password: PASSWORD } })
  if (!token) throw new Error('Login returned no token')
  return token
}

let superadmin: User
let owner: User
let member: User
let unnamed: User
let ownerCtx: PanelContext
let memberCtx: PanelContext
let superCtx: PanelContext

beforeAll(async () => {
  payload = await getPayload({ config })
  superadmin = await make('superadmin', 'super', 'Agent Secret')
  owner = await make('admin', 'owner', 'Olga Prova')
  member = await make('member', 'member', 'Marc Exemple')
  unnamed = await make('member', 'unnamed', null)
  ownerCtx = ctxOf(owner)
  memberCtx = ctxOf(member)
  superCtx = ctxOf(superadmin)
})

afterAll(async () => {
  for (const id of contactIds) await payload.delete({ collection: 'contacts', id }).catch(() => undefined)
  const { docs } = await payload.find({ collection: 'users', depth: 0, limit: 0, pagination: false, where: { email: { like: PREFIX } } })
  for (const doc of docs) await payload.delete({ collection: 'users', id: doc.id })
})

const query = (ctx: PanelContext, over: Partial<Parameters<typeof getContactsData>[1]> = {}) =>
  getContactsData(ctx, { page: 1, query: '', tab: 'all', ...over })

describe('follow-up days', () => {
  it('stores a timestamp for the day picked in the admin and for a bare day sent through REST, and reads both as the same day', async () => {
    const picker = await makeContact({ followUpOn: '2026-01-15T12:00:00.000Z', status: 'contacted' }) // what the admin's day picker sends
    const bare = await makeContact({ status: 'contacted' })
    const token = await tokenOf(owner)
    const response = await api(`/contacts/${bare.id}`, { body: JSON.stringify({ followUpOn: '2026-01-15' }), method: 'PATCH', token })
    expect(response.status).toBe(200)
    const stored = await payload.findByID({ collection: 'contacts', depth: 0, id: bare.id })
    expect(stored.followUpOn).toBe('2026-01-15T00:00:00.000Z') // a bare day is midnight UTC
    expect((await payload.findByID({ collection: 'contacts', depth: 0, id: picker.id })).followUpOn).toBe('2026-01-15T12:00:00.000Z')

    const data = await query(ownerCtx, { query: PREFIX })
    const days = data.rows.filter((r) => [picker.id, bare.id].includes(r.id)).map((r) => r.followUpOn)
    expect(days).toEqual(['2026-01-15', '2026-01-15'])
  })

  it('setFollowUp round-trips to the same calendar day through the REST route and the reader', async () => {
    const contact = await makeContact({ status: 'contacted' })
    const token = await tokenOf(owner)
    const fetchImpl = ((url: string, init?: RequestInit) => api(url.replace('/api', ''), { ...init, token })) as unknown as typeof fetch
    const actions = createRestActions(fetchImpl)
    await actions.contacts.setFollowUp(contact.id, '2026-03-29') // the day Europe/Madrid changes to summer time
    expect((await query(ownerCtx, { query: contact.name ?? '' })).rows[0]?.followUpOn).toBe('2026-03-29')
    await actions.contacts.setFollowUp(contact.id, null)
    expect((await query(ownerCtx, { query: contact.name ?? '' })).rows[0]?.followUpOn).toBeNull()
  })

  it("the REST client's routes and body shapes match the engine's own handlers", async () => {
    const restAs = async (user: User) => {
      const token = await tokenOf(user)
      return createRestActions(((url: string, init?: RequestInit) => api(url.replace('/api', ''), { ...init, token })) as unknown as typeof fetch)
    }
    const asOwner = await restAs(owner)
    // `POST /api/contacts` answers `{ doc: { id } }`.
    const { id } = await asOwner.contacts.create({ channel: 'phone', name: `${PREFIX}rest` })
    contactIds.push(id)
    await asOwner.contacts.setStatus(id, 'contacted')
    await asOwner.contacts.setAssignee(id, member.id)
    await asOwner.contacts.setSubject(id, 'Reforma')
    expect(await payload.findByID({ collection: 'contacts', depth: 0, id })).toMatchObject({ assignee: member.id, status: 'contacted', subject: 'Reforma' })

    // A refusal arrives as `{ errors: [{ message }] }`: the engine's own message, not the generic one.
    const failure = await (await restAs(member)).contacts.remove(id).catch((error: unknown) => error)
    expect(failure).toMatchObject({ status: 403 })
    expect((failure as Error).message).toBe((await (await api(`/contacts/${id}`, { method: 'DELETE', token: await tokenOf(member) })).json()).errors[0].message)

    await asOwner.contacts.remove(id)
    await expect(payload.findByID({ collection: 'contacts', id })).rejects.toThrow()

    const leaving = await make('member', 'leaving-rest')
    await asOwner.team.setRole(leaving.id, 'admin')
    expect((await payload.findByID({ collection: 'users', depth: 0, id: leaving.id })).role).toBe('admin')
    await asOwner.team.remove(leaving.id)
    await expect(payload.findByID({ collection: 'users', id: leaving.id })).rejects.toThrow()
  })

  it('a follow-up dated today in Madrid is due at 23:30 Madrid (winter)', async () => {
    const dueToday = await makeContact({ followUpOn: '2026-01-15T12:00:00.000Z', status: 'contacted' })
    const dueBare = await makeContact({ followUpOn: '2026-01-15T00:00:00.000Z', status: 'quoted' })
    const overdue = await makeContact({ followUpOn: '2026-01-10T12:00:00.000Z', status: 'contacted' })
    const home = await getHomeData(ctxOf(owner, WINTER_NOON))
    const ids = home.today.map((c) => c.id)
    expect(ids).toEqual(expect.arrayContaining([dueToday.id, dueBare.id, overdue.id]))
  })

  it('a follow-up for tomorrow is not due', async () => {
    const tomorrow = await makeContact({ followUpOn: '2026-01-16T12:00:00.000Z', status: 'contacted' })
    const tomorrowBare = await makeContact({ followUpOn: '2026-01-16T00:00:00.000Z', status: 'contacted' })
    const home = await getHomeData(ctxOf(owner, WINTER_NOON))
    const ids = home.today.map((c) => c.id)
    expect(ids).not.toContain(tomorrow.id)
    expect(ids).not.toContain(tomorrowBare.id)
  })

  it('compares calendar days in Madrid in summer too: at 00:30 on the 2nd, the 1st and the 2nd are due, the 3rd is not', async () => {
    const first = await makeContact({ followUpOn: '2026-07-01T12:00:00.000Z', status: 'contacted' })
    const second = await makeContact({ followUpOn: '2026-07-02T12:00:00.000Z', status: 'contacted' })
    const third = await makeContact({ followUpOn: '2026-07-03T12:00:00.000Z', status: 'contacted' })
    const secondBare = await makeContact({ followUpOn: '2026-07-02T00:00:00.000Z', status: 'contacted' })
    const home = await getHomeData(ctxOf(owner, SUMMER_LATE))
    const ids = home.today.map((c) => c.id)
    expect(ids).toEqual(expect.arrayContaining([first.id, second.id, secondBare.id]))
    expect(ids).not.toContain(third.id)
  })

  it('one hour earlier, on the evening of the 1st, the 2nd is not due yet', async () => {
    const second = await makeContact({ followUpOn: '2026-07-02T12:00:00.000Z', status: 'contacted' })
    const home = await getHomeData(ctxOf(owner, new Date('2026-07-01T21:30:00Z'))) // 23:30 in Madrid
    expect(home.today.map((c) => c.id)).not.toContain(second.id)
  })

  it('a closed contact with a follow-up due is not in today, a new one always is', async () => {
    const won = await makeContact({ followUpOn: '2026-01-10T12:00:00.000Z', status: 'won' })
    const fresh = await makeContact({ status: 'new' })
    const ids = (await getHomeData(ctxOf(owner, WINTER_NOON))).today.map((c) => c.id)
    expect(ids).not.toContain(won.id)
    expect(ids).toContain(fresh.id)
  })
})

describe('contacts data', () => {
  it('tabs and counts follow the status rules', async () => {
    const before = (await query(ownerCtx)).counts
    const statuses: ContactStatus[] = ['new', 'new', 'contacted', 'quoted', 'won', 'lost']
    const created: Contact[] = []
    for (const status of statuses) created.push(await makeContact({ name: `${PREFIX}tab-${status}`, status }))
    const after = (await query(ownerCtx)).counts
    expect({
      active: after.active - before.active,
      all: after.all - before.all,
      closed: after.closed - before.closed,
      todo: after.todo - before.todo,
    }).toEqual({ active: 2, all: 6, closed: 2, todo: 2 })

    const idsOf = async (tab: 'todo' | 'active' | 'closed') =>
      new Set((await query(ownerCtx, { query: `${PREFIX}tab-`, tab })).rows.map((r) => r.status))
    expect(await idsOf('todo')).toEqual(new Set(['new']))
    expect(await idsOf('active')).toEqual(new Set(['contacted', 'quoted']))
    expect(await idsOf('closed')).toEqual(new Set(['won', 'lost']))
    expect((await query(ownerCtx, { query: `${PREFIX}tab-` })).rows).toHaveLength(created.length)
  })

  it('search matches name, email and phone, ignoring case', async () => {
    const byName = await makeContact({ name: `${PREFIX}Zelda Quasar` })
    const byEmail = await makeContact({ email: `${PREFIX}mail@vortex.example`, name: null })
    const byPhone = await makeContact({ name: null, phone: `+34 677 ${PREFIX}555` })
    const ids = async (text: string) => (await query(ownerCtx, { query: text })).rows.map((r) => r.id)
    expect(await ids('zelda QUASAR')).toEqual([byName.id])
    expect(await ids('MAIL@vortex')).toEqual([byEmail.id])
    expect(await ids('677 t7-data-555')).toEqual([byPhone.id])
  })

  it('treats % and _ in a query as plain characters', async () => {
    const percent = await makeContact({ name: `${PREFIX}Anna 50%off` })
    const underscore = await makeContact({ name: `${PREFIX}Bruna a_z` })
    const decoy = await makeContact({ name: `${PREFIX}Clara 50xoff abz` })
    const ids = async (text: string) => (await query(ownerCtx, { query: text })).rows.map((r) => r.id)
    expect(await ids('50%off')).toEqual([percent.id])
    expect(await ids('a_z')).toEqual([underscore.id])
    expect(await ids('%')).toEqual([percent.id])
    expect(await ids('_')).toEqual(expect.arrayContaining([underscore.id]))
    expect(await ids('_')).not.toContain(decoy.id)
    expect(await ids('50\\off')).toEqual([])
  })

  it('an empty or blank query applies no filter', async () => {
    const all = (await query(ownerCtx)).counts.all
    expect((await query(ownerCtx, { query: '' })).totalPages).toBe(Math.max(1, Math.ceil(all / 25)))
    expect((await query(ownerCtx, { query: '   ' })).rows.length).toBe(Math.min(25, all))
  })

  it('pages by 25, most recent first', async () => {
    for (let i = 0; i < 26; i++) await makeContact({ name: `${PREFIX}page-${String(i).padStart(2, '0')}` })
    const first = await query(ownerCtx, { query: `${PREFIX}page-` })
    expect(first.rows).toHaveLength(25)
    expect(first.totalPages).toBe(2)
    expect(first.rows[0]?.name).toBe(`${PREFIX}page-25`)
    const second = await query(ownerCtx, { page: 2, query: `${PREFIX}page-` })
    expect(second.page).toBe(2)
    expect(second.rows.map((r) => r.name)).toEqual([`${PREFIX}page-00`])
  })

  it('a page past the end gives the last page, never an empty page of a tab with rows', async () => {
    // The 26 contacts of the previous test: two pages.
    const past = await query(ownerCtx, { page: 99, query: `${PREFIX}page-` })
    expect(past.totalPages).toBe(2)
    expect(past.page).toBe(past.totalPages)
    expect(past.rows.map((r) => r.name)).toEqual([`${PREFIX}page-00`])

    const empty = await query(ownerCtx, { page: 99, query: `${PREFIX}no-such-contact` })
    expect(empty.rows).toEqual([])
    expect(empty.page).toBe(1)
    expect(empty.totalPages).toBe(1)
  })

  it('waitingSince is the date of the last history line', async () => {
    const contact = await makeContact({ status: 'new' })
    await payload.update({ collection: 'contacts', data: { status: 'contacted' }, id: contact.id })
    const stored = await payload.findByID({ collection: 'contacts', depth: 0, id: contact.id })
    const row = (await query(ownerCtx, { query: contact.name ?? '' })).rows[0]
    expect(stored.history).toHaveLength(2)
    expect(row?.waitingSince).toBe(stored.history?.at(-1)?.at)
    expect(row?.waitingSince).not.toBe(stored.createdAt)
  })

  it('returns the open contact in full, with notes and history, and null for one that does not exist', async () => {
    const contact = await makeContact({ message: 'Hola', status: 'new' })
    const token = await tokenOf(member)
    await api(`/contacts/${contact.id}/notes`, { body: JSON.stringify({ body: 'Called' }), method: 'POST', token })
    await payload.update({ collection: 'contacts', data: { status: 'contacted' }, id: contact.id, overrideAccess: false, user: asUser(member) })
    const data = await query(ownerCtx, { selectedId: contact.id })
    expect(data.selected?.message).toBe('Hola')
    expect(data.selected?.notes.map((n) => [n.body, n.author])).toEqual([['Called', 'Marc Exemple']])
    expect(data.selected?.history.map((h) => [h.from, h.to, h.by])).toEqual([
      [null, 'new', null],
      ['new', 'contacted', 'Marc Exemple'],
    ])
    expect((await query(ownerCtx, { selectedId: 2_000_000_000 })).selected).toBeNull()
  })

  it('a missing id and an unreadable one give no selection, any other failure is rethrown', async () => {
    const contact = await makeContact()
    expect((await query(ownerCtx, { selectedId: 2_000_000_000 })).selected).toBeNull()
    // Every team role reads every contact, so an unreadable one can only be simulated with the engine's own error.
    const denied = vi.spyOn(payload, 'findByID').mockRejectedValueOnce(new Forbidden())
    try {
      expect((await query(ownerCtx, { selectedId: contact.id })).selected).toBeNull()
    } finally {
      denied.mockRestore()
    }
    const spy = vi.spyOn(payload, 'findByID').mockRejectedValueOnce(new Error('adapter down'))
    try {
      await expect(query(ownerCtx, { selectedId: contact.id })).rejects.toThrow('adapter down')
    } finally {
      spy.mockRestore()
    }
  })

  it('canDelete follows the delete access: owner and superadmin yes, member no', async () => {
    const contact = await makeContact()
    expect((await query(ownerCtx, { selectedId: contact.id })).selected?.canDelete).toBe(true)
    expect((await query(superCtx, { selectedId: contact.id })).selected?.canDelete).toBe(true)
    expect((await query(memberCtx, { selectedId: contact.id })).selected?.canDelete).toBe(false)
  })
})

describe('people in the agenda', () => {
  it('shows every team caller who handles a contact, even a colleague they cannot read as a user', async () => {
    const contact = await makeContact({ assignee: owner.id })
    const row = (await query(memberCtx, { query: contact.name ?? '' })).rows[0]
    expect(row?.assignee).toEqual({ id: owner.id, name: 'Olga Prova' })
    // The member cannot read the owner's user document: that is why the readers resolve names themselves.
    await expect(
      payload.findByID({ collection: 'users', id: owner.id, overrideAccess: false, user: asUser(member) }),
    ).rejects.toThrow()
  })

  it('lists the owners and members as the team for every caller, never a superadmin', async () => {
    for (const ctx of [ownerCtx, memberCtx, superCtx]) {
      const { team } = await query(ctx)
      const ids = team.map((t) => t.id)
      expect(ids).toEqual(expect.arrayContaining([owner.id, member.id, unnamed.id]))
      expect(ids).not.toContain(superadmin.id)
      for (const person of team) expect(Object.keys(person).sort()).toEqual(['id', 'name'])
    }
  })

  it('a user without a name has the empty name, never the email', async () => {
    const contact = await makeContact({ assignee: unnamed.id })
    const data = await query(ownerCtx, { query: contact.name ?? '' })
    expect(data.rows[0]?.assignee).toEqual({ id: unnamed.id, name: '' })
    expect(data.team.find((t) => t.id === unnamed.id)).toEqual({ id: unnamed.id, name: '' })
    expect(JSON.stringify(data)).not.toContain(unnamed.email)
  })

  it('a contact assigned to a superadmin reads as unassigned, and a superadmin author is "Subur"', async () => {
    const contact = await makeContact({ assignee: superadmin.id, status: 'new' })
    await payload.update({ collection: 'contacts', data: { status: 'contacted' }, id: contact.id, user: asUser(superadmin) })
    await payload.update({ collection: 'contacts', data: { notes: [{ body: 'From the agency' }] } as never, id: contact.id, user: asUser(superadmin) })
    for (const ctx of [ownerCtx, memberCtx]) {
      const data = await query(ctx, { selectedId: contact.id })
      expect(data.selected?.assignee).toBeNull()
      expect(data.selected?.notes[0]?.author).toBe('Subur')
      expect(data.selected?.history.at(-1)?.by).toBe('Subur')
      const text = JSON.stringify(data)
      expect(text).not.toContain('Agent Secret')
      expect(text).not.toContain(superadmin.email)
    }
  })

  it('never carries an email outside the contacts themselves', async () => {
    const contact = await makeContact({ assignee: member.id })
    const text = JSON.stringify(await query(ownerCtx, { query: contact.name ?? '', selectedId: contact.id }))
    for (const user of [owner, member, unnamed, superadmin]) expect(text).not.toContain(user.email)
  })
})

describe('sidebar badge', () => {
  it('counts the new contacts the caller can read', async () => {
    const before = await countNewContacts(memberCtx)
    await makeContact({ status: 'new' })
    await makeContact({ status: 'contacted' })
    expect(await countNewContacts(memberCtx)).toBe(before + 1)
    expect(await countNewContacts(ownerCtx)).toBe(before + 1)
  })
})

describe('home data', () => {
  it('the home carries the web figures and no service card', async () => {
    const home = await getHomeData(ownerCtx)
    expect(Object.keys(home).sort()).toEqual(['activity', 'byStatus', 'contacts', 'recentPages', 'today', 'todayTotal', 'userName', 'web'])
    expect(home.web).toEqual({ state: 'disconnected' }) // the fixture app is not the demo
    expect(home.byStatus).toEqual({
      contacted: expect.any(Number),
      lost: expect.any(Number),
      new: expect.any(Number),
      quoted: expect.any(Number),
      won: expect.any(Number),
    })
  })

  it('reads the team once per home, for the rows of today and the activity alike', async () => {
    const find = vi.spyOn(payload, 'find')
    try {
      await getHomeData(ownerCtx)
      // The team and the superadmins: one read of the people.
      expect(find.mock.calls.filter(([args]) => args.collection === 'users')).toHaveLength(2)
    } finally {
      find.mockRestore()
    }
  })

  it('counts every contact due today, past the rows the list carries', async () => {
    const before = await getHomeData(ownerCtx)
    expect(before.todayTotal).toBeGreaterThanOrEqual(before.today.length)
    const added = Math.max(0, TODAY_LIMIT - before.todayTotal) + 3
    for (let i = 0; i < added; i++) await makeContact({ status: 'new' })
    const home = await getHomeData(ownerCtx)
    expect(home.today).toHaveLength(TODAY_LIMIT)
    expect(home.todayTotal).toBe(before.todayTotal + added)
    expect(home.todayTotal).toBeGreaterThan(TODAY_LIMIT)
  })

  it('counts what is there now and the last 28 days', async () => {
    const base = await getHomeData(ownerCtx)
    const later = await getHomeData(ctxOf(owner, new Date(Date.now() + 30 * 24 * 3600 * 1000)))
    const mine = await makeContact({ channel: 'form', status: 'new' })
    await makeContact({ channel: 'phone', status: 'quoted' })
    const home: HomeData = await getHomeData(ctxOf(owner, new Date()))
    expect(home.contacts.todo).toBe(base.contacts.todo + 1)
    expect(home.byStatus.new).toBe(base.byStatus.new + 1)
    expect(home.byStatus.quoted).toBe(base.byStatus.quoted + 1)
    expect(home.contacts.received28d).toBe(base.contacts.received28d + 2)
    expect(home.contacts.viaForm28d).toBe(base.contacts.viaForm28d + 1)
    expect(later.contacts.received28d).toBe(0) // contacts created before the window are not counted
    expect(home.activity.some((item) => item.contactId === mine.id && item.kind === 'arrived')).toBe(true)
  })

  it('lists the recently edited pages with the admin route from the config', async () => {
    const page = await payload.create({ collection: 'pages', data: { layout: [{ blockType: 'note', text: 'x', title: 'x' }], slug: `${PREFIX}page`, title: `${PREFIX}Pàgina` }, draft: false })
    try {
      const home = await getHomeData(ownerCtx)
      const route = payload.config.routes.admin
      const found = home.recentPages.find((p) => p.id === page.id)
      expect(found?.href).toBe(`${route === '/' ? '' : route}/collections/pages/${page.id}`)
    } finally {
      await payload.delete({ collection: 'pages', id: page.id })
    }
  })

  it('userName is the caller\'s own name, or empty when there is none, never the email', async () => {
    expect((await getHomeData(ownerCtx)).userName).toBe('Olga Prova')
    const home = await getHomeData(ctxOf(unnamed))
    expect(home.userName).toBe('')
    expect(JSON.stringify(home)).not.toContain(unnamed.email)
    expect((await getHomeData({ ...ctxOf(owner), user: { ...ownerCtx.user, name: '   ' } })).userName).toBe('')
  })

  it('names the people in the activity and never exposes an email', async () => {
    const mover = await makeContact({ name: `${PREFIX}moved` })
    await payload.update({ collection: 'contacts', data: { status: 'contacted' }, id: mover.id, overrideAccess: false, user: asUser(owner) })
    const home = await getHomeData(ownerCtx)
    const moved = home.activity.find((item) => item.kind === 'moved' && item.contactId === mover.id)
    expect(moved).toMatchObject({ by: 'Olga Prova', contactName: `${PREFIX}moved`, from: 'new', to: 'contacted' })
    expect(JSON.stringify(home.activity)).not.toContain('@')
  })
})

describe('home data: windows and names', () => {
  it('counts the 28 Madrid calendar days ending today, not a rolling 28 x 24 hours', async () => {
    const now = new Date('2026-06-10T10:00:00Z') // Madrid summer: the window starts on 2026-05-14 at 22:00Z the day before
    const base = await getHomeData(ctxOf(owner, now))
    await makeContact({ channel: 'form', createdAt: '2026-05-13T21:30:00.000Z' } as never) // 23:30 on the 13th in Madrid: outside
    await makeContact({ channel: 'form', createdAt: '2026-05-13T22:30:00.000Z' } as never) // 00:30 on the 14th in Madrid: inside
    const home = await getHomeData(ctxOf(owner, now))
    expect(home.contacts.received28d).toBe(base.contacts.received28d + 1)
    expect(home.contacts.viaForm28d).toBe(base.contacts.viaForm28d + 1)
  })

  it('gives null, never an empty string, for the person of an activity line who has no name', async () => {
    const contact = await makeContact({ name: `${PREFIX}by-nameless` })
    await payload.update({ collection: 'contacts', data: { status: 'contacted' }, id: contact.id, overrideAccess: false, user: asUser(unnamed) })
    const item = (await getHomeData(ownerCtx)).activity.find((a) => a.kind === 'moved' && a.contactId === contact.id)
    expect(item).toBeDefined()
    expect(item?.by).toBeNull()
  })
})

describe('agenda summary data', () => {
  it('reads with the caller\'s access: the member gets the counts and the weekly total, a caller without access gets nothing', async () => {
    const now = new Date()
    const base = await getAgendaSummary(ctxOf(member, now))
    await makeContact({ status: 'new' })
    await makeContact({ status: 'quoted' })
    await makeContact({ status: 'quoted' })
    const summary = await getAgendaSummary(ctxOf(member, now))
    expect(summary.byStatus.new).toBe(base.byStatus.new + 1)
    expect(summary.byStatus.quoted).toBe(base.byStatus.quoted + 2)
    expect(summary.figures.todo).toBe(summary.byStatus.new)
    expect(summary.weekly).toHaveLength(12)
    expect(summary.weekly.at(-1)?.inProgress).toBe(true)
    expect(summary.weekly.reduce((sum, w) => sum + w.count, 0)).toBe(base.weekly.reduce((sum, w) => sum + w.count, 0) + 3)
    expect(summary.byChannel.phone).toBe(base.byChannel.phone + 3)
    expect(JSON.stringify(summary)).not.toContain('@')
    const stranger = { ...ctxOf(member, now), user: { ...ctxOf(member).user, role: 'visitor' as never } }
    await expect(getAgendaSummary(stranger)).rejects.toThrow()
  })

  it('a move undone at once leaves the figures, the activity and the waiting time as they were', async () => {
    const contact = await makeContact({ channel: 'form', status: 'new' }, member)
    const moveAs = (status: ContactStatus) =>
      payload.update({ collection: 'contacts', data: { status }, id: contact.id, overrideAccess: false, user: asUser(member) })
    const rowOf = async () => (await query(ownerCtx, { query: contact.name ?? '' })).rows[0]
    const before = await getAgendaSummary(ctxOf(member))
    const waitingBefore = (await rowOf())?.waitingSince

    await moveAs('won')
    const moved = await getAgendaSummary(ctxOf(member))
    expect(moved.funnel.won).toBe(before.funnel.won + 1)
    expect(moved.response.answered).toBe(before.response.answered + 1)
    expect(moved.activity[0]).toMatchObject({ contactId: contact.id, kind: 'moved', to: 'won' })

    await moveAs('new')
    expect(await getAgendaSummary(ctxOf(member))).toEqual(before)
    expect((await rowOf())?.waitingSince).toBe(waitingBefore)
  })
})

describe('service data', () => {
  it('returns the plan, languages and limit to an owner and a superadmin, and nothing else', async () => {
    const subscription = await payload.findGlobal({ depth: 0, slug: 'subscription' })
    for (const ctx of [ownerCtx, superCtx]) {
      const data = await getServiceData(ctx, OPTIONS)
      expect(data).toEqual({
        activeLocales: subscription.activeLocales,
        maxLanguages: subscription.maxLanguages,
        plan: subscription.plan,
        supportEmail: OPTIONS.supportEmail,
      })
    }
  })
})

describe('team data', () => {
  it('rejects a member before any query', async () => {
    await expect(getTeamData(memberCtx)).rejects.toThrow()
  })

  it('the team list never contains a superadmin but reports maintenance access', async () => {
    const data = await getTeamData(ownerCtx)
    expect(data.members.map((m) => m.id)).toEqual(expect.arrayContaining([owner.id, member.id, unnamed.id]))
    expect(data.members.map((m) => m.id)).not.toContain(superadmin.id)
    expect(JSON.stringify(data)).not.toContain(superadmin.email)
    expect(data.hasMaintenanceAccess).toBe(true)
    expect(data.members.find((m) => m.id === owner.id)).toEqual({
      email: owner.email,
      id: owner.id,
      isSelf: true,
      name: 'Olga Prova',
      role: 'admin',
    })
    expect(data.members.find((m) => m.id === member.id)?.isSelf).toBe(false)
    expect(data.members.find((m) => m.id === unnamed.id)?.name).toBe('')
  })

  it('a new link can reach a team member only by email, or through the agency', async () => {
    // The fixture site has no outgoing email: an owner is not offered the action, the agency is.
    expect((await getTeamData(ownerCtx)).canResend).toBe(false)
    expect((await getTeamData(superCtx)).canResend).toBe(true)
    vi.stubEnv('RESEND_API_KEY', 're_test')
    vi.stubEnv('EMAIL_FROM_ADDRESS', 'web@subur.dev')
    try {
      expect((await getTeamData(ownerCtx)).canResend).toBe(true)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('a superadmin caller still does not get superadmins in the list', async () => {
    const data = await getTeamData(superCtx)
    expect(data.members.every((m) => m.role === 'admin' || m.role === 'member')).toBe(true)
    expect(data.members.map((m) => m.id)).not.toContain(superadmin.id)
  })
})

describe('fixtures', () => {
  it('cover empty states, every status, a nameless contact, a long message and assigned and unassigned contacts', () => {
    expect(emptyContacts.rows).toEqual([])
    expect(emptyHome.today).toEqual([])
    expect(new Set(fullContacts.rows.map((r) => r.status))).toEqual(new Set(['new', 'contacted', 'quoted', 'won', 'lost']))
    expect(fullContacts.rows.some((r) => r.name === null)).toBe(true)
    expect(fullContacts.rows.some((r) => r.assignee === null)).toBe(true)
    expect(fullContacts.rows.some((r) => r.assignee !== null)).toBe(true)
    expect((fullContacts.selected?.message ?? '').length).toBeGreaterThan(1500)
    expect(fullHome.today.length).toBeGreaterThan(0)
    expect(serviceFixture.plan).toBeDefined()
    expect(teamFixture.members.length).toBeGreaterThan(0)
    const text = JSON.stringify([fullContacts, fullHome, serviceFixture, teamFixture])
    expect(text.match(/@[a-z.]+/g)?.every((d) => d.endsWith('.example'))).toBe(true)
  })
})
