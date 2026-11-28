import { resendAdapter } from '@payloadcms/email-resend'

type Env = Record<string, string | undefined>

/**
 * Whether the site has outgoing email. The one condition `emailAdapter` and the invitation both go by. A demo
 * (`SUBUR_DEMO=1`) never sends email, even with a key: demo mode also removes the adapter (`panel/demo.ts`).
 */
export function hasOutgoingEmail(env: Env = process.env): boolean {
  return Boolean(env.RESEND_API_KEY?.trim()) && env.SUBUR_DEMO !== '1'
}

/**
 * Correu sortint via Resend. Sense `RESEND_API_KEY` no hi ha adaptador: el CMS
 * desa igualment els enviaments del formulari i escriu el correu al log.
 * Amb clau però sense remitent, s'atura en arrencar: val més un error clar en
 * desplegar que avisos que no arriben mai.
 */
export function emailAdapter(env: Env = process.env): ReturnType<typeof resendAdapter> | undefined {
  if (!hasOutgoingEmail(env)) return undefined
  const apiKey = env.RESEND_API_KEY!.trim()

  const fromAddress = env.EMAIL_FROM_ADDRESS?.trim()
  if (!fromAddress) {
    throw new Error('RESEND_API_KEY está definida pero falta EMAIL_FROM_ADDRESS.')
  }

  return resendAdapter({
    apiKey,
    defaultFromAddress: fromAddress,
    defaultFromName: env.EMAIL_FROM_NAME?.trim() || fromAddress,
  })
}
