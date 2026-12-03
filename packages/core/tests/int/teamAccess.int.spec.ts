// @vitest-environment node
// Signing in issues a JWT: under jsdom the token library rejects the claims object ("payload must be an instance of
// Object"), because jsdom's globals come from another realm.
import config from '../fixtures/app/src/payload.config.js'
import { APIError, createLocalReq, docAccessOperation, type FieldAccess, Forbidden, getPayload, handleEndpoints, type Payload, ValidationError } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { canCreateRole, canUpdateRole } from '../../src/collections/Users/access.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import type { User } from '../../src/types/subur-types.js'

type Role = User['role']

const PASSWORD = 'team-password'
const PREFIX = 't4-team-'
const LAST_OWNER_MESSAGES = Object.values(panelStrings).map((strings) => strings.lastOwner)

let payload: Payload
let sequence = 0

const asUser = (doc: User) => ({ ...doc, collection: 'users' as const })

/** A fresh user through the local API without a user: the way the seed and the tests create them. */
const make = async (role: Role, tag: string): Promise<User> => {
  sequence += 1
  const email = `${PREFIX}${tag}-${sequence}@subur.dev`
  return payload.create({ collection: 'users', data: { email, name: tag, password: PASSWORD, role } })
}

const createAs = (actor: User, data: Partial<User> & { password?: string } = {}) => {
  sequence += 1
  return payload.create({
    collection: 'users',
    data: {
      email: `${PREFIX}created-${sequence}@subur.dev`,
      name: 'Created',
      password: PASSWORD,
      role: 'member',
      ...data,
    },
    overrideAccess: false,
    user: asUser(actor),
  })
}

const updateAs = (actor: User, id: number, data: Partial<User> & { password?: string }) =>
  payload.update({ collection: 'users', data, id, overrideAccess: false, user: asUser(actor) })

const deleteAs = (actor: User, id: number) =>
  payload.delete({ collection: 'users', id, overrideAccess: false, user: asUser(actor) })

const findAs = (actor: User, where = {}) =>
  payload.find({ collection: 'users', limit: 0, overrideAccess: false, pagination: false, user: asUser(actor), where })

const reload = (id: number) => payload.findByID({ collection: 'users', depth: 0, id })

// The engine types `unlock` data like a login (with `password`), but the operation only reads the email.
const unlockAs = (actor: User, email: string) =>
  payload.unlock({ collection: 'users', data: { email } as never, overrideAccess: false, req: { user: asUser(actor) } })

/**
 * Turns every other owner into a member for the duration of a test, so the given owners are the only ones.
 * Through the local API without a user: the last-owner guard does not apply there (seed and boot).
 */
const onlyOwners = async (keep: User[]): Promise<() => Promise<void>> => {
  const { docs } = await payload.find({
    collection: 'users',
    depth: 0,
    limit: 0,
    pagination: false,
    where: { and: [{ role: { equals: 'admin' } }, { id: { not_in: keep.map((user) => user.id) } }] },
  })
  for (const doc of docs) await payload.update({ collection: 'users', data: { role: 'member' }, id: doc.id })
  return async () => {
    for (const doc of docs) await payload.update({ collection: 'users', data: { role: 'admin' }, id: doc.id })
  }
}

const rejection = async (promise: Promise<unknown>): Promise<Error> => {
  try {
    await promise
  } catch (error) {
    return error as Error
  }
  throw new Error('Expected the operation to be rejected')
}

beforeAll(async () => {
  payload = await getPayload({ config })
  await payload.delete({ collection: 'users', where: { email: { like: PREFIX } } })
})

afterAll(async () => {
  // One by one by `id`: a bulk delete by `where` resolves even when a guard blocks a document.
  const { docs } = await payload.find({
    collection: 'users',
    depth: 0,
    limit: 0,
    pagination: false,
    where: { email: { like: PREFIX } },
  })
  for (const doc of docs) await payload.delete({ collection: 'users', id: doc.id })
})

