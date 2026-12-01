import { redirect } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'
import type { JSX } from 'react'

import { getAccountData } from '../data/account.js'
import { panelStrings, stringsFor } from '../i18n/strings.js'
import { ENGINE_ACCOUNT_HREF } from '../sections.js'
import { AccountScreen } from '../screens/AccountScreen.js'
import { PanelFrame } from '../shell/PanelFrame.js'
import { ThemeToggle } from '../shell/ThemeToggle.js'
import { panelContextOf } from './context.js'

/**
 * The engine's view at `/admin/me` (`admin.components.views.me`): «El meu compte» for owners and members. The superadmin
 * keeps the engine's own account screen and is sent there.
 */
export async function AccountView(view: AdminViewServerProps): Promise<JSX.Element> {
  const ctx = panelContextOf(view)
  if (ctx.user.role === 'superadmin') redirect(ENGINE_ACCOUNT_HREF)
  const language = view.initPageResult.req.i18n.language
  const strings = stringsFor(language)
  const { config } = ctx.payload
  const adminRoute = config.routes.admin === '/' ? '' : config.routes.admin
  const data = await getAccountData(ctx, language)
  return (
    <PanelFrame view={view}>
      <AccountScreen
        data={data}
        // The cookie the engine reads the panel language from, as its own language switch names it.
        languageCookie={`${config.cookiePrefix || 'payload'}-lng`}
        languageSaved={{ ca: panelStrings.ca.accountLanguageSaved, en: panelStrings.en.accountLanguageSaved, es: panelStrings.es.accountLanguageSaved }}
        loginHref={`${adminRoute}${config.admin.routes.login}`}
        strings={strings}
        themeToggle={<ThemeToggle toDark={strings.themeToDark} toLight={strings.themeToLight} />}
      />
    </PanelFrame>
  )
}
