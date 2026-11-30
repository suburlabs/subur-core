import { type PanelLocale, panelLocaleOf } from '../i18n/strings.js'
import type { PanelContext } from '../views/context.js'
import { callerOf } from './team.js'

/** «El meu compte»: the signed-in owner's or member's own account, and the language the panel is in. */
export type AccountData = { email: string; id: number; language: PanelLocale; name: string; role: 'admin' | 'member' }

/**
 * The caller's own user, read with their access. `language` is the request's (the engine takes it from its language
 * cookie, else the browser): the language is per browser, not stored on the user. The superadmin keeps the engine's
 * account screen, so it gets nothing here.
 */
export async function getAccountData(ctx: PanelContext, language: string): Promise<AccountData> {
  if (ctx.user.role === 'superadmin') throw new Error('The own account screen is for owners and members.')
  const doc = await ctx.payload.findByID({ collection: 'users', depth: 0, id: ctx.user.id, overrideAccess: false, user: callerOf(ctx) })
  return {
    email: doc.email,
    id: Number(doc.id),
    language: panelLocaleOf(language),
    name: doc.name ?? '',
    role: doc.role === 'admin' ? 'admin' : 'member',
  }
}
