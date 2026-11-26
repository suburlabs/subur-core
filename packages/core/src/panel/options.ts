export const SUPPORT_EMAIL_DEFAULT = 'hola@subur.dev'

export type PanelOptions = { demo: boolean; suburMark: boolean; supportEmail: string }

/** The panel options `buildSuburConfig` stores in `custom.subur`; missing values fall back to the defaults. */
export function panelOptionsOf(config: { custom?: Record<string, unknown> }): PanelOptions {
  const stored = (config.custom?.subur ?? {}) as Partial<PanelOptions>
  return {
    demo: stored.demo ?? false,
    suburMark: stored.suburMark ?? true,
    supportEmail: stored.supportEmail ?? SUPPORT_EMAIL_DEFAULT,
  }
}
