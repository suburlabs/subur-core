// @vitest-environment node
// Signing in issues a JWT: under jsdom the token library rejects the claims object, because jsdom's globals come from
// another realm.
import config from '../fixtures/app/src/payload.config.js'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { hasOutgoingEmail } from '../../src/email/adapter.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import type { User } from '../../src/types/subur-types.js'

type Role = User['role']

const PASSWORD = 'invite-password'
const NEW_PASSWORD = 'chosen-by-the-invitee'
const PREFIX = 't6-invite-'

let payload: Payload
let sequence = 0

const make = async (role: Role, tag: string): Promise<User> => {
  sequence += 1
  const email = `${PREFIX}${tag}-${sequence}@subur.dev`
  return payload.create({ collection: 'users', data: { email, name: tag, password: PASSWORD, role } })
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

const emailFor = (tag: string) => {
  sequence += 1
  return `${PREFIX}${tag}-${sequence}@subur.dev`
}

const invite = (token: string | undefined, body: unknown, headers?: HeadersInit) =>
  api('/users/invite', { body: JSON.stringify(body), headers, method: 'POST', token })

const resend = (token: string | undefined, id: number | string) => api(`/users/${id}/invite`, { method: 'POST', token })

const countUsers = async () => (await payload.find({ collection: 'users', depth: 0, limit: 1 })).totalDocs

const findByEmail = async (email: string) =>
  (await payload.find({ collection: 'users', depth: 0, where: { email: { equals: email } } })).docs[0]

const tokenFromLink = (link: string) => link.slice(link.lastIndexOf('/') + 1)

beforeAll(async () => {
  payload = await getPayload({ config })
  await payload.delete({ collection: 'users', where: { email: { like: PREFIX } } })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

afterAll(async () => {
  const { docs } = await payload.find({
    collection: 'users',
    depth: 0,
    limit: 0,
    pagination: false,
    where: { email: { like: PREFIX } },
  })
  for (const doc of docs) await payload.delete({ collection: 'users', id: doc.id })
})

describe('invitation by link', () => {
  let owner: User
  let member: User
  let superadmin: User
  let ownerToken: string

  beforeAll(async () => {
    owner = await make('admin', 'owner')
    member = await make('member', 'member')
    superadmin = await make('superadmin', 'super')
    ownerToken = await tokenOf(owner)
  })

  it('hasOutgoingEmail agrees with the adapter on when there is a key', () => {
    expect(hasOutgoingEmail({})).toBe(false)
    expect(hasOutgoingEmail({ RESEND_API_KEY: '   ' })).toBe(false)
    expect(hasOutgoingEmail({ RESEND_API_KEY: 're_test' })).toBe(true)
  })

  it('without outgoing email it returns the link and never claims it was sent', async () => {
    const email = emailFor('no-email')
    const res = await invite(ownerToken, { email, name: 'No Email', role: 'member' })
    expect(res.status).toBe(201)
    const result = await res.json()
    expect(result.sent).toBe(false)
    expect(result.link).toMatch(/\/admin\/reset\/[a-f0-9]+$/)
    expect((await findByEmail(email))?.role).toBe('member')
  })

  it('with outgoing email it sends one message and returns no link', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test')
    vi.stubEnv('EMAIL_FROM_ADDRESS', 'web@subur.dev')
    const sendEmail = vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined)
    const email = emailFor('with-email')

    const res = await invite(ownerToken, { email, name: 'With Email', role: 'admin' }, { 'Accept-Language': 'en' })
    const result = await res.json()

    expect(result).toEqual({ sent: true })
    expect(sendEmail).toHaveBeenCalledTimes(1)
    const message = sendEmail.mock.calls[0][0] as { subject: string; text: string; to: string }
    expect(message.to).toBe(email)
    expect(message.subject).toBe('Invitation to Web de Prova')
    expect(message.text).toMatch(/\/admin\/reset\/[a-f0-9]+/)
    expect(message.text).toContain('7 days')
    expect(message.text).toContain('Web de Prova')
    expect(message.text).toContain(owner.name as string)
    expect((await findByEmail(email))?.role).toBe('admin')
  })

  it('if sending fails it falls back to the link instead of claiming it was sent', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test')
    vi.stubEnv('EMAIL_FROM_ADDRESS', 'web@subur.dev')
    vi.spyOn(payload, 'sendEmail').mockRejectedValue(new Error('provider down'))
    const email = emailFor('send-fails')

    const res = await invite(ownerToken, { email, name: 'Send Fails', role: 'member' })
    const result = await res.json()

    expect(result.sent).toBe(false)
    expect(result.link).toMatch(/\/admin\/reset\/[a-f0-9]+$/)
    expect(await findByEmail(email)).toBeDefined()
  })

  it('the invited user can set a password with the link token', async () => {
    const email = emailFor('sets-password')
    const { link } = await (await invite(ownerToken, { email, name: 'Sets Password', role: 'member' })).json()

    await payload.resetPassword({
      collection: 'users',
      data: { password: NEW_PASSWORD, token: tokenFromLink(link) },
      overrideAccess: true,
    })
    const login = await payload.login({ collection: 'users', data: { email, password: NEW_PASSWORD } })
    expect(login.token).toBeTruthy()
    expect(login.user?.role).toBe('member')
  })

  it('inviting an email that already exists fails and creates nothing', async () => {
    const forgot = vi.spyOn(payload, 'forgotPassword')
    const before = await countUsers()

    const res = await invite(ownerToken, { email: member.email.toUpperCase(), name: 'Duplicate', role: 'member' })

    expect(res.status).toBe(409)
    expect(await countUsers()).toBe(before)
    expect(forgot).not.toHaveBeenCalled()
    expect(JSON.stringify(await res.json())).not.toMatch(/reset/)
  })

  it.each(['ca', 'es', 'en'] as const)('the 409 message follows the request language (%s)', async (language) => {
    const res = await invite(
      ownerToken,
      { email: member.email, name: 'Duplicate', role: 'member' },
      { 'Accept-Language': language },
    )
    expect(res.status).toBe(409)
    expect(JSON.stringify(await res.json())).toContain(panelStrings[language].inviteEmailTaken)
  })

  it.each(['ca', 'es', 'en'] as const)('the 400 message follows the request language (%s)', async (language) => {
    const res = await invite(
      ownerToken,
      { email: 'not-an-email', name: 'Name', role: 'member' },
      { 'Accept-Language': language },
    )
    expect(res.status).toBe(400)
    expect(JSON.stringify(await res.json())).toContain(panelStrings[language].inviteInvalid)
  })

  it('the 403 and the resend 404 messages are translated too', async () => {
    const forbidden = await api('/users/invite', {
      body: JSON.stringify({ email: emailFor('lang-403'), name: 'X', role: 'member' }),
      headers: { 'Accept-Language': 'es' },
      method: 'POST',
      token: await tokenOf(member),
    })
    expect(forbidden.status).toBe(403)
    expect(JSON.stringify(await forbidden.json())).toContain(panelStrings.es.inviteNotAllowed)

    const missing = await api('/users/abc/invite', {
      headers: { 'Accept-Language': 'en' },
      method: 'POST',
      token: ownerToken,
    })
    expect(missing.status).toBe(404)
    expect(JSON.stringify(await missing.json())).toContain(panelStrings.en.inviteMemberNotFound)
  })

  it('a member cannot invite', async () => {
    const email = emailFor('by-member')
    const before = await countUsers()
    const res = await invite(await tokenOf(member), { email, name: 'By Member', role: 'member' })
    expect(res.status).toBe(403)
    expect(await countUsers()).toBe(before)
  })

  it('an anonymous request cannot invite', async () => {
    const res = await invite(undefined, { email: emailFor('anonymous'), name: 'Anonymous', role: 'member' })
    expect(res.status).toBe(403)
  })

  it('an owner cannot invite a superadmin', async () => {
    const email = emailFor('super-by-owner')
    const res = await invite(ownerToken, { email, name: 'Super', role: 'superadmin' })
    expect(res.status).toBe(403)
    expect(await findByEmail(email)).toBeUndefined()
  })

  it.each([undefined, 'owner', '', 7, null])('role %j is rejected with 400 and creates nothing', async (role) => {
    const email = emailFor('bad-role')
    const res = await invite(ownerToken, { email, name: 'Bad Role', role })
    expect(res.status).toBe(400)
    expect(await findByEmail(email)).toBeUndefined()
  })

  it('a superadmin cannot invite a superadmin either: only owners and members', async () => {
    const email = emailFor('super-by-super')
    const res = await invite(await tokenOf(superadmin), { email, name: 'Super', role: 'superadmin' })
    expect(res.status).toBe(400)
    expect(await findByEmail(email)).toBeUndefined()
  })

  it('a superadmin can invite', async () => {
    const res = await invite(await tokenOf(superadmin), { email: emailFor('by-super'), name: 'By Super', role: 'member' })
    expect(res.status).toBe(201)
  })

  it.each([
    { email: 'not-an-email', name: 'Name' },
    { email: '', name: 'Name' },
    { email: 42, name: 'Name' },
  ])('an invalid email %j is rejected with 400', async (body) => {
    const before = await countUsers()
    const res = await invite(ownerToken, { ...body, role: 'member' })
    expect(res.status).toBe(400)
    expect(await countUsers()).toBe(before)
  })

  it('a body that is not JSON is rejected with 400', async () => {
    const res = await api('/users/invite', { body: 'not json', method: 'POST', token: ownerToken })
    expect(res.status).toBe(400)
  })

  it('resend hands a fresh link to the agency only: an owner never holds the link of someone already on the team', async () => {
    const email = emailFor('resend')
    const first = await (await invite(ownerToken, { email, name: 'Resend', role: 'member' })).json()
    const target = await findByEmail(email)
    const forgot = vi.spyOn(payload, 'forgotPassword')

    // With the link an owner would set that person's password and be signed in as them. The site cannot send it, so
    // nothing is issued at all: the link the person already has keeps working.
    const refused = await resend(ownerToken, target.id)
    expect(refused.status).toBe(409)
    const refusal = JSON.stringify(await refused.json())
    expect(refusal).toContain(panelStrings.es.inviteResendNoEmail)
    expect(refusal).not.toMatch(/reset\//)
    expect(forgot).not.toHaveBeenCalled()
    const stillValid = await api('/users/reset-password', { body: JSON.stringify({ password: NEW_PASSWORD, token: tokenFromLink(first.link) }), method: 'POST' })
    expect(stillValid.status).toBe(200)

    const res = await resend(await tokenOf(superadmin), target.id)
    expect(res.status).toBe(200)
    const second = await res.json()
    expect(second.sent).toBe(false)
    expect(second.link).toMatch(/\/admin\/reset\/[a-f0-9]+$/)
    expect(second.link).not.toBe(first.link)
  })

  it('if a resend cannot be sent, an owner gets an error and no link; the agency gets the link', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test')
    vi.stubEnv('EMAIL_FROM_ADDRESS', 'web@subur.dev')
    vi.spyOn(payload, 'sendEmail').mockRejectedValue(new Error('provider down'))

    const res = await resend(ownerToken, member.id)
    expect(res.status).toBe(502)
    const body = JSON.stringify(await res.json())
    expect(body).toContain(panelStrings.es.inviteResendFailed)
    expect(body).not.toMatch(/reset\//)

    const bySuper = await (await resend(await tokenOf(superadmin), member.id)).json()
    expect(bySuper.sent).toBe(false)
    expect(bySuper.link).toMatch(/\/admin\/reset\/[a-f0-9]+$/)
  })

  it('resend sends an email when the site has outgoing email', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test')
    vi.stubEnv('EMAIL_FROM_ADDRESS', 'web@subur.dev')
    const sendEmail = vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined)

    const res = await resend(ownerToken, member.id)

    expect(await res.json()).toEqual({ sent: true })
    expect(sendEmail).toHaveBeenCalledTimes(1)
  })

  it('a member cannot resend', async () => {
    const res = await resend(await tokenOf(member), member.id)
    expect(res.status).toBe(403)
  })

  it('an anonymous request cannot resend', async () => {
    expect((await resend(undefined, member.id)).status).toBe(403)
  })

  it('resend answers the same for a superadmin, a missing id and a malformed id', async () => {
    const forgot = vi.spyOn(payload, 'forgotPassword')
    const answers = []
    for (const token of [ownerToken, await tokenOf(superadmin)]) {
      for (const id of [superadmin.id, 2_000_000_000, 'abc', '1e3', '-1', '99999999999999999999']) {
        const res = await resend(token, id)
        answers.push({ body: await res.json(), id, status: res.status, who: token === ownerToken ? 'owner' : 'super' })
      }
    }
    expect(forgot).not.toHaveBeenCalled()
    for (const answer of answers) {
      expect(answer.status).toBe(404)
      expect(answer.body).toEqual(answers[0].body)
    }
  })
})
