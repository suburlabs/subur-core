import { randomBytes } from 'node:crypto'

import { APIError, type Endpoint, type PayloadRequest } from 'payload'

import { isOwnerUser, isSuperAdminUser } from '../../../access/roles.js'
import { hasOutgoingEmail } from '../../../email/adapter.js'
import type { InviteResult } from '../../../panel/data/types.js'
import { stringsFor } from '../../../panel/i18n/strings.js'
import { getServerSideURL } from '../../../utilities/getURL.js'

export const INVITE_EXPIRATION_MS = 7 * 24 * 60 * 60 * 1000

/** The largest id a `serial` column holds: a larger number would fail in the database instead of here. */
const MAX_ID = 2_147_483_647
const INVITABLE_ROLES = ['admin', 'member']
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const notFound = (req: PayloadRequest) =>
  Response.json({ message: stringsFor(req.i18n.language).inviteMemberNotFound }, { status: 404 })

type FailureKey = 'inviteEmailTaken' | 'inviteInvalid' | 'inviteInvalidRole' | 'inviteNotAllowed' | 'inviteResendFailed' | 'inviteResendNoEmail'

const fail = (req: PayloadRequest, key: FailureKey, status: number) =>
  new APIError(stringsFor(req.i18n.language)[key], status)

/** Only an owner or a superadmin invites. Anyone else, anonymous included, gets the same 403 as the team rules. */
function requireTeamManager(req: PayloadRequest): void {
  if (!isOwnerUser(req.user) && !isSuperAdminUser(req.user)) throw fail(req, 'inviteNotAllowed', 403)
}

const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)

/**
 * Issues a password-setting token for the user and delivers it: by email when the site has outgoing email, otherwise
 * (or if sending fails) by handing the link back. It never answers `sent: true` for an email that did not go out, and
 * it never logs the token or the link.
 *
 * Whoever holds the link sets that account's password and is signed in as its owner. So it is handed back only when
 * `handBack` says the caller may hold it: for an account created a moment ago with a random password (an invitation),
 * or to a superadmin. Otherwise the link travels by email or not at all: a site that cannot send is refused before
 * any token is issued, so a link the person already has keeps working.
 */
async function deliver(req: PayloadRequest, email: string, { handBack }: { handBack: boolean }): Promise<InviteResult> {
  const { payload } = req
  if (!handBack && !hasOutgoingEmail()) throw fail(req, 'inviteResendNoEmail', 409)
  const token = await payload.forgotPassword({
    collection: 'users',
    data: { email },
    disableEmail: true,
    expiration: INVITE_EXPIRATION_MS,
  })
  const link = `${getServerSideURL()}${payload.config.routes.admin}/reset/${token}`

  if (hasOutgoingEmail()) {
    const strings = stringsFor(req.i18n.language)
    const values = {
      inviter: String(req.user?.name || req.user?.email || ''),
      link,
      // The built config carries the name: this file loads with the config, where the site-config alias does not exist.
      site: String((payload.config.custom?.subur as { siteName?: string } | undefined)?.siteName ?? ''),
    }
    try {
      await payload.sendEmail({
        subject: fill(strings.inviteEmailSubject, values),
        text: fill(strings.inviteEmailBody, values),
        to: email,
      })
      return { sent: true }
    } catch {
      // The user exists and the token is valid: the owner can still pass the link on. The error is not logged because
      // transport errors can echo the message, link included.
      if (!handBack) {
        payload.logger.error('The email with a new password link could not be sent; the link was not returned.')
        throw fail(req, 'inviteResendFailed', 502)
      }
      payload.logger.error('The invitation email could not be sent; the link was returned to the inviter.')
    }
  }
  return { link, sent: false }
}

async function readBody(req: PayloadRequest): Promise<Record<string, unknown>> {
  let body: unknown
  try {
    body = await req.json?.()
  } catch {
    throw fail(req, 'inviteInvalid', 400)
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw fail(req, 'inviteInvalid', 400)
  }
  return body as Record<string, unknown>
}

/** POST /users/invite: creates the user, through the team rules, and delivers the password link. */
export const inviteEndpoint: Endpoint = {
  handler: async (req) => {
    requireTeamManager(req)
    const body = await readBody(req)

    const role = typeof body.role === 'string' ? body.role : undefined
    // The team rules answer 403 to a superadmin role from an owner; anything else that is not owner or member is a
    // malformed request. Either way nothing has been created yet.
    if (role === 'superadmin' && !isSuperAdminUser(req.user)) throw fail(req, 'inviteNotAllowed', 403)
    if (!role || !INVITABLE_ROLES.includes(role)) throw fail(req, 'inviteInvalidRole', 400)

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!EMAIL_PATTERN.test(email)) throw fail(req, 'inviteInvalid', 400)
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name) throw fail(req, 'inviteInvalid', 400)

    // Looked up without access control: the email is unique across every role, whoever may see the account.
    const existing = await req.payload.find({
      collection: 'users',
      depth: 0,
      limit: 1,
      overrideAccess: true,
      pagination: false,
      where: { email: { equals: email } },
    })
    if (existing.docs.length > 0) throw fail(req, 'inviteEmailTaken', 409)

    // Through the access layer as the caller, so the team rules decide: they are not re-implemented here. The password
    // is random and never shared; the invitee sets their own with the link.
    await req.payload.create({
      collection: 'users',
      data: { email, name, password: randomBytes(32).toString('hex'), role: role as 'admin' | 'member' },
      depth: 0,
      overrideAccess: false,
      user: req.user,
    })

    return Response.json(await deliver(req, email, { handBack: true }), { status: 201 })
  },
  method: 'post',
  path: '/invite',
}

/**
 * POST /users/:id/invite: a fresh link for an existing owner or member, sent to their own email. An owner never gets
 * the link itself: with it they could set that person's password and sign in as them, which only the agency may do.
 */
export const resendInviteEndpoint: Endpoint = {
  handler: async (req) => {
    requireTeamManager(req)

    const raw = req.routeParams?.id
    const id = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : null
    // A malformed id, a missing user and a superadmin all answer alike, so this cannot be used to probe for superadmins.
    if (id === null || id > MAX_ID) return notFound(req)

    const found = await req.payload.find({
      collection: 'users',
      depth: 0,
      limit: 1,
      overrideAccess: false,
      pagination: false,
      user: req.user,
      where: { id: { equals: id } },
    })
    const target = found.docs[0]
    if (!target || !INVITABLE_ROLES.includes(target.role)) return notFound(req)

    return Response.json(await deliver(req, target.email, { handBack: isSuperAdminUser(req.user) }))
  },
  method: 'post',
  path: '/:id/invite',
}
