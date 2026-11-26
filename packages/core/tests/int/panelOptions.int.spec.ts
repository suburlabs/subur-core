import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildSuburConfig } from '../../src/config/index.js'
import { panelOptionsOf } from '../../src/panel/options.js'
import { siteConfig } from '../fixtures/app/src/site/site.config.js'

const baseDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/app/src')

describe('panel options', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('defaults: no demo, Subur mark on', async () => {
    vi.stubEnv('SUBUR_DEMO', '')
    const config = await buildSuburConfig(siteConfig, { baseDir })
    expect(panelOptionsOf(config)).toEqual({ demo: false, suburMark: true, supportEmail: 'hola@subur.dev' })
  })
  it('SUBUR_DEMO=1 turns demo mode on, and an explicit option wins over it', async () => {
    vi.stubEnv('SUBUR_DEMO', '1')
    expect(panelOptionsOf(await buildSuburConfig(siteConfig, { baseDir })).demo).toBe(true)
    expect(panelOptionsOf(await buildSuburConfig(siteConfig, { baseDir, demo: false })).demo).toBe(false)
  })
  it('panel.suburMark and support.email are stored', async () => {
    const config = await buildSuburConfig(siteConfig, { baseDir, panel: { suburMark: false }, support: { email: 'help@example.com' } })
    expect(panelOptionsOf(config)).toMatchObject({ suburMark: false, supportEmail: 'help@example.com' })
  })
  it('a config without custom.subur gets the defaults', () => {
    expect(panelOptionsOf({})).toEqual({ demo: false, suburMark: true, supportEmail: 'hola@subur.dev' })
  })
})
