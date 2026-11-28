import { InfoIcon } from 'lucide-react'
import type { ServerProps } from 'payload'

import { stringsFor } from '../i18n/strings.js'
import { panelOptionsOf } from '../options.js'
import { Alert, AlertTitle } from '../ui/alert.js'

/**
 * The engine's `admin.components.header` (`'@suburlabs/core/admin#DemoNotice'`): rendered by the engine's default
 * template above every screen, its own and ours, at every width, so a visitor on a phone sees it without opening the
 * navigation. Registered in every config and empty outside demo mode, so the import map does not depend on the mode.
 */
export function DemoNotice({ i18n, payload }: Pick<ServerProps, 'i18n' | 'payload'>) {
  if (!panelOptionsOf(payload.config).demo) return null
  return (
    <div className="px-(--gutter-h) pt-3" data-panel="">
      <Alert data-testid="demo-notice" role="note">
        <InfoIcon />
        <AlertTitle>{stringsFor(i18n.language).demoNotice}</AlertTitle>
      </Alert>
    </div>
  )
}