describe('team rules: owner', () => {
  let superadmin: User
  let owner: User

  beforeAll(async () => {
    superadmin = await make('superadmin', 'owner-suite-super')
    owner = await make('admin', 'owner-suite-owner')
  })

  it('an owner creates a member', async () => {
    const created = await createAs(owner, { role: 'member' })
    expect(created.role).toBe('member')
  })

  it('an owner creates another owner', async () => {
    const created = await createAs(owner, { role: 'admin' })
    expect(created.role).toBe('admin')
  })

  it('an owner cannot create or promote to superadmin', async () => {
    await expect(createAs(owner, { role: 'superadmin' })).rejects.toBeInstanceOf(Forbidden)

    const member = await make('member', 'promote-target')
    await expect(updateAs(owner, member.id, { role: 'superadmin' })).rejects.toBeInstanceOf(Forbidden)
    await expect(updateAs(owner, owner.id, { role: 'superadmin' })).rejects.toBeInstanceOf(Forbidden)

    expect((await reload(member.id)).role).toBe('member')
    expect((await reload(owner.id)).role).toBe('admin')
  })

  it('an owner does not see superadmins', async () => {
    const found = await findAs(owner)
    expect(found.docs.every((u) => u.role !== 'superadmin')).toBe(true)
    expect(found.docs.map((u) => u.id)).toContain(owner.id)

    // A `where` on a superadmin's email or role must not reveal that it exists.
    expect((await findAs(owner, { email: { equals: superadmin.email } })).docs).toEqual([])
    expect((await findAs(owner, { role: { equals: 'superadmin' } })).docs).toEqual([])
    const counted = await payload.count({
      collection: 'users',
      overrideAccess: false,
      user: asUser(owner),
      where: { role: { equals: 'superadmin' } },
    })
    expect(counted.totalDocs).toBe(0)
    await expect(
      payload.findByID({ collection: 'users', id: superadmin.id, overrideAccess: false, user: asUser(owner) }),
    ).rejects.toThrow()
  })

  it('an owner cannot update or delete a superadmin', async () => {
    await expect(updateAs(owner, superadmin.id, { name: 'Taken over' })).rejects.toBeInstanceOf(Forbidden)
    await expect(
      updateAs(owner, superadmin.id, { email: `${PREFIX}hijack@subur.dev`, password: 'hijacked-password' }),
    ).rejects.toBeInstanceOf(Forbidden)
    await expect(deleteAs(owner, superadmin.id)).rejects.toBeInstanceOf(Forbidden)

    const untouched = await reload(superadmin.id)
    expect(untouched.email).toBe(superadmin.email)
    expect(untouched.name).toBe(superadmin.name)
    await expect(
      payload.login({ collection: 'users', data: { email: superadmin.email, password: PASSWORD } }),
    ).resolves.toMatchObject({ user: { id: superadmin.id } })
  })

  it('bulk updates and deletes by an owner skip superadmins', async () => {
    const updated = await payload.update({
      collection: 'users',
      data: { name: 'Bulk' },
      overrideAccess: false,
      user: asUser(owner),
      where: { id: { equals: superadmin.id } },
    })
    expect(updated.docs).toEqual([])

    const deleted = await payload.delete({
      collection: 'users',
      overrideAccess: false,
      user: asUser(owner),
      where: { id: { equals: superadmin.id } },
    })
    expect(deleted.docs).toEqual([])
    expect((await reload(superadmin.id)).name).toBe(superadmin.name)
  })

  it('an owner cannot unlock a superadmin, but can unlock a member', async () => {
    const member = await make('member', 'unlock-target')
    await expect(
      unlockAs(owner, superadmin.email),
    ).rejects.toBeInstanceOf(Forbidden)
    await expect(
      unlockAs(owner, member.email),
    ).resolves.toBe(true)
  })

  it('an owner changes the role of other owners and members', async () => {
    const member = await make('member', 'role-target')
    expect((await updateAs(owner, member.id, { role: 'admin' })).role).toBe('admin')
    expect((await updateAs(owner, member.id, { role: 'member' })).role).toBe('member')
  })

  it('an owner cannot change its own role', async () => {
    const coOwner = await make('admin', 'self-demote-co-owner')
    await expect(updateAs(coOwner, coOwner.id, { role: 'member' })).rejects.toBeInstanceOf(Forbidden)
    expect((await reload(coOwner.id)).role).toBe('admin')
  })

  it('an owner renames and deletes other owners and members, but writes neither their email nor their password', async () => {
    const coOwner = await make('admin', 'edit-co-owner')
    const member = await make('member', 'edit-member')
    const email = `${PREFIX}renamed-${member.id}@subur.dev`
    expect((await updateAs(owner, coOwner.id, { name: 'Renamed' })).name).toBe('Renamed')
    expect((await updateAs(owner, member.id, { name: 'Renamed too' })).name).toBe('Renamed too')
    // With either, an owner could sign in as that person; the local API with a user is bound like HTTP.
    for (const target of [coOwner, member]) {
      await expect(updateAs(owner, target.id, { email })).rejects.toBeInstanceOf(Forbidden)
      await expect(updateAs(owner, target.id, { password: 'a-password-set-by-an-owner' })).rejects.toBeInstanceOf(Forbidden)
      expect((await reload(target.id)).email).toBe(target.email)
    }
    await deleteAs(owner, member.id)
    await deleteAs(owner, coOwner.id)
    const left = await payload.find({ collection: 'users', where: { id: { in: [member.id, coOwner.id] } } })
    expect(left.docs).toEqual([])
  })
})

