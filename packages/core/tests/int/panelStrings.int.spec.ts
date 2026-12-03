import { describe, expect, it } from 'vitest'

import { type PanelKey, panelStrings, stringsFor } from '../../src/panel/i18n/strings.js'

describe('panel strings', () => {
  it('every language has every key and none is empty', () => {
    for (const l of ['es', 'en'] as const) expect(Object.keys(panelStrings[l]).sort()).toEqual(Object.keys(panelStrings.ca).sort())
    for (const l of ['ca', 'es', 'en'] as const) for (const v of Object.values(panelStrings[l])) expect(v.trim()).not.toBe('')
  })
  it('every period caption says its period the same way in each language: «últims N dies», «últimos N días», “last N days”', () => {
    // The figures and charts that name a rolling period of days.
    const captions: PanelKey[] = ['summaryReceivedLabel', 'summaryWonLabel', 'homeWebPeriod', 'homeContactsViaForm', 'summaryResponseLead']
    const form = { ca: /(?:^|\s)[Úú]ltims \d+ dies(?:\s|$|[.,·])/, en: /(?:^|\s)[Ll]ast \d+ days(?:\s|$|[.,·])/, es: /(?:^|\s)[Úú]ltimos \d+ días(?:\s|$|[.,·])/ }
    const other = { ca: /(?:^|\s)en \d+ dies/, en: /(?:^|\s)in \d+ days/, es: /(?:^|\s)en \d+ días/ }
    for (const l of ['ca', 'es', 'en'] as const)
      for (const key of captions) {
        expect(panelStrings[l][key], `${l}.${key}`).toMatch(form[l])
        expect(panelStrings[l][key], `${l}.${key}`).not.toMatch(other[l])
      }
    // The same period in every language for each caption.
    for (const key of captions) {
      const days = (l: 'ca' | 'es' | 'en') => panelStrings[l][key].match(/\d+/g)
      expect(days('es'), key).toEqual(days('ca'))
      expect(days('en'), key).toEqual(days('ca'))
    }
  })

  it('every comparison with the period before says it the same way in each language', () => {
    const form = { ca: /^Respecte als \d+ dies previs$/, en: /^vs\. the \d+ days before$/, es: /^Frente a los \d+ días previos$/ }
    for (const l of ['ca', 'es', 'en'] as const)
      for (const key of ['summaryReceivedCompare', 'homeWebCompare'] as const) expect(panelStrings[l][key], `${l}.${key}`).toMatch(form[l])
  })

  it('the quoted status has one name per language across the screens', () => {
    expect(panelStrings.es.summaryActiveHint).toContain('con presupuesto')
    expect(panelStrings.es.summaryActiveHint).not.toMatch(/cotiz/i)
    expect(panelStrings.en.summaryActiveHint).toContain('with a quote')
    expect(panelStrings.en.summaryStageQuoted).toBe('With a quote')
  })
  it('a link whose accessible name says more than its visible text still starts with that text, in every language', () => {
    // «See all» is what the eye reads; whoever speaks the visible words to open the link must be naming it too.
    for (const l of ['ca', 'es', 'en'] as const) {
      for (const key of ['boardClosedAllWon', 'boardClosedAllLost', 'calendarUndatedAll'] as const) {
        expect(panelStrings[l][key].startsWith(panelStrings[l].boardClosedAll), `${l}.${key}`).toBe(true)
      }
    }
  })

  it('stringsFor falls back to Catalan for an unknown language', () => {
    expect(stringsFor('fr')).toBe(panelStrings.ca)
    expect(stringsFor('es')).toBe(panelStrings.es)
    expect(stringsFor('en')).toBe(panelStrings.en)
  })
})
