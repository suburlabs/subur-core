/* eslint-disable @next/next/no-img-element */
import { siteConfig } from 'subur-site-config'

/** The panel's logo on the sign-in page: the client's mark and name, and the «Subur» wordmark. The panel is a Subur product
 *  and carries its identity; the client's public website never does (dashboard design spec §5.10, amending the extraction
 *  spec §3.6). `buildSuburConfig` passes `suburMark` (option `panel.suburMark`): off, for a handover, the wordmark goes.
 *  The `branding` e2e looks for the «Subur» text on /admin/login (E9). */
export function AdminLogo({ suburMark = true }: { suburMark?: boolean }) {
  return (
    <span style={{ alignItems: 'center', display: 'inline-flex', gap: '0.5rem' }}>
      <img alt="" height={24} src={siteConfig.assets.logoMark} width={24} />
      {suburMark && <span style={{ color: 'var(--panel-link)', fontFamily: 'var(--panel-font-wordmark)', fontSize: '1.25em' }}>Subur</span>}
      <span style={{ opacity: 0.7 }}>{siteConfig.name}</span>
    </span>
  )
}