describe('team rules: member', () => {
  let owner: User
  let member: User

  beforeAll(async () => {
    owner = await make('admin', 'member-suite-owner')
    member = await make('member', 'member-suite-member')
  })

  it('a member cannot create users nor change any role, including its own', async () => {
    await expect(createAs(member, { role: 'member' })).rejects.toBeInstanceOf(Forbidden)
    await expect(updateAs(member, member.id, { role: 'admin' })).rejects.toBeInstanceOf(Forbidden)
    await expect(updateAs(member, member.id, { role: 'superadmin' })).rejects.toBeInstanceOf(Forbidden)
    await expect(updateAs(member, owner.id, { role: 'member' })).rejects.toBeInstanceOf(Forbidden)

    expect((await reload(member.id)).role).toBe('member')
    expect((await reload(owner.id)).role).toBe('admin')
  })

  it('a member only reads itself', async () => {
    const found = await findAs(member)
    expect(found.docs.map((u) => u.id)).toEqual([member.id])
    expect((await findAs(member, { email: { equals: owner.email } })).docs).toEqual([])
  })

  it('a member edits its own document, resending its own role unchanged', async () => {
    // The engine's account form sends the whole document back, `role` included.
    const updated = await updateAs(member, member.id, { name: 'Member renamed', role: 'member' })
    expect(updated.name).toBe('Member renamed')
    expect(updated.role).toBe('member')
  })

  it('through the local API with a user, one’s own password still needs the current one', async () => {
    const refused = await rejection(updateAs(member, member.id, { password: 'a-new-password-without-the-old' }))
    expect(refused).toBeInstanceOf(ValidationError)
    expect((refused as ValidationError).data.errors[0]?.path).toBe('currentPassword')
    const changed = await updateAs(member, member.id, { currentPassword: PASSWORD, password: 'a-new-password-with-the-old' } as never)
    // Said to be checked, never kept: no field of that name comes back, and the old password is the one replaced.
    expect(JSON.stringify(changed)).not.toContain(PASSWORD)
    await payload.update({ collection: 'users', data: { password: PASSWORD }, id: member.id })
  })

  it('a member cannot edit, delete or unlock anyone else, nor delete itself', async () => {
    await expect(updateAs(member, owner.id, { name: 'Taken over' })).rejects.toBeInstanceOf(Forbidden)
    await expect(
      updateAs(member, owner.id, { email: `${PREFIX}hijack-owner@subur.dev`, password: 'hijacked-password' }),
    ).rejects.toBeInstanceOf(Forbidden)
    await expect(deleteAs(member, owner.id)).rejects.toBeInstanceOf(Forbidden)
    await expect(deleteAs(member, member.id)).rejects.toBeInstanceOf(Forbidden)
    await expect(
      unlockAs(member, owner.email),
    ).rejects.toBeInstanceOf(Forbidden)

    expect((await reload(owner.id)).email).toBe(owner.email)
  })
})

