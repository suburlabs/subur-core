// @vitest-environment node
// Signing in issues a JWT: under jsdom the token library rejects the claims object (see teamAccess.int.spec.ts).
// core/packages/core/tests/int/protoKey.int.spec.ts — a `__proto__` key in a request body. `JSON.parse` keeps it as an
// ordinary key, which no guard or field access looks at; the engine's deep copy then turns it into the copy's prototype,
// and whatever it carries is read back as if it had been sent in the open. Every such body is refused whole.
import config from '../fixtures/app/src/payload.config.js'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { User } from '../../src/types/subur-types.js'

const PASSWORD = 'proto-key-password'
const SMUGGLED = 'smuggled-in-a-prototype'
const PREFIX = 't031-proto-'

let payload: Payload
let sequence = 0

const make = async (role: User['role'], tag: string): Promise<User> => {
  sequence += 1
  return payload.create({ collection: 'users', data: { email: `${PREFIX}${tag}-${sequence}@subur.dev`, name: `${tag} ${sequence}`, password: PASSWORD, role } })
}
const reload = (id: number) => payload.findByID({ collection: 'users', depth: 0, id })

/** `body` is raw JSON text: an object literal with `__proto__` would set a prototype instead of carrying the key. */
const api = (path: string, init: { body?: BodyInit; headers?: Record<string, string>; method: string; token?: string }) => {
  const headers = new Headers(init.headers)
  if (init.token) headers.set('Authorization', `JWT ${init.token}`)
  if (typeof init.body === 'string') headers.set('Content-Type', 'application/json')
  return handleEndpoints({ config, request: new Request(`http://localhost:3000/api${path}`, { body: init.body, headers, method: init.method }) })
}
const tokenFor = async (email: string, password = PASSWORD): Promise<string> => {
  const { token } = await payload.login({ collection: 'users', data: { email, password } })
  if (!token) throw new Error('Login returned no token')
  return token
}
const signsIn = (email: string, password: string) => tokenFor(email, password).then(() => true, () => false)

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
  const { docs } = await payload.find({ collection: 'users', depth: 0, limit: 0, pagination: false, where: { email: { like: PREFIX } } })
  for (const doc of docs) await payload.delete({ collection: 'users', id: doc.id })
  const contacts = await payload.find({ collection: 'contacts', depth: 0, limit: 0, pagination: false, where: { name: { like: PREFIX } } })
  for (const doc of contacts.docs) await payload.delete({ collection: 'contacts', id: doc.id })
})

describe('a `__proto__` key in a request body', () => {
  it('does not make a member a superadmin', async () => {
    const res = await api(`/users/${member.id}`, { body: '{"name":"Escalada","__proto__":{"role":"superadmin"}}', method: 'PATCH', token: await tokenFor(member.email) })
    expect(res.status).toBe(400)
    expect(await reload(member.id)).toMatchObject({ name: member.name, role: 'member' })
  })

  it('does not let an owner set another person’s password or email, one by one or in bulk', async () => {
    const token = await tokenFor(owner.email)
    const target = await make('member', 'target')
    for (const body of [
      `{"name":"x","__proto__":{"password":"${SMUGGLED}"}}`,
      `{"__proto__":{"email":"${PREFIX}taken-over@subur.dev"}}`,
      `{"nested":{"deeper":[{"__proto__":{"password":"${SMUGGLED}"}}]}}`,
    ]) {
      expect((await api(`/users/${target.id}`, { body, method: 'PATCH', token })).status, body).toBe(400)
    }
    const bulk = await api('/users?where[role][equals]=member', { body: `{"__proto__":{"password":"${SMUGGLED}"}}`, method: 'PATCH', token })
    expect(bulk.status).toBe(400)
    expect(await reload(target.id)).toMatchObject({ email: target.email, name: target.name })
    expect(await signsIn(target.email, SMUGGLED)).toBe(false)
    expect(await signsIn(member.email, SMUGGLED)).toBe(false)
    expect(await signsIn(target.email, PASSWORD)).toBe(true)
  })

  it('does not change one’s own password without the current one, nor set one under the minimum', async () => {
    const person = await make('member', 'self')
    const token = await tokenFor(person.email)
    for (const password of [SMUGGLED, 'abc']) {
      const res = await api(`/users/${person.id}`, { body: `{"__proto__":{"password":"${password}"}}`, method: 'PATCH', token })
      expect(res.status, password).toBe(400)
      expect(await signsIn(person.email, password)).toBe(false)
    }
    // The agency is bound too: the minimum is its only rule, and the key would carry a password past it.
    const bySuper = await api(`/users/${person.id}`, { body: '{"__proto__":{"password":"abc"}}', method: 'PATCH', token: await tokenFor(superadmin.email) })
    expect(bySuper.status).toBe(400)
    expect(await signsIn(person.email, PASSWORD)).toBe(true)
  })

  it('is refused in a multipart body too, where the data travels as `_payload`', async () => {
    const form = new FormData()
    form.set('_payload', '{"__proto__":{"role":"superadmin"}}')
    const res = await api(`/users/${member.id}`, { body: form, method: 'PATCH', token: await tokenFor(member.email) })
    expect(res.status).toBe(400)
    expect((await reload(member.id)).role).toBe('member')
  })

  it('is refused on every collection and global, not only on users', async () => {
    const token = await tokenFor(owner.email)
    const created = await api('/contacts', { body: `{"channel":"phone","name":"${PREFIX}contact","__proto__":{"status":"won"}}`, method: 'POST', token })
    expect(created.status).toBe(400)
    const settings = await api('/globals/site-settings', { body: '{"__proto__":{"x":1}}', method: 'POST', token: await tokenFor(superadmin.email) })
    expect(settings.status).toBe(400)
  })

  it('leaves ordinary bodies alone, a field named like the key’s letters included', async () => {
    const token = await tokenFor(owner.email)
    const res = await api(`/users/${member.id}`, { body: '{"name":"__proto__ is only text here"}', method: 'PATCH', token })
    expect(res.status).toBe(200)
    expect((await reload(member.id)).name).toBe('__proto__ is only text here')
    await payload.update({ collection: 'users', data: { name: member.name }, id: member.id })
  })
})
