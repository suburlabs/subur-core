// §3.1: 'use client' conservat a dist.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const walk = (dir: string): string[] => readdirSync(dir).flatMap((e) => (statSync(path.join(dir, e)).isDirectory() ? walk(path.join(dir, e)) : [path.join(dir, e)]))
const DIRECTIVE = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*['"]use client['"]/
const isClient = (file: string) => DIRECTIVE.test(readFileSync(file, 'utf8'))
const distOf = (file: string) => path.join(PKG, 'dist', path.relative(path.join(PKG, 'src'), file)).replace(/\.tsx?$/, '.js')

describe('\'use client\' (spec §3.1)', () => {
  it('cada mòdul de client de src el conserva a dist', () => {
    const clientSources = walk(path.join(PKG, 'src')).filter((f) => /\.(ts|tsx)$/.test(f) && isClient(f))
    expect(clientSources).toHaveLength(89)
    // A module reaches dist only through an import from an entry point. These stock third-party components are kept with
    // their set but no screen imports them since the temporary preview view went: they are not built, nor shipped.
    const notImported = ['src/panel/reui/event-calendar/event-calendar-nav.tsx', 'src/panel/ui/calendar.tsx']
    const shipped = clientSources.filter((f) => !notImported.includes(path.relative(PKG, f)))
    // Every other client module reaches dist and keeps its directive there, and no other built module gains one.
    expect(shipped.filter((f) => !existsSync(distOf(f))).map((f) => path.relative(PKG, f))).toEqual([])
    expect(shipped.filter((f) => !isClient(distOf(f))).map((f) => path.relative(PKG, f))).toEqual([])
    expect(clientSources.filter((f) => notImported.includes(path.relative(PKG, f)) && existsSync(distOf(f)))).toEqual([])
    expect(walk(path.join(PKG, 'dist')).filter((f) => f.endsWith('.js') && isClient(f))).toHaveLength(shipped.length)
  })
})
