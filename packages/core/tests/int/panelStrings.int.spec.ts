import { describe, expect, it } from 'vitest'

import { panelStrings, stringsFor } from '../../src/panel/i18n/strings.js'

describe('panel strings', () => {
  it('every language has every key and none is empty', () => {
    for (const l of ['es', 'en'] as const) expect(Object.keys(panelStrings[l]).sort()).toEqual(Object.keys(panelStrings.ca).sort())
    for (const l of ['ca', 'es', 'en'] as const) for (const v of Object.values(panelStrings[l])) expect(v.trim()).not.toBe('')
  })
  it('stringsFor falls back to Catalan for an unknown language', () => {
    expect(stringsFor('fr')).toBe(panelStrings.ca)
    expect(stringsFor('es')).toBe(panelStrings.es)
    expect(stringsFor('en')).toBe(panelStrings.en)
  })
})
