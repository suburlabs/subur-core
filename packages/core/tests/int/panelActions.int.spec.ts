import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createAccountActions, createRestActions, messageOf, PanelActionError } from '../../src/panel/client/actions.js'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status })

let fetchMock: ReturnType<typeof vi.fn>
const actions = () => createRestActions(fetchMock as unknown as typeof fetch)

beforeEach(() => {
  fetchMock = vi.fn(async () => json({ doc: { id: 7 } }))
})

const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit]
  return { init, url }
}

describe('contact actions', () => {
  it('setStatus PATCHes only the status', async () => {
    await actions().contacts.setStatus(7, 'contacted')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/contacts/7',
      expect.objectContaining({ body: JSON.stringify({ status: 'contacted' }), method: 'PATCH' }),
    )
  })

  it('sends cookies and JSON', async () => {
    await actions().contacts.setStatus(7, 'won')
    const { init } = lastCall()
    expect(init.credentials).toBe('include')
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json')
  })

  it('create POSTs the input and returns the new id', async () => {
    const result = await actions().contacts.create({ channel: 'phone', name: 'Ada Prova' })
    expect(lastCall().url).toBe('/api/contacts')
    expect(lastCall().init.method).toBe('POST')
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ channel: 'phone', name: 'Ada Prova' })
    expect(result).toEqual({ id: 7 })
  })

  it('setFollowUp sends the day as noon UTC, or null to clear it', async () => {
    await actions().contacts.setFollowUp(7, '2026-01-15')
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ followUpOn: '2026-01-15T12:00:00.000Z' })
    await actions().contacts.setFollowUp(7, null)
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ followUpOn: null })
  })

  it('setAssignee and setSubject PATCH one field each', async () => {
    await actions().contacts.setAssignee(7, 3)
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ assignee: 3 })
    await actions().contacts.setAssignee(7, null)
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ assignee: null })
    await actions().contacts.setSubject(7, 'Quote')
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ subject: 'Quote' })
  })

  it('addNote POSTs { body } to the notes endpoint', async () => {
    await actions().contacts.addNote(7, 'Called back')
    expect(lastCall().url).toBe('/api/contacts/7/notes')
    expect(lastCall().init.method).toBe('POST')
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ body: 'Called back' })
  })

  it('remove DELETEs the contact without a body', async () => {
    await actions().contacts.remove(7)
    expect(lastCall().url).toBe('/api/contacts/7')
    expect(lastCall().init.method).toBe('DELETE')
    expect(lastCall().init.body).toBeUndefined()
  })

  it('uses another base path when given one', async () => {
    await createRestActions(fetchMock as unknown as typeof fetch, '/cms/api').contacts.remove(7)
    expect(lastCall().url).toBe('/cms/api/contacts/7')
  })
})

describe('team actions', () => {
  it('invite, resend, setRole and remove call the users routes', async () => {
    fetchMock.mockImplementation(async () => json({ sent: true }))
    const { team } = actions()
    expect(await team.invite({ email: 'eva@prova.example', name: 'Eva', role: 'member' })).toEqual({ sent: true })
    expect(lastCall().url).toBe('/api/users/invite')
    expect(lastCall().init.method).toBe('POST')
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ email: 'eva@prova.example', name: 'Eva', role: 'member' })

    fetchMock.mockImplementation(async () => json({ link: 'https://x.example/l', sent: false }))
    expect(await team.resend(4)).toEqual({ link: 'https://x.example/l', sent: false })
    expect(lastCall().url).toBe('/api/users/4/invite')
    expect(lastCall().init.method).toBe('POST')

    await team.setRole(4, 'admin')
    expect(lastCall().url).toBe('/api/users/4')
    expect(lastCall().init.method).toBe('PATCH')
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ role: 'admin' })

    await team.remove(4)
    expect(lastCall().url).toBe('/api/users/4')
    expect(lastCall().init.method).toBe('DELETE')
  })
})

