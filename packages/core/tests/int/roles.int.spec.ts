import config from '../fixtures/app/src/payload.config.js'
import { Forbidden, getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
  isOwnerOrSuperAdmin,
  isOwnerUser,
  isSuperAdmin,
  isSuperAdminUser,
  isTeam,
  isTeamUser,
} from '../../src/access/roles.js'
import { manageUsers, readOrUpdateUsers } from '../../src/collections/Users/access.js'

const args = (user: unknown) => ({ req: { user } }) as never

describe('funciones de acceso por rol', () => {
  it('reconoce al superadministrador', () => {
    expect(isSuperAdminUser({ role: 'superadmin' })).toBe(true)
    expect(isSuperAdminUser({ role: 'admin' })).toBe(false)
    expect(isSuperAdminUser(null)).toBe(false)
  })

  it('isSuperAdmin solo deja pasar al superadministrador', () => {
    expect(isSuperAdmin(args({ id: 1, role: 'superadmin' }))).toBe(true)
    expect(isSuperAdmin(args({ id: 2, role: 'admin' }))).toBe(false)
    expect(isSuperAdmin(args(null))).toBe(false)
  })

  it('recognises the owner and the team', () => {
    expect(isOwnerUser({ role: 'admin' })).toBe(true)
    expect(isOwnerUser({ role: 'member' })).toBe(false)
    expect(isOwnerUser({ role: 'superadmin' })).toBe(false)
    expect(isOwnerUser(null)).toBe(false)
    for (const role of ['admin', 'member', 'superadmin']) expect(isTeamUser({ role }), role).toBe(true)
    expect(isTeamUser({ role: 'visitor' })).toBe(false)
    expect(isTeamUser({ role: null })).toBe(false)
    expect(isTeamUser(undefined)).toBe(false)
  })

  it('isTeam lets in the whole team; isOwnerOrSuperAdmin only the owner and the superadmin', () => {
    expect(isTeam(args({ id: 3, role: 'member' }))).toBe(true)
    expect(isTeam(args(null))).toBe(false)
    expect(isOwnerOrSuperAdmin(args({ id: 1, role: 'superadmin' }))).toBe(true)
    expect(isOwnerOrSuperAdmin(args({ id: 2, role: 'admin' }))).toBe(true)
    expect(isOwnerOrSuperAdmin(args({ id: 3, role: 'member' }))).toBe(false)
    expect(isOwnerOrSuperAdmin(args(null))).toBe(false)
  })

  it('users access: owners never reach superadmins, members only themselves', () => {
    const notSuperAdmin = { role: { not_equals: 'superadmin' } }
    expect(readOrUpdateUsers(args({ id: 1, role: 'superadmin' }))).toBe(true)
    expect(readOrUpdateUsers(args({ id: 2, role: 'admin' }))).toEqual(notSuperAdmin)
    expect(readOrUpdateUsers(args({ id: 3, role: 'member' }))).toEqual({ id: { equals: 3 } })
    expect(readOrUpdateUsers(args(null))).toBe(false)
    expect(manageUsers(args({ id: 1, role: 'superadmin' }))).toBe(true)
    expect(manageUsers(args({ id: 2, role: 'admin' }))).toEqual(notSuperAdmin)
    expect(manageUsers(args({ id: 3, role: 'member' }))).toBe(false)
    expect(manageUsers(args(null))).toBe(false)
  })
})

