import { redirect } from 'next/navigation'
import type { AdminViewServerProps, BasePayload, TypedUser } from 'payload'

import type { PanelRole } from '../sections.js'

export type PanelUser = { email: string; id: number; name?: string | null; role: PanelRole }
export type PanelContext = { now: Date; payload: BasePayload; user: PanelUser }

const ROLES: readonly PanelRole[] = ['admin', 'member', 'superadmin']

/** The user's panel role; an unknown value gets the narrowest one. */
export function panelRoleOf(user: { role?: unknown }): PanelRole {
  return ROLES.find((role) => role === user.role) ?? 'member'
}

/** The panel user of a signed-in engine user. */
export function panelUserOf(user: TypedUser): PanelUser {
  return { email: user.email, id: Number(user.id), name: user.name, role: panelRoleOf(user) }
}

/** What an own screen needs from the engine's view props: the local API, the signed-in user and the time of the request. */
export function panelContextOf(view: AdminViewServerProps): PanelContext {
  const { payload, user } = view.initPageResult.req
  if (!user) redirect('/admin/login')
  return { now: new Date(), payload, user: panelUserOf(user) }
}

/** Sends to the panel's home anyone whose role may not see the screen. */
export function requirePanelRole(view: AdminViewServerProps, roles: readonly PanelRole[]): void {
  if (!roles.includes(panelContextOf(view).user.role)) redirect('/admin')
}
