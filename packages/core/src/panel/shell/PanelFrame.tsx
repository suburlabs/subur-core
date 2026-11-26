import { DefaultTemplate } from '@payloadcms/next/templates'
import type { AdminViewServerProps } from 'payload'
import type { JSX, ReactNode } from 'react'

/**
 * The frame of every own screen: the engine's default template, the same one that frames its lists and editors. Our sidebar
 * enters through `admin.components.Nav` exactly as on the engine's screens, with the same header, menu buttons and mobile
 * behaviour, so the shell cannot tell an own screen from an engine one. (The engine renders custom views without a template.)
 */
export function PanelFrame({ children, view }: { children: ReactNode; view: AdminViewServerProps }): JSX.Element {
  const { locale, permissions, req, visibleEntities } = view.initPageResult
  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={locale}
      params={view.params}
      payload={req.payload}
      permissions={permissions}
      req={req}
      searchParams={view.searchParams}
      user={req.user ?? undefined}
      viewActions={view.viewActions}
      viewType={view.viewType}
      // Fresh arrays: the engine passes copies too (React 19 rejects the read-only originals).
      visibleEntities={{ collections: [...visibleEntities.collections], globals: [...visibleEntities.globals] }}
    >
      {/* `data-panel` scopes the reset our shadcn components rely on to the screen's own content. */}
      <div data-panel="">{children}</div>
    </DefaultTemplate>
  )
}
