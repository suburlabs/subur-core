// @vitest-environment node
// Signing in issues a JWT: under jsdom the token library rejects the claims object (see teamAccess.int.spec.ts).
// core/packages/core/tests/int/panelAccount.int.spec.ts — «El meu compte»: the own account's data, its writes over the engine's
// REST routes with the real users access, and the view's redirect for the superadmin.
import config from '../fixtures/app/src/payload.config.js'
import { type AdminViewServerProps, getPayload, handleEndpoints, type Payload } from 'payload'
import { isValidElement, type ReactElement } from 'react'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountActions, PanelActionError } from '../../src/panel/client/actions.js'
import { getAccountData } from '../../src/panel/data/account.js'
import { PASSWORD_MIN_LENGTH } from '../../src/panel/data/constants.js'
import { fill } from '../../src/panel/i18n/fill.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import { AccountView } from '../../src/panel/views/AccountView.js'
import { panelUserOf, type PanelContext } from '../../src/panel/views/context.js'
import type { User } from '../../src/types/subur-types.js'

const PASSWORD = 'panel-account-password'
const PREFIX = 't6-account-'
const LANGUAGE_COOKIE = 'subur-lng'
/** The language the fixture site answers in when a request names none. */
const answered = panelStrings.es

let payload: Payload
let sequence = 0

const make = async (role: User['role'], tag: string): Promise<User> => {
  sequence += 1
  return payload.create({
    collection: 'users',
    data: { email: `${PREFIX}${tag}-${sequence}@subur.dev`, name: `${tag} ${sequence}`, password: PASSWORD, role },
  })
}

const reload = (id: number) => payload.findByID({ collection: 'users', depth: 0, id })
const ctxOf = (user: User): PanelContext => ({ now: new Date(), payload, user: panelUserOf({ ...user, collection: 'users' }) })

const api = (path: string, init: RequestInit & { token?: string } = {}) => {
  const { token, ...rest } = init
  const headers = new Headers(rest.headers)
  if (token) headers.set('Authorization', `JWT ${token}`)
  if (rest.body) headers.set('Content-Type', 'application/json')
  return handleEndpoints({ config, request: new Request(`http://localhost:3000/api${path}`, { ...rest, headers }) })
}

const tokenFor = async (email: string, password = PASSWORD): Promise<string> => {
  const { token } = await payload.login({ collection: 'users', data: { email, password } })
  if (!token) throw new Error('Login returned no token')
  return token
}

/** The browser's REST client, its requests answered by the engine's own handlers with the given session. */
const restFetch = (token: string) => ((url: string, init?: RequestInit) => api(url.replace(/^\/api/, ''), { ...init, token })) as unknown as typeof fetch

/** The account actions as the browser builds them for `id`, sent with `token`'s session. */
const accountActions = (token: string, id: number) => createAccountActions({ id, languageCookie: LANGUAGE_COOKIE }, restFetch(token))

/** Whose session a token still opens: the signed-in user's id, or null once the session is gone. */
const sessionOf = async (token: string): Promise<number | null> => {
  const body = (await (await api('/users/me', { token })).json()) as { user?: { id?: number } | null }
  return body.user?.id ?? null
}

const failureOf = async (promise: Promise<unknown>): Promise<PanelActionError> => {
  const failure = await promise.then(
    () => null,
    (error: unknown) => error,
  )
  expect(failure).toBeInstanceOf(PanelActionError)
  return failure as PanelActionError
}

let superadmin: User
let owner: User
let member: User
let colleague: User

beforeAll(async () => {
  payload = await getPayload({ config })
  superadmin = await make('superadmin', 'super')
  owner = await make('admin', 'owner')
  member = await make('member', 'member')
  colleague = await make('member', 'colleague')
})

afterAll(async () => {
  const { docs } = await payload.find({ collection: 'users', depth: 0, limit: 0, pagination: false, where: { email: { like: PREFIX } } })
  for (const doc of docs) await payload.delete({ collection: 'users', id: doc.id })
})

describe('own account data', () => {
  it('reads the caller’s own account with their access, in the panel language', async () => {
    expect(await getAccountData(ctxOf(member), 'es')).toEqual({ email: member.email, id: member.id, language: 'es', name: member.name, role: 'member' })
    expect(await getAccountData(ctxOf(owner), 'en')).toMatchObject({ email: owner.email, id: owner.id, language: 'en', role: 'admin' })
    // An unknown language falls back to Catalan, as the panel's strings do.
    expect((await getAccountData(ctxOf(owner), 'fr')).language).toBe('ca')
  })

  it('is not for the superadmin, who keeps the engine’s account screen', async () => {
    await expect(getAccountData(ctxOf(superadmin), 'ca')).rejects.toThrow()
  })
})

