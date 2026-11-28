// Runs in the browser: no engine imports and no Node APIs, so the screens can use it as they are.
import { noonStored } from '../data/today.js'
import type { ContactChannel, ContactStatus, InviteResult } from '../data/types.js'

/** A failed request: the server's message when it sent one, and the HTTP status. */
export class PanelActionError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'PanelActionError'
    this.status = status
  }
}

/**
 * What a screen shows for a failed write: the server's message (already in the user's language) for a `PanelActionError`,
 * the screen's own `fallback` for anything else, so a network error's text never reaches the user.
 */
export const messageOf = (failure: unknown, fallback: string): string => (failure instanceof PanelActionError ? failure.message : fallback)

export type ContactActions = {
  addNote(id: number, body: string): Promise<void>
  create(input: {
    channel: ContactChannel
    email?: string
    message?: string
    name?: string
    phone?: string
    subject?: string
  }): Promise<{ id: number }>
  remove(id: number): Promise<void>
  setAssignee(id: number, userId: number | null): Promise<void>
  /** `day` is `YYYY-MM-DD`; null clears the follow-up. */
  setFollowUp(id: number, day: string | null): Promise<void>
  setStatus(id: number, status: ContactStatus): Promise<void>
  setSubject(id: number, subject: string): Promise<void>
}

export type TeamActions = {
  invite(input: { email: string; name: string; role: 'admin' | 'member' }): Promise<InviteResult>
  remove(id: number): Promise<void>
  resend(id: number): Promise<InviteResult>
  setRole(id: number, role: 'admin' | 'member'): Promise<void>
}

const GENERIC_ERROR = 'The request failed.'

/** The engine answers `{ errors: [{ message }] }`; one of our endpoints answers `{ message }`. */
async function serverMessageOf(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json()
    if (typeof body === 'object' && body !== null) {
      const { errors, message } = body as { errors?: unknown; message?: unknown }
      const first: unknown = Array.isArray(errors) ? errors[0] : undefined
      const nested = typeof first === 'object' && first !== null ? (first as { message?: unknown }).message : undefined
      if (typeof nested === 'string' && nested !== '') return nested
      if (typeof message === 'string' && message !== '') return message
    }
  } catch {
    // Not JSON: the generic message below.
  }
  return GENERIC_ERROR
}

/** The panel's writes, over the engine's REST routes with the signed-in user's cookies. */
export function createRestActions(
  fetchImpl: typeof fetch = (...args) => fetch(...args),
  base = '/api',
): { contacts: ContactActions; team: TeamActions } {
  async function call(method: string, path: string, body?: unknown): Promise<unknown> {
    const response = await fetchImpl(`${base}${path}`, {
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      method,
    })
    if (!response.ok) throw new PanelActionError(await serverMessageOf(response), response.status)
    return response.json().catch(() => undefined)
  }

  const patchContact = async (id: number, data: Record<string, unknown>): Promise<void> => {
    await call('PATCH', `/contacts/${id}`, data)
  }

  const inviteResult = async (promise: Promise<unknown>): Promise<InviteResult> => {
    const result = (await promise) as InviteResult | undefined
    if (!result || typeof result.sent !== 'boolean') throw new PanelActionError(GENERIC_ERROR, 200)
    return result
  }

  return {
    contacts: {
      addNote: async (id, body) => {
        await call('POST', `/contacts/${id}/notes`, { body })
      },
      create: async (input) => {
        const result = (await call('POST', '/contacts', input)) as { doc?: { id?: unknown } } | undefined
        const id = result?.doc?.id
        if (typeof id !== 'number') throw new PanelActionError(GENERIC_ERROR, 200)
        return { id }
      },
      remove: async (id) => {
        await call('DELETE', `/contacts/${id}`)
      },
      setAssignee: (id, userId) => patchContact(id, { assignee: userId }),
      setFollowUp: (id, day) => patchContact(id, { followUpOn: day === null ? null : noonStored(day) }),
      setStatus: (id, status) => patchContact(id, { status }),
      setSubject: (id, subject) => patchContact(id, { subject }),
    },
    team: {
      invite: (input) => inviteResult(call('POST', '/users/invite', input)),
      remove: async (id) => {
        await call('DELETE', `/users/${id}`)
      },
      resend: (id) => inviteResult(call('POST', `/users/${id}/invite`)),
      setRole: async (id, role) => {
        await call('PATCH', `/users/${id}`, { role })
      },
    },
  }
}
