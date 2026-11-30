// core/packages/core/tests/int/panelChartTokens.int.spec.ts — the panel's chart and state colours: tokens for both themes, exposed to Tailwind
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (...parts: string[]) => readFileSync(path.join(PKG, ...parts), 'utf8')
const DARK = "[data-theme='dark']"
const css = read('src/css/panel-tokens.css')
const [light, dark] = [css.slice(0, css.indexOf(DARK)), css.slice(css.indexOf(DARK))]
/** The declared value of a custom property in one theme's block, or undefined. */
const valueOf = (block: string, name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim()

/** `--chart-*` are categorical; `--chart-stage-*` are the funnel's scale, closed last. [token, light, dark]. */
const CHART_TOKENS: ReadonlyArray<readonly [string, string, string]> = [
  ['--chart-1', '#2a78d6', '#3987e5'],
  ['--chart-2', '#eb6834', '#d95926'],
  ['--chart-3', '#1baf7a', '#199e70'],
  ['--chart-4', '#eda100', '#c98500'],
  ['--chart-5', '#e87ba4', '#d55181'],
  ['--chart-stage-1', 'oklch(0.82 0.075 269)', 'oklch(0.44 0.1 269)'],
  ['--chart-stage-2', 'oklch(0.7 0.12 269)', 'oklch(0.56 0.13 269)'],
  ['--chart-stage-3', 'oklch(0.57 0.16 269)', 'oklch(0.69 0.13 269)'],
  ['--chart-stage-4', 'oklch(0.42 0.16 269)', 'oklch(0.83 0.1 271)'],
  ['--chart-stage-closed', 'oklch(0.82 0.012 257)', 'oklch(0.46 0.02 257)'],
]

/** The state colours ReUI's components read (badge tones, icon tile): each with its text colour. */
const STATE_TOKENS = ['success', 'warning', 'info', 'focus', 'invert'].flatMap((name) => [`--${name}`, `--${name}-foreground`]).concat('--destructive-foreground')

/** Compiles the panel stylesheet against one HTML file using `classes`; the temporary directory is always removed. */
function compile(classes: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'subur-panel-chart-'))
  try {
    writeFileSync(path.join(dir, 'page.html'), `<div class="${classes}">`)
    writeFileSync(path.join(dir, 'panel.css'), `@import '${path.join(PKG, 'src/css/panel.css')}';\n@source './page.html';\n`)
    const script = `
      import { createRequire } from 'node:module'
      import { readFileSync } from 'node:fs'
      const req = createRequire(${JSON.stringify(path.join(PKG, 'package.json'))})
      const postcss = createRequire(req.resolve('@tailwindcss/postcss'))('postcss')
      const from = ${JSON.stringify(path.join(dir, 'panel.css'))}
      const out = await postcss([req('@tailwindcss/postcss')({ base: ${JSON.stringify(dir)} })]).process(readFileSync(from, 'utf8'), { from })
      process.stdout.write(out.css)`
    return execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' })
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
}

describe('panel chart tokens', () => {
  it('defines every chart token in both themes with the pinned values', () => {
    expect(css.indexOf(DARK)).toBeGreaterThan(0)
    for (const [name, lightValue, darkValue] of CHART_TOKENS) {
      expect(valueOf(light, name), `${name} light`).toBe(lightValue)
      expect(valueOf(dark, name), `${name} dark`).toBe(darkValue)
    }
  })

  it('exposes the chart tokens as Tailwind colours', () => {
    const entry = read('src/css/panel.css')
    for (const [name] of CHART_TOKENS) expect(entry, name).toContain(`--color-${name.slice(2)}: var(${name});`)
    // Compiled: the utilities a screen writes resolve to the tokens, so the theme switch recolours them.
    const out = compile('bg-chart-1 text-chart-5 fill-chart-stage-1 stroke-chart-stage-closed')
    expect(out).toMatch(/\.bg-chart-1\s*\{\s*background-color: var\(--chart-1\);/)
    expect(out).toMatch(/\.text-chart-5\s*\{\s*color: var\(--chart-5\);/)
    expect(out).toMatch(/\.fill-chart-stage-1\s*\{\s*fill: var\(--chart-stage-1\);/)
    expect(out).toMatch(/\.stroke-chart-stage-closed\s*\{\s*stroke: var\(--chart-stage-closed\);/)
  })

  it('defines the state tokens the ReUI components read, in both themes', () => {
    for (const name of STATE_TOKENS) {
      const lightValue = valueOf(light, name)
      expect(lightValue, `${name} light`).toBeTruthy()
      // Dark: its own value, or a reference to a palette token that the dark theme redefines (it resolves on <html>).
      const referenced = /^var\((--[\w-]+)\)$/.exec(lightValue ?? '')?.[1]
      const darkValue = valueOf(dark, name) ?? (referenced ? valueOf(dark, referenced) : undefined)
      expect(darkValue, `${name} dark`).toBeTruthy()
    }
  })

  it('exposes the state tokens as Tailwind colours', () => {
    const entry = read('src/css/panel.css')
    for (const name of STATE_TOKENS) expect(entry, name).toContain(`--color-${name.slice(2)}: var(${name});`)
    const out = compile('bg-success text-warning-foreground bg-info/10 bg-focus text-invert-foreground text-destructive-foreground')
    expect(out).toMatch(/\.bg-success\s*\{\s*background-color: var\(--success\);/)
    expect(out).toMatch(/\.text-warning-foreground\s*\{\s*color: var\(--warning-foreground\);/)
    expect(out).toMatch(/\.bg-info\\\/10\s*\{[^}]*var\(--info\)/)
    expect(out).toMatch(/\.bg-focus\s*\{\s*background-color: var\(--focus\);/)
    expect(out).toMatch(/\.text-invert-foreground\s*\{\s*color: var\(--invert-foreground\);/)
    expect(out).toMatch(/\.text-destructive-foreground\s*\{\s*color: var\(--destructive-foreground\);/)
  })
})
