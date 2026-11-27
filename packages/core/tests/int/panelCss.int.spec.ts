// core/packages/core/tests/int/panelCss.int.spec.ts — the admin panel theme: tokens, stylesheet entry, fonts and the generated panel.css
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'

import { createSuburAssetsRoute } from '../../src/app/assets.js'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '../../src/panel/ui/sheet.js'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../../src/panel/ui/tooltip.js'
import { GENERATED_FILES } from '../../src/templates/files.js'

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (...parts: string[]) => readFileSync(path.join(PKG, ...parts), 'utf8')
const pkg = JSON.parse(read('package.json')) as { dependencies?: Record<string, string>; exports: Record<string, unknown> }
/** The reset's scope, as `panel.css` writes it in every rule of its base layer. */
const RESET_SCOPE = ':where([data-panel], [data-panel] *, [data-slot], [data-slot] *)'
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const walk = (dir: string): string[] => readdirSync(dir).flatMap((entry) => (statSync(path.join(dir, entry)).isDirectory() ? walk(path.join(dir, entry)) : [path.join(dir, entry)]))
const DARK = "[data-theme='dark']"
/** The light theme is everything before the dark selector; the dark theme, everything after it. */
const split = (css: string) => [css.slice(0, css.indexOf(DARK)), css.slice(css.indexOf(DARK))] as const
const [tokens, dark] = split(read('dist/css/panel-tokens.css'))
const [engineLight, engineDark] = split(read('dist/css/panel-engine.css'))
const entry = read('dist/css/panel.css')
const layout = read('templates/generated/src/app/(subur)/layout.tsx')
const route = createSuburAssetsRoute({ root: path.join(PKG, 'dist/assets') })
const GET = (rel: string) => route.GET(new Request('http://x/'), { params: Promise.resolve({ path: rel.split('/') }) })
const ELEVATION_STEPS = Array.from({ length: 21 }, (_, i) => i * 50)
const ENGINE_VARS = ['--theme-bg', '--theme-text', '--theme-input-bg', '--theme-border-color', '--theme-elevation-0', '--theme-elevation-50', '--theme-elevation-100', '--theme-elevation-150', '--theme-elevation-500', '--theme-elevation-800', '--theme-elevation-1000', '--theme-success-500', '--theme-error-500']

