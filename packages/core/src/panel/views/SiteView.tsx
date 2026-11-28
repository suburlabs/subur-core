import type { AdminViewServerProps } from 'payload'
import type { JSX } from 'react'

import { stringsFor } from '../i18n/strings.js'
import { type SiteCard, SiteScreen } from '../screens/SiteScreen.js'
import { PanelFrame } from '../shell/PanelFrame.js'
import { panelContextOf } from './context.js'

/** The engine's editors behind each card, by their real slugs, under the built config's admin route. */
export function siteCardsOf(adminRoute: string): SiteCard[] {
  return [
    { href: `${adminRoute}/globals/header`, id: 'header' },
    { href: `${adminRoute}/globals/footer`, id: 'footer' },
    { href: `${adminRoute}/globals/site-settings`, id: 'business' },
    { href: `${adminRoute}/collections/forms`, id: 'forms' },
  ]
}

/** The engine's view at `/admin/site` (`admin.components.views.site`): every signed-in role reaches the four editors from it. */
export async function SiteView(view: AdminViewServerProps): Promise<JSX.Element> {
  const ctx = panelContextOf(view)
  return (
    <PanelFrame view={view}>
      <SiteScreen cards={siteCardsOf(ctx.payload.config.routes.admin)} strings={stringsFor(view.initPageResult.req.i18n.language)} />
    </PanelFrame>
  )
}