describe('team rules: last owner', () => {
  let superadmin: User

  beforeAll(async () => {
    superadmin = await make('superadmin', 'last-suite-super')
  })

  it('the last owner cannot be demoted or deleted', async () => {
    const owner = await make('admin', 'last-owner')
    const restore = await onlyOwners([owner])
    try {
      const demoted = await rejection(updateAs(superadmin, owner.id, { role: 'member' }))
      expect(demoted).toBeInstanceOf(APIError)
      expect(LAST_OWNER_MESSAGES).toContain(demoted.message)

      const promoted = await rejection(updateAs(superadmin, owner.id, { role: 'superadmin' }))
      expect(LAST_OWNER_MESSAGES).toContain(promoted.message)

      const deletedBySelf = await rejection(deleteAs(owner, owner.id))
      expect(LAST_OWNER_MESSAGES).toContain(deletedBySelf.message)

      const deletedBySuperadmin = await rejection(deleteAs(superadmin, owner.id))
      expect(LAST_OWNER_MESSAGES).toContain(deletedBySuperadmin.message)

      expect((await reload(owner.id)).role).toBe('admin')
    } finally {
      await restore()
    }
  })

  it('with two owners, one can be demoted', async () => {
    const first = await make('admin', 'two-owners-a')
    const second = await make('admin', 'two-owners-b')
    const restore = await onlyOwners([first, second])
    try {
      expect((await updateAs(first, second.id, { role: 'member' })).role).toBe('member')
      const last = await rejection(updateAs(superadmin, first.id, { role: 'member' }))
      expect(LAST_OWNER_MESSAGES).toContain(last.message)
    } finally {
      await restore()
    }
  })

  it('a bulk demotion of every owner keeps at least one owner', async () => {
    const owners = [await make('admin', 'bulk-a'), await make('admin', 'bulk-b'), await make('admin', 'bulk-c')]
    const restore = await onlyOwners(owners)
    try {
      const result = await payload.update({
        collection: 'users',
        data: { role: 'member' },
        overrideAccess: false,
        user: asUser(superadmin),
        where: { id: { in: owners.map((user) => user.id) } },
      })
      expect(result.errors.length).toBeGreaterThan(0)
      for (const error of result.errors) expect(LAST_OWNER_MESSAGES).toContain(error.message)

      const { totalDocs } = await payload.count({ collection: 'users', where: { role: { equals: 'admin' } } })
      expect(totalDocs).toBeGreaterThanOrEqual(1)
    } finally {
      await restore()
    }
  })

  it('of two simultaneous demotions of the last two owners, exactly one is rejected', async () => {
    const first = await make('admin', 'race-a')
    const second = await make('admin', 'race-b')
    const restore = await onlyOwners([first, second])
    try {
      // Warm the pool so the two transactions really overlap (see lastSuperAdminLock.int.spec.ts).
      await Promise.all(
        [first, second].map((user) => payload.update({ collection: 'users', data: { name: user.name }, id: user.id })),
      )
      expect(payload.db.pool.totalCount).toBeGreaterThanOrEqual(2)

      const results = await Promise.allSettled([
        updateAs(first, second.id, { role: 'member' }),
        updateAs(second, first.id, { role: 'member' }),
      ])
      const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      expect(rejected).toHaveLength(1)
      expect(LAST_OWNER_MESSAGES).toContain((rejected[0].reason as Error).message)

      const { totalDocs } = await payload.count({ collection: 'users', where: { role: { equals: 'admin' } } })
      expect(totalDocs).toBe(1)
    } finally {
      await restore()
    }
  })

  it('the local API without a user is not limited: the seed and the boot can reset users', async () => {
    const owner = await make('admin', 'local-last-owner')
    const restore = await onlyOwners([owner])
    try {
      const demoted = await payload.update({ collection: 'users', data: { role: 'member' }, id: owner.id })
      expect(demoted.role).toBe('member')
      await payload.delete({ collection: 'users', id: owner.id })
    } finally {
      await restore()
    }
  })
})