describe('admin panel theme', () => {
  it('exports the panel stylesheet', () => {
    expect(pkg.exports['./css/panel.css']).toBe('./dist/css/panel.css')
  })

  it('ships the brand tokens for both themes', () => {
    expect(tokens).toContain('--panel-brand: oklch(0.5902 0.1645 269.01)')
    expect(tokens).toContain('--background: oklch(0.995 0.003 80)')
    expect(dark).toContain('--background: oklch(0.207 0.0227 257.29)')
    expect(dark).toContain('--panel-brand: oklch(0.7932 0.104 271.22)')
  })

  it('never loads the Tailwind reset inside the panel', () => {
    expect(entry).not.toMatch(/@import\s+['"]tailwindcss['"]/)
    expect(entry).not.toMatch(/tailwindcss\/preflight/)
  })

  it('the generated layout loads panel.css before the client custom.scss', () => {
    expect(layout.indexOf("import './panel.css'")).toBeGreaterThan(-1)
    expect(layout.indexOf("import './panel.css'")).toBeLessThan(layout.indexOf("import './custom.scss'"))
  })

  it('the generated panel.css feeds Tailwind only from the built panel', () => {
    const generated = read('templates/generated/src/app/(subur)/panel.css')
    expect([...generated.matchAll(/@source '([^']+)'/g)].map((m) => m[1])).toEqual(['../../../node_modules/@suburlabs/core/dist/panel'])
  })

  it('ships the shadcn token set, derived from the palette, and exposes it to Tailwind', () => {
    for (const name of ['card-foreground', 'popover', 'popover-foreground', 'secondary', 'secondary-foreground', 'accent-foreground', 'destructive', 'input', 'ring', 'sidebar-foreground', 'sidebar-primary', 'sidebar-primary-foreground', 'sidebar-accent', 'sidebar-accent-foreground', 'sidebar-border', 'sidebar-ring']) {
      expect(tokens, name).toMatch(new RegExp(`--${name}:`))
      expect(entry, name).toContain(`--color-${name}: var(--${name});`)
    }
    expect(tokens).toContain('--radius: 0.5rem')
    expect(tokens).toContain('--destructive: oklch(0.577 0.245 27.325)')
    expect(dark).toContain('--destructive: oklch(0.704 0.191 22.216)')
  })

  it('scopes the reset the shadcn components need to the panel\'s own elements and shadcn nodes', () => {
    const base = /@layer base \{([\s\S]*?)\n\}/.exec(entry)
    expect(base).not.toBeNull()
    const selectors = [...base![1].matchAll(/([^{}]+)\{[^{}]*\}/g)].flatMap((m) => m[1].split(/,\s*\n/)).map((s) => s.trim())
    expect(selectors.length).toBeGreaterThan(3)
    // Each selector is the scope itself, one of its pseudo-elements, or a list of tags restricted to it.
    for (const selector of selectors) expect(selector).toMatch(new RegExp(`^(?::where\\([a-z, ]+\\))?${escape(RESET_SCOPE)}(?:::before|::after)?$`))
  })

  it('the reset\'s anchors never appear in the engine\'s shipped code or styles', () => {
    const anchors = [...RESET_SCOPE.matchAll(/\[([\w-]+)\]/g)].map((m) => m[1])
    expect(new Set(anchors)).toEqual(new Set(['data-panel', 'data-slot']))
    const roots = ['payload', ...Object.keys(pkg.dependencies ?? {}).filter((name) => name.startsWith('@payloadcms/'))].map((name) =>
      path.join(realpathSync(path.join(PKG, 'node_modules', name)), 'dist'),
    )
    const offenders = roots.flatMap((root) =>
      walk(root).filter((file) => /\.(js|css|scss)$/.test(file) && anchors.some((anchor) => readFileSync(file, 'utf8').includes(anchor))),
    )
    expect(roots.length).toBeGreaterThan(5)
    expect(offenders).toEqual([])
  })

  it('portalled shadcn content (outside every data-panel) is inside the reset scope', async () => {
    // Radix measures poppers with ResizeObserver, which jsdom lacks.
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
    const container = document.createElement('div')
    container.setAttribute('data-panel', '')
    document.body.append(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(
        createElement(TooltipProvider, null,
          createElement(Tooltip, { open: true }, createElement(TooltipTrigger, null, 'trigger'), createElement(TooltipContent, null, 'tip')),
          createElement(Sheet, { open: true }, createElement(SheetContent, null, createElement(SheetTitle, null, 'title'), createElement(SheetDescription, null, 'text'))),
        ),
      )
    })
    const scope = RESET_SCOPE.slice(':where('.length, -1)
    for (const slot of ['tooltip-content', 'sheet-overlay', 'sheet-content']) {
      const node = document.body.querySelector(`[data-slot="${slot}"]`)
      expect(node, slot).not.toBeNull()
      expect(node!.closest('[data-panel]'), `${slot} is portalled`).toBeNull()
      expect(node!.matches(scope), slot).toBe(true)
    }
    // The sheet's close button: a plain <button> inside portalled content, which needs the reset.
    const close = document.body.querySelector('[data-slot="sheet-content"] button')
    expect(close!.matches(`:is(button):is(${scope})`)).toBe(true)
    // The engine's markup is untouched: an element outside both anchors is not in the scope.
    const engine = document.createElement('button')
    document.body.append(engine)
    expect(engine.matches(scope)).toBe(false)
    await act(async () => root.unmount())
  })

  it('no panel component uses a class the stylesheet keeps out of generation: it would do nothing', () => {
    const excluded = [...read('src/css/panel.css').matchAll(/@source not inline\('([^']+)'\)/g)].flatMap((m) => m[1]!.split(/\s+/))
    expect(excluded).toContain('select-all')
    const offenders = walk(path.join(PKG, 'src/panel'))
      .filter((file) => file.endsWith('.tsx'))
      .flatMap((file) =>
        [...readFileSync(file, 'utf8').matchAll(/className=(?:"([^"]*)"|\{([^}]*)\})/g)].flatMap((m) => {
          const tokens = (m[1] ?? [...(m[2] ?? '').matchAll(/'([^']*)'|"([^"]*)"|`([^`]*)`/g)].map((q) => q[1] ?? q[2] ?? q[3]).join(' ')).split(/\s+/)
          return tokens.filter((token) => excluded.includes(token)).map((token) => `${path.relative(PKG, file)}: ${token}`)
        }),
      )
    expect(offenders).toEqual([])
  })

  it('panel.css is a generated file', () => {
    expect(GENERATED_FILES).toContain('src/app/(subur)/panel.css')
  })

  it('serves local fonts and nothing else new', async () => {
    const font = await GET('fonts/young-serif-latin-400-normal.woff2')
    expect(font.status).toBe(200)
    expect(font.headers.get('Content-Type')).toBe('font/woff2')
    // OFL.txt is a real file in dist/assets/fonts: only the route guard keeps it out.
    expect((await GET('fonts/OFL.txt')).status).toBe(404)
  })

  it('compiles without the reset, scans only the explicit sources and never turns an engine class name into a utility', () => {
    // A client file that uses `table` and `select-all` as words (the engine's list wrapper is `.table`): Tailwind's
    // `display: table` in the utilities layer would beat the engine's layered `display: flex` and break the list view.
    const dir = mkdtempSync(path.join(tmpdir(), 'subur-panel-css-'))
    writeFileSync(path.join(dir, 'page.html'), '<div class="table select-all flex bg-panel-brand font-wordmark dark:bg-card">')
    writeFileSync(path.join(dir, 'panel.css'), `@import '${path.join(PKG, 'dist/css/panel.css')}';\n@source './page.html';\n`)
    // A file beside it that no `@source` names (the client's frontend): with `source(none)` it never feeds the panel.
    writeFileSync(path.join(dir, 'frontend.html'), '<div class="underline tracking-widest">')
    const script = `
      import { createRequire } from 'node:module'
      import { readFileSync } from 'node:fs'
      const req = createRequire(${JSON.stringify(path.join(PKG, 'package.json'))})
      const plugin = req.resolve('@tailwindcss/postcss')
      const postcss = createRequire(plugin)('postcss')
      const from = ${JSON.stringify(path.join(dir, 'panel.css'))}
      const out = await postcss([req('@tailwindcss/postcss')({ base: ${JSON.stringify(dir)} })]).process(readFileSync(from, 'utf8'), { from })
      process.stdout.write(out.css)`
    const css = execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' })
    expect(css).toMatch(/\.flex\s*\{\s*display: flex;/)
    expect(css).toMatch(/\.bg-panel-brand\s*\{\s*background-color: var\(--panel-brand\);/)
    expect(css).toMatch(/\.font-wordmark\s*\{\s*font-family: var\(--panel-font-wordmark\);/)
    expect(css).toContain(".dark\\:bg-card:where([data-theme='dark'], [data-theme='dark'] *) {")
    expect(css, 'auto-detected source').not.toMatch(/\.underline\s*\{|\.tracking-widest\s*\{/)
    expect(css).not.toMatch(/\.table\s*\{/)
    expect(css).not.toMatch(/\.select-all\s*\{/)
    expect(css, 'preflight').not.toContain('box-sizing: border-box')
  })

  it('maps the brand tokens onto every engine variable it overrides, and derives the whole elevation scale from them', () => {
    // `:root` holds the mapping for both themes (the tokens it reads switch with `data-theme`); dark only redefines what differs.
    for (const name of ENGINE_VARS) expect(engineLight, name).toMatch(new RegExp(`${name}:\\s*(?:var|color-mix)\\(`))
    for (const step of ELEVATION_STEPS) expect(engineLight, `--theme-elevation-${step}`).toMatch(new RegExp(`--theme-elevation-${step}:\\s*(?:var\\(--(?:background|muted|accent|border|muted-foreground|foreground)\\)|color-mix\\(in oklch, var\\(--)`))
    expect(engineDark).toMatch(/--theme-elevation-50:\s*var\(--card\)/)
    for (const name of ['--font-body', '--font-serif', '--style-radius-s', '--style-radius-m', '--style-radius-l']) expect(engineLight, name).toContain(`${name}:`)
  })

  it('engine primary buttons take --primary and --primary-foreground, and keep the engine disabled state', () => {
    const rule = /\.btn--style-primary:not\(\.btn--disabled\)\s*\{([^}]*)\}/.exec(read('dist/css/panel-engine.css'))
    expect(rule).not.toBeNull()
    expect(rule![1]).toMatch(/--bg-color:\s*var\(--primary\);/)
    expect(rule![1]).toMatch(/--color:\s*var\(--primary-foreground\);/)
    expect(read('dist/css/panel-engine.css')).not.toMatch(/\.btn--disabled\s*[{,]/)
  })
})
