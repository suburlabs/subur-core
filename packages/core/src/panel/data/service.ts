import type { PanelContext } from '../views/context.js'
import type { ServiceData } from './types.js'

export const canSeeService = (ctx: PanelContext): boolean => ctx.user.role === 'admin' || ctx.user.role === 'superadmin'

/**
 * The contract's figures. `subscription` is closed to clients through access, so it is read with access overridden:
 * only after the caller is an owner or a superadmin, and only the fields the screen shows.
 */
export async function getServiceData(ctx: PanelContext, o: { supportEmail: string }): Promise<ServiceData> {
  if (!canSeeService(ctx)) throw new Error('The service data is for owners only.')
  const subscription = await ctx.payload.findGlobal({ depth: 0, overrideAccess: true, slug: 'subscription' })
  return {
    activeLocales: [...subscription.activeLocales],
    maxLanguages: subscription.maxLanguages,
    plan: subscription.plan,
    supportEmail: o.supportEmail,
  }
}
