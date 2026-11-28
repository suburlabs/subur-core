// core/packages/core/tests/int/panelTone.int.spec.ts — every text the panel shows a signed-in user addresses them
// informally: «tu» in Catalan, «tú» in Spanish. The public site's texts (consent, block components, defaults) are each
// client's tone and are out of scope.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import type { AdminLabel } from '../../src/i18n/adminLabel.js'

/** Every label `adminLabel` builds, recorded as the modules and factories that call it are evaluated. */
const recorded = vi.hoisted(() => [] as AdminLabel[])
vi.mock('../../src/i18n/adminLabel.js', () => ({
  adminLabel: (label: AdminLabel) => {
    recorded.push(label)
    return label
  },
}))

const { buildSuburConfig } = await import('../../src/config/index.js')
const { adminTranslations } = await import('../../src/i18n/adminTranslations.js')
const { guides } = await import('../../src/panel/help/guides.js')
const { panelStrings } = await import('../../src/panel/i18n/strings.js')
const { siteConfig } = await import('../fixtures/app/src/site/site.config.js')

const SRC = path.resolve('src')
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })

/** Every module that builds a label: importing it evaluates its module-level `adminLabel` calls. */
const labelModules = walk(SRC).filter(
  (file) => /\.tsx?$/.test(file) && !file.endsWith(path.join('i18n', 'adminLabel.ts')) && readFileSync(file, 'utf8').includes('adminLabel('),
)

type Lang = 'ca' | 'es'

/** Strings of a language anywhere in a value: `{ ca, en, es }` objects in a config, or the leaves of a dictionary. */
function stringsIn(node: unknown, lang: Lang, out: string[] = [], seen = new Set<unknown>()): string[] {
  if (typeof node !== 'object' || node === null || seen.has(node)) return out
  seen.add(node)
  const record = node as Record<string, unknown>
  if (typeof record[lang] === 'string' && typeof record.en === 'string') out.push(record[lang])
  for (const value of Object.values(record)) stringsIn(value, lang, out, seen)
  return out
}

const leaves = (node: unknown): string[] =>
  typeof node === 'string' ? [node] : typeof node === 'object' && node !== null ? Object.values(node).flatMap(leaves) : []

async function panelTexts(lang: Lang): Promise<string[]> {
  for (const file of labelModules) await import(/* @vite-ignore */ file)
  const config = await buildSuburConfig(siteConfig, { baseDir: path.resolve('tests/fixtures/app/src') })
  return [
    ...recorded.map((label) => label[lang]),
    ...stringsIn(config, lang),
    ...leaves(adminTranslations[lang]),
    ...leaves(panelStrings[lang]),
    ...guides[lang].flatMap((guide) => [guide.title, guide.intro, ...guide.steps]),
  ]
}

/*
 * Only forms that can only be formal address. `\b` does not treat accented letters as word characters, so the
 * boundaries are lookarounds on any letter. Possessives («el seu», «su») also serve the third person («deletes the
 * contact and its submission»), and a subjunctive such as «quan algú escrigui» is not an imperative: verb forms count
 * only where an imperative stands, at the start of a sentence, alone or after «No» and a weak pronoun («No n’inventi»).
 * The two conditionals are the formal wording the UI texts' description had («Si en deixa un buit»).
 */
const word = (forms: string) => new RegExp(`(?<!\\p{L})(?:${forms})(?!\\p{L})`, 'iu')
const imperative = (forms: string) =>
  new RegExp(`(?:^|[.:!?¿¡]\\s+|\\n)(?:No\\s+(?:(?:n|l|m|t|s)['’]|(?:en|la|el|les|els|lo|los|las|se)\\s+)?)?(?:${forms})(?!\\p{L})`, 'iu')

const FORMAL: Record<Lang, RegExp[]> = {
  ca: [
    word('vostè|vostès'),
    word('si en deixa un'),
    imperative(
      'descrigui|escrigui|entri|premi|faci|publiqui|inventi|seleccioni|indiqui|afegeixi|esculli|triï|deixi|utilitzi|introdueixi|consulti|pugi|desi|obri|torni|revisi|comprovi',
    ),
  ],
  es: [
    word('usted|ustedes'),
    word('si deja uno'),
    imperative(
      'describa|escriba|entre en|pulse|haga|publique|invente|seleccione|indique|añada|elija|deje|utilice|introduzca|consulte|suba|guarde|abra|vuelva|revise|compruebe',
    ),
  ],
}

describe('informal address across the panel', () => {
  it('collects the label modules and their texts', async () => {
    expect(labelModules.length).toBeGreaterThan(20)
    expect((await panelTexts('ca')).length).toBeGreaterThan(500)
  })

  it('the patterns catch formal address and leave the third person alone', () => {
    const formal = (lang: Lang, text: string) => FORMAL[lang].some((re) => re.test(text))
    for (const text of ['Vostè pot triar.', 'Descrigui la imatge.', 'Opcional. Escrigui un títol.', 'Publiqui-ho. No n’inventi cap.', 'Si en deixa un buit, surt l’estàndard.'])
      expect(formal('ca', text), text).toBe(true)
    for (const text of ['¿Usted quiere?', 'Describa la imagen.', 'Publique solo opiniones. No invente ninguna.', 'Si deja uno vacío, sale el estándar.'])
      expect(formal('es', text), text).toBe(true)
    for (const text of ["Quan algú escrigui des del formulari, sortirà aquí.", "També s'esborra el seu enviament.", 'Descriu la imatge.', 'No n’inventis cap.'])
      expect(formal('ca', text), text).toBe(false)
    for (const text of ['Cuando alguien escriba desde el formulario, saldrá aquí.', 'Elegirá su contraseña.', 'Entre semana', 'No inventes ninguna.'])
      expect(formal('es', text), text).toBe(false)
  })

  it('no core panel text addresses the user formally', async () => {
    const formalIn = async (lang: Lang) => [...new Set(await panelTexts(lang))].filter((text) => FORMAL[lang].some((re) => re.test(text)))
    expect({ ca: await formalIn('ca'), es: await formalIn('es') }).toEqual({ ca: [], es: [] })
  })
})
