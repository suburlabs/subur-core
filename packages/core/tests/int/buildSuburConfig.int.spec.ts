import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { buildSuburConfig, seoGenerators } from '../../src/config/index.js'
import { pageHref } from '../../src/i18n/paths.js'
import { panelOptionsOf } from '../../src/panel/options.js'
import { getServerSideURL } from '../../src/utilities/getURL.js'
import { siteConfig } from '../fixtures/app/src/site/site.config.js'

const baseDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/app/src')

/** Totes les cadenes de l'objecte, amb el camí on són (la configuració resolta té cicles). */
const stringsOf = (root: unknown): Array<[string, string]> => {
  const seen = new WeakSet<object>()
  const out: Array<[string, string]> = []
  const visit = (value: unknown, at: string) => {
    if (typeof value === 'string') out.push([at, value])
    else if (value && typeof value === 'object' && !seen.has(value)) {
      seen.add(value)
      for (const [key, child] of Object.entries(value)) visit(child, `${at}.${key}`)
    }
  }
  visit(root, '')
  return out
}

describe('buildSuburConfig (graf de configuració, spec §3.2.1)', () => {
  it('l\'idioma per defecte i el de reserva del panell surten de l\'argument', async () => {
    const ca = await buildSuburConfig({ ...siteConfig, defaultLocale: 'ca' }, { baseDir })
    const en = await buildSuburConfig({ ...siteConfig, defaultLocale: 'en' }, { baseDir })
    expect(ca.localization && ca.localization.defaultLocale).toBe('ca')
    expect(en.localization && en.localization.defaultLocale).toBe('en')
    expect(ca.i18n.fallbackLanguage).toBe('ca')
  })
  it('components d\'admin per cadena del paquet (importMap)', async () => {
    const config = await buildSuburConfig(siteConfig, { baseDir })
    expect(config.admin.components?.graphics).toEqual({ Icon: '@suburlabs/core/admin#AdminIcon', Logo: { path: '@suburlabs/core/admin#AdminLogo', serverProps: { suburMark: true } } })
    expect(config.admin.components?.Nav).toBe('@suburlabs/core/admin#PanelNav')
    expect(config.admin.components?.views?.dashboard?.Component).toBe('@suburlabs/core/admin#HomeView')
    expect(config.admin.components?.views?.service).toEqual({ Component: '@suburlabs/core/admin#ServiceView', path: '/service' })
    expect(config.admin.components?.views?.team).toEqual({ Component: '@suburlabs/core/admin#TeamView', path: '/team' })
    expect(config.admin.components?.views?.site).toEqual({ Component: '@suburlabs/core/admin#SiteView', path: '/site' })
    // The pages list says whether each page is published, not its slug.
    expect(config.collections.find((c) => c.slug === 'pages')?.admin?.defaultColumns).toEqual(['title', '_status', 'updatedAt'])
    expect(config.admin.components?.beforeDashboard).toBeUndefined()
    expect(config.admin.importMap.importMapFile).toBe(path.resolve(baseDir, 'app/(subur)/admin/importMap.js'))
  })
  it('cap camí de component amb l\'àlies @/ (revisió PR-A): els RowLabel de capçalera i peu surten del paquet', async () => {
    const strings = stringsOf(await buildSuburConfig(siteConfig, { baseDir }))
    expect(strings.filter(([, s]) => s.startsWith('@/'))).toEqual([])
    const rowLabels = strings.filter(([at]) => at.endsWith('.components.RowLabel')).map(([, s]) => s)
    expect(rowLabels.sort()).toEqual(['@suburlabs/core/admin#FooterRowLabel', '@suburlabs/core/admin#FooterRowLabel', '@suburlabs/core/admin#HeaderRowLabel'])
  })
  it('the panel.suburMark option reaches the sign-in logo', async () => {
    const config = await buildSuburConfig(siteConfig, { baseDir, panel: { suburMark: false } })
    expect(config.admin.components?.graphics?.Logo).toEqual({ path: '@suburlabs/core/admin#AdminLogo', serverProps: { suburMark: false } })
  })
  it('correu de suport: hola@subur.dev per defecte, configurable (el panell el llegeix de custom.subur)', async () => {
    const def = await buildSuburConfig(siteConfig, { baseDir })
    const own = await buildSuburConfig(siteConfig, { baseDir, support: { email: 'ajuda@demo.example' } })
    expect(panelOptionsOf(def).supportEmail).toBe('hola@subur.dev')
    expect(panelOptionsOf(own).supportEmail).toBe('ajuda@demo.example')
  })
  it('tipus no autogenerats; cookiePrefix i titleSuffix fixos (spec §0.5)', async () => {
    const config = await buildSuburConfig(siteConfig, { baseDir })
    expect(config.typescript.autoGenerate).toBe(false)
    expect(config.cookiePrefix).toBe('subur')
    expect(config.admin.meta?.titleSuffix).toBe('— Subur')
  })
  it('el global subscription: per defecte i validació amb l\'idioma de l\'argument', async () => {
    const config = await buildSuburConfig({ ...siteConfig, defaultLocale: 'ca' }, { baseDir })
    const field = config.globals.find((g) => g.slug === 'subscription')!.fields.find((f) => 'name' in f && f.name === 'activeLocales') as { defaultValue?: unknown }
    expect(field.defaultValue).toEqual(['ca'])
  })
  it('el títol i l\'URL SEO llegeixen l\'argument (C34, C47, C54, C64)', () => {
    const seo = seoGenerators({ ...siteConfig, defaultLocale: 'ca', name: 'Una Altra' })
    expect(seo.generateTitle({ doc: { title: 'Inici' } } as never)).toBe('Inici | Una Altra')
    expect(seo.generateTitle({ doc: {} } as never)).toBe('Una Altra')
    expect(seo.generateURL({ doc: { slug: 'serveis' } } as never)).toBe(`${getServerSideURL()}${pageHref('ca', 'serveis')}`)
    expect(seo.generateURL({ doc: { slug: 'home' }, locale: 'en' } as never)).toBe(`${getServerSideURL()}${pageHref('en', 'home')}`)
  })
  it('plugins(siteConfig) connecta seoGenerators a l\'endpoint SEO del motor (residu de C34; sonda S20)', async () => {
    const config = await buildSuburConfig({ ...siteConfig, name: 'Una Altra' }, { baseDir })
    const endpoint = config.endpoints.find((e) => e.path === '/plugin-seo/generate-title' && e.method === 'post')!
    const res = await endpoint.handler({ json: async () => ({ collectionSlug: 'pages', doc: { title: 'Inici' } }) } as never)
    expect(await res.json()).toEqual({ result: 'Inici | Una Altra' })
  })
})
