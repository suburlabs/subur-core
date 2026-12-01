// @vitest-environment node
// core/packages/core/tests/int/engineSurface.int.spec.ts — every point where the panel touches the engine still exists in the
// installed version; an engine upgrade is reviewed against ENGINE_SURFACE (design spec §4.1, layer 3).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createLocalReq, getPayload, getRequestLanguage, initTransaction, killTransaction, type Payload } from 'payload'
import ts from 'typescript'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { lockContact } from '../../src/collections/Contacts/endpoints/addNote.js'
import { lockUsersWithRole } from '../../src/collections/Users/hooks/protectLastSuperAdmin.js'
import { buildSuburConfig } from '../../src/config/index.js'
import { DEMO_ALLOWED_OPERATIONS } from '../../src/panel/demo.js'
import { ENGINE_SURFACE } from '../../src/panel/engine/surface.js'
import config from '../fixtures/app/src/payload.config.js'
import { siteConfig } from '../fixtures/app/src/site/site.config.js'

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const REPO = path.resolve(PKG, '../..')
const requireFromPkg = createRequire(path.join(PKG, 'package.json'))
const baseDir = path.join(PKG, 'tests/fixtures/app/src')
const read = (...parts: string[]) => readFileSync(path.join(PKG, ...parts), 'utf8')
/** The stylesheet the engine's admin loads (`@payloadcms/next/css`). */
const engineScss = readFileSync(requireFromPkg.resolve('@payloadcms/next/css'), 'utf8')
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

  it('the demo notice is above every screen of the default template, demo mode or not (it renders nothing outside it)', async () => {
    const config = await buildSuburConfig(siteConfig, { baseDir })
    expect(config.admin.components.header).toEqual(['@suburlabs/core/admin#DemoNotice'])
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

/** An engine package's own directory: from the file a specifier resolves to, up to the package.json that names it. */
const packageDir = (name: string, specifier = name): string => {
  let dir = path.dirname(requireFromPkg.resolve(specifier))
  while (dir !== path.dirname(dir)) {
    const manifest = path.join(dir, 'package.json')
    if (existsSync(manifest) && (JSON.parse(readFileSync(manifest, 'utf8')) as { name?: string }).name === name) return dir
    dir = path.dirname(dir)
  }
  throw new Error(`No package directory for ${name}`)
}
const engineFile = (name: string, rel: string, specifier?: string) => readFileSync(path.join(packageDir(name, specifier), rel), 'utf8')

/** The engine's own packages: what the panel must not take from them without listing it. */
const ENGINE_PACKAGE = /^(payload|@payloadcms\/[^/]+)(\/|$)/
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => (statSync(path.join(dir, entry)).isDirectory() ? walk(path.join(dir, entry)) : [path.join(dir, entry)]))

/** Every runtime import (and re-export) from an engine package in a file: `import type` and `type` names are left out. */
const runtimeEngineImports = (file: string): { from: string; name: string }[] => {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const found: { from: string; name: string }[] = []
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const from = node.moduleSpecifier.text
      if (ENGINE_PACKAGE.test(from)) {
        if (ts.isImportDeclaration(node)) {
          const clause = node.importClause
          if (!clause) found.push({ from, name: '*' })
          else if (!clause.isTypeOnly) {
            if (clause.name) found.push({ from, name: 'default' })
            const bindings = clause.namedBindings
            if (bindings && ts.isNamespaceImport(bindings)) found.push({ from, name: '*' })
            if (bindings && ts.isNamedImports(bindings)) {
              for (const element of bindings.elements) if (!element.isTypeOnly) found.push({ from, name: (element.propertyName ?? element.name).text })
            }
          }
        } else if (!node.isTypeOnly) {
          const clause = node.exportClause
          if (!clause || !ts.isNamedExports(clause)) found.push({ from, name: '*' })
          else for (const element of clause.elements) if (!element.isTypeOnly) found.push({ from, name: (element.propertyName ?? element.name).text })
        }
      }
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [arg] = node.arguments
      if (arg && ts.isStringLiteral(arg) && ENGINE_PACKAGE.test(arg.text)) found.push({ from: arg.text, name: '*' })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

describe('engine surface: the list is complete', () => {
  const PANEL = path.join(PKG, 'src/panel')
  const files = walk(PANEL).filter((file) => /\.tsx?$/.test(file) && !file.startsWith(path.join(PANEL, 'ui') + path.sep))
  const used = files.flatMap((file) => runtimeEngineImports(file).map((entry) => ({ ...entry, file: path.relative(PKG, file) })))
  const key = ({ from, name }: { from: string; name: string }) => `${from}#${name}`
  const listed = new Set(ENGINE_SURFACE.imports.map(key))

  it('the scan sees the panel’s imports, type-only ones left out', () => {
    expect(used.map(key)).toContain('@payloadcms/ui#useNav')
    expect(runtimeEngineImports(path.join(PANEL, 'views/context.ts'))).toEqual([])
  })

  it('every runtime import from the engine under src/panel (outside ui/) is in ENGINE_SURFACE.imports', () => {
    const missing = used.filter((entry) => !listed.has(key(entry))).map((entry) => `${entry.file}: ${key(entry)}`)
    expect(missing).toEqual([])
  })

  it('every entry of ENGINE_SURFACE.imports is still used under src/panel', () => {
    const inUse = new Set(used.map(key))
    expect(ENGINE_SURFACE.imports.map(key).filter((entry) => !inUse.has(entry))).toEqual([])
  })

  it('every behaviour names the test that pins it, and that test exists; one without a test says why', () => {
    expect(ENGINE_SURFACE.behaviours.length).toBeGreaterThan(0)
    for (const behaviour of ENGINE_SURFACE.behaviours) {
      if (behaviour.test === null) expect(behaviour.reason, behaviour.name).toBeTruthy()
      else expect(existsSync(path.join(REPO, behaviour.test)), `${behaviour.name}: ${behaviour.test}`).toBe(true)
    }
    expect(new Set(ENGINE_SURFACE.behaviours.map((b) => b.name)).size).toBe(ENGINE_SURFACE.behaviours.length)
  })
})

describe('engine behaviours the panel relies on', () => {
  it('css-layer: the engine declares what we override inside the layer `payload-default`, and panel-engine.css stays unlayered', () => {
    const css = withoutComments(engineScss).replace(/^@charset "[^"]*";/, '').replace(/@layer [\w\s,-]+;/g, '')
    // Every top-level block, with its prelude and its body.
    const blocks: { body: string; prelude: string }[] = []
    let depth = 0
    let start = 0
    let open = 0
    let quote: string | null = null
    for (let i = 0; i < css.length; i += 1) {
      const char = css[i]
      if (quote) {
        if (char === '\\') i += 1
        else if (char === quote) quote = null
      } else if (char === '"' || char === "'") quote = char
      else if (char === '{') {
        if (depth === 0) open = i
        depth += 1
      } else if (char === '}') {
        depth -= 1
        if (depth === 0) {
          blocks.push({ body: css.slice(open + 1, i), prelude: css.slice(start, open).trim() })
          start = i + 1
        }
      }
    }
    const layered = blocks.filter((block) => block.prelude === '@layer payload-default').map((block) => block.body).join('\n')
    const unlayered = blocks.filter((block) => block.prelude !== '@layer payload-default')
    expect(layered.length).toBeGreaterThan(0)
    // The variables panel-engine.css sets are defined by the engine only inside the layer, so the unlayered file wins.
    for (const variable of ENGINE_SURFACE.cssVariables) {
      for (const { body, prelude } of unlayered) expect(`${prelude}{${body}}`, variable).not.toMatch(new RegExp(`${escape(variable)}\\s*:`))
    }
    expect(layered).toMatch(/--theme-bg\s*:/)
    // The classes we style or carry are styled by the engine inside the layer too.
    for (const selector of ENGINE_SURFACE.cssSelectors) {
      for (const { body, prelude } of unlayered) expect(`${prelude}{${body}}`, selector).not.toMatch(whole(selector))
    }
    expect(withoutComments(panelEngineCss)).not.toMatch(/@layer/)
  })

  it('class-names: no engine class name turns into a Tailwind utility with another meaning in the panel stylesheet', () => {
    // Every class name in the engine's styles, written into a file the panel stylesheet scans: whatever comes out as a
    // utility would also style the engine's element of that name. panel.css excludes `table` (the list view's wrapper);
    // `sr-only` is the same rule in both (visually hidden).
    const SAME_MEANING = ['sr-only']
    const names = [...namesIn(engineScss, /\.(-?[a-z_][\w-]*)/gi)]
    const dir = mkdtempSync(path.join(tmpdir(), 'subur-engine-classes-'))
    writeFileSync(path.join(dir, 'page.html'), `<div class="${names.join(' ')}">`)
    writeFileSync(path.join(dir, 'empty.html'), '<div>')
    const compile = (page: string) => {
      writeFileSync(path.join(dir, 'panel.css'), `@import '${path.join(PKG, 'dist/css/panel.css')}';\n@source './${page}';\n`)
      const script = `
        import { createRequire } from 'node:module'
        import { readFileSync } from 'node:fs'
        const req = createRequire(${JSON.stringify(path.join(PKG, 'package.json'))})
        const postcss = createRequire(req.resolve('@tailwindcss/postcss'))('postcss')
        const from = ${JSON.stringify(path.join(dir, 'panel.css'))}
        const out = await postcss([req('@tailwindcss/postcss')({ base: ${JSON.stringify(dir)} })]).process(readFileSync(from, 'utf8'), { from })
        process.stdout.write(out.css)`
      return execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' })
    }
    // A rule the page brings in that the stylesheet does not have without it: panel-engine.css styles some engine classes
    // (the toasts) on purpose, and those rules are there either way.
    const rule = (name: string) => new RegExp(`\\.${escape(name)}\\s*\\{`)
    const css = compile('page.html')
    const withoutPage = compile('empty.html')
    const utilities = names.filter((name) => rule(name).test(css) && !rule(name).test(withoutPage))
    expect(names).toContain('table')
    expect(utilities.filter((name) => !SAME_MEANING.includes(name))).toEqual([])
  })

  it('hook-operations: the operation names the guards compare are the ones the engine gives beforeOperation', () => {
    const operations = path.join(packageDir('payload'), 'dist')
    const mapping = Object.fromEntries(
      [...readFileSync(path.join(operations, 'collections/operations/utilities/types.js'), 'utf8').matchAll(/(\w+): '(\w+)'/g)].map((m) => [m[1], m[2]]),
    )
    const globalsDir = path.join(operations, 'globals/operations')
    const globalNames = readdirSync(globalsDir)
      .filter((file) => file.endsWith('.js') && readFileSync(path.join(globalsDir, file), 'utf8').includes('beforeOperation'))
      .flatMap((file) => [...readFileSync(path.join(globalsDir, file), 'utf8').matchAll(/operation: '(\w+)'/g)].map((m) => m[1]!))
    const engineNames = new Set([...Object.values(mapping), ...globalNames])

    // Version reads reach the hooks as `read`; a global's version reads run no beforeOperation at all.
    expect(mapping.findVersions).toBe('read')
    expect(mapping.findVersionByID).toBe('read')
    for (const file of ['findVersions.js', 'findVersionByID.js']) expect(readFileSync(path.join(globalsDir, file), 'utf8')).not.toContain('beforeOperation')

    // The demo guard's allow-list and the names the demo and team guards compare (`create`, `update`).
    for (const name of [...DEMO_ALLOWED_OPERATIONS, 'create', 'update']) expect([...engineNames], name).toContain(name)
    // Every operation the engine names is either let through by the demo or known to write: a new one must be classified.
    const WRITING = ['create', 'delete', 'forgotPassword', 'resetPassword', 'restoreVersion', 'unlock', 'update']
    expect([...engineNames].filter((name) => !DEMO_ALLOWED_OPERATIONS.includes(name) && !WRITING.includes(name))).toEqual([])
  })

  it('payload-api: requests over HTTP are REST or GraphQL, and only the local API without a request is local', () => {
    const utilities = path.join(packageDir('payload'), 'dist/utilities')
    expect(readFileSync(path.join(utilities, 'createPayloadRequest.js'), 'utf8')).toMatch(/payloadAPI: isGraphQL \? 'GraphQL' : 'REST'/)
    expect(readFileSync(path.join(utilities, 'createLocalReq.js'), 'utf8')).toMatch(/req\.payloadAPI = req\?\.payloadAPI \|\| 'local'/)
  })

  it('theme-attribute: the engine sets data-theme on <html>, on the server and when the theme changes', () => {
    expect(engineFile('@payloadcms/next', 'dist/layouts/Root/index.js', '@payloadcms/next/css')).toMatch(/_jsxs\("html", \{\s*"data-theme": theme/)
    expect(engineFile('@payloadcms/ui', 'dist/providers/Theme/index.js')).toMatch(/document\.documentElement\.setAttribute\(["']data-theme["']/)
    expect(engineScss).toMatch(/html\[data-theme=dark\]/)
  })

  it('language-cookie: the engine takes the panel language from `<cookiePrefix>-lng` first, and its own switch writes it for the whole site and a year', async () => {
    const built = await buildSuburConfig(siteConfig, { baseDir })
    const cookieName = `${built.cookiePrefix}-lng`
    const headers = new Headers({ 'Accept-Language': 'en' })
    expect(getRequestLanguage({ config: built, cookies: new Map([[cookieName, 'es']]), headers })).toBe('es')
    expect(getRequestLanguage({ config: built, cookies: new Map(), headers })).toBe('en')
    // A language the site does not offer is ignored.
    expect(getRequestLanguage({ config: built, cookies: new Map([[cookieName, 'fr']]), headers })).toBe('en')
    const root = engineFile('@payloadcms/next', 'dist/layouts/Root/index.js', '@payloadcms/next/css')
    expect(root).toMatch(/name: `\$\{config\.cookiePrefix \|\| 'payload'\}-lng`,\s*maxAge: 60 \* 60 \* 24 \* 365,\s*path: '\/'/)
  })

  it('logout-sessions: the sign-out runs no `beforeOperation` and its `afterLogout` hooks before it removes any session; REST asks for every session with `?allSessions=true`', () => {
    const logout = engineFile('payload', 'dist/auth/operations/logout.js')
    expect(logout).not.toContain('beforeOperation')
    expect(logout.indexOf('afterLogout')).toBeGreaterThan(-1)
    expect(logout.indexOf('afterLogout')).toBeLessThan(logout.indexOf('if (allSessions)'))
    expect(logout).toMatch(/userWithSessions\.sessions = \[\]/)
    expect(engineFile('payload', 'dist/auth/endpoints/logout.js')).toMatch(/allSessions: searchParams\.get\('allSessions'\) === 'true'/)
  })

  it('breakpoints: the nav drawer uses the engine’s phone and laptop breakpoints', () => {
    const provider = engineFile('@payloadcms/ui', 'dist/providers/Root/index.js')
    const drawer = read('src/panel/shell/NavDrawer.tsx')
    const ours = (name: string) => drawer.match(new RegExp(`const ${name} = '([^']+)'`))?.[1]
    expect(provider).toContain(`s: "${ours('PHONE')}"`)
    expect(provider).toContain(`l: "${ours('LAPTOP')}"`)
    expect(ours('PHONE')).toBe('(max-width: 768px)')
    expect(drawer).toContain('min-[769px]:hidden')
  })

  describe('row-locks: the adapter session the row locks use', () => {
    let payload: Payload
    let contactId: number

    beforeAll(async () => {
      payload = await getPayload({ config })
      contactId = (await payload.create({ collection: 'contacts', data: { channel: 'phone', name: 'Bloqueig Prova', status: 'new' }, depth: 0 })).id
    })

    afterAll(async () => {
      await payload.delete({ collection: 'contacts', id: contactId })
    })

    /** Whether another connection, outside the request's transaction, can take the same rows right now. */
    const takenElsewhere = async (sql: string, params: unknown[]): Promise<boolean> => {
      const client = await payload.db.pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(sql, params)
        return false
      } catch (error) {
        if ((error as { code?: string }).code === '55P03') return true
        throw error
      } finally {
        await client.query('ROLLBACK')
        client.release()
      }
    }

    const inTransaction = async (lock: (req: Awaited<ReturnType<typeof createLocalReq>>) => Promise<void>, sql: string, params: unknown[]) => {
      const req = await createLocalReq({}, payload)
      await initTransaction(req)
      try {
        expect(await req.transactionID).toBeDefined()
        await lock(req)
        expect(await takenElsewhere(sql, params)).toBe(true)
      } finally {
        await killTransaction(req)
      }
      expect(await takenElsewhere(sql, params)).toBe(false)
    }

    it('the note lock holds the contact’s row until the request’s transaction ends', async () => {
      await inTransaction((req) => lockContact(req, contactId), 'SELECT id FROM contacts WHERE id = $1 FOR UPDATE NOWAIT', [contactId])
    })

    it('the last-superadmin lock holds the superadmins’ rows until the request’s transaction ends', async () => {
      await inTransaction((req) => lockUsersWithRole(req, 'superadmin'), "SELECT id FROM users WHERE role = $1 FOR UPDATE NOWAIT", ['superadmin'])
    })
  })
})