describe('account actions', () => {
  const account = (base?: string) => createAccountActions({ id: 7, languageCookie: 'subur-lng' }, fetchMock as unknown as typeof fetch, base)

  it('saveProfile PATCHes the own user with the name and the email only', async () => {
    await account().saveProfile({ email: 'eva@prova.example', name: 'Eva', role: 'admin' } as unknown as { email: string; name: string })
    expect(lastCall().url).toBe('/api/users/7')
    expect(lastCall().init.method).toBe('PATCH')
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ email: 'eva@prova.example', name: 'Eva' })
    expect(lastCall().init.credentials).toBe('include')
  })

  it('saveProfile sends the current password along when it is given, for a new email', async () => {
    await account().saveProfile({ currentPassword: 'la-d-ara', email: 'eva.nova@prova.example', name: 'Eva' })
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ currentPassword: 'la-d-ara', email: 'eva.nova@prova.example', name: 'Eva' })
  })

  it('changePassword PATCHes the new password with the current one', async () => {
    await account().changePassword({ current: 'la-d-ara', next: 'nova-i-llarga' })
    expect(lastCall().url).toBe('/api/users/7')
    expect(lastCall().init.method).toBe('PATCH')
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ currentPassword: 'la-d-ara', password: 'nova-i-llarga' })
  })

  it('signOutEverywhere POSTs to the engine’s sign-out with every session', async () => {
    await account('/cms/api').signOutEverywhere()
    expect(lastCall().url).toBe('/cms/api/users/logout?allSessions=true')
    expect(lastCall().init.method).toBe('POST')
    expect(lastCall().init.body).toBeUndefined()
  })

  it('every request targets the account the actions were built for, and no other', async () => {
    const forId = async (id: number) => {
      fetchMock.mockClear()
      const actions = createAccountActions({ id, languageCookie: 'subur-lng' }, fetchMock as unknown as typeof fetch)
      await actions.saveProfile({ email: 'eva@prova.example', name: 'Eva' })
      await actions.changePassword({ current: 'la-d-ara', next: 'nova-i-llarga' })
      await actions.signOutEverywhere()
      return fetchMock.mock.calls.map(([url, init]) => ({ body: String((init as RequestInit).body ?? ''), url: String(url) }))
    }
    for (const id of [7, 41]) {
      const calls = await forId(id)
      expect(calls).toHaveLength(3)
      // The writes name only this id; the sign-out names no id at all, it acts on the session that sends it.
      expect(calls.map((call) => call.url)).toEqual([`/api/users/${id}`, `/api/users/${id}`, '/api/users/logout?allSessions=true'])
      for (const { body } of calls) expect(body).not.toMatch(/"id"|"role"|"user"/)
    }
  })
})

describe('errors', () => {
  it('a field the engine names comes with the error, next to the summary message', async () => {
    fetchMock.mockImplementation(async () =>
      json({ errors: [{ data: { errors: [{ message: 'Value must be unique', path: 'email' }] }, message: 'The following field is invalid: Email' }] }, 400),
    )
    const failure = (await actions().contacts.setSubject(7, 'x').catch((error: unknown) => error)) as PanelActionError
    expect(failure.message).toBe('The following field is invalid: Email')
    expect(failure.field).toEqual({ message: 'Value must be unique', path: 'email' })

    fetchMock.mockImplementation(async () => json({ errors: [{ message: 'Not allowed' }] }, 403))
    expect(((await actions().contacts.remove(7).catch((error: unknown) => error)) as PanelActionError).field).toBeUndefined()
  })

  it('a server error becomes a PanelActionError with the server message and status', async () => {
    fetchMock.mockImplementation(async () => json({ errors: [{ message: 'Not allowed' }] }, 403))
    const failure = await actions().contacts.remove(7).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(PanelActionError)
    expect((failure as PanelActionError).message).toBe('Not allowed')
    expect((failure as PanelActionError).status).toBe(403)
    await expect(actions().contacts.remove(7)).rejects.toThrow('Not allowed')
  })

  it('reads the { message } shape too', async () => {
    fetchMock.mockImplementation(async () => json({ message: 'Invite failed' }, 400))
    await expect(actions().team.resend(1)).rejects.toThrow('Invite failed')
  })

  it('falls back to a generic message when the body has none or is not JSON', async () => {
    fetchMock.mockImplementation(async () => json({ errors: [] }, 500))
    const empty = await actions().contacts.remove(7).catch((error: unknown) => error)
    expect(empty).toBeInstanceOf(PanelActionError)
    expect((empty as PanelActionError).status).toBe(500)
    expect((empty as PanelActionError).message).not.toBe('')

    fetchMock.mockImplementation(async () => new Response('<html>Bad gateway</html>', { status: 502 }))
    const html = await actions().contacts.remove(7).catch((error: unknown) => error)
    expect(html).toBeInstanceOf(PanelActionError)
    expect((html as PanelActionError).status).toBe(502)
    expect((html as PanelActionError).message).not.toContain('<html>')
  })

  it('a network failure is not swallowed', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(actions().contacts.remove(7)).rejects.toThrow('Failed to fetch')
  })

  it('create fails with a PanelActionError when the answer carries no id', async () => {
    fetchMock.mockImplementation(async () => json({}))
    await expect(actions().contacts.create({ channel: 'form' })).rejects.toBeInstanceOf(PanelActionError)
  })
})

describe('messageOf', () => {
  it("shows a PanelActionError's own message, already in the user's language", () => {
    expect(messageOf(new PanelActionError('Aquest correu ja té un usuari', 409), 'fallback')).toBe('Aquest correu ja té un usuari')
  })

  it('shows the fallback for anything else: a network failure never leaks its text', () => {
    expect(messageOf(new TypeError('Failed to fetch'), 'fallback')).toBe('fallback')
    expect(messageOf('boom', 'fallback')).toBe('fallback')
  })
})
