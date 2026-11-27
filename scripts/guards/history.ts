// core/scripts/guards/history.ts — la guarda de l'historial del repositori públic (spec §2.3.2; pla E2, R10): autors, committers, missatges i diffs
import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { type Finding, scanForClientData } from './clientData.js'

/** Autors i committers: Subur, el noreply de GitHub (persones i [bot]), el committer de les fusions de GitHub, dominis reservats. */
const ALLOWED_IDENTITY = /^(?:[^@\s]+@subur\.dev|\d+\+[A-Za-z0-9-]+(?:\[bot\])?@users\.noreply\.github\.com|noreply@github\.com|[a-z0-9._+-]+@(?:example\.(?:com|net|org)|example|test|invalid))$/i
/** Als missatges, a més de les regles per context: un token sencer en hex (spec §2.3.2) i l'atribució del model (es conserva). */
const HEX32 = /\b[0-9a-f]{32}\b/
const TRAILER = /^Co-Authored-By: .* <noreply@anthropic\.com>$/gim
const GIT = ['-c', 'color.ui=never', '--no-pager']
const git = (dir: string, args: string[]) => execFileSync('git', [...GIT, ...args], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 30 })
/** A path as git writes it in a patch header: C-quoted when it has a tab, a quote or a control character (octal bytes). */
function unquote(raw: string): string {
  if (!raw.startsWith('"')) return raw
  const escapes: Record<string, number> = { a: 7, b: 8, f: 12, n: 10, r: 13, t: 9, v: 11 }
  const bytes: number[] = []
  for (let i = 1; i < raw.length - 1; i++) {
    if (raw[i] !== '\\') { bytes.push(...Buffer.from(raw[i])); continue }
    const octal = /^[0-7]{3}/.exec(raw.slice(i + 1))
    if (octal) { bytes.push(parseInt(octal[0], 8)); i += 3 } else { i++; bytes.push(escapes[raw[i]] ?? raw.charCodeAt(i)) }
  }
  return Buffer.from(bytes).toString('utf8')
}
/**
 * The patch of a commit split per file, each piece (header and hunks, every line as before) under the file's real path, so
 * that the path-anchored exceptions of `scanForClientData` decide as in the tree. The path is the new one (`+++ b/…`, or
 * `rename to`/`copy to` without hunks), the old one for a deleted file; a piece with neither (binary, mode only) keeps its
 * header line. Content lines always start with ` `, `+`, `-` or `\`, so a line starting with `diff --` is a header.
 */
export function splitPatch(patch: string, fallback: string): Array<{ path: string; text: string }> {
  return patch.split(/^(?=diff --(?:git|cc|combined) )/m).map((text) => {
    const header = text.split('\n@@')[0].split('\n')
    const field = (prefix: string) => header.find((l) => l.startsWith(prefix))?.slice(prefix.length)
    // git ends the name with a tab when it has a space (for `patch`)
    const strip = (p: string | undefined) => (p === undefined || p === '/dev/null' ? undefined : unquote(p.replace(/\t$/, '')).replace(/^[ab]\//, ''))
    const renamed = field('rename to ') ?? field('copy to ')
    return { path: strip(field('+++ ')) ?? strip(field('--- ')) ?? (renamed === undefined ? fallback : unquote(renamed)), text }
  })
}
/** Una troballa per commit i regla: mai la línia (podria ser un token). Un clon superficial és una troballa: amb `--all` només veuria un commit. */
export function scanHistory(dir: string): Finding[] {
  const findings: Finding[] = []
  const add = (hash: string, rule: string) => findings.push({ line: 0, path: hash, rule })
  if (git(dir, ['rev-parse', '--is-shallow-repository']).trim() === 'true') return [{ line: 0, path: '(repositori)', rule: 'superficial' }]
  for (const record of git(dir, ['log', '--all', '--format=%H%x1f%ae%x1f%ce%x1f%s%x1f%b%x1e']).split('\x1e')) {
    const [hash, author, committer, subject, body] = record.trim().split('\x1f')
    if (!hash) continue
    if (!ALLOWED_IDENTITY.test(author)) add(hash, 'autor')
    if (!ALLOWED_IDENTITY.test(committer)) add(hash, 'committer')
    const message = `${subject}\n${body ?? ''}`.replace(TRAILER, '')
    if (HEX32.test(message)) add(hash, 'token')
    for (const rule of new Set(scanForClientData([{ path: `${hash} (missatge)`, text: message }]).map((f) => f.rule))) add(hash, `missatge:${rule}`)
    // El diff sencer del commit en una sola crida, sense el lock (correus de tercers als `deprecated:`): un recorregut per fitxer amb
    // `--name-only` deixa sense escanejar els noms que git cita (no ASCII, cometes, tabuladors) (ronda 2, M9/T13). Els binaris no
    // aporten text al diff.
    // Sense --literal-pathspecs: faria literal el ':(exclude,glob)' i el lock (correus de tercers als deprecated:) s'escanejaria.
    // Fixed prefixes: splitPatch reads the paths from `--- a/…` and `+++ b/…` whatever `diff.noprefix` says.
    const patch = git(dir, ['-c', 'core.quotePath=false', 'show', '--format=', '-p', '--src-prefix=a/', '--dst-prefix=b/', hash, '--', '.', ':(exclude,glob)**/pnpm-lock.yaml'])
    // Scanned per file under its real path, so the rules' path-anchored exceptions apply as in the tree. The `locale` rule
    // (packages/core/src/ only) judges the current code, not what the history may contain, and never ran here: it stays out.
    const diffRules = scanForClientData(splitPatch(patch, `${hash} (diff)`)).map((f) => f.rule).filter((rule) => rule !== 'locale')
    for (const rule of new Set(diffRules)) add(hash, `diff:${rule}`)
  }
  return findings
}

if (realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const dir = process.argv[2] ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
  const findings = scanHistory(dir)
  for (const f of [...new Set(findings.map((f) => `${f.path.slice(0, 12)}: ${f.rule}`))]) console.error(f)
  if (findings.length) { console.error(`historial: ${findings.length} troballes`); process.exit(1) }
  console.log('historial: net')
}
