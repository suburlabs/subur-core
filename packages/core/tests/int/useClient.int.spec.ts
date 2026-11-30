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

/** Client modules no entry point reaches yet, so the build does not emit them: the status ring waits for the home (Task 5). */
const NOT_BUILT_YET = ['src/panel/screens/charts/StatusRing.tsx']

describe('\'use client\' (spec §3.1)', () => {
  it('cada mòdul de client de src el conserva a dist', () => {
    const clientSources = walk(path.join(PKG, 'src')).filter((f) => /\.(ts|tsx)$/.test(f) && isClient(f))
    expect(clientSources).toHaveLength(86)
    const unbuilt = clientSources.filter((f) => !existsSync(distOf(f))).map((f) => path.relative(PKG, f))
    expect(unbuilt).toEqual(NOT_BUILT_YET)
    // Every built client module keeps its directive, and no other built module gains one.
    const built = clientSources.filter((f) => existsSync(distOf(f)))
    expect(built.filter((f) => !isClient(distOf(f))).map((f) => path.relative(PKG, f))).toEqual([])
    expect(walk(path.join(PKG, 'dist')).filter((f) => f.endsWith('.js') && isClient(f))).toHaveLength(built.length)
  })
})
