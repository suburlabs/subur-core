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
import { AccountView } from '../../src/panel/views/AccountView.js'
import { panelUserOf, type PanelContext } from '../../src/panel/views/context.js'
import type { User } from '../../src/types/subur-types.js'

const PASSWORD = 'panel-account-password'
const PREFIX = 't6-account-'
const LANGUAGE_COOKIE = 'subur-lng'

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
    await actions.saveProfile({ email: member.email, name: 'Marta Nova' })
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

  it('phase-1 team rule: an owner may write a member’s name, email and password over REST (only the role is guarded)', async () => {
    // The users access lets an owner update every user but a superadmin, and only `role` has field access. This is the
    // team rule of phase 1, not something the own account screen offers: its actions only ever carry the session user's
    // id (see `AccountView`). Whether owners keep this power is an open product decision; this test pins what is true.
    const target = await make('member', 'managed')
    const ownerToken = await tokenFor(owner.email)
    const nextEmail = `${PREFIX}managed-moved-${sequence}@subur.dev`
    const nextPassword = 'posada-per-una-propietaria'
    const res = await api(`/users/${target.id}`, {
      body: JSON.stringify({ email: nextEmail, name: 'Posat per la propietària', password: nextPassword }),
      method: 'PATCH',
      token: ownerToken,
    })
    expect(res.status).toBe(200)
    expect(await reload(target.id)).toMatchObject({ email: nextEmail, name: 'Posat per la propietària', role: 'member' })
    await expect(tokenFor(nextEmail)).rejects.toThrow()
    expect(await tokenFor(nextEmail, nextPassword)).toBeTruthy()
    // The role stays guarded: an owner may set a member's role from the team screen, never to superadmin.
    expect((await api(`/users/${target.id}`, { body: JSON.stringify({ role: 'superadmin' }), method: 'PATCH', token: ownerToken })).status).toBe(403)
  })

  it('an email already in use is refused on the email field, and nothing changes', async () => {
    const token = await tokenFor(member.email)
    const before = await reload(member.id)
    const failure = await failureOf(accountActions(token, member.id).saveProfile({ email: colleague.email.toUpperCase(), name: 'Canviada' }))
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
    // The engine stores emails trimmed and in lower case; it asks for no verification (auth.verify is off).
    await accountActions(token, person.id).saveProfile({ email: ` ${next.toUpperCase()} `, name: person.name ?? '' })
    expect((await reload(person.id)).email).toBe(next)
    expect(await sessionOf(token)).toBe(person.id)
    expect(await tokenFor(next)).toBeTruthy()
    await expect(tokenFor(person.email)).rejects.toThrow()
  })

  it('changing the password needs only the new one; the old one stops working and nothing echoes it', async () => {
    const person = await make('member', 'password')
    const token = await tokenFor(person.email)
    const next = 'una-contrasenya-nova-llarga'
    const calls: string[] = []
    const watching = ((url: string, init?: RequestInit) =>
      api(url.replace(/^\/api/, ''), { ...init, token }).then(async (res) => {
        calls.push(await res.clone().text())
        return res
      })) as unknown as typeof fetch
    await createAccountActions({ id: person.id, languageCookie: LANGUAGE_COOKIE }, watching).changePassword(next)
    expect(calls).toHaveLength(1)
    expect(calls[0]).not.toContain(next)
    expect(calls[0]).not.toMatch(/"(hash|salt|password)"/)
    await expect(tokenFor(person.email)).rejects.toThrow()
    expect(await tokenFor(person.email, next)).toBeTruthy()
    // The session that changed it stays open.
    expect(await sessionOf(token)).toBe(person.id)
  })

  it('a password the engine refuses comes back on the password field, and the old one still works', async () => {
    const person = await make('member', 'short')
    const failure = await failureOf(accountActions(await tokenFor(person.email), person.id).changePassword('ab'))
    expect(failure.status).toBe(400)
    expect(failure.field?.path).toBe('password')
    expect(failure.message).not.toContain('ab')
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
