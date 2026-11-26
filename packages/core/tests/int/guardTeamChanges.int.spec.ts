import config from '../fixtures/app/src/payload.config.js'
import { Forbidden, getPayload } from 'payload'
import { describe, expect, it } from 'vitest'

import { guardTeamChanges } from '../../src/collections/Users/hooks/guardTeamChanges.js'

type HookCase = {
  data?: Record<string, unknown>
  id?: number | string
  operation?: string
  payloadAPI?: string
  user?: unknown
}

const build = ({ data = { email: 'x@x.example' }, id, operation = 'create', payloadAPI = 'REST', user = null }: HookCase) => {
  const args = { collection: { config: { slug: 'users' } }, data, id }
  const hook = { args, collection: { slug: 'users' }, context: {}, operation, req: { payloadAPI, user } } as never
  return { args, hook }
}

const superadmin = { id: 1, role: 'superadmin' }
const owner = { id: 2, role: 'admin' }
const member = { id: 3, role: 'member' }

const passes = (input: HookCase) => {
  const { args, hook } = build(input)
  // The engine expects the operation's arguments back, untouched.
  expect(guardTeamChanges(hook)).toBe(args)
}

const rejects = (input: HookCase) => expect(() => guardTeamChanges(build(input).hook)).toThrow(Forbidden)

describe('guardTeamChanges: creating users', () => {
  it('rejects a creation over HTTP with nobody signed in', () => {
    rejects({})
  })

  it('rejects a creation over GraphQL with nobody signed in', () => {
    rejects({ payloadAPI: 'GraphQL' })
  })

  it('rejects a creation by a member, over HTTP or the local API', () => {
    rejects({ data: { role: 'member' }, user: member })
    rejects({ data: { role: 'member' }, payloadAPI: 'local', user: member })
  })

  it('lets an owner create owners and members, but not superadmins', () => {
    passes({ data: { role: 'member' }, user: owner })
    passes({ data: { role: 'admin' }, user: owner })
    passes({ data: {}, user: owner })
    rejects({ data: { role: 'superadmin' }, user: owner })
    rejects({ data: { role: 'superadmin' }, payloadAPI: 'local', user: owner })
  })

  it('lets a superadmin create any user over HTTP', () => {
    passes({ data: { role: 'superadmin' }, user: superadmin })
  })

  it('lets the local API without a user through: boot, seed and tests', () => {
    passes({ data: { role: 'superadmin' }, payloadAPI: 'local' })
  })
})

describe('guardTeamChanges: writing roles', () => {
  it('nobody but a superadmin writes the superadmin role', () => {
    rejects({ data: { role: 'superadmin' }, id: 3, operation: 'update', user: owner })
    rejects({ data: { role: 'superadmin' }, id: 2, operation: 'update', user: owner })
    rejects({ data: { role: 'superadmin' }, id: 3, operation: 'update', user: member })
    passes({ data: { role: 'superadmin' }, id: 2, operation: 'update', user: superadmin })
  })

  it('an owner sets the role of others but not its own', () => {
    passes({ data: { role: 'admin' }, id: 3, operation: 'update', user: owner })
    passes({ data: { role: 'member' }, id: '4', operation: 'update', user: owner })
    rejects({ data: { role: 'member' }, id: 2, operation: 'update', user: owner })
    rejects({ data: { role: 'member' }, id: '2', operation: 'update', user: owner })
    passes({ data: { role: 'admin' }, id: 2, operation: 'update', user: owner })
  })

  it('a member only resends its own role, unchanged', () => {
    passes({ data: { name: 'x', role: 'member' }, id: 3, operation: 'update', user: member })
    rejects({ data: { role: 'admin' }, id: 3, operation: 'update', user: member })
    rejects({ data: { role: 'member' }, id: 2, operation: 'update', user: member })
    rejects({ data: { role: 'member' }, operation: 'update', user: member })
  })

  it('leaves updates without a role alone', () => {
    passes({ data: { name: 'x' }, id: 2, operation: 'update', user: member })
    passes({ data: { name: 'x' }, operation: 'update' })
  })

  it('does not touch the other operations', () => {
    for (const operation of ['login', 'read', 'delete', 'refresh', 'resetPassword', 'forgotPassword', 'unlock']) {
      passes({ data: { role: 'superadmin' }, operation, user: member })
    }
  })
})

describe('the users collection is wired against open sign-up and role escalation', () => {
  it('carries the guard in `hooks.beforeOperation`', async () => {
    const payload = await getPayload({ config })
    // The fixture config comes from `dist/` (`@suburlabs/core/config`): the wiring is checked against that module's
    // function, not the one in `src/` (another instance).
    const wired = await import('../../dist/collections/Users/hooks/guardTeamChanges.js')
    expect(payload.collections.users.config.hooks.beforeOperation).toContain(wired.guardTeamChanges)
  })

  it('our `/first-register` route resolves before the engine one', async () => {
    const payload = await getPayload({ config })
    const endpoints = payload.collections.users.config.endpoints

    if (endpoints === false) throw new Error('The users collection exposes no endpoint.')

    const matches = endpoints.filter((endpoint) => endpoint.method === 'post' && endpoint.path === '/first-register')
    // Two: ours and the engine's. The dispatcher takes the first match.
    expect(matches).toHaveLength(2)

    const response = await matches[0].handler({} as never)
    expect(response.status).toBe(404)
  })
})
