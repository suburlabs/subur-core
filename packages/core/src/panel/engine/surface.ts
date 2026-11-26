/**
 * Everything the panel uses from the engine, in one list (design spec §4.1, layer 3). An engine upgrade is reviewed against
 * it, and `engineSurface.int.spec.ts` fails when an entry disappears from the installed version. Anything new the panel
 * takes from the engine (a config key, a runtime import, a CSS variable or class) is added here in the same change.
 */
export const ENGINE_SURFACE: {
  /** Class selectors of the engine that our CSS targets or our markup carries for the engine's own rules. */
  cssSelectors: readonly string[]
  /** Engine CSS variables: every one `panel-engine.css` sets (or, for the error red, reads), and the layout measures the shell reads. */
  cssVariables: readonly string[]
  /** Dotted paths of the resolved config that `buildSuburConfig` fills and the panel relies on. */
  configKeys: readonly string[]
  /** Runtime imports from the engine's packages (types are covered by the typecheck). */
  imports: readonly { from: string; name: string }[]
} = {
  configKeys: [
    'admin.components.Nav',
    'admin.components.graphics.Icon',
    'admin.components.graphics.Logo',
    // The panel's own screens: custom admin views by path.
    'admin.components.views.contacts.Component',
    'admin.components.views.contacts.path',
    // The panel's home replaces the engine's dashboard view.
    'admin.components.views.dashboard.Component',
    // Help: the list matches only its exact path; the guides take the slug as a dynamic segment.
    'admin.components.views.help.Component',
    'admin.components.views.help.exact',
    'admin.components.views.help.path',
    'admin.components.views.helpGuide.Component',
    'admin.components.views.helpGuide.path',
    'admin.components.views.service.Component',
    'admin.components.views.service.path',
    'admin.components.views.site.Component',
    'admin.components.views.site.path',
    'admin.components.views.team.Component',
    'admin.components.views.team.path',
    'custom.subur',
    // The sidebar's sign-out link: the admin route plus the engine's logout route.
    'routes.admin',
    'admin.routes.logout',
  ],
  cssSelectors: [
    // panel-engine.css: the enabled primary button takes the brand colours; the disabled one keeps the engine's rule.
    '.btn--style-primary',
    '.btn--disabled',
    // shell/NavDrawer.tsx: the sidebar's <aside> carries it so the default template's grid shows and hides it.
    '.nav',
  ],
  cssVariables: [
    '--theme-bg',
    '--theme-text',
    '--theme-input-bg',
    '--theme-border-color',
    ...Array.from({ length: 21 }, (_, i) => `--theme-elevation-${i * 50}`),
    '--theme-success-500',
    '--theme-error-500',
    '--color-error-500',
    '--font-body',
    '--font-serif',
    '--style-radius-s',
    '--style-radius-m',
    '--style-radius-l',
    // The primary button's own custom properties.
    '--bg-color',
    '--color',
    '--hover-bg',
    // Read by the shell: the navigation column's width and the header band the sidebar's header lines up with. The own
    // screens take the engine's horizontal gutter too, so they line up with its header.
    '--nav-width',
    '--app-header-height',
    '--gutter-h',
  ],
  imports: [
    { from: '@payloadcms/next/templates', name: 'DefaultTemplate' },
    { from: '@payloadcms/ui', name: 'useNav' },
    { from: '@payloadcms/ui', name: 'useTheme' },
  ],
}
