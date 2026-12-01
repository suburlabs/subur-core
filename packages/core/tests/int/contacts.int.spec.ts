// @vitest-environment node
// Signing in issues a JWT: under jsdom the token library rejects the claims object (see teamAccess.int.spec.ts).
import config from '../fixtures/app/src/payload.config.js'
import { sql } from '@payloadcms/db-postgres'
import { APIError, getPayload, handleEndpoints, type Payload, ValidationError } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { REVERT_WINDOW_MS } from '../../src/collections/Contacts/hooks/recordHistory.js'
import { paragraph, richText } from '../../src/seed/helpers.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import type { Contact, Form, FormSubmission, User } from '../../src/types/subur-types.js'

type Role = User['role']
type ContactInput = Partial<Omit<Contact, 'id' | 'createdAt' | 'updatedAt'>>

const PASSWORD = 'contacts-password'
const PREFIX = 't5-contacts-'
const IDENTITY_MESSAGES = Object.values(panelStrings).map((strings) => strings.contactNeedsIdentity)
const ASSIGNEE_MESSAGES = Object.values(panelStrings).map((strings) => strings.contactAssigneeNotTeam)

/** The engine's form requires a confirmation; the tests never show it. */
const confirmation = { confirmationMessage: richText(paragraph('Gràcies')), confirmationType: 'message' as const }

let payload: Payload
let sequence = 0
const contactIds: number[] = []
const formIds: number[] = []

const asUser = (doc: User) => ({ ...doc, collection: 'users' as const })

const make = async (role: Role, tag: string): Promise<User> => {
  sequence += 1
  return payload.create({
    collection: 'users',
    data: { email: `${PREFIX}${tag}-${sequence}@subur.dev`, name: tag, password: PASSWORD, role },
  })
}

const makeForm = async (fields: NonNullable<Form['fields']>): Promise<Form> => {
  sequence += 1
  const form = await payload.create({
    collection: 'forms',
    data: { ...confirmation, fields, title: `${PREFIX}form-${sequence}` },
  })
  formIds.push(form.id)
  return form
}

const contactForm = () =>
  makeForm([
    { blockType: 'text', label: 'Nom', name: 'nom' },
    { blockType: 'email', label: 'Correu', name: 'email' },
    { blockType: 'textarea', label: 'Missatge', name: 'missatge' },
    { blockType: 'checkbox', label: 'Privacitat', name: 'privacitat' },
  ])

const submit = (form: Form, submissionData: { field: string; value: string }[], context = {}) =>
  payload.create({ collection: 'form-submissions', context, data: { form: form.id, submissionData } })

const contactOf = async (submission: FormSubmission): Promise<Contact | undefined> => {
  const { docs } = await payload.find({
    collection: 'contacts',
    depth: 0,
    where: { submission: { equals: submission.id } },
  })
  if (docs[0]) contactIds.push(docs[0].id)
  return docs[0]
}

const createAs = async (actor: User, data: ContactInput): Promise<Contact> => {
  const doc = await payload.create({
    collection: 'contacts',
    data: { channel: 'phone', ...data } as never,
    depth: 0,
    overrideAccess: false,
    user: asUser(actor),
  })
  contactIds.push(doc.id)
  return doc
}

const updateAs = (actor: User, id: number, data: ContactInput) =>
  payload.update({ collection: 'contacts', data: data as never, depth: 0, id, overrideAccess: false, user: asUser(actor) })

const reload = (id: number) => payload.findByID({ collection: 'contacts', depth: 0, id })

const api = (path: string, init: RequestInit & { token?: string } = {}) => {
  const { token, ...rest } = init
  const headers = new Headers(rest.headers)
  if (token) headers.set('Authorization', `JWT ${token}`)
  if (rest.body) headers.set('Content-Type', 'application/json')
  return handleEndpoints({ config, request: new Request(`http://localhost:3000/api${path}`, { ...rest, headers }) })
}

const tokens = new Map<number, string>()
const tokenOf = async (user: User): Promise<string> => {
  const cached = tokens.get(user.id)
  if (cached) return cached
  const { token } = await payload.login({ collection: 'users', data: { email: user.email, password: PASSWORD } })
  if (!token) throw new Error('Login returned no token')
  tokens.set(user.id, token)
  return token
}

const postNote = async (contactId: number, body: unknown, token?: string) =>
  api(`/contacts/${contactId}/notes`, { body: JSON.stringify(body), method: 'POST', token })

const idOf = (value: unknown): unknown =>
  value !== null && typeof value === 'object' && 'id' in value ? (value as { id: unknown }).id : value

