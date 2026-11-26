import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'

// The key always exists: `SAFE` pins the extension to png, svg, webp or woff2.
const TYPES: Record<string, string> = { '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' }
// Only blocks/ and icons/ (images) and fonts/ (woff2 only: the OFL.txt licence is not served), one level deep and safe
// names: no `..`, no absolute path, no encoded separator.
const SAFE = /^(?:(?:blocks|icons)\/[A-Za-z0-9_-]+\.(?:png|svg|webp)|fonts\/[A-Za-z0-9_-]+\.woff2)$/

/** Resolució des de l'arrel de l'app (Task 0, regla 3): funciona en dev, next start i a l'standalone. */
export const suburAssetsDir = (cwd = process.cwd()): string =>
  path.join(path.dirname(createRequire(path.join(cwd, 'package.json')).resolve('@suburlabs/core/package.json')), 'dist/assets')

export function createSuburAssetsRoute({ root }: { root?: string } = {}) {
  return {
    async GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }): Promise<Response> {
      const rel = (await params).path.join('/')
      if (!SAFE.test(rel)) return new Response('Not found', { status: 404 })
      try {
        const body = await readFile(path.join(root ?? suburAssetsDir(), rel))
        return new Response(body, {
          // immutable: els noms de `dist/assets` no porten hash; si una imatge canvia de contingut, canvia-li el nom (mateixa regla que els pòsters del hero a `withSubur`).
          headers: { 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Type': TYPES[path.extname(rel)] },
        })
      } catch {
        return new Response('Not found', { status: 404 })
      }
    },
  }
}