describe('own account actions', () => {
  it('a member edits their own name', async () => {
    const actions = accountActions(await tokenFor(member.email), member.id)
    // The form sends the email back with every save: the same address, in any letters, asks for no password.
    await actions.saveProfile({ email: ` ${member.email.toUpperCase()} `, name: 'Marta Nova' })
    expect(await reload(member.id)).toMatchObject({ email: member.email, name: 'Marta Nova', role: 'member' })
  })

  it('nobody changes their own role from the account', async () => {
    const memberToken = await tokenFor(member.email)
    const ownerToken = await tokenFor(owner.email)
    const before = await reload(member.id)

    // A request carrying a role is refused whole, by the collection's own rules: nothing of it is saved.
    for (const role of ['admin', 'superadmin']) {
      const res = await api(`/users/${member.id}`, { body: JSON.stringify({ name: 'Escalada', role }), method: 'PATCH', token: memberToken })
      expect(res.status, role).toBe(403)
    }
    const ownRole = await api(`/users/${owner.id}`, { body: JSON.stringify({ role: 'member' }), method: 'PATCH', token: ownerToken })
    expect(ownRole.status).toBe(403)
    expect(await reload(member.id)).toMatchObject({ name: before.name, role: 'member' })
    expect((await reload(owner.id)).role).toBe('admin')

    // The account's own write never sends a role, even when one is slipped into its input.
    const sneaky = { email: member.email, name: 'Sense rol', role: 'admin' } as unknown as { email: string; name: string }
    await accountActions(memberToken, member.id).saveProfile(sneaky)
    expect(await reload(member.id)).toMatchObject({ name: 'Sense rol', role: 'member' })
  })

  it('a member cannot write another account, and an owner cannot write a superadmin’s', async () => {
    const token = await tokenFor(member.email)
    const before = await reload(colleague.id)
    const failure = await failureOf(accountActions(token, colleague.id).saveProfile({ email: `${PREFIX}taken@subur.dev`, name: 'Intrusa' }))
    expect([403, 404]).toContain(failure.status)
    expect(await reload(colleague.id)).toMatchObject({ email: before.email, name: before.name })
    // An owner cannot see a superadmin, so cannot write one either.
    const ownerFailure = await failureOf(accountActions(await tokenFor(owner.email), superadmin.id).saveProfile({ email: superadmin.email, name: 'Intrusa' }))
    expect([403, 404]).toContain(ownerFailure.status)
    expect((await reload(superadmin.id)).name).toBe(superadmin.name)
  })

  it('an owner renames a member and changes their role, but writes neither their email nor their password', async () => {
    // With either, an owner could sign in as that person: only the agency's superadmin writes another person's.
    const target = await make('member', 'managed')
    const ownerToken = await tokenFor(owner.email)
    const patch = (body: Record<string, unknown>, token = ownerToken) => api(`/users/${target.id}`, { body: JSON.stringify(body), method: 'PATCH', token })

    expect((await patch({ name: 'Posat per la propietària' })).status).toBe(200)
    expect((await patch({ role: 'admin' })).status).toBe(200)
    expect(await reload(target.id)).toMatchObject({ email: target.email, name: 'Posat per la propietària', role: 'admin' })

    const nextEmail = `${PREFIX}managed-moved-${sequence}@subur.dev`
    const nextPassword = 'posada-per-una-propietaria'
    // Refused whole, the owner's own current password included: the name that travels with it is not saved either.
    for (const body of [
      { email: nextEmail },
      { email: target.email },
      { password: nextPassword },
      { currentPassword: PASSWORD, email: nextEmail, name: 'Colada', password: nextPassword },
    ]) {
      expect((await patch(body)).status, JSON.stringify(Object.keys(body))).toBe(403)
    }
    expect(await reload(target.id)).toMatchObject({ email: target.email, name: 'Posat per la propietària' })
    expect(await tokenFor(target.email)).toBeTruthy()
    await expect(tokenFor(target.email, nextPassword)).rejects.toThrow()
    await expect(tokenFor(nextEmail, nextPassword)).rejects.toThrow()

    // In bulk too: a query that matches other people carries no email and no password.
    for (const body of [{ password: nextPassword }, { email: nextEmail }]) {
      const bulk = await api(`/users?where[role][equals]=admin`, { body: JSON.stringify(body), method: 'PATCH', token: ownerToken })
      expect(bulk.status, JSON.stringify(Object.keys(body))).toBe(403)
    }
    expect(await tokenFor(target.email)).toBeTruthy()
    expect(await tokenFor(owner.email)).toBeTruthy()

    // The agency still can, from the engine's own screens, with no current password asked.
    const superToken = await tokenFor(superadmin.email)
    expect((await patch({ email: nextEmail, password: nextPassword }, superToken)).status).toBe(200)
    expect(await tokenFor(nextEmail, nextPassword)).toBeTruthy()
    // The role stays guarded: an owner may set a member's role from the team screen, never to superadmin.
    expect((await patch({ role: 'superadmin' })).status).toBe(403)
  })

  it('an email already in use is refused on the email field, and nothing changes', async () => {
    const token = await tokenFor(member.email)
    const before = await reload(member.id)
    const failure = await failureOf(
      accountActions(token, member.id).saveProfile({ currentPassword: PASSWORD, email: colleague.email.toUpperCase(), name: 'Canviada' }),
    )
    expect(failure.status).toBe(400)
    expect(failure.field?.path).toBe('email')
    expect(failure.field?.message).toBeTruthy()
    expect(await reload(member.id)).toMatchObject({ email: before.email, name: before.name })
    expect((await reload(colleague.id)).email).toBe(colleague.email)
  })

  it('a new email keeps the session and is the one to sign in with next time', async () => {
    const person = await make('admin', 'mover')
    const token = await tokenFor(person.email)
    const next = `${PREFIX}moved-${sequence}@subur.dev`
    const actions = accountActions(token, person.id)
    // A new address needs the current password: without it, or with a wrong one, the refusal names that field and
    // nothing is saved, the name sent along included.
    const none = await failureOf(actions.saveProfile({ email: next, name: 'Sense contrasenya' }))
    expect(none).toMatchObject({ field: { path: 'currentPassword' }, status: 400 })
    const wrong = await failureOf(actions.saveProfile({ currentPassword: 'no-es-aquesta', email: next, name: 'Sense contrasenya' }))
    expect(wrong).toMatchObject({ field: { message: answered.accountCurrentPasswordWrong, path: 'currentPassword' }, status: 400 })
    expect(await reload(person.id)).toMatchObject({ email: person.email, name: person.name })
    // The engine stores emails trimmed and in lower case; it asks for no verification (auth.verify is off).
    await actions.saveProfile({ currentPassword: PASSWORD, email: ` ${next.toUpperCase()} `, name: person.name ?? '' })
    expect((await reload(person.id)).email).toBe(next)
    expect(await sessionOf(token)).toBe(person.id)
    expect(await tokenFor(next)).toBeTruthy()
    await expect(tokenFor(person.email)).rejects.toThrow()
  })

  it('changing the password needs the current one; then the old one stops working and nothing echoes either', async () => {
    const person = await make('member', 'password')
    const token = await tokenFor(person.email)
    const next = 'una-contrasenya-nova-llarga'
    const calls: string[] = []
    const watching = ((url: string, init?: RequestInit) =>
      api(url.replace(/^\/api/, ''), { ...init, token }).then(async (res) => {
        calls.push(await res.clone().text())
        return res
      })) as unknown as typeof fetch
    const actions = createAccountActions({ id: person.id, languageCookie: LANGUAGE_COOKIE }, watching)
    // Straight to the route with the new password alone, as before this rule: refused, on the current password's field.
    const bare = await api(`/users/${person.id}`, { body: JSON.stringify({ password: next }), method: 'PATCH', token })
    expect(bare.status).toBe(400)
    const wrong = await failureOf(actions.changePassword({ current: 'no-es-aquesta', next }))
    expect(wrong).toMatchObject({ field: { message: answered.accountCurrentPasswordWrong, path: 'currentPassword' }, status: 400 })
    expect(await tokenFor(person.email)).toBeTruthy()
    calls.length = 0

    await actions.changePassword({ current: PASSWORD, next })
    expect(calls).toHaveLength(1)
    expect(calls[0]).not.toContain(next)
    expect(calls[0]).not.toContain(PASSWORD)
    expect(calls[0]).not.toMatch(/"(hash|salt|password|currentPassword)"/)
    await expect(tokenFor(person.email)).rejects.toThrow()
    expect(await tokenFor(person.email, next)).toBeTruthy()
    // The session that changed it stays open.
    expect(await sessionOf(token)).toBe(person.id)
  })

  it('a password under the minimum is refused by the server on the password field, and the old one still works', async () => {
    const person = await make('member', 'short')
    const nine = 'n'.repeat(PASSWORD_MIN_LENGTH - 1)
    const failure = await failureOf(accountActions(await tokenFor(person.email), person.id).changePassword({ current: PASSWORD, next: nine }))
    expect(failure.status).toBe(400)
    expect(failure.field).toEqual({ message: fill(answered.accountPasswordTooShort, { min: PASSWORD_MIN_LENGTH }), path: 'password' })
    expect(failure.message).not.toContain(nine)
    expect(await tokenFor(person.email)).toBeTruthy()
    await expect(tokenFor(person.email, nine)).rejects.toThrow()
  })

  it('the minimum binds the superadmin and the invitation link too, but not the boot or the seed', async () => {
    const nine = 'n'.repeat(PASSWORD_MIN_LENGTH - 1)
    const person = await make('member', 'minimum')
    // The agency, from the engine's screens: no current password asked, the minimum still applies.
    const superToken = await tokenFor(superadmin.email)
    const bySuper = await api(`/users/${person.id}`, { body: JSON.stringify({ password: nine }), method: 'PATCH', token: superToken })
    expect(bySuper.status).toBe(400)
    const created = await api('/users', {
      body: JSON.stringify({ email: `${PREFIX}minimum-new-${sequence}@subur.dev`, name: 'Curta', password: nine, role: 'member' }),
      method: 'POST',
      token: superToken,
    })
    expect(created.status).toBe(400)

    // The link of an invitation or of a forgotten password: the engine's reset route, with nobody signed in.
    const resetToken = await payload.forgotPassword({ collection: 'users', data: { email: person.email }, disableEmail: true })
    const reset = (password: string) => api('/users/reset-password', { body: JSON.stringify({ password, token: resetToken }), method: 'POST' })
    const short = await reset(nine)
    expect(short.status).toBe(400)
    expect(JSON.stringify(await short.json())).toContain(fill(answered.accountPasswordTooShort, { min: PASSWORD_MIN_LENGTH }))
    await expect(tokenFor(person.email, nine)).rejects.toThrow()
    expect((await reset(`${nine}n`)).status).toBe(200)
    expect(await tokenFor(person.email, `${nine}n`)).toBeTruthy()

    // The local API without a user (boot, seed, CLI) is not bound: an existing site's own values keep working.
    await payload.update({ collection: 'users', data: { password: 'abc' }, id: person.id })
    expect(await tokenFor(person.email, 'abc')).toBeTruthy()
  })

  it('five wrong current passwords lock the account as five wrong sign-ins do', async () => {
    const person = await make('member', 'locked')
    const token = await tokenFor(person.email)
    const actions = accountActions(token, person.id)
    const next = 'una-contrasenya-nova-llarga'
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await failureOf(actions.changePassword({ current: 'no-es-aquesta', next }))).field?.path).toBe('currentPassword')
    }
    // Locked: the right current password is refused as well, and nothing has changed.
    const locked = await failureOf(actions.changePassword({ current: PASSWORD, next }))
    expect(locked.status).toBe(401)
    expect(locked.field).toBeUndefined()
    await expect(tokenFor(person.email, next)).rejects.toThrow()
    await payload.unlock({ collection: 'users', data: { email: person.email, password: PASSWORD }, overrideAccess: true })
    expect(await tokenFor(person.email)).toBeTruthy()
  })

  it('signing out everywhere ends every session of the account and no one else’s', async () => {
    const person = await make('member', 'sessions')
    const here = await tokenFor(person.email)
    const elsewhere = await tokenFor(person.email)
    const other = await tokenFor(colleague.email)
    expect(await sessionOf(elsewhere)).toBe(person.id)

    await accountActions(here, person.id).signOutEverywhere()
    expect(await sessionOf(here)).toBeNull()
    expect(await sessionOf(elsewhere)).toBeNull()
    expect(await sessionOf(other)).toBe(colleague.id)
    expect(await tokenFor(person.email)).toBeTruthy()
  })
})

describe('the account view', () => {
  const viewOf = (user: User) =>
    ({
      initPageResult: { req: { i18n: { language: 'ca' }, payload, user: { ...user, collection: 'users' } } },
      params: {},
      searchParams: {},
    }) as unknown as AdminViewServerProps

  it('the superadministrator is sent to the engine account', async () => {
    const failure = await AccountView(viewOf(superadmin)).then(
      () => null,
      (error: unknown) => error as { digest?: string },
    )
    expect(failure?.digest).toMatch(/^NEXT_REDIRECT;\w+;\/admin\/account;/)
  })

  it('hands owners and members the account of the session’s user: the only id the screen’s actions are built with', async () => {
    for (const user of [owner, member]) {
      const frame = await AccountView(viewOf(user))
      const screen = (frame.props as { children: ReactElement }).children
      expect(isValidElement(screen)).toBe(true)
      // No `actions` prop: the screen builds them from `data.id`, which is the signed-in user's own id.
      const props = screen.props as { actions?: unknown; data: { email: string; id: number } }
      expect(props.actions).toBeUndefined()
      expect(props.data).toMatchObject({ email: user.email, id: user.id })
    }
  })
})
