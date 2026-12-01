// core/packages/core/tests/int/panelThirdParty.int.spec.ts — the panel's stock third-party components: imports, reach and licence notices
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Fragment, createElement } from 'react'
import { describe, expect, it } from 'vitest'

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const at = (...parts: string[]) => path.join(PKG, ...parts)
const walk = (dir: string): string[] => readdirSync(dir).flatMap((entry) => (statSync(path.join(dir, entry)).isDirectory() ? walk(path.join(dir, entry)) : [path.join(dir, entry)]))
/** Every module specifier of a source file: static imports and re-exports, side-effect imports and dynamic imports. */
const specifiers = (file: string) =>
  [...readFileSync(file, 'utf8').matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]!)

const REUI = at('src/panel/reui')
/** The stock shadcn files this set of components brought into `src/panel/ui` (the older ones are covered by panelCss). */
const NEW_UI = ['chart', 'popover', 'scroll-area', 'calendar', 'table', 'progress'].map((name) => at('src/panel/ui', `${name}.tsx`))
/** The packages only the panel's third-party components may use. */
const PANEL_ONLY = /^(?:recharts|@dnd-kit\/|date-fns|@date-fns\/|react-day-picker)(?:\/|$)/

describe('panel third-party components', () => {
  it('third-party sources keep only relative imports', () => {
    for (const name of ['kanban', 'icon-stack', 'timeline', 'icon-tile', 'frame', 'badge']) expect(existsSync(path.join(REUI, `${name}.tsx`)), name).toBe(true)
    expect(readdirSync(path.join(REUI, 'event-calendar')).filter((f) => f.endsWith('.tsx'))).toHaveLength(13)
    const files = [...walk(REUI), ...NEW_UI]
    for (const file of NEW_UI) expect(existsSync(file), path.relative(PKG, file)).toBe(true)
    const offenders = files.flatMap((file) =>
      specifiers(file)
        // An alias (`@/…`, `src/…`) or a relative path without the `.js` the compiled ESM needs.
        .filter((spec) => spec.startsWith('@/') || spec.startsWith('src/') || (spec.startsWith('.') && !spec.endsWith('.js')))
        .map((spec) => `${path.relative(PKG, file)}: ${spec}`),
    )
    expect(files.length).toBeGreaterThan(20)
    expect(offenders).toEqual([])
  })

  it('nothing outside the panel imports the new sources or their packages', () => {
    const outside = walk(at('src')).filter((file) => /\.(ts|tsx)$/.test(file) && !file.startsWith(at('src/panel') + path.sep))
    expect(outside.length).toBeGreaterThan(50)
    const offenders = outside.flatMap((file) =>
      specifiers(file)
        .filter((spec) => PANEL_ONLY.test(spec) || /(?:^|\/)panel\/reui(?:\/|$)/.test(spec))
        .map((spec) => `${path.relative(PKG, file)}: ${spec}`),
    )
    expect(offenders).toEqual([])
    // The check above matches real specifiers: a panel file that uses one of these packages is found by the same scan.
    expect(specifiers(at('src/panel/ui/chart.tsx')).some((spec) => PANEL_ONLY.test(spec))).toBe(true)
  })

  it('there is one toast system, the engine\'s: nothing under src imports the toast library itself', () => {
    expect(existsSync(at('src/panel/ui/sonner.tsx'))).toBe(false)
    const pkg = JSON.parse(readFileSync(at('package.json'), 'utf8')) as { dependencies: Record<string, string> }
    expect(pkg.dependencies).not.toHaveProperty('sonner')
    const offenders = walk(at('src'))
      .filter((file) => /\.(ts|tsx)$/.test(file))
      .flatMap((file) => specifiers(file).filter((spec) => /^sonner(?:\/|$)/.test(spec)).map((spec) => `${path.relative(PKG, file)}: ${spec}`))
    expect(offenders).toEqual([])
  })

  it('the chart library resolves a react-is that recognises a fragment of the installed React', () => {
    // recharts reads its children with react-is (`isFragment`); a react-is older than React 19 does not know React 19's
    // element type and silently drops the children of a fragment. Resolved from recharts' own location, as recharts sees it.
    const fromCore = createRequire(at('package.json'))
    const fromRecharts = createRequire(fromCore.resolve('recharts'))
    const reactIs = fromRecharts('react-is') as { isFragment: (value: unknown) => boolean }
    const react = fromCore('react') as typeof import('react')
    expect(reactIs.isFragment(react.createElement(react.Fragment))).toBe(true)
    // And the React the tests render with is that same one.
    expect(reactIs.isFragment(createElement(Fragment))).toBe(true)
    expect((fromRecharts('react-is/package.json') as { version: string }).version).toBe((fromCore('react/package.json') as { version: string }).version)
  })

  it('every dependency these components brought is pinned to an exact version', () => {
    const pkg = JSON.parse(readFileSync(at('package.json'), 'utf8')) as { dependencies: Record<string, string>; devDependencies: Record<string, string> }
    for (const name of ['@date-fns/tz', '@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities', 'date-fns', 'react-is', 'recharts']) {
      expect(pkg.dependencies[name], name).toMatch(/^\d+\.\d+\.\d+$/)
    }
    // The stock day picker (`ui/calendar.tsx`) is kept with its set, but no shipped module imports it: only the typecheck
    // needs its package, so it is a development dependency (see the test below).
    expect(pkg.dependencies).not.toHaveProperty('react-day-picker')
    expect(pkg.devDependencies['react-day-picker']).toMatch(/^\d+\.\d+\.\d+$/)
  })

  it('the built package never imports react-day-picker, a development dependency', () => {
    // The day a shipped screen imports `ui/calendar`, this turns red: move react-day-picker back to `dependencies`.
    const built = walk(at('dist')).filter((file) => file.endsWith('.js'))
    expect(built.length).toBeGreaterThan(50)
    const offenders = built.flatMap((file) =>
      specifiers(file)
        .filter((spec) => /^react-day-picker(?:\/|$)/.test(spec))
        .map((spec) => `${path.relative(PKG, file)}: ${spec}`),
    )
    expect(offenders).toEqual([])
    // The scan reads what it is looking for: the source of the stock day picker imports it.
    expect(specifiers(at('src/panel/ui/calendar.tsx')).some((spec) => spec === 'react-day-picker')).toBe(true)
  })

  it('ships no preview view', async () => {
    // The temporary preview of the stock components (dashboard visual pass) is gone: no registered view, no switch for it.
    const { buildSuburConfig } = await import('../../src/config/index.js')
    const { siteConfig } = await import('../fixtures/app/src/site/site.config.js')
    const before = process.env.SUBUR_PANEL_PREVIEW
    process.env.SUBUR_PANEL_PREVIEW = '1'
    try {
      const views = (await buildSuburConfig(siteConfig, { baseDir: at('tests/fixtures/app/src') })).admin.components?.views ?? {}
      expect(Object.keys(views)).toContain('contacts')
      const named = Object.entries(views).filter(([key, view]) => /preview/i.test(key) || /preview/i.test(JSON.stringify(view)))
      expect(named).toEqual([])
    } finally {
      if (before === undefined) delete process.env.SUBUR_PANEL_PREVIEW
      else process.env.SUBUR_PANEL_PREVIEW = before
    }
    const sources = walk(at('src')).filter((file) => /\.(ts|tsx)$/.test(file))
    expect(sources.length).toBeGreaterThan(50)
    expect(sources.filter((file) => readFileSync(file, 'utf8').includes('SUBUR_PANEL_PREVIEW')).map((file) => path.relative(PKG, file))).toEqual([])
    expect(existsSync(at('src/panel/views/PreviewView.tsx'))).toBe(false)
    expect(existsSync(at('src/panel/screens/PreviewScreen.tsx'))).toBe(false)
  })

  it("no screen uses ReUI's solid state badges or its focus and invert outlines", () => {
    // With the stock code these cannot reach 4.5:1 in the dark theme (white text on a colour that is also a text colour);
    // the screens use the `-light` variants or StatusPill instead.
    /** Any of these names as a whole quoted string. */
    const forbidden = /["'`](?:success|warning|info|destructive|focus-outline|invert-outline)["'`]/
    /** Every `<Badge …>` opening tag, read to its real end: a `>` inside braces or quotes (an arrow function) is skipped. */
    const badgeTags = (source: string): string[] =>
      [...source.matchAll(/<Badge\b/g)].map(({ index }) => {
        let depth = 0
        let quote: string | null = null
        for (let i = index; i < source.length; i += 1) {
          const c = source[i] as string
          if (quote) {
            if (c === quote) quote = null
          } else if (c === '"' || c === "'" || c === '`') quote = c
          else if (c === '{') depth += 1
          else if (c === '}') depth -= 1
          else if (c === '>' && depth === 0) return source.slice(index, i + 1)
        }
        return source.slice(index)
      })
    /** The `variant` of a tag, whole: a quoted value or a braced expression (a ternary, a lookup). */
    const variantOf = (tag: string): string => {
      const start = tag.search(/\bvariant=/)
      if (start < 0) return ''
      const rest = tag.slice(start + 'variant='.length)
      if (!rest.startsWith('{')) return rest.slice(0, rest.indexOf(rest[0] as string, 1) + 1)
      let depth = 0
      for (let i = 0; i < rest.length; i += 1) {
        if (rest[i] === '{') depth += 1
        else if (rest[i] === '}' && (depth -= 1) === 0) return rest.slice(0, i + 1)
      }
      return rest
    }
    const badBadge = (source: string) => badgeTags(source).some((tag) => forbidden.test(variantOf(tag)))
    const screens = walk(at('src/panel/screens')).filter((file) => file.endsWith('.tsx'))
    expect(screens.length).toBeGreaterThan(10)
    const offenders = screens.filter((file) => {
      const source = readFileSync(file, 'utf8')
      // A screen with ReUI's badge may also pick the variant through a map: no forbidden name anywhere in it.
      return badBadge(source) || (specifiers(file).some((spec) => spec.endsWith('reui/badge.js')) && forbidden.test(source))
    })
    expect(offenders.map((file) => path.relative(PKG, file))).toEqual([])
    // The scan finds what it looks for, wherever the variant sits in the tag.
    expect(badBadge('<Badge className="x"\n  variant="success">')).toBe(true)
    expect(badBadge('<Badge onClick={() => count > 1} variant="warning">')).toBe(true)
    expect(badBadge("<Badge title={a > b ? 'x' : 'y'}\n  variant={good ? 'success-light' : 'destructive'}>")).toBe(true)
    expect(badBadge('<Badge onClick={() => count > 1} variant="success-light">')).toBe(false)
    expect(badBadge('<Button variant="destructive">')).toBe(false)
    expect(forbidden.test("{ up: 'focus-outline' }")).toBe(true)
  })

  it('the published package carries the third-party notices', () => {
    const pkg = JSON.parse(readFileSync(at('package.json'), 'utf8')) as { files: string[] }
    expect(pkg.files).toContain('THIRD_PARTY_NOTICES.md')
    const notices = readFileSync(at('THIRD_PARTY_NOTICES.md'), 'utf8')
    expect(notices).toMatch(/ReUI/)
    expect(notices).toContain('Copyright (c) 2025 Keenthemes Inc')
    expect(notices).toMatch(/shadcn\/ui/)
    expect(notices).toContain('Copyright (c) 2023 shadcn')
    // The full MIT text, once per component set it covers.
    const grants = notices.split('Permission is hereby granted, free of charge, to any person obtaining a copy').length - 1
    const warranties = notices.split('THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND').length - 1
    expect(grants).toBeGreaterThanOrEqual(2)
    expect(warranties).toBe(grants)
    expect(notices.match(/MIT License/g)?.length ?? 0).toBeGreaterThanOrEqual(2)
  })
})