let superadmin: User
let owner: User
let member: User

beforeAll(async () => {
  payload = await getPayload({ config })
  superadmin = await make('superadmin', 'super')
  owner = await make('admin', 'owner')
  member = await make('member', 'member')
})

afterAll(async () => {
  for (const id of contactIds) await payload.delete({ collection: 'contacts', id }).catch(() => undefined)
  await payload.delete({ collection: 'form-submissions', where: { form: { in: formIds } } })
  await payload.delete({ collection: 'forms', where: { id: { in: formIds } } })
  const { docs } = await payload.find({
    collection: 'users',
    depth: 0,
    limit: 0,
    pagination: false,
    where: { email: { like: PREFIX } },
  })
  for (const doc of docs) await payload.delete({ collection: 'users', id: doc.id })
})

describe('contacts from form submissions', () => {
  it('a submission creates a new contact linked to it', async () => {
    const form = await contactForm()
    const submission = await submit(form, [
      { field: 'nom', value: 'Ada Prova' },
      { field: 'email', value: 'ada@prova.example' },
      { field: 'missatge', value: 'Hola' },
      { field: 'privacitat', value: 'true' },
    ])
    const contact = await contactOf(submission)
    expect(contact).toMatchObject({
      assignee: null,
      channel: 'form',
      email: 'ada@prova.example',
      message: 'Hola',
      name: 'Ada Prova',
      phone: null,
      status: 'new',
      submission: submission.id,
    })
    expect(contact?.history?.map((h) => [h.from ?? null, h.to, idOf(h.by) ?? null])).toEqual([[null, 'new', null]])
  })

  it('a public submission over REST creates the contact too', async () => {
    const form = await contactForm()
    const res = await api('/form-submissions', {
      body: JSON.stringify({ form: form.id, submissionData: [{ field: 'email', value: 'public@prova.example' }] }),
      method: 'POST',
    })
    expect(res.status).toBe(201)
    const { doc } = (await res.json()) as { doc: FormSubmission }
    expect(await contactOf(doc)).toMatchObject({ email: 'public@prova.example', status: 'new' })
  })

  it('a submission with no identity still creates the contact', async () => {
    const form = await makeForm([{ blockType: 'textarea', label: 'Missatge', name: 'missatge' }])
    const submission = await submit(form, [{ field: 'missatge', value: 'Només text' }])
    expect(await contactOf(submission)).toMatchObject({
      email: null,
      message: 'Només text',
      name: null,
      phone: null,
      status: 'new',
    })
  })

  it('a submission created with skipContact creates no contact', async () => {
    const form = await contactForm()
    const submission = await submit(form, [{ field: 'nom', value: 'Ada Prova' }], { skipContact: true })
    expect(await contactOf(submission)).toBeUndefined()
  })
})

