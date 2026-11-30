// @vitest-environment node
// Signing in issues a JWT: under jsdom the token library rejects the claims object (see teamAccess.int.spec.ts).
import { existsSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getPayload, handleEndpoints, type Payload, type SanitizedConfig } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { addNote } from '../../src/collections/Contacts/endpoints/addNote.js'
import { buildSuburConfig } from '../../src/config/index.js'
import { hasOutgoingEmail } from '../../src/email/adapter.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import { paragraph, richText } from '../../src/seed/helpers.js'
import type { Contact, Form, Page, User } from '../../src/types/subur-types.js'
import { siteConfig } from '../fixtures/app/src/site/site.config.js'

// An upload that got through would land in a temporary directory, never in the package's `public/media`. `Media` reads
// `MEDIA_DIR` when the config loads, so it is set before the imports.
const { mediaDir } = await vi.hoisted(async () => {
  const { mkdtempSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const mediaDir = mkdtempSync(join(tmpdir(), 'demo-media-'))
  process.env.MEDIA_DIR = mediaDir
  return { mediaDir }
})

const baseDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/app/src')
const PASSWORD = 'demo-mode-password'
const PREFIX = 't12-demo-'
const DEMO_MESSAGES = Object.values(panelStrings).map((strings) => strings.demoBlocked)
const PLAIN = 'plain'

// The demo instance is the default one: the REST and GraphQL handlers reach it without a key. The instance without demo
// mode is kept under its own key, over the same database. One after the other: the engine's sanitizing writes to the
// shared collection objects, and two builds at the same time trip over each other's fields.
const demoConfig = buildSuburConfig(siteConfig, { baseDir, demo: true })
const plainConfig = demoConfig.then(() => buildSuburConfig(siteConfig, { baseDir, demo: false }))

let payload: Payload
let sequence = 0
let superadmin: User
let owner: User
let member: User

const asUser = (doc: User) => ({ ...doc, collection: 'users' as const })

const make = async (role: User['role'], tag: string): Promise<User> => {
  sequence += 1
  return payload.create({
    collection: 'users',
    data: { email: `${PREFIX}${tag}-${sequence}@subur.dev`, name: tag, password: PASSWORD, role },
  })
}

const makeContact = (data: Partial<Contact> = {}): Promise<Contact> =>
  payload.create({
    collection: 'contacts',
    data: { channel: 'phone', name: `${PREFIX}contact`, subject: 'Original subject', ...data } as never,
    depth: 0,
  })

const makePage = (): Promise<Page> => {
  sequence += 1
  return payload.create({ collection: 'pages', data: { layout: [], slug: `${PREFIX}page-${sequence}`, title: 'Page' }, draft: true })
}

const makeForm = (): Promise<Form> => {
  sequence += 1
  return payload.create({
    collection: 'forms',
    data: {
      confirmationMessage: richText(paragraph('Gràcies')),
      confirmationType: 'message',
      emails: [{ emailFrom: 'web@demo.example', emailTo: 'owner@demo.example', message: richText(paragraph('{{nom}}')), subject: 'New {{nom}}' }],
      fields: [
        { blockType: 'text', label: 'Nom', name: 'nom' },
        { blockType: 'email', label: 'Correu', name: 'email' },
        { blockType: 'textarea', label: 'Missatge', name: 'missatge' },
      ],
      title: `${PREFIX}form-${sequence}`,
    },
  })
}

const reload = (id: number) => payload.findByID({ collection: 'contacts', depth: 0, id })

const tokens = new Map<number, string>()
const tokenOf = async (user: User): Promise<string> => {
  const cached = tokens.get(user.id)
  if (cached) return cached
  const { token } = await payload.login({ collection: 'users', data: { email: user.email, password: PASSWORD } })
  if (!token) throw new Error('Login returned no token')
  tokens.set(user.id, token)
  return token
}

type ApiInit = Omit<RequestInit, 'body'> & { as?: User; body?: unknown; key?: string; language?: string }

/** A request through the engine's REST handler, as `as` (anonymous without it), with a JSON body unless it is form data. */
const api = async (path: string, { as, body, key, language, ...init }: ApiInit = {}): Promise<Response> => {
  const headers = new Headers(init.headers)
  if (as) headers.set('Authorization', `JWT ${await tokenOf(as)}`)
  if (language) headers.set('Accept-Language', language)
  const isForm = body instanceof FormData
  if (body !== undefined && !isForm) headers.set('Content-Type', 'application/json')
  const request = new Request(`http://localhost:3000/api${path}`, {
    ...init,
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    headers,
  })
  return handleEndpoints({ config: key === PLAIN ? plainConfig : demoConfig, payloadInstanceCacheKey: key, request })
}

type GraphQLResult = { data?: Record<string, unknown> | null; errors?: { message: string }[] }

/** The first GraphQL request builds the schema, which takes seconds on a loaded machine: tests that use it get more time. */
const GRAPHQL_TIMEOUT = 60_000

const graphql = async (query: string, as?: User): Promise<GraphQLResult> => {
  const { GRAPHQL_POST } = await import('@payloadcms/next/routes')
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (as) headers.Authorization = `JWT ${await tokenOf(as)}`
  const res = await GRAPHQL_POST(demoConfig)(
    new Request('http://localhost:3000/api/graphql', { body: JSON.stringify({ query }), headers, method: 'POST' }),
  )
  return (await res.json()) as GraphQLResult
}

/** A 403 whose message is the demo's refusal, in whichever language the request resolved to. */
const expectBlocked = async (res: Response, label: string): Promise<void> => {
  expect(res.status, label).toBe(403)
  const body = (await res.json()) as { errors?: { message: string }[] }
  expect(DEMO_MESSAGES, label).toContain(body.errors?.[0]?.message)
}

const expectGraphQLBlocked = (result: GraphQLResult, label: string): void => {
  expect(DEMO_MESSAGES, `${label}: ${JSON.stringify(result.errors)}`).toContain(result.errors?.[0]?.message)
}

const rejection = async (promise: Promise<unknown>): Promise<Error> => {
  try {
    await promise
  } catch (error) {
    return error as Error
  }
  throw new Error('Expected the operation to be rejected')
}

const count = async (collection: 'contacts' | 'form-submissions' | 'media' | 'pages' | 'users') =>
  (await payload.count({ collection })).totalDocs

beforeAll(async () => {
  payload = await getPayload({ config: demoConfig })
  await getPayload({ config: plainConfig, key: PLAIN })
  superadmin = await make('superadmin', 'super')
  owner = await make('admin', 'owner')
  member = await make('member', 'member')
})

afterAll(async () => {
  await payload.delete({ collection: 'contacts', where: { name: { like: PREFIX } } })
  await payload.delete({ collection: 'pages', where: { slug: { like: PREFIX } } })
  await payload.delete({ collection: 'forms', where: { title: { like: PREFIX } } })
  const { docs } = await payload.find({ collection: 'users', limit: 0, pagination: false, where: { email: { like: PREFIX } } })
  for (const doc of docs) await payload.delete({ collection: 'users', id: doc.id })
  rmSync(mediaDir, { force: true, recursive: true })
})

describe('demo mode: contacts', () => {
  it('lets a status change through', async () => {
    const contact = await makeContact()
    const res = await api(`/contacts/${contact.id}`, { as: owner, body: { status: 'contacted' }, method: 'PATCH' })
    expect(res.status).toBe(200)
    expect((await reload(contact.id)).status).toBe('contacted')
  })

  it('lets a follow-up date and an assignee through, also in bulk and over GraphQL', async () => {
    const contact = await makeContact()
    const followUp = await api(`/contacts/${contact.id}`, { as: member, body: { followUpOn: '2030-01-02T12:00:00.000Z' }, method: 'PATCH' })
    expect(followUp.status).toBe(200)
    const assigned = await api(`/contacts/${contact.id}`, { as: member, body: { assignee: owner.id, status: 'quoted' }, method: 'PATCH' })
    expect(assigned.status).toBe(200)
    const bulk = await api(`/contacts?where[id][equals]=${contact.id}`, { as: owner, body: { status: 'won' }, method: 'PATCH' })
    expect(bulk.status).toBe(200)
    const viaGraphQL = await graphql(`mutation { updateContact(id: ${contact.id}, data: { status: lost }) { id status } }`, owner)
    expect(viaGraphQL.errors).toBeUndefined()

    const after = await reload(contact.id)
    expect(after).toMatchObject({ assignee: owner.id, followUpOn: '2030-01-02T12:00:00.000Z', status: 'lost' })
    expect(after.subject).toBe('Original subject')
  }, GRAPHQL_TIMEOUT)

  it('blocks a subject change, a note, a new contact and a delete', async () => {
    const contact = await makeContact()
    const before = await count('contacts')
    const all = [
      await api(`/contacts/${contact.id}`, { as: owner, body: { subject: 'Changed' }, method: 'PATCH' }),
      // An unchanged subject next to an allowed key is still a key that is not allowed.
      await api(`/contacts/${contact.id}`, { as: owner, body: { status: 'contacted', subject: 'Original subject' }, method: 'PATCH' }),
      await api(`/contacts?where[id][equals]=${contact.id}`, { as: owner, body: { message: 'x' }, method: 'PATCH' }),
      await api(`/contacts/${contact.id}/notes`, { as: owner, body: { body: 'A note' }, method: 'POST' }),
      await api('/contacts', { as: owner, body: { channel: 'phone', name: `${PREFIX}new` }, method: 'POST' }),
      await api(`/contacts/${contact.id}/duplicate`, { as: owner, body: {}, method: 'POST' }),
      await api(`/contacts/${contact.id}`, { as: owner, method: 'DELETE' }),
      await api(`/contacts?where[id][equals]=${contact.id}`, { as: owner, method: 'DELETE' }),
      // Anonymous visitors get the same refusal before the team rules are even asked.
      await api(`/contacts/${contact.id}`, { body: { subject: 'x' }, method: 'PATCH' }),
    ]
    for (const [index, res] of all.entries()) await expectBlocked(res, `request ${index}`)
    // An allowed key passes the demo guard and meets the team rules, which keep anonymous visitors out as always.
    expect((await api(`/contacts/${contact.id}`, { body: { status: 'won' }, method: 'PATCH' })).status).toBe(403)

    const after = await reload(contact.id)
    expect(after).toMatchObject({ status: 'new', subject: 'Original subject' })
    expect(after.notes ?? []).toEqual([])
    expect(await count('contacts')).toBe(before)
  })

  it('blocks the same writes over GraphQL', async () => {
    const contact = await makeContact()
    expectGraphQLBlocked(await graphql(`mutation { updateContact(id: ${contact.id}, data: { subject: "x" }) { id } }`, owner), 'update')
    expectGraphQLBlocked(await graphql(`mutation { createContact(data: { channel: phone, name: "${PREFIX}gql", status: new }) { id } }`, owner), 'create')
    expectGraphQLBlocked(await graphql(`mutation { deleteContact(id: ${contact.id}) { id } }`, owner), 'delete')
    expectGraphQLBlocked(await graphql(`mutation { duplicateContact(id: ${contact.id}, data: { channel: phone, status: new }) { id } }`, owner), 'duplicate')
    expect((await reload(contact.id)).subject).toBe('Original subject')
  }, GRAPHQL_TIMEOUT)

  it('logs a refusal at info level, without a stack, as the engine logs its own 403s', async () => {
    const contact = await makeContact()
    const info = vi.spyOn(payload.logger, 'info')
    const error = vi.spyOn(payload.logger, 'error')
    try {
      await expectBlocked(await api(`/contacts/${contact.id}`, { as: owner, body: { subject: 'x' }, method: 'PATCH' }), 'update')
      expect(info).toHaveBeenCalledWith({ msg: expect.stringMatching(new RegExp(DEMO_MESSAGES.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'))) })
      expect(error).not.toHaveBeenCalled()
    } finally {
      info.mockRestore()
      error.mockRestore()
    }
  })

  it('answers in the language of the request', async () => {
    const contact = await makeContact()
    for (const language of ['ca', 'es', 'en'] as const) {
      const res = await api(`/contacts/${contact.id}/notes`, { as: owner, body: { body: 'x' }, language, method: 'POST' })
      expect(res.status).toBe(403)
      expect(((await res.json()) as { errors: { message: string }[] }).errors[0]?.message).toBe(panelStrings[language].demoBlocked)
    }
  })
})

describe('demo mode: content, globals and the team', () => {
  it('blocks page, media, global and user writes', async () => {
    const page = await makePage()
    const form = await makeForm()
    const { docs: versions } = await payload.findVersions({ collection: 'pages', where: { parent: { equals: page.id } } })
    const pagesBefore = await count('pages')
    const mediaBefore = await count('media')
    const usersBefore = await count('users')

    const upload = new FormData()
    upload.append('file', new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'x.png')
    upload.append('_payload', JSON.stringify({ alt: 'x' }))

    const requests: [string, Promise<Response>][] = [
      ['create page', api('/pages', { as: owner, body: { slug: `${PREFIX}rest`, title: 'x' }, method: 'POST' })],
      ['update page', api(`/pages/${page.id}`, { as: owner, body: { title: 'Changed' }, method: 'PATCH' })],
      ['autosave page', api(`/pages/${page.id}?draft=true&autosave=true`, { as: owner, body: { title: 'Changed' }, method: 'PATCH' })],
      ['duplicate page', api(`/pages/${page.id}/duplicate`, { as: owner, body: {}, method: 'POST' })],
      ['restore page version', api(`/pages/versions/${versions[0]!.id}`, { as: owner, method: 'POST' })],
      ['delete page', api(`/pages/${page.id}`, { as: owner, method: 'DELETE' })],
      ['bulk delete pages', api(`/pages?where[id][equals]=${page.id}`, { as: owner, method: 'DELETE' })],
      ['upload media', api('/media', { as: owner, body: upload, method: 'POST' })],
      ['media folder', api('/payload-folders', { as: owner, body: { folderType: ['media'], name: 'x' }, method: 'POST' })],
      ['create form', api('/forms', { as: owner, body: { title: 'x' }, method: 'POST' })],
      ['update form', api(`/forms/${form.id}`, { as: owner, body: { title: 'Changed' }, method: 'PATCH' })],
      ['delete form', api(`/forms/${form.id}`, { as: owner, method: 'DELETE' })],
      ['create redirect', api('/redirects', { as: owner, body: { from: '/a', to: { type: 'custom', url: '/b' } }, method: 'POST' })],
      ['site settings', api('/globals/site-settings', { as: owner, body: { phone: '+34 600 000 999' }, method: 'POST' })],
      ['header', api('/globals/header', { as: owner, body: { navItems: [] }, method: 'POST' })],
      ['footer', api('/globals/footer', { as: owner, body: { columns: [] }, method: 'POST' })],
      ['subscription', api('/globals/subscription', { as: owner, body: {}, method: 'POST' })],
      ['create user', api('/users', { as: owner, body: { email: `${PREFIX}rest@subur.dev`, password: 'x', role: 'member' }, method: 'POST' })],
      ['own name', api(`/users/${owner.id}`, { as: owner, body: { name: 'Changed' }, method: 'PATCH' })],
      ['own password', api(`/users/${owner.id}`, { as: owner, body: { password: 'changed' }, method: 'PATCH' })],
      ['member role', api(`/users/${member.id}`, { as: owner, body: { role: 'admin' }, method: 'PATCH' })],
      ['delete member', api(`/users/${member.id}`, { as: owner, method: 'DELETE' })],
      ['invite', api('/users/invite', { as: owner, body: { email: `${PREFIX}invited@subur.dev`, name: 'x', role: 'member' }, method: 'POST' })],
      ['resend invite', api(`/users/${member.id}/invite`, { as: owner, method: 'POST' })],
      ['forgot password', api('/users/forgot-password', { body: { email: owner.email }, method: 'POST' })],
      ['reset password', api('/users/reset-password', { body: { password: 'changed', token: 'any' }, method: 'POST' })],
      ['unlock', api('/users/unlock', { as: owner, body: { email: member.email }, method: 'POST' })],
    ]
    for (const [label, pending] of requests) await expectBlocked(await pending, label)

    expect(await count('pages')).toBe(pagesBefore)
    expect(await count('media')).toBe(mediaBefore)
    expect(await count('users')).toBe(usersBefore)
    expect(existsSync(mediaDir) ? readdirSync(mediaDir) : []).toEqual([])
    expect((await payload.findByID({ collection: 'pages', depth: 0, draft: true, id: page.id })).title).toBe('Page')
    expect((await payload.findByID({ collection: 'users', depth: 0, id: owner.id })).name).toBe('owner')
    expect((await payload.findByID({ collection: 'users', depth: 0, id: member.id })).role).toBe('member')
    expect((await payload.findByID({ collection: 'forms', depth: 0, id: form.id })).title).toBe(form.title)
  })

  it('blocks the same writes over GraphQL', async () => {
    const page = await makePage()
    const mutations: [string, string][] = [
      ['create page', `mutation { createPage(data: { slug: "${PREFIX}gql", title: "x" }) { id } }`],
      ['update page', `mutation { updatePage(id: ${page.id}, data: { title: "Changed" }) { id } }`],
      ['delete page', `mutation { deletePage(id: ${page.id}) { id } }`],
      ['header', `mutation { updateHeader(data: { navItems: [] }) { updatedAt } }`],
      ['update user', `mutation { updateUser(id: ${owner.id}, data: { name: "Changed" }) { id } }`],
      ['create user', `mutation { createUser(data: { email: "${PREFIX}gql@subur.dev", password: "x", role: member }) { id } }`],
      ['forgot password', `mutation { forgotPasswordUser(email: "${owner.email}") }`],
      ['reset password', `mutation { resetPasswordUser(password: "changed", token: "any") { token } }`],
      ['unlock', `mutation { unlockUser(email: "${member.email}") }`],
    ]
    for (const [label, mutation] of mutations) expectGraphQLBlocked(await graphql(mutation, owner), label)
    expect((await payload.findByID({ collection: 'pages', depth: 0, draft: true, id: page.id })).title).toBe('Page')
    expect((await payload.findByID({ collection: 'users', depth: 0, id: owner.id })).name).toBe('owner')
  }, GRAPHQL_TIMEOUT)

  it('blocks the admin acting for a visitor through the local API (copying a locale, scheduled publishing)', async () => {
    const page = await makePage()
    // The admin's server functions and the scheduled-publish job write as the user, under access control.
    const asOwner = { overrideAccess: false, user: asUser(owner) } as const
    const pageError = await rejection(payload.update({ collection: 'pages', data: { _status: 'published' }, id: page.id, ...asOwner }))
    expect(DEMO_MESSAGES).toContain(pageError.message)
    const globalError = await rejection(payload.updateGlobal({ data: { navItems: [] }, slug: 'header', ...asOwner }))
    expect(DEMO_MESSAGES).toContain(globalError.message)
  })

  it('keeps signing in, the session, sign-out and the engine’s own preferences working', async () => {
    const login = await api('/users/login', { body: { email: owner.email, password: PASSWORD }, method: 'POST' })
    expect(login.status).toBe(200)
    const { token } = (await login.json()) as { token: string }
    const session = { Authorization: `JWT ${token}` }

    expect((await api('/users/me', { headers: session })).status).toBe(200)
    expect((await api('/users/refresh-token', { headers: session, method: 'POST' })).status).toBe(200)
    const saved = await api('/payload-preferences/demo-mode-test', { body: { value: { theme: 'dark' } }, headers: session, method: 'POST' })
    expect(saved.status).toBe(200)
    const read = await api('/payload-preferences/demo-mode-test', { headers: session })
    expect(((await read.json()) as { value?: unknown }).value).toEqual({ theme: 'dark' })
    expect((await api('/users/logout', { headers: session, method: 'POST' })).status).toBe(200)
  })

  it('refuses signing out everywhere, over REST and GraphQL: the shared account’s other sessions stay open', async () => {
    const signIn = async (): Promise<Record<string, string>> => {
      const { token } = (await (await api('/users/login', { body: { email: owner.email, password: PASSWORD }, method: 'POST' })).json()) as { token: string }
      return { Authorization: `JWT ${token}` }
    }
    const signedIn = async (headers: Record<string, string>) => ((await (await api('/users/me', { headers })).json()) as { user: unknown }).user !== null
    const here = await signIn()
    const elsewhere = await signIn()

    await expectBlocked(await api('/users/logout?allSessions=true', { headers: here, method: 'POST' }), 'sign out everywhere')
    expectGraphQLBlocked(await graphql('mutation { logoutUser(allSessions: true) }', owner), 'sign out everywhere over GraphQL')
    expect(await signedIn(here)).toBe(true)
    expect(await signedIn(elsewhere)).toBe(true)

    // Signing out of one's own session is not that: it ends that session only.
    expect((await api('/users/logout', { headers: here, method: 'POST' })).status).toBe(200)
    expect(await signedIn(here)).toBe(false)
    expect(await signedIn(elsewhere)).toBe(true)
  }, GRAPHQL_TIMEOUT)
})

describe('demo mode: the public form', () => {
  it('answers the public form normally and keeps nothing', async () => {
    const form = await makeForm()
    const before = { contacts: await count('contacts'), submissions: await count('form-submissions') }
    const send = vi.spyOn(payload, 'sendEmail')

    const submissionData = [
      { field: 'nom', value: 'Visitant Fictici' },
      { field: 'email', value: 'visitant@demo.example' },
      { field: 'missatge', value: 'Text lliure' },
    ]
    const res = await api('/form-submissions', { body: { form: form.id, submissionData }, method: 'POST' })
    expect(res.status).toBe(201)
    expect(((await res.json()) as { doc?: { id?: unknown } }).doc?.id).toBeDefined()

    const viaGraphQL = await graphql(
      `mutation { createFormSubmission(data: { form: ${form.id}, submissionData: [{ field: "nom", value: "Visitant" }] }) { id } }`,
    )
    expect(viaGraphQL.errors).toBeUndefined()

    expect(await count('form-submissions')).toBe(before.submissions)
    expect(await count('contacts')).toBe(before.contacts)
    // Whatever the form asks to send reaches only the engine's console stand-in: there is no adapter to send it.
    expect(payload.email.name).toBe('console')
    send.mockRestore()
  }, GRAPHQL_TIMEOUT)

  it('blocks changing or deleting a submission', async () => {
    const form = await makeForm()
    const submission = await payload.create({
      collection: 'form-submissions',
      context: { skipContact: true },
      data: { form: form.id, submissionData: [{ field: 'nom', value: 'x' }] },
    })
    await expectBlocked(await api(`/form-submissions/${submission.id}`, { as: owner, body: { submissionData: [] }, method: 'PATCH' }), 'update')
    await expectBlocked(await api(`/form-submissions/${submission.id}`, { as: owner, method: 'DELETE' }), 'delete')
    await payload.delete({ collection: 'form-submissions', id: submission.id })
  })

  it('refuses deleting either side of a contact and its submission, and both stay', async () => {
    const form = await makeForm()
    // Created through the local API without a user: the contact hook runs, as for a real submission.
    const submission = await payload.create({
      collection: 'form-submissions',
      data: { form: form.id, submissionData: [{ field: 'nom', value: `${PREFIX}pair` }] },
    })
    const { docs } = await payload.find({ collection: 'contacts', depth: 0, where: { submission: { equals: submission.id } } })
    const contact = docs[0]!
    await expectBlocked(await api(`/form-submissions/${submission.id}`, { as: owner, method: 'DELETE' }), 'delete submission')
    await expectBlocked(await api(`/form-submissions?where[id][equals]=${submission.id}`, { as: owner, method: 'DELETE' }), 'bulk delete submissions')
    await expectBlocked(await api(`/contacts/${contact.id}`, { as: owner, method: 'DELETE' }), 'delete contact')
    expect(await payload.findByID({ collection: 'form-submissions', depth: 0, id: submission.id })).toMatchObject({ id: submission.id })
    expect(await reload(contact.id)).toMatchObject({ submission: submission.id })

    // A superadmin is not restricted: deleting the submission takes the contact with it.
    expect((await api(`/form-submissions/${submission.id}`, { as: superadmin, method: 'DELETE' })).status).toBe(200)
    await expect(reload(contact.id)).rejects.toThrow()
  })
})

describe('demo mode: versions', () => {
  it('a visitor lists and reads the versions of a page, over REST and as the admin reads them, but cannot restore one', async () => {
    const page = await makePage()
    await payload.update({ collection: 'pages', data: { title: 'Second' }, draft: true, id: page.id })

    const listed = await api(`/pages/versions?where[parent][equals]=${page.id}`, { as: owner })
    expect(listed.status).toBe(200)
    const { docs } = (await listed.json()) as { docs: { id: number | string; version: { title?: string } }[] }
    expect(docs.length).toBeGreaterThanOrEqual(2)
    const one = await api(`/pages/versions/${docs[0]!.id}`, { as: member })
    expect(one.status).toBe(200)
    expect(((await one.json()) as { id: unknown }).id).toBe(docs[0]!.id)

    // The admin's versions view reads them through the local API for the user, under access control.
    const asOwner = { overrideAccess: false, user: asUser(owner) } as const
    const viaLocal = await payload.findVersions({ collection: 'pages', where: { parent: { equals: page.id } }, ...asOwner })
    expect(viaLocal.docs.length).toBe(docs.length)
    expect((await payload.findVersionByID({ collection: 'pages', id: String(docs[0]!.id), ...asOwner })).id).toBe(docs[0]!.id)

    await expectBlocked(await api(`/pages/versions/${docs.at(-1)!.id}`, { as: owner, method: 'POST' }), 'restore')
    const restoreError = await rejection(payload.restoreVersion({ collection: 'pages', id: String(docs.at(-1)!.id), ...asOwner }))
    expect(DEMO_MESSAGES).toContain(restoreError.message)
    expect((await payload.findByID({ collection: 'pages', depth: 0, draft: true, id: page.id })).title).toBe('Second')
  })

  it('no global keeps versions here, so there are no global versions to read', async () => {
    const config = await demoConfig
    expect(config.globals.filter((global) => global.versions).map((global) => global.slug)).toEqual([])
  })
})

describe('demo mode: who is not restricted', () => {
  it('a superadmin and the local API are not restricted', async () => {
    const contact = await makeContact()
    const bySuperadmin = await api(`/contacts/${contact.id}`, { as: superadmin, body: { subject: 'By superadmin' }, method: 'PATCH' })
    expect(bySuperadmin.status).toBe(200)
    const note = await api(`/contacts/${contact.id}/notes`, { as: superadmin, body: { body: 'Superadmin note' }, method: 'POST' })
    expect(note.status).toBe(200)

    // The local API without a user (seed, boot, CLI) and with a user but without access control (a seed signing notes).
    await payload.update({ collection: 'contacts', data: { subject: 'By the local API' }, id: contact.id })
    await payload.update({ collection: 'contacts', data: { notes: [{ body: 'Signed note' }] }, id: contact.id, user: asUser(owner) })

    const after = await reload(contact.id)
    expect(after.subject).toBe('By the local API')
    expect(after.notes?.map((n) => n.body)).toEqual(['Superadmin note', 'Signed note'])
  })

  it('without demo mode nothing is blocked', async () => {
    const contact = await makeContact()
    const res = await api(`/contacts/${contact.id}`, { as: owner, body: { subject: 'Changed' }, key: PLAIN, method: 'PATCH' })
    expect(res.status).toBe(200)
    const note = await api(`/contacts/${contact.id}/notes`, { as: owner, body: { body: 'A note' }, key: PLAIN, method: 'POST' })
    expect(note.status).toBe(200)
    expect((await reload(contact.id)).subject).toBe('Changed')
  })
})

describe('demo mode: the built config', () => {
  type Fn = { name: string }
  type Entity = { endpoints?: { handler: Fn; method: string; path: string }[] | false; hooks?: Record<string, Fn[] | undefined>; slug: string }
  const entitiesOf = (config: SanitizedConfig): Entity[] => [...config.collections, ...config.globals] as unknown as Entity[]
  const entityOf = (config: SanitizedConfig, slug: string): Entity => entitiesOf(config).find((entity) => entity.slug === slug)!
  const endpointOf = (config: SanitizedConfig, slug: string, path: string) =>
    (entityOf(config, slug).endpoints || []).find((endpoint) => endpoint.path === path)

  /** Every function demo mode adds, wherever it sits: the guards, the discarding hook and the endpoint wrappers. */
  const demoPartsOf = (config: SanitizedConfig): string[] =>
    entitiesOf(config).flatMap(({ endpoints, hooks, slug }) => [
      ...Object.entries(hooks ?? {}).flatMap(([kind, list]) =>
        (list ?? []).filter((fn) => fn.name.startsWith('demo')).map((fn) => `${slug} ${kind} ${fn.name}`),
      ),
      ...(endpoints || []).filter(({ handler }) => handler.name.startsWith('demo')).map(({ method, path }) => `${slug} ${method} ${path}`),
    ])

  it('guards every collection and global of ours, and our endpoints that write, but not the engine’s own', async () => {
    const config = await demoConfig
    for (const entity of entitiesOf(config)) {
      const first = entity.hooks?.beforeOperation?.[0]?.name
      // The engine's own records stay writable; its folders hold names a visitor would type, so they are guarded.
      if (entity.slug.startsWith('payload-') && entity.slug !== 'payload-folders') expect(first ?? '', entity.slug).not.toMatch(/^demo/)
      else expect(first, entity.slug).toMatch(/^demo(Global)?Guard$/)
    }
    for (const slug of ['contacts', 'pages', 'media', 'forms', 'form-submissions', 'users', 'redirects', 'site-settings', 'header', 'footer', 'subscription']) {
      expect(entityOf(config, slug).hooks?.beforeOperation?.[0]?.name, slug).toMatch(/^demo(Global)?Guard$/)
    }
    expect(entityOf(config, 'form-submissions').hooks?.afterChange?.at(-1)?.name).toBe('demoDiscardSubmission')
    // The engine's sign-out runs no `beforeOperation`: signing out everywhere is refused in its `afterLogout`, first.
    expect((entityOf(config, 'users').hooks as { afterLogout?: { name: string }[] } | undefined)?.afterLogout?.[0]?.name).toBe('demoLogoutGuard')
    expect(endpointOf(config, 'contacts', '/:id/notes')?.handler.name).toBe('demoGuardedHandler')
    expect(endpointOf(config, 'users', '/invite')?.handler.name).toBe('demoGuardedHandler')
    expect(endpointOf(config, 'users', '/:id/invite')?.handler.name).toBe('demoGuardedHandler')
    expect(config.email).toBeUndefined()
  })

  it('with demo off the collections, globals and endpoints are untouched, also after a demo config', async () => {
    const plain = await plainConfig
    expect(demoPartsOf(plain)).toEqual([])
    expect(endpointOf(plain, 'contacts', '/:id/notes')?.handler).toBe(addNote.handler)

    vi.stubEnv('SUBUR_DEMO', '')
    try {
      await buildSuburConfig(siteConfig, { baseDir, demo: true })
      // Built after a demo config: applying demo mode must not have changed the collection objects every config shares.
      const after = await buildSuburConfig(siteConfig, { baseDir })
      expect(demoPartsOf(after)).toEqual([])
      expect(endpointOf(after, 'contacts', '/:id/notes')?.handler).toBe(addNote.handler)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('has no email adapter even with a key', async () => {
    try {
      vi.stubEnv('RESEND_API_KEY', 're_demo_test')
      vi.stubEnv('EMAIL_FROM_ADDRESS', 'web@demo.example')
      vi.stubEnv('SUBUR_DEMO', '')
      expect((await buildSuburConfig(siteConfig, { baseDir })).email).toBeDefined()
      expect((await buildSuburConfig(siteConfig, { baseDir, demo: true })).email).toBeUndefined()

      // Through the environment, as a demo deployment does, even without a sender.
      vi.stubEnv('SUBUR_DEMO', '1')
      vi.stubEnv('EMAIL_FROM_ADDRESS', '')
      expect((await buildSuburConfig(siteConfig, { baseDir })).email).toBeUndefined()
      expect(hasOutgoingEmail()).toBe(false)
      expect(hasOutgoingEmail({ RESEND_API_KEY: 're_demo_test', SUBUR_DEMO: '1' })).toBe(false)
      expect(hasOutgoingEmail({ RESEND_API_KEY: 're_demo_test' })).toBe(true)
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
