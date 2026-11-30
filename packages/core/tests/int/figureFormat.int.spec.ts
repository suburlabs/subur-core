// core/packages/core/tests/int/figureFormat.int.spec.ts — how a figure's change and a share are written: honest on small bases
import { describe, expect, it } from 'vitest'

import { panelStrings } from '../../src/panel/i18n/strings.js'
import { shareText, TREND_PERCENT_MIN_BASE, trendText } from '../../src/panel/screens/figureFormat.js'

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