describe('contact rules', () => {
  it('a manual contact needs a name, an email or a phone', async () => {
    await expect(createAs(member, { channel: 'phone' })).rejects.toThrow()
    const blank = await createAs(member, { channel: 'phone', name: '  ' }).catch((error: unknown) => error)
    expect(blank).toBeInstanceOf(APIError)
    expect(IDENTITY_MESSAGES).toContain((blank as Error).message)

    expect(await createAs(member, { channel: 'phone', phone: '600 000 000' })).toMatchObject({ status: 'new' })
    expect(await createAs(owner, { channel: 'whatsapp', name: 'Ada Prova' })).toMatchObject({ channel: 'whatsapp' })
    expect(await createAs(superadmin, { channel: 'email', email: 'ada@prova.example' })).toMatchObject({
      channel: 'email',
    })
  })

  it('over REST the identity message follows the panel language', async () => {
    const res = await api('/contacts', {
      body: JSON.stringify({ channel: 'phone' }),
      headers: { 'Accept-Language': 'es' },
      method: 'POST',
      token: await tokenOf(member),
    })
    expect(res.status).toBe(400)
    expect(JSON.stringify(await res.json())).toContain(panelStrings.es.contactNeedsIdentity)
  })

  it('every status change is recorded with who and when', async () => {
    const created = await createAs(member, { name: 'Ada Prova' })
    const before = Date.now()
    await updateAs(owner, created.id, { message: 'Sense canvi d’estat' })
    const doc = await updateAs(member, created.id, { status: 'contacted' })
    expect(doc.history?.map((h) => [h.from ?? null, h.to])).toEqual([
      [null, 'new'],
      ['new', 'contacted'],
    ])
    expect(doc.history?.map((h) => idOf(h.by))).toEqual([member.id, member.id])
    const at = new Date(doc.history!.at(-1)!.at).getTime()
    expect(at).toBeGreaterThanOrEqual(before - 1000)
    expect(at).toBeLessThanOrEqual(Date.now() + 1000)

    const again = await updateAs(owner, created.id, { status: 'quoted' })
    expect(again.history?.map((h) => [h.from ?? null, h.to, idOf(h.by)])).toEqual([
      [null, 'new', member.id],
      ['new', 'contacted', member.id],
      ['contacted', 'quoted', owner.id],
    ])
  })

  describe('a move reverted at once by the same person leaves no trace', () => {
    const lines = (doc: Contact) => (doc.history ?? []).map((h) => [h.from ?? null, h.to, idOf(h.by) ?? null])
    /** Moves the last history line `ms` into the past, as if it had been written then. */
    const age = async (doc: Contact, ms: number) => {
      const last = doc.history!.at(-1)!
      await payload.db.drizzle.execute(sql`UPDATE contacts_history SET at = ${new Date(Date.parse(last.at) - ms).toISOString()} WHERE id = ${last.id!}`)
      return reload(doc.id)
    }

    it('within the window the reverse of the last move removes it: the history is the one before the move', async () => {
      expect(REVERT_WINDOW_MS).toBe(2 * 60_000)
      const created = await createAs(member, { name: 'Ada Prova' })
      const moved = await updateAs(member, created.id, { status: 'won' })
      expect(lines(moved)).toEqual([
        [null, 'new', member.id],
        ['new', 'won', member.id],
      ])
      // Just inside the window.
      await age(moved, REVERT_WINDOW_MS - 5_000)
      const undone = await updateAs(member, created.id, { status: 'new' })
      expect(undone.status).toBe('new')
      expect(undone.history).toEqual(created.history)
      expect(await reload(created.id)).toMatchObject({ history: created.history, status: 'new' })
    })

    it('a reverse by someone else is a new move, and so is one after the window', async () => {
      const byOther = await createAs(member, { name: 'Ada Prova' })
      await updateAs(member, byOther.id, { status: 'contacted' })
      expect(lines(await updateAs(owner, byOther.id, { status: 'new' }))).toEqual([
        [null, 'new', member.id],
        ['new', 'contacted', member.id],
        ['contacted', 'new', owner.id],
      ])

      const late = await createAs(member, { name: 'Ada Prova' })
      await age(await updateAs(member, late.id, { status: 'contacted' }), REVERT_WINDOW_MS + 5_000)
      expect(lines(await updateAs(member, late.id, { status: 'new' }))).toEqual([
        [null, 'new', member.id],
        ['new', 'contacted', member.id],
        ['contacted', 'new', member.id],
      ])
    })

    it('only the last move is reverted, and only by its exact reverse', async () => {
      const created = await createAs(member, { name: 'Ada Prova' })
      const first = await updateAs(member, created.id, { status: 'contacted' })
      await updateAs(member, created.id, { status: 'quoted' })
      // quoted -> new does not reverse contacted -> quoted.
      const other = await createAs(member, { name: 'Ada Prova' })
      await updateAs(member, other.id, { status: 'contacted' })
      await updateAs(member, other.id, { status: 'quoted' })
      expect(lines(await updateAs(member, other.id, { status: 'new' }))).toHaveLength(4)

      const undone = await updateAs(member, created.id, { status: 'contacted' })
      expect(undone.history).toEqual(first.history)
      // A second reverse is the reverse of the line now last.
      expect((await updateAs(member, created.id, { status: 'new' })).history).toEqual(created.history)
    })

    it('never removes the first line of a history', async () => {
      // A history whose only line is a move, as an upgrade can leave it: reversing it still appends.
      const created = await createAs(member, { name: 'Ada Prova', status: 'contacted' })
      await payload.db.drizzle.execute(sql`UPDATE contacts_history SET "from" = 'new' WHERE id = ${created.history![0]!.id!}`)
      expect(lines(await reload(created.id))).toEqual([['new', 'contacted', member.id]])
      expect(lines(await updateAs(member, created.id, { status: 'new' }))).toEqual([
        ['new', 'contacted', member.id],
        ['contacted', 'new', member.id],
      ])
    })

    it('a change made without a user is never taken for a reverse', async () => {
      const created = await createAs(member, { name: 'Ada Prova' })
      await payload.update({ collection: 'contacts', data: { status: 'contacted' }, id: created.id })
      const back = await payload.update({ collection: 'contacts', data: { status: 'new' }, depth: 0, id: created.id })
      expect(lines(back)).toEqual([
        [null, 'new', member.id],
        ['new', 'contacted', null],
        ['contacted', 'new', null],
      ])
    })
  })

  it('clients cannot write history, notes or submission directly', async () => {
    const form = await contactForm()
    const foreign = await submit(form, [{ field: 'nom', value: 'Algú Altre' }], { skipContact: true })
    const forged = {
      history: [{ at: '2020-01-01T00:00:00.000Z', by: owner.id, from: 'won', to: 'lost' }],
      notes: [{ author: owner.id, body: 'Falsa', createdAt: '2020-01-01T00:00:00.000Z' }],
      submission: foreign.id,
    }

    for (const actor of [member, owner, superadmin]) {
      const token = await tokenOf(actor)
      const res = await api('/contacts', {
        body: JSON.stringify({ channel: 'phone', name: 'Ada Prova', ...forged }),
        method: 'POST',
        token,
      })
      expect(res.status).toBe(201)
      const { doc } = (await res.json()) as { doc: Contact }
      contactIds.push(doc.id)
      const created = await reload(doc.id)
      expect(created.notes ?? []).toEqual([])
      expect(created.submission ?? null).toBeNull()
      expect(created.history?.map((h) => [h.from ?? null, h.to])).toEqual([[null, 'new']])

      const patched = await api(`/contacts/${doc.id}`, { body: JSON.stringify(forged), method: 'PATCH', token })
      expect(patched.status).toBe(200)
      const after = await reload(doc.id)
      expect(after.notes ?? []).toEqual([])
      expect(after.submission ?? null).toBeNull()
      expect(after.history).toEqual(created.history)
    }
  })

  it('over GraphQL the public reads nothing and a member cannot set the submission', async () => {
    const { GRAPHQL_POST } = await import('@payloadcms/next/routes')
    const post = GRAPHQL_POST(config)
    const graphql = async (query: string, token?: string) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (token) headers.Authorization = `JWT ${token}`
      const res = await post(
        new Request('http://localhost:3000/api/graphql', { body: JSON.stringify({ query }), headers, method: 'POST' }),
      )
      return (await res.json()) as { data?: Record<string, unknown>; errors?: { message: string }[] }
    }

    const anonymous = await graphql('{ Contacts { docs { id name } } }')
    expect(anonymous.data?.Contacts ?? null).toBeNull()
    expect(anonymous.errors?.length).toBeGreaterThan(0)

    const form = await contactForm()
    const foreign = await submit(form, [{ field: 'nom', value: 'Algú Altre' }], { skipContact: true })
    const contact = await createAs(member, { name: 'Ada Prova' })
    const token = await tokenOf(member)
    const updated = await graphql(
      `mutation { updateContact(id: ${contact.id}, data: { name: "Ada", submission: ${foreign.id} }) { id name } }`,
      token,
    )
    expect(updated.errors).toBeUndefined()
    expect(updated.data?.updateContact).toMatchObject({ name: 'Ada' })
    expect((await reload(contact.id)).submission ?? null).toBeNull()

    const listed = await graphql('{ Contacts(limit: 0) { docs { id } } }', token)
    expect((listed.data?.Contacts as { docs: { id: number }[] }).docs.map((d) => d.id)).toContain(contact.id)
  })
})

