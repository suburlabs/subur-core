import type { AdminViewServerProps } from 'payload'
import type { JSX } from 'react'

import { type Guide, guides } from '../help/guides.js'
import { panelLocaleOf, stringsFor } from '../i18n/strings.js'
import { panelOptionsOf } from '../options.js'
import { HelpScreen } from '../screens/HelpScreen.js'
import { PanelFrame } from '../shell/PanelFrame.js'
import { panelContextOf } from './context.js'

/**
 * The guide the address names: `segments` is the admin catch-all route's parameter (`admin/[[...segments]]` in the
 * generated app), so `/admin/help/<slug>` arrives as `['help', '<slug>']`. None or an unknown one → the list.
 */
export function guideOfSegments(segments: unknown, list: Guide[]): Guide | null {
  const slug = Array.isArray(segments) && segments[0] === 'help' ? segments[1] : undefined
  return list.find((guide) => guide.slug === slug) ?? null
}

/**
 * The engine's views at `/admin/help` (`admin.components.views.help`) and `/admin/help/:slug` (`helpGuide`): every
 * signed-in role reads the guides.
 */
export function HelpView(view: AdminViewServerProps): JSX.Element {
  const ctx = panelContextOf(view)
  const language = view.initPageResult.req.i18n.language
  const list = guides[panelLocaleOf(language)]
  const adminRoute = ctx.payload.config.routes.admin
  return (
    <PanelFrame view={view}>
      <HelpScreen
        current={guideOfSegments(view.params?.segments, list)}
        guides={list}
        helpHref={`${adminRoute === '/' ? '' : adminRoute}/help`}
        strings={stringsFor(language)}
        supportEmail={panelOptionsOf(ctx.payload.config).supportEmail}
      />
    </PanelFrame>
  )
}