describe('colección de usuarios', () => {
  let payload: Payload
  const emails = ['f1-super-a@subur.dev', 'f1-super-b@subur.dev', 'f1-member@subur.dev']
  const ids: Record<string, number> = {}

  beforeAll(async () => {
    payload = await getPayload({ config })
    await payload.delete({ collection: 'users', where: { email: { in: emails } } })
    for (const [email, role] of [
      [emails[0], 'superadmin'],
      [emails[1], 'superadmin'],
      [emails[2], 'member'],
    ] as const) {
      const user = await payload.create({
        collection: 'users',
        data: { email, name: email, password: 'test-password', role },
      })
      ids[email] = user.id
    }
  })

  afterAll(async () => {
    await payload.delete({ collection: 'users', where: { email: { in: emails } } })
  })

  it('asigna el rol admin por defecto', async () => {
    const user = await payload.create({
      collection: 'users',
      // `role` s'omet expressament per provar el `defaultValue`: el tipus de `create` exigeix
      // igualment el camp perquè és `required`, encara que tingui valor per defecte.
      data: { email: 'f1-default@subur.dev', name: 'Default', password: 'test-password' } as never,
    })
    expect(user.role).toBe('admin')
    await payload.delete({ collection: 'users', id: user.id })
  })

  it('a team member only reads itself', async () => {
    const member = await payload.findByID({ collection: 'users', id: ids[emails[2]] })
    const result = await payload.find({
      collection: 'users',
      overrideAccess: false,
      user: { ...member, collection: 'users' },
    })
    expect(result.docs.map((doc) => doc.email)).toEqual([emails[2]])
  })

  it('a team member cannot create users nor change its role', async () => {
    const member = await payload.findByID({ collection: 'users', id: ids[emails[2]] })
    const user = { ...member, collection: 'users' as const }

    await expect(
      payload.create({
        collection: 'users',
        data: { email: 'f1-intruder@subur.dev', name: 'x', password: 'test-password', role: 'admin' },
        overrideAccess: false,
        user,
      }),
    ).rejects.toThrow(Forbidden)

    // A role change fails outright rather than being dropped (`guardTeamChanges`).
    await expect(
      payload.update({
        collection: 'users',
        data: { name: 'Nombre nuevo', role: 'superadmin' },
        id: member.id,
        overrideAccess: false,
        user,
      }),
    ).rejects.toThrow(Forbidden)

    const updated = await payload.update({
      collection: 'users',
      data: { name: 'Nombre nuevo' },
      id: member.id,
      overrideAccess: false,
      user,
    })
    expect(updated.name).toBe('Nombre nuevo')
    expect(updated.role).toBe('member')
  })

  it('a team member cannot update or delete other documents, nor delete its own', async () => {
    const member = await payload.findByID({ collection: 'users', id: ids[emails[2]] })
    const user = { ...member, collection: 'users' as const }

    // Updating someone else's document: `readOrUpdateUsers` answers with a `where`
    // constraint that leaves it out; the engine answers Forbidden.
    await expect(
      payload.update({
        collection: 'users',
        data: { name: 'Intento ajeno' },
        id: ids[emails[0]],
        overrideAccess: false,
        user,
      }),
    ).rejects.toThrow(Forbidden)

    // Deleting someone else's document: `manageUsers` answers `false` for a member;
    // the engine answers Forbidden before looking the document up.
    await expect(
      payload.delete({ collection: 'users', id: ids[emails[0]], overrideAccess: false, user }),
    ).rejects.toThrow(Forbidden)

    // Deleting its own document: a member deletes nobody, itself included. Forbidden too.
    await expect(
      payload.delete({ collection: 'users', id: member.id, overrideAccess: false, user }),
    ).rejects.toThrow(Forbidden)
  })

  // Dins d'aquest `describe` perquè aquí ja hi ha, segur, dos superadmins.
  it('impide degradar o borrar al último superadministrador', async () => {
    const { docs } = await payload.find({
      collection: 'users',
      limit: 0,
      pagination: false,
      where: { role: { equals: 'superadmin' } },
    })
    const [last, ...others] = docs
    for (const other of others) {
      await payload.update({ collection: 'users', data: { role: 'admin' }, id: other.id })
    }
    try {
      await expect(
        payload.update({ collection: 'users', data: { role: 'admin' }, id: last.id }),
      ).rejects.toThrow(/superadministrador/)
      await expect(payload.delete({ collection: 'users', id: last.id })).rejects.toThrow(
        /superadministrador/,
      )
    } finally {
      for (const other of others) {
        await payload.update({ collection: 'users', data: { role: 'superadmin' }, id: other.id })
      }
    }
  })

  it('el borrado por `where` no rechaza la promesa: la guarda deja el error en `errors[]`', async () => {
    const { docs } = await payload.find({
      collection: 'users',
      limit: 0,
      pagination: false,
      where: { role: { equals: 'superadmin' } },
    })
    const [last, ...others] = docs
    for (const other of others) {
      await payload.update({ collection: 'users', data: { role: 'admin' }, id: other.id })
    }
    try {
      const result = await payload.delete({
        collection: 'users',
        where: { id: { equals: last.id } },
      })
      expect(result.docs).toEqual([])
      expect(result.errors).toHaveLength(1)
      expect(result.errors[0].message).toMatch(/superadministrador/)

      const stillThere = await payload.findByID({ collection: 'users', id: last.id })
      expect(stillThere.id).toBe(last.id)
    } finally {
      for (const other of others) {
        await payload.update({ collection: 'users', data: { role: 'superadmin' }, id: other.id })
      }
    }
  })
})
