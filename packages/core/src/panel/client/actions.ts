// Runs in the browser: no engine imports and no Node APIs, so the screens can use it as they are.
import { noonStored } from '../data/today.js'
import type { ContactChannel, ContactStatus, InviteResult } from '../data/types.js'
import type { PanelLocale } from '../i18n/strings.js'

/** The field a refusal names, with the engine's message for it (a validation error names its field). */
export type PanelFieldError = { message: string; path: string }

/** A failed request: the server's message when it sent one, the HTTP status and, when the engine names one, the field. */
export class PanelActionError extends Error {
  readonly field?: PanelFieldError
  readonly status: number

  constructor(message: string, status: number, field?: PanelFieldError) {
    super(message)
    this.name = 'PanelActionError'
    this.status = status
    if (field) this.field = field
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

/** The signed-in user's own account. Every write targets the account the actions were made for, and never a role. */
export type AccountActions = {
  /** `current` is the password the person signs in with today: the server asks for it before it takes the new one. */
  changePassword(input: { current: string; next: string }): Promise<void>
  /** `currentPassword` is sent when given: the server asks for it when the email changes. */
  saveProfile(input: { currentPassword?: string; email: string; name: string }): Promise<void>
  setLanguage(locale: PanelLocale): Promise<void>
  signOutEverywhere(): Promise<void>
}

const GENERIC_ERROR = 'The request failed.'

/** A string that is not empty, or undefined. */
const textOf = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined)

/**
 * The engine answers `{ errors: [{ message }] }`, and a validation error also names its field in
 * `errors[0].data.errors[0]` (`{ message, path }`); one of our endpoints answers `{ message }`.
 */
async function serverErrorOf(response: Response): Promise<{ field?: PanelFieldError; message: string }> {
  try {
    const body: unknown = await response.json()
    if (typeof body === 'object' && body !== null) {
      const { errors, message } = body as { errors?: unknown; message?: unknown }
      const first = (Array.isArray(errors) ? errors[0] : undefined) as { data?: { errors?: unknown }; message?: unknown } | undefined
      const fieldErrors = first?.data?.errors
      const named = (Array.isArray(fieldErrors) ? fieldErrors[0] : undefined) as { message?: unknown; path?: unknown } | undefined
      const fieldMessage = textOf(named?.message)
      const path = textOf(named?.path)
      const field = fieldMessage && path ? { message: fieldMessage, path } : undefined
      const summary = textOf(first?.message) ?? textOf(message)
      if (summary) return field ? { field, message: summary } : { message: summary }
    }
  } catch {
    // Not JSON: the generic message below.
  }
  return { message: GENERIC_ERROR }
}

/** One request to the engine's REST routes with the signed-in user's cookies; a refusal throws a `PanelActionError`. */
function restCaller(fetchImpl: typeof fetch, base: string) {
  return async function call(method: string, path: string, body?: unknown): Promise<unknown> {
    const response = await fetchImpl(`${base}${path}`, {
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      method,
    })
    if (!response.ok) {
      const { field, message } = await serverErrorOf(response)
      throw new PanelActionError(message, response.status, field)
    }
    return response.json().catch(() => undefined)
  }
}

const defaultFetch: typeof fetch = (...args) => fetch(...args)

/** The panel's writes, over the engine's REST routes with the signed-in user's cookies. */
export function createRestActions(fetchImpl: typeof fetch = defaultFetch, base = '/api'): { contacts: ContactActions; team: TeamActions } {
  const call = restCaller(fetchImpl, base)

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

/** A year, in seconds: how long the engine's own language switch keeps its cookie. */
const LANGUAGE_COOKIE_AGE = 60 * 60 * 24 * 365

/**
 * The own account's writes for user `id`, over the engine's REST routes. The profile and the password go to the user's
 * own document, which the users access lets owners and members update (never the role: it is not sent). A new password
 * or a new email travels with the current password, which the users collection checks and never stores. The language is
 * the cookie the engine reads the panel language from (`languageCookie`, `<cookiePrefix>-lng`), written as its own switch
 * writes it: per browser, for the whole site. Signing out everywhere is the engine's sign-out with every session.
 */
export function createAccountActions(
  { id, languageCookie }: { id: number; languageCookie: string },
  fetchImpl: typeof fetch = defaultFetch,
  base = '/api',
): AccountActions {
  const call = restCaller(fetchImpl, base)
  return {
    changePassword: async ({ current, next }) => {
      await call('PATCH', `/users/${id}`, { currentPassword: current, password: next })
    },
    saveProfile: async ({ currentPassword, email, name }) => {
      await call('PATCH', `/users/${id}`, { email, name, ...(currentPassword ? { currentPassword } : {}) })
    },
    setLanguage: async (locale) => {
      document.cookie = `${languageCookie}=${locale}; path=/; max-age=${LANGUAGE_COOKIE_AGE}`
    },
    signOutEverywhere: async () => {
      await call('POST', '/users/logout?allSessions=true')
    },
  }
}
