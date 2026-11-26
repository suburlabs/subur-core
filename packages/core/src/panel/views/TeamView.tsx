import type { AdminViewServerProps } from 'payload'
import type { JSX } from 'react'

import { getTeamData } from '../data/team.js'
import { stringsFor } from '../i18n/strings.js'
import { TeamScreen } from '../screens/TeamScreen.js'
import { PanelFrame } from '../shell/PanelFrame.js'
import { panelContextOf, requirePanelRole } from './context.js'

/** The engine's view at `/admin/team` (`admin.components.views.team`): owners and superadmins only, members go home. */
export async function TeamView(view: AdminViewServerProps): Promise<JSX.Element> {
  requirePanelRole(view, ['admin', 'superadmin'])
  const data = await getTeamData(panelContextOf(view))
  return (
    <PanelFrame view={view}>
      <TeamScreen data={data} strings={stringsFor(view.initPageResult.req.i18n.language)} />
    </PanelFrame>
  )
}
