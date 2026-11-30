import type { AdminViewServerProps } from 'payload'
import type { JSX } from 'react'

import { PreviewScreen } from '../screens/PreviewScreen.js'
import { PanelFrame } from '../shell/PanelFrame.js'

/**
 * TEMPORARY (dashboard visual pass, task 1): the engine's view at `/admin/preview`, registered only with
 * `SUBUR_PANEL_PREVIEW=1`. Shows the stock third-party components inside the panel's frame, with invented data.
 */
export function PreviewView(view: AdminViewServerProps): JSX.Element {
  return (
    <PanelFrame view={view}>
      <PreviewScreen />
    </PanelFrame>
  )
}
