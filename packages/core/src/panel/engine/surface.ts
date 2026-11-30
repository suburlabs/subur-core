/** An engine behaviour the panel relies on, and the test (a path from the repository root) that fails if it changes. */
export type EngineBehaviour = { description: string; name: string; reason?: string; test: string | null }

const SURFACE_TEST = 'packages/core/tests/int/engineSurface.int.spec.ts'

/**
 * Everything the panel uses from the engine, in one list (design spec §4.1, layer 3). An engine upgrade is reviewed against
 * it. `engineSurface.int.spec.ts` checks the config keys, runtime imports, CSS variables and selectors against the installed
 * version, and that every runtime import from the engine under `src/panel/` (outside `ui/`) is listed and every listed one
 * used. What is not one of those is a behaviour: each names the test that pins it. Anything new the panel takes from the
 * engine is added here in the same change.
 */
export const ENGINE_SURFACE: {
  /** Engine behaviours that are not an import, a config key, a CSS variable or a selector. */
  behaviours: readonly EngineBehaviour[]
  /** Class selectors of the engine that our CSS targets or our markup carries for the engine's own rules. */
  cssSelectors: readonly string[]
  /** Engine CSS variables: every one `panel-engine.css` sets (or, for the error red, reads), and the layout measures the shell reads. */
  cssVariables: readonly string[]
  /** Dotted paths of the resolved config that `buildSuburConfig` fills and the panel relies on. */
  configKeys: readonly string[]
  /** Runtime imports from the engine's packages (types are covered by the typecheck). */
  imports: readonly { from: string; name: string }[]
} = {
  behaviours: [
    {
      name: 'css-layer',
      description:
        'The engine defines the variables and classes panel-engine.css overrides inside `@layer payload-default`; the unlayered file wins over them, and the layers of panel.css come after it.',
      test: SURFACE_TEST,
    },
    {
      name: 'class-names',
      description:
        'No engine class name becomes a Tailwind utility with another meaning in the panel stylesheet; panel.css excludes `table`, and `sr-only` means the same in both.',
      test: SURFACE_TEST,
    },
    {
      name: 'hook-operations',
      description:
        'The operation names the engine gives `beforeOperation`, which the demo guard and the team guard compare; version reads arrive as `read`, and a global runs no such hook for them.',
      test: SURFACE_TEST,
    },
    {
      name: 'payload-api',
      description: "`req.payloadAPI` is 'REST' or 'GraphQL' for a request over HTTP and 'local' only for the local API without one; the demo guard and the team guard read it.",
      test: SURFACE_TEST,
    },
    {
      name: 'row-locks',
      description:
        "The database adapter's `sessions[transactionID].db` (else `drizzle`), which the note endpoint and the last-superadmin and last-owner guards use to lock rows inside the request's transaction.",
      test: SURFACE_TEST,
    },
    {
      name: 'logging-levels',
      description: "The engine logs an error at the level `loggingLevels` gives its name: demo mode logs `DemoBlocked` at 'info'.",
      test: 'packages/core/tests/int/demoMode.int.spec.ts',
    },
    {
      name: 'demo-config',
      description:
        "The other keys demo mode writes: without `email` the engine only logs what it would send, and `folders.collectionOverrides` reaches the engine's folder collection.",
      test: 'packages/core/tests/int/demoMode.int.spec.ts',
    },
    {
      name: 'theme-attribute',
      description: 'The engine sets `data-theme` on <html>, on the server and when the theme changes; the tokens and the `dark:` variant key on it.',
      test: SURFACE_TEST,
    },
    {
      name: 'breakpoints',
      description: "The engine's phone and laptop breakpoints (768px, 1440px), which the nav drawer copies.",
      test: SURFACE_TEST,
    },
    {
      name: 'nav-state',
      description:
        "The engine's navigation state (`useNav`) and the default template's grid, which shows and hides the column by it and sizes it by `--nav-width` (narrowed to the rail when the sidebar folds).",
      test: 'examples/demo/tests/e2e/panelShell.e2e.spec.ts',
    },
    {
      name: 'rest-routes',
      description:
        "The engine's REST routes and bodies the panel's REST client uses: `{ doc: { id } }` on create, writes and deletes by id, refusals as `{ errors: [{ message }] }`.",
      test: 'packages/core/tests/int/panelData.int.spec.ts',
    },
    {
      name: 'engine-toast',
      description:
        "A toast raised through the engine's toast function (`toast` from its UI package) shows in the container the engine mounts on every admin page, with its action; our screens raise theirs that way (`useNotify`). The engine's toasts are unstyled by the toast library, carry its class names for the item and its types, and render the action as the library's `[data-button]`, which panel-engine.css styles.",
      test: 'packages/core/tests/int/panelNotify.int.spec.tsx',
    },
    {
      name: 'language-cookie',
      description:
        "The engine takes the panel language from the `<cookiePrefix>-lng` cookie before the browser's, and its own language switch writes that cookie for the whole site and a year (it stores no language on the user); the own account screen writes the same cookie and reloads.",
      test: SURFACE_TEST,
    },
    {
      name: 'own-account-writes',
      description:
        "The own account screen writes the signed-in user's document by `PATCH /users/:id`: `name`, `email` (trimmed, lower case, unique, no verification) and `password` (only the new one, hashed and validated by the engine, minimum 3; the response never carries it). A refused field arrives as `errors[0].data.errors[0]` with its `path`. The JWT strategy re-reads the user by id, so a new email keeps the session. What the users access allows is wider than the screen: a member writes only their own document, but an owner may write the name, email and password of any user but a superadmin (the phase-1 team rule; only `role` has field access).",
      test: 'packages/core/tests/int/panelAccount.int.spec.ts',
    },
    {
      name: 'logout-sessions',
      description:
        "`POST /users/logout?allSessions=true` empties the user's sessions, and the JWT strategy refuses a token whose session is gone, so every session of the account ends. The sign-out runs no `beforeOperation` but runs `afterLogout` first, where the demo refuses it; over GraphQL `allSessions` is an argument the hook cannot see.",
      test: 'packages/core/tests/int/panelAccount.int.spec.ts',
    },
    {
      name: 'help-labels',
      description: "The labels of the engine's screens that the help guides quote, in the engine's own translations.",
      test: 'packages/core/tests/int/panelHelp.int.spec.ts',
    },
  ],
  configKeys: [
    // The demo notice, above every screen of the default template.
    'admin.components.header',
    'admin.components.Nav',
    'admin.components.graphics.Icon',
    'admin.components.graphics.Logo',
    // The panel's own screens: custom admin views by path.
    'admin.components.views.contacts.Component',
    'admin.components.views.contacts.path',
    // The panel's home replaces the engine's dashboard view.
    'admin.components.views.dashboard.Component',
    // «El meu compte» at `/admin/me`, for owners and members.
    'admin.components.views.me.Component',
    'admin.components.views.me.path',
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
    // Where signing out everywhere leads from the own account screen.
    'admin.routes.login',
    // The panel language cookie is named after it (`<cookiePrefix>-lng`).
    'cookiePrefix',
  ],
  cssSelectors: [
    // panel-engine.css: the enabled primary button takes the brand colours; the disabled one keeps the engine's rule.
    '.btn--style-primary',
    '.btn--disabled',
    // shell/NavDrawer.tsx: the sidebar's <aside> carries it so the default template's grid shows and hides it.
    '.nav',
    // panel-engine.css: the default template's grid narrows its navigation column when the sidebar folds to its rail.
    '.template-default',
    // panel-engine.css: the toasts' colours and their action button (the toast library's `[data-button]`).
    '.payload-toast-container',
    '.payload-toast-item',
    '.toast-success',
    '.payload-toast-close-button',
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
    // demo.ts: the demo's refusal is the engine's API error, so it answers as the engine's own 403s do.
    { from: 'payload', name: 'APIError' },
    { from: '@payloadcms/next/templates', name: 'DefaultTemplate' },
    { from: '@payloadcms/ui', name: 'useNav' },
    { from: '@payloadcms/ui', name: 'useTheme' },
    // shell/PanelNotifier.tsx: our screens' toasts, through the engine's own container.
    { from: '@payloadcms/ui', name: 'toast' },
  ],
}