describe('assignee', () => {
  const patch = async (actor: User, id: number, data: Record<string, unknown>, headers: HeadersInit = {}) =>
    api(`/contacts/${id}`, { body: JSON.stringify(data), headers, method: 'PATCH', token: await tokenOf(actor) })

  it('a member assigns another member or an owner, and clears the assignee', async () => {
    const colleague = await make('member', 'colleague')
    const contact = await createAs(member, { name: 'Ada Prova' })

    expect((await patch(member, contact.id, { assignee: colleague.id })).status).toBe(200)
    expect((await reload(contact.id)).assignee).toBe(colleague.id)
    expect((await patch(member, contact.id, { assignee: owner.id })).status).toBe(200)
    expect((await reload(contact.id)).assignee).toBe(owner.id)
    expect((await patch(member, contact.id, { assignee: null })).status).toBe(200)
    expect((await reload(contact.id)).assignee ?? null).toBeNull()

    const created = await createAs(member, { assignee: colleague.id, name: 'Bea Prova' })
    expect(created.assignee).toBe(colleague.id)
  })

  it('a superadmin, a missing id and a malformed id are rejected alike', async () => {
    const contact = await createAs(owner, { assignee: member.id, name: 'Ada Prova' })
    const headers = { 'Accept-Language': 'ca' }
    const responses = []
    for (const assignee of [superadmin.id, 999_999_999, 99_999_999_999, 'abc', -1, 1.5, { id: superadmin.id }]) {
      responses.push(await patch(member, contact.id, { assignee }, headers))
    }
    expect(responses.map((res) => res.status)).toEqual(responses.map(() => 400))
    const bodies = await Promise.all(responses.map((res) => res.json()))
    expect(JSON.stringify(bodies[0])).toContain(panelStrings.ca.contactAssigneeNotTeam)
    for (const body of bodies) expect(body).toEqual(bodies[0])
    expect((await reload(contact.id)).assignee).toBe(member.id)

    const created = await api('/contacts', {
      body: JSON.stringify({ assignee: superadmin.id, channel: 'phone', name: 'Ada Prova' }),
      headers,
      method: 'POST',
      token: await tokenOf(owner),
    })
    expect(created.status).toBe(400)
    expect(await created.json()).toEqual(bodies[0])
  })

  it('the local API with a user and GraphQL apply the same rule', async () => {
    const contact = await createAs(owner, { name: 'Ada Prova' })
    const error = await updateAs(owner, contact.id, { assignee: superadmin.id }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ValidationError)
    const details = (error as ValidationError).data as { errors: { message: string; path: string }[] }
    expect(details.errors.map((e) => e.path)).toEqual(['assignee'])
    expect(ASSIGNEE_MESSAGES).toContain(details.errors[0]!.message)

    const { GRAPHQL_POST } = await import('@payloadcms/next/routes')
    const res = await GRAPHQL_POST(config)(
      new Request('http://localhost:3000/api/graphql', {
        body: JSON.stringify({
          query: `mutation { updateContact(id: ${contact.id}, data: { assignee: ${superadmin.id} }) { id } }`,
        }),
        headers: { Authorization: `JWT ${await tokenOf(member)}`, 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    const result = (await res.json()) as { data?: { updateContact?: unknown }; errors?: unknown[] }
    expect(result.data?.updateContact ?? null).toBeNull()
    expect(result.errors?.length).toBeGreaterThan(0)
    expect((await reload(contact.id)).assignee ?? null).toBeNull()
  })

  it('an assignee later made superadmin does not lock the contact', async () => {
    const promoted = await make('member', 'promoted')
    const contact = await createAs(owner, { assignee: promoted.id, name: 'Ada Prova' })
    // The agency promotes the member: the local API without a user, as the seed and the boot do.
    await payload.update({ collection: 'users', data: { role: 'superadmin' }, id: promoted.id })
    try {
      const token = await tokenOf(member)
      expect((await api(`/contacts/${contact.id}`, { method: 'GET', token })).status).toBe(200)
      expect((await patch(member, contact.id, { status: 'contacted' })).status).toBe(200)
      expect((await patch(member, contact.id, { assignee: promoted.id, name: 'Ada' })).status).toBe(200)
      expect(await reload(contact.id)).toMatchObject({ assignee: promoted.id, name: 'Ada', status: 'contacted' })

      expect((await patch(member, contact.id, { assignee: null })).status).toBe(200)
      expect((await patch(member, contact.id, { assignee: promoted.id })).status).toBe(400)
    } finally {
      await payload.update({ collection: 'users', data: { role: 'member' }, id: promoted.id })
    }
  })

  it('the local API without a user is not limited', async () => {
    const contact = await payload.create({
      collection: 'contacts',
      data: { assignee: superadmin.id, channel: 'other', status: 'new' },
      depth: 0,
    })
    contactIds.push(contact.id)
    expect(contact.assignee).toBe(superadmin.id)
  })

  it('a team member submitting the public form opens an unassigned contact', async () => {
    const form = await contactForm()
    const res = await api('/form-submissions', {
      body: JSON.stringify({ form: form.id, submissionData: [{ field: 'nom', value: 'Ada Prova' }] }),
      method: 'POST',
      token: await tokenOf(member),
    })
    expect(res.status).toBe(201)
    const { doc } = (await res.json()) as { doc: FormSubmission }
    expect(await contactOf(doc)).toMatchObject({ assignee: null, name: 'Ada Prova', status: 'new' })
  })
})

describe('notes endpoint', () => {
  it('the notes endpoint appends a note signed by the caller', async () => {
    const contact = await createAs(owner, { name: 'Ada Prova' })
    const first = await postNote(contact.id, { author: owner.id, body: '  Trucat  ' }, await tokenOf(member))
    expect(first.status).toBe(200)
    const { id } = (await first.json()) as { id: string }

    const second = await postNote(contact.id, { body: 'Pressupost enviat' }, await tokenOf(owner))
    expect(second.status).toBe(200)

    const doc = await reload(contact.id)
    expect(doc.notes?.map((n) => [n.body, idOf(n.author)])).toEqual([
      ['Trucat', member.id],
      ['Pressupost enviat', owner.id],
    ])
    expect(doc.notes?.[0]?.id).toBe(id)
    expect(doc.notes?.[0]?.createdAt).toEqual(expect.any(String))
  })

  it('rejects a body that is not a non-empty string', async () => {
    const contact = await createAs(owner, { name: 'Ada Prova' })
    const token = await tokenOf(member)
    for (const body of [{}, { body: '' }, { body: '   ' }, { body: 42 }, { body: ['Trucat'] }, null, 'Trucat']) {
      expect((await postNote(contact.id, body, token)).status, JSON.stringify(body)).toBe(400)
    }
    const malformed = await api(`/contacts/${contact.id}/notes`, { body: '{ not json', method: 'POST', token })
    expect(malformed.status).toBe(400)
    const inCatalan = await api(`/contacts/${contact.id}/notes`, {
      body: JSON.stringify({ body: ' ' }),
      headers: { 'Accept-Language': 'ca' },
      method: 'POST',
      token,
    })
    expect(await inCatalan.json()).toEqual({ errors: [{ message: panelStrings.ca.contactNoteEmpty }] })
    expect((await reload(contact.id)).notes ?? []).toEqual([])
  })

  it('only the team adds notes, and only to contacts that exist', async () => {
    const contact = await createAs(owner, { name: 'Ada Prova' })
    expect((await postNote(contact.id, { body: 'Anònim' })).status).toBe(403)
    expect((await postNote(999_999_999, { body: 'Trucat' }, await tokenOf(member))).status).toBe(404)
    // An id that is not one (letters, a fraction, past the column's range) answers like a contact that does not exist.
    const missing = await postNote(999_999_999, { body: 'Trucat' }, await tokenOf(member))
    const notFound = await missing.json()
    for (const id of ['abc', '1.5', '2147483648', '99999999999999999999']) {
      const res = await api(`/contacts/${id}/notes`, { body: JSON.stringify({ body: 'Trucat' }), method: 'POST', token: await tokenOf(member) })
      expect(res.status, id).toBe(404)
      expect(await res.json(), id).toEqual(notFound)
    }
    expect((await postNote(contact.id, { body: 'Agència' }, await tokenOf(superadmin))).status).toBe(200)
    expect((await reload(contact.id)).notes?.map((n) => n.body)).toEqual(['Agència'])
  })

  it('simultaneous notes are all kept', async () => {
    const contact = await createAs(owner, { name: 'Ada Prova' })
    const token = await tokenOf(member)
    const responses = await Promise.all(['Un', 'Dos', 'Tres'].map((body) => postNote(contact.id, { body }, token)))
    expect(responses.map((res) => res.status)).toEqual([200, 200, 200])
    expect((await reload(contact.id)).notes?.map((n) => n.body).sort()).toEqual(['Dos', 'Tres', 'Un'])
  })
})

describe('contact access', () => {
  it('the team reads, creates and updates contacts', async () => {
    for (const actor of [member, owner, superadmin]) {
      const token = await tokenOf(actor)
      const created = await api('/contacts', {
        body: JSON.stringify({ channel: 'other', name: `Ada ${actor.role}` }),
        method: 'POST',
        token,
      })
      expect(created.status, actor.role).toBe(201)
      const { doc } = (await created.json()) as { doc: Contact }
      contactIds.push(doc.id)
      expect((await api(`/contacts/${doc.id}`, { method: 'GET', token })).status).toBe(200)
      const list = await api('/contacts?limit=0', { method: 'GET', token })
      expect(((await list.json()) as { docs: Contact[] }).docs.map((d) => d.id)).toContain(doc.id)
      const patched = await api(`/contacts/${doc.id}`, {
        body: JSON.stringify({ assignee: member.id, status: 'won' }),
        method: 'PATCH',
        token,
      })
      expect(patched.status).toBe(200)
      expect(await reload(doc.id)).toMatchObject({ assignee: member.id, status: 'won' })
    }
  })

  it('a member cannot delete; an owner can, and the submission goes with it', async () => {
    const form = await contactForm()
    const submission = await submit(form, [{ field: 'nom', value: 'Ada Prova' }])
    const contact = (await contactOf(submission))!

    const byMember = await api(`/contacts/${contact.id}`, { method: 'DELETE', token: await tokenOf(member) })
    expect(byMember.status).toBe(403)
    expect(await reload(contact.id)).toMatchObject({ id: contact.id })

    const byOwner = await api(`/contacts/${contact.id}`, { method: 'DELETE', token: await tokenOf(owner) })
    expect(byOwner.status).toBe(200)
    await expect(reload(contact.id)).rejects.toThrow()
    await expect(payload.findByID({ collection: 'form-submissions', id: submission.id })).rejects.toThrow()
  })

  it('a member cannot delete a submission over REST or GraphQL; the contact and the submission stay', async () => {
    const form = await contactForm()
    const submission = await submit(form, [{ field: 'nom', value: 'Ada Prova' }])
    const contact = (await contactOf(submission))!
    const token = await tokenOf(member)

    expect((await api(`/form-submissions/${submission.id}`, { method: 'DELETE', token })).status).toBe(403)
    expect((await api(`/form-submissions?where[id][equals]=${submission.id}`, { method: 'DELETE', token })).status).toBe(403)
    const { GRAPHQL_POST } = await import('@payloadcms/next/routes')
    const res = await GRAPHQL_POST(config)(
      new Request('http://localhost:3000/api/graphql', {
        body: JSON.stringify({ query: `mutation { deleteFormSubmission(id: ${submission.id}) { id } }` }),
        headers: { Authorization: `JWT ${token}`, 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    const result = (await res.json()) as { data?: { deleteFormSubmission?: unknown }; errors?: unknown[] }
    expect(result.errors?.length).toBeGreaterThan(0)
    expect(result.data?.deleteFormSubmission ?? null).toBeNull()

    expect(await payload.findByID({ collection: 'form-submissions', id: submission.id })).toMatchObject({ id: submission.id })
    expect(await reload(contact.id)).toMatchObject({ submission: submission.id })
  })

  it('the public form still creates a submission; reading needs a session and nobody updates one', async () => {
    const form = await contactForm()
    const created = await api('/form-submissions', {
      body: JSON.stringify({ form: form.id, submissionData: [{ field: 'nom', value: 'Ada Prova' }] }),
      method: 'POST',
    })
    expect(created.status).toBe(201)
    const { doc } = (await created.json()) as { doc: FormSubmission }
    await contactOf(doc)
    expect((await api(`/form-submissions/${doc.id}`, { method: 'GET' })).status).toBe(403)
    expect((await api(`/form-submissions/${doc.id}`, { method: 'GET', token: await tokenOf(member) })).status).toBe(200)
    const patched = await api(`/form-submissions/${doc.id}`, {
      body: JSON.stringify({ submissionData: [] }),
      method: 'PATCH',
      token: await tokenOf(owner),
    })
    expect(patched.status).toBe(403)
  })

  it('an owner deletes a submission and its contact goes with it', async () => {
    const form = await contactForm()
    const submission = await submit(form, [{ field: 'nom', value: 'Ada Prova' }])
    const contact = (await contactOf(submission))!

    const res = await api(`/form-submissions/${submission.id}`, { method: 'DELETE', token: await tokenOf(owner) })
    expect(res.status).toBe(200)
    await expect(payload.findByID({ collection: 'form-submissions', id: submission.id })).rejects.toThrow()
    await expect(reload(contact.id)).rejects.toThrow()
  })

  it('a superadmin deletes a submission that has no contact', async () => {
    const form = await contactForm()
    const submission = await submit(form, [{ field: 'nom', value: 'Ada Prova' }], { skipContact: true })
    const res = await api(`/form-submissions/${submission.id}`, { method: 'DELETE', token: await tokenOf(superadmin) })
    expect(res.status).toBe(200)
    await expect(payload.findByID({ collection: 'form-submissions', id: submission.id })).rejects.toThrow()
  })

  it('a bulk delete of submissions removes their contacts, and of contacts their submissions', async () => {
    const form = await contactForm()
    const submissions = [
      await submit(form, [{ field: 'nom', value: 'Ada Prova' }]),
      await submit(form, [{ field: 'nom', value: 'Bru Prova' }]),
      await submit(form, [{ field: 'nom', value: 'Cai Prova' }], { skipContact: true }),
    ]
    const contacts = await Promise.all(submissions.slice(0, 2).map(async (s) => (await contactOf(s))!))
    const token = await tokenOf(owner)

    const bulk = await api(`/form-submissions?where[id][in]=${submissions.map((s) => s.id).join(',')}`, {
      method: 'DELETE',
      token,
    })
    expect(bulk.status).toBe(200)
    expect(((await bulk.json()) as { errors: unknown[] }).errors).toEqual([])
    for (const s of submissions) await expect(payload.findByID({ collection: 'form-submissions', id: s.id })).rejects.toThrow()
    for (const c of contacts) await expect(reload(c.id)).rejects.toThrow()

    const others = [
      await submit(form, [{ field: 'nom', value: 'Dan Prova' }]),
      await submit(form, [{ field: 'nom', value: 'Eva Prova' }]),
    ]
    const otherContacts = await Promise.all(others.map(async (s) => (await contactOf(s))!))
    const byContacts = await api(`/contacts?where[id][in]=${otherContacts.map((c) => c.id).join(',')}`, {
      method: 'DELETE',
      token,
    })
    expect(byContacts.status).toBe(200)
    expect(((await byContacts.json()) as { errors: unknown[] }).errors).toEqual([])
    for (const s of others) await expect(payload.findByID({ collection: 'form-submissions', id: s.id })).rejects.toThrow()
    for (const c of otherContacts) await expect(reload(c.id)).rejects.toThrow()
  })

  it('deleting one side deletes the other once: nothing recurses', async () => {
    const form = await contactForm()
    const submission = await submit(form, [{ field: 'nom', value: 'Ada Prova' }])
    const contact = (await contactOf(submission))!
    const second = await submit(form, [{ field: 'nom', value: 'Bru Prova' }])
    const secondContact = (await contactOf(second))!
    const deletes: string[] = []
    const original = payload.delete.bind(payload)
    const spy = vi.spyOn(payload, 'delete').mockImplementation(((args: { collection: string }) => {
      deletes.push(args.collection)
      return original(args as never)
    }) as never)
    try {
      await payload.delete({ collection: 'form-submissions', id: submission.id })
      expect(deletes).toEqual(['form-submissions', 'contacts'])
      deletes.length = 0
      await payload.delete({ collection: 'contacts', id: secondContact.id })
      expect(deletes).toEqual(['contacts', 'form-submissions'])
    } finally {
      spy.mockRestore()
    }
    await expect(reload(contact.id)).rejects.toThrow()
    await expect(payload.findByID({ collection: 'form-submissions', id: second.id })).rejects.toThrow()
  })

  it('a superadmin can delete a contact', async () => {
    const contact = await createAs(owner, { name: 'Ada Prova' })
    const res = await api(`/contacts/${contact.id}`, { method: 'DELETE', token: await tokenOf(superadmin) })
    expect(res.status).toBe(200)
    await expect(reload(contact.id)).rejects.toThrow()
  })

  it('the public cannot read or create contacts', async () => {
    const contact = await createAs(owner, { name: 'Ada Prova' })
    expect((await api('/contacts', { method: 'GET' })).status).toBe(403)
    expect((await api(`/contacts/${contact.id}`, { method: 'GET' })).status).toBe(403)
    expect((await api('/contacts', { body: JSON.stringify({ channel: 'phone', name: 'Ada' }), method: 'POST' })).status).toBe(
      403,
    )
    expect((await api(`/contacts/${contact.id}`, { body: JSON.stringify({ name: 'X' }), method: 'PATCH' })).status).toBe(
      403,
    )
    expect((await api(`/contacts/${contact.id}`, { method: 'DELETE' })).status).toBe(403)
    expect(await reload(contact.id)).toMatchObject({ name: 'Ada Prova' })
  })

  it("the engine's own list is hidden from everyone but superadmins", () => {
    const hidden = payload.collections.contacts.config.admin.hidden as (args: { user: unknown }) => boolean
    expect(hidden({ user: { role: 'superadmin' } })).toBe(false)
    for (const role of ['admin', 'member']) expect(hidden({ user: { role } }), role).toBe(true)
  })

  it('removing a user keeps the contact, unassigned, and keeps the note unsigned', async () => {
    const leaving = await make('member', 'leaving')
    const contact = await createAs(owner, { assignee: leaving.id, name: 'Ada Prova' })
    expect((await postNote(contact.id, { body: 'Trucat' }, await tokenOf(leaving))).status).toBe(200)
    await updateAs(leaving, contact.id, { status: 'contacted' })

    const res = await api(`/users/${leaving.id}`, { method: 'DELETE', token: await tokenOf(owner) })
    expect(res.status).toBe(200)

    const doc = await reload(contact.id)
    expect(doc.assignee ?? null).toBeNull()
    expect(doc.status).toBe('contacted')
    expect(doc.notes?.map((n) => [n.body, n.author ?? null])).toEqual([['Trucat', null]])
    expect(doc.history?.map((h) => [h.from ?? null, h.to, idOf(h.by) ?? null])).toEqual([
      [null, 'new', owner.id],
      ['new', 'contacted', null],
    ])
  })
})
