import type { AdminViewServerProps } from 'payload'
import type { JSX } from 'react'

import { getServiceData } from '../data/service.js'
import { stringsFor } from '../i18n/strings.js'
import { panelOptionsOf } from '../options.js'
import { ServiceScreen } from '../screens/ServiceScreen.js'
import { PanelFrame } from '../shell/PanelFrame.js'
import { panelContextOf, requirePanelRole } from './context.js'

/** The engine's view at `/admin/service` (`admin.components.views.service`): owners and superadmins only, members go home. */
export async function ServiceView(view: AdminViewServerProps): Promise<JSX.Element> {
  requirePanelRole(view, ['admin', 'superadmin'])
  const ctx = panelContextOf(view)
  const data = await getServiceData(ctx, { supportEmail: panelOptionsOf(ctx.payload.config).supportEmail })
  return (
    <PanelFrame view={view}>
      <ServiceScreen data={data} strings={stringsFor(view.initPageResult.req.i18n.language)} />
    </PanelFrame>
  )
}
