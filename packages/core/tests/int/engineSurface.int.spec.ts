// core/packages/core/tests/int/engineSurface.int.spec.ts — every point where the panel touches the engine still exists in the
// installed version; an engine upgrade is reviewed against ENGINE_SURFACE (design spec §4.1, layer 3).
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { buildSuburConfig } from '../../src/config/index.js'
import { ENGINE_SURFACE } from '../../src/panel/engine/surface.js'
import { siteConfig } from '../fixtures/app/src/site/site.config.js'

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const baseDir = path.join(PKG, 'tests/fixtures/app/src')
const read = (...parts: string[]) => readFileSync(path.join(PKG, ...parts), 'utf8')
/** The stylesheet the engine's admin loads (`@payloadcms/next/css`). */
const engineScss = readFileSync(createRequire(path.join(PKG, 'package.json')).resolve('@payloadcms/next/css'), 'utf8')
const panelEngineCss = read('src/css/panel-engine.css')
const tokensCss = read('src/css/panel-tokens.css')

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** A name followed by anything but another name character: `--theme-elevation-50` must not match `--theme-elevation-500`. */
const whole = (name: string) => new RegExp(`${escape(name)}(?![\\w-])`)
const at = (root: unknown, dotted: string) => dotted.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], root)
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const namesIn = (css: string, re: RegExp) => new Set([...withoutComments(css).matchAll(re)].map((m) => m[1]))

describe('engine contact surface', () => {
  it('the config still accepts every key we rely on', async () => {
    const config = await buildSuburConfig(siteConfig, { baseDir })
    for (const key of ENGINE_SURFACE.configKeys) expect(at(config, key), key).toBeDefined()
  })

  it('every engine import we use still exists', async () => {
    for (const { from, name } of ENGINE_SURFACE.imports) expect(await import(from), `${from}#${name}`).toHaveProperty(name)
  })

  it('every engine CSS variable we set still exists in the engine styles', () => {
    for (const v of ENGINE_SURFACE.cssVariables) expect(engineScss, v).toMatch(whole(v))
  })

  it('every engine class selector we rely on still exists in the engine styles', () => {
    for (const selector of ENGINE_SURFACE.cssSelectors) expect(engineScss, selector).toMatch(whole(selector))
  })

  it('lists every engine variable and class selector panel-engine.css touches', () => {
    const ours = namesIn(tokensCss, /(--[\w-]+)\s*:/g)
    for (const v of namesIn(panelEngineCss, /(?<![\w-])(--[\w-]+)/g)) if (!ours.has(v)) expect(ENGINE_SURFACE.cssVariables, v).toContain(v)
    for (const selector of namesIn(panelEngineCss, /(\.[a-z][\w-]*)/g)) expect(ENGINE_SURFACE.cssSelectors, selector).toContain(selector)
  })
})
