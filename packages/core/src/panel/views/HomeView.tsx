import type { AdminViewServerProps } from 'payload'
import type { JSX } from 'react'

import { getHomeData } from '../data/home.js'
import { panelLocaleOf, stringsFor } from '../i18n/strings.js'
import { panelOptionsOf } from '../options.js'
import { HomeScreen } from '../screens/HomeScreen.js'
import { PanelContent } from '../shell/PanelContent.js'
import { panelContextOf } from './context.js'

/**
 * The engine's dashboard at `/admin` (`admin.components.views.dashboard`), replaced by the panel's home. The engine already
 * renders its dashboard inside its default template, so the home brings only the content, not `PanelFrame`.
 */
export async function HomeView(view: AdminViewServerProps): Promise<JSX.Element> {
  const ctx = panelContextOf(view)
  const language = view.initPageResult.req.i18n.language
  const data = await getHomeData(ctx, { supportEmail: panelOptionsOf(ctx.payload.config).supportEmail })
  return (
    <PanelContent>
      <HomeScreen data={data} locale={panelLocaleOf(language)} now={ctx.now.toISOString()} strings={stringsFor(language)} />
    </PanelContent>
  )
}