describe('team rules over HTTP', () => {
  let owner: User
  let member: User
  let superadmin: User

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

  beforeAll(async () => {
    owner = await make('admin', 'http-owner')
    member = await make('member', 'http-member')
    superadmin = await make('superadmin', 'http-super')
  })

  it('/first-register is still closed', async () => {
    const email = `${PREFIX}first-register@subur.dev`
    const res = await api('/users/first-register', {
      body: JSON.stringify({ email, password: PASSWORD, role: 'superadmin' }),
      method: 'POST',
    })
    expect(res.status).toBe(404)
    expect((await payload.find({ collection: 'users', where: { email: { equals: email } } })).docs).toEqual([])
  })

  it('an anonymous request cannot create users', async () => {
    const res = await api('/users', {
      body: JSON.stringify({ email: `${PREFIX}anonymous@subur.dev`, password: PASSWORD, role: 'member' }),
      method: 'POST',
    })
    expect(res.status).toBe(403)
  })

  it('over REST an owner creates members but not superadmins, and a member creates nobody', async () => {
    const ownerToken = await tokenOf(owner)
    const created = await api('/users', {
      body: JSON.stringify({ email: `${PREFIX}rest-member@subur.dev`, password: PASSWORD, role: 'member' }),
      method: 'POST',
      token: ownerToken,
    })
    expect(created.status).toBe(201)

    const escalated = await api('/users', {
      body: JSON.stringify({ email: `${PREFIX}rest-super@subur.dev`, password: PASSWORD, role: 'superadmin' }),
      method: 'POST',
      token: ownerToken,
    })
    expect(escalated.status).toBe(403)

    const byMember = await api('/users', {
      body: JSON.stringify({ email: `${PREFIX}rest-by-member@subur.dev`, password: PASSWORD, role: 'member' }),
      method: 'POST',
      token: await tokenOf(member),
    })
    expect(byMember.status).toBe(403)
  })

  it('over REST an owner cannot find a superadmin by email', async () => {
    const res = await api(`/users?where[email][equals]=${encodeURIComponent(superadmin.email)}`, {
      method: 'GET',
      token: await tokenOf(owner),
    })
    expect(res.status).toBe(200)
    expect((await res.json()).totalDocs).toBe(0)
  })

  it('over REST a member cannot change its own role', async () => {
    const res = await api(`/users/${member.id}`, {
      body: JSON.stringify({ role: 'admin' }),
      method: 'PATCH',
      token: await tokenOf(member),
    })
    expect(res.status).toBe(403)
    expect((await reload(member.id)).role).toBe('member')
  })

  it('over REST the last-owner message follows the panel language', async () => {
    const lonely = await make('admin', 'http-last-owner')
    const restore = await onlyOwners([lonely])
    try {
      const res = await api(`/users/${lonely.id}`, {
        headers: { 'Accept-Language': 'ca' },
        method: 'DELETE',
        token: await tokenOf(lonely),
      })
      expect(res.status).toBe(400)
      expect(JSON.stringify(await res.json())).toContain(panelStrings.ca.lastOwner)
    } finally {
      await restore()
    }
  })

  it('over GraphQL an owner neither sees nor creates superadmins, and a member creates nobody', async () => {
    const { GRAPHQL_POST } = await import('@payloadcms/next/routes')
    const post = GRAPHQL_POST(config)
    const graphql = async (query: string, token: string) => {
      const res = await post(
        new Request('http://localhost:3000/api/graphql', {
          body: JSON.stringify({ query }),
          headers: { Authorization: `JWT ${token}`, 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      return (await res.json()) as {
        data?: Record<string, unknown>
        errors?: { extensions?: { statusCode?: number }; message: string }[]
      }
    }
    const createUser = (role: string) =>
      `mutation { createUser(data: { email: "${PREFIX}gql-${role}-${sequence++}@subur.dev", password: "${PASSWORD}", role: ${role} }) { id role } }`

    const ownerToken = await tokenOf(owner)
    const listed = await graphql(`{ Users(limit: 0) { docs { id role } } }`, ownerToken)
    const docs = (listed.data?.Users as { docs: { id: number; role: string }[] }).docs
    expect(docs.map((doc) => doc.id)).toContain(owner.id)
    expect(docs.every((doc) => doc.role !== 'superadmin')).toBe(true)

    const byEmail = await graphql(`{ Users(where: { email: { equals: "${superadmin.email}" } }) { totalDocs } }`, ownerToken)
    expect(byEmail.data?.Users).toEqual({ totalDocs: 0 })

    expect((await graphql(createUser('member'), ownerToken)).data?.createUser).toMatchObject({ role: 'member' })

    const escalated = await graphql(createUser('superadmin'), ownerToken)
    expect(escalated.data?.createUser ?? null).toBeNull()
    expect(escalated.errors?.map((error) => error.extensions?.statusCode)).toEqual([403])

    const byMember = await graphql(createUser('member'), await tokenOf(member))
    expect(byMember.data?.createUser ?? null).toBeNull()
    expect(byMember.errors?.map((error) => error.extensions?.statusCode)).toEqual([403])

    // The email and the password of another person are closed over GraphQL as over REST; their name is not.
    const update = (id: number, data: string) => `mutation { updateUser(id: ${id}, data: { ${data} }) { id name } }`
    for (const data of ['password: "set-over-graphql-by-owner"', `email: "${PREFIX}gql-moved@subur.dev"`]) {
      const refused = await graphql(update(member.id, data), ownerToken)
      expect(refused.data?.updateUser ?? null, data).toBeNull()
      expect(refused.errors?.map((error) => error.extensions?.statusCode), data).toEqual([403])
    }
    expect((await graphql(update(member.id, 'name: "Renamed over GraphQL"'), ownerToken)).data?.updateUser).toMatchObject({ name: 'Renamed over GraphQL' })
    // One's own password has no way through GraphQL: its schema has nowhere to say the current one.
    const own = await graphql(update(owner.id, 'password: "own-password-over-graphql"'), ownerToken)
    expect(own.data?.updateUser ?? null).toBeNull()
    expect(own.errors?.map((error) => error.extensions?.statusCode)).toEqual([400])
    expect(await tokenOf(member)).toBeTruthy()
    expect(await tokenOf(owner)).toBeTruthy()
  })
})

describe('the role field access, per operation', () => {
  const user = (role: Role, id: number) => ({ collection: 'users' as const, id, role }) as unknown as User
  const call = (access: FieldAccess, actor: User, target: { doc?: number; id?: number }) =>
    access({ ...(target.id === undefined ? {} : { id: target.id }), ...(target.doc === undefined ? {} : { doc: { id: target.doc } }), req: { user: actor } } as never)
  // No id, the actor's own id, someone else's id; and the shape of the engine's document permissions: no `id`, the
  // document in `doc` (getEntityPermissions does not pass `id` on to the field access functions).
  const targets = { noId: {}, ownId: { id: 1 }, otherId: { id: 2 }, ownDoc: { doc: 1 }, otherDoc: { doc: 2 } }
  const expected: Record<'create' | 'update', Record<Role, Record<keyof typeof targets, boolean>>> = {
    create: {
      superadmin: { noId: true, ownId: true, otherId: true, ownDoc: true, otherDoc: true },
      admin: { noId: true, ownId: true, otherId: true, ownDoc: true, otherDoc: true },
      member: { noId: false, ownId: false, otherId: false, ownDoc: false, otherDoc: false },
    },
    update: {
      superadmin: { noId: true, ownId: true, otherId: true, ownDoc: true, otherDoc: true },
      admin: { noId: false, ownId: false, otherId: true, ownDoc: false, otherDoc: true },
      member: { noId: false, ownId: false, otherId: false, ownDoc: false, otherDoc: false },
    },
  }
  const functions = { create: canCreateRole, update: canUpdateRole }

  for (const operation of ['create', 'update'] as const) {
    for (const role of ['superadmin', 'admin', 'member'] as const) {
      it(`${operation} by ${role}`, () => {
        const got = Object.fromEntries(Object.entries(targets).map(([name, target]) => [name, call(functions[operation], user(role, 1), target)]))
        expect(got).toEqual(expected[operation][role])
      })
    }
  }

  it('without a user, nobody sets a role', () => {
    for (const access of [canCreateRole, canUpdateRole]) expect(access({ id: 2, req: { user: null } } as never)).toBe(false)
  })
})

describe('the role field in the document permissions the admin UI gets', () => {
  let owner: User
  let member: User
  let superadmin: User

  beforeAll(async () => {
    owner = await make('admin', 'perm-owner')
    member = await make('member', 'perm-member')
    superadmin = await make('superadmin', 'perm-super')
  })

  /**
   * The engine's own computation, as the account view and the document view make it (getDocumentPermissions in the
   * engine's Next package, not exported): `docAccessOperation` with the document id and the document as `data`.
   */
  const fieldsFor = async (actor: User, target: User) => {
    const req = await createLocalReq({ user: asUser(actor) }, payload)
    const data = await payload.findByID({ collection: 'users', depth: 0, id: target.id })
    const permissions = await docAccessOperation({ collection: payload.collections.users, data: { ...data, _status: 'draft' }, id: target.id, req })
    return permissions.fields as Record<string, { update?: boolean } | true>
  }
  const updatable = (field: { update?: boolean } | true | undefined) => field === true || field?.update === true

  it('an owner\'s own account: the role is not updatable, the email is', async () => {
    const fields = await fieldsFor(owner, owner)
    expect(updatable(fields.role)).toBe(false)
    expect(updatable(fields.email)).toBe(true)
  })

  it('another team member\'s document, for an owner: the role is updatable', async () => {
    expect(updatable((await fieldsFor(owner, member)).role)).toBe(true)
  })

  it('a member\'s own account: the role is not updatable', async () => {
    expect(updatable((await fieldsFor(member, member)).role)).toBe(false)
  })

  it('a superadmin: the role is updatable on its own account and on anyone else\'s', async () => {
    expect(updatable((await fieldsFor(superadmin, superadmin)).role)).toBe(true)
    expect(updatable((await fieldsFor(superadmin, owner)).role)).toBe(true)
  })
})
