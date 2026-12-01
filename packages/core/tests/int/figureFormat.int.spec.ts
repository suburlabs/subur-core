// core/packages/core/tests/int/figureFormat.int.spec.ts — how a figure's change and a share are written: honest on small bases
import { describe, expect, it } from 'vitest'

import { panelStrings } from '../../src/panel/i18n/strings.js'
import { numberText, shareText, TREND_PERCENT_MIN_BASE, trendText } from '../../src/panel/screens/figureFormat.js'

describe('trendText', () => {
  it('uses absolute differences on small bases', () => {
    expect(trendText({ current: 4, previous: 2 })).toEqual({ direction: 'up', text: '+2' })
    expect(trendText({ current: 3, previous: 0 })).toEqual({ direction: 'up', text: '+3' })
    expect(trendText({ current: 1, previous: 2 })).toEqual({ direction: 'down', text: '−1' })
    expect(trendText({ current: 5, previous: 5 })).toEqual({ direction: 'flat', text: '0' })
    expect(trendText({ current: 30, previous: TREND_PERCENT_MIN_BASE - 1 })).toEqual({ direction: 'up', text: '+11' })
  })

  it('uses percentages from a base of 20', () => {
    expect(TREND_PERCENT_MIN_BASE).toBe(20)
    expect(trendText({ current: 312, previous: 279 })).toEqual({ direction: 'up', text: '+12 %' })
    expect(trendText({ current: 15, previous: 20 })).toEqual({ direction: 'down', text: '−25 %' })
    // A change that rounds to nothing is flat, not «+0 %».
    expect(trendText({ current: 1001, previous: 1000 })).toEqual({ direction: 'flat', text: '0 %' })
  })

  it('says nothing without a previous period', () => {
    expect(trendText({ current: 5, previous: null })).toBeNull()
  })

  it('writes percentage points as an absolute difference, whatever the base', () => {
    expect(trendText({ current: 41.5, previous: 44.2 }, { unit: 'points' })).toEqual({ direction: 'down', text: '−3 pp' })
    expect(trendText({ current: 52, previous: 40 }, { unit: 'points' })).toEqual({ direction: 'up', text: '+12 pp' })
    expect(trendText({ current: 40, previous: 40 }, { unit: 'points' })).toEqual({ direction: 'flat', text: '0 pp' })
  })

  it('writes the points in the language it is given', () => {
    for (const [locale, word] of [
      ['ca', panelStrings.ca.trendPoints],
      ['es', panelStrings.es.trendPoints],
      ['en', panelStrings.en.trendPoints],
    ] as const) {
      expect(trendText({ current: 41.5, previous: 44.2 }, { locale, pointsWord: word, unit: 'points' })).toEqual({ direction: 'down', text: `−3 ${word}` })
    }
    expect([panelStrings.ca.trendPoints, panelStrings.es.trendPoints, panelStrings.en.trendPoints]).toEqual(['punts', 'puntos', 'points'])
  })

  it('writes one point in the singular', () => {
    const ca = { pointWord: panelStrings.ca.trendPoint, pointsWord: panelStrings.ca.trendPoints, unit: 'points' } as const
    expect(trendText({ current: 43.8, previous: 44.5 }, ca)).toEqual({ direction: 'down', text: '−1 punt' })
    expect(trendText({ current: 45.2, previous: 44.5 }, ca)).toEqual({ direction: 'up', text: '+1 punt' })
    expect(trendText({ current: 41.5, previous: 44.2 }, ca)).toEqual({ direction: 'down', text: '−3 punts' })
    expect(trendText({ current: 44.4, previous: 44.5 }, ca)).toEqual({ direction: 'flat', text: '0 punts' })
    expect([panelStrings.ca.trendPoint, panelStrings.es.trendPoint, panelStrings.en.trendPoint]).toEqual(['punt', 'punto', 'point'])
  })

  it('writes a percentage the way the language does', () => {
    expect(trendText({ current: 312, previous: 279 }, { locale: 'ca' })?.text).toBe('+12 %')
    expect(trendText({ current: 312, previous: 279 }, { locale: 'es' })?.text).toBe('+12 %')
    expect(trendText({ current: 312, previous: 279 }, { locale: 'en' })?.text).toBe('+12%')
    // A small base stays absolute in every language.
    expect(trendText({ current: 4, previous: 2 }, { locale: 'en' })?.text).toBe('+2')
  })

  it('never writes Infinity or NaN', () => {
    for (const trend of [
      { current: 0, previous: 0 },
      { current: 7, previous: 0 },
      { current: Number.NaN, previous: 3 },
      { current: 3, previous: Number.POSITIVE_INFINITY },
    ]) {
      const text = trendText(trend)?.text ?? ''
      expect(text, JSON.stringify(trend)).not.toMatch(/Infinity|NaN/)
    }
  })
})

describe('shareText', () => {
  const ca = panelStrings.ca
  it('counts on a small base and a percentage from a base of 20', () => {
    expect(shareText(3, 5, ca)).toBe('3 de 5')
    expect(shareText(10, 13, ca)).toBe('10 de 13')
    expect(shareText(20, 28, ca)).toBe('71 %')
    expect(shareText(20, 28, panelStrings.en, 'en')).toBe('71%')
    expect(shareText(3, 5, panelStrings.en, 'en')).toBe('3 of 5')
  })
  it('has nothing to say on an empty base', () => {
    expect(shareText(0, 0, ca)).toBeNull()
  })
})

describe('numberText', () => {
  it('groups thousands the way the language does, from four digits', () => {
    expect(numberText(1621, 'ca')).toBe('1.621')
    expect(numberText(1621, 'es')).toBe('1.621')
    expect(numberText(1621, 'en')).toBe('1,621')
    expect(numberText(12345, 'en')).toBe('12,345')
    expect(numberText(6, 'ca')).toBe('6')
  })
  it('keeps at most the decimals it is given, with the language\'s separator', () => {
    expect(numberText(41.5, 'ca', 1)).toBe('41,5')
    expect(numberText(41.5, 'en', 1)).toBe('41.5')
    expect(numberText(41, 'ca', 1)).toBe('41')
    expect(numberText(41.56, 'ca')).toBe('42')
  })
})
