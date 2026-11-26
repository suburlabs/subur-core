import { describe, expect, it } from 'vitest'

import { dayOfStored, endOfDayStored, noonStored, PANEL_TIMEZONE, todayIn } from '../../src/panel/data/today.js'

describe('todayIn', () => {
  it('uses the Madrid calendar day, not the server one', () => {
    expect(todayIn('Europe/Madrid', new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02') // 00:30 in Madrid
    expect(todayIn('Europe/Madrid', new Date('2026-01-15T22:30:00Z'))).toBe('2026-01-15') // 23:30 in Madrid
  })

  it('switches day at local midnight on both sides of the clock change', () => {
    expect(todayIn(PANEL_TIMEZONE, new Date('2026-01-15T22:59:59Z'))).toBe('2026-01-15')
    expect(todayIn(PANEL_TIMEZONE, new Date('2026-01-15T23:00:00Z'))).toBe('2026-01-16')
    expect(todayIn(PANEL_TIMEZONE, new Date('2026-07-01T21:59:59Z'))).toBe('2026-07-01')
    expect(todayIn(PANEL_TIMEZONE, new Date('2026-07-01T22:00:00Z'))).toBe('2026-07-02')
  })
})

describe('stored follow-up days', () => {
  it('reads the calendar day of a stored timestamp, whatever time of day it holds', () => {
    expect(dayOfStored('2026-01-15T00:00:00.000Z')).toBe('2026-01-15') // sent through REST as a bare day
    expect(dayOfStored('2026-01-15T12:00:00.000Z')).toBe('2026-01-15') // what the admin's day picker stores
    expect(dayOfStored(null)).toBeNull()
    expect(dayOfStored(undefined)).toBeNull()
  })

  it('writes a day as noon and bounds it at the end of the day', () => {
    expect(noonStored('2026-07-02')).toBe('2026-07-02T12:00:00.000Z')
    expect(endOfDayStored('2026-07-02')).toBe('2026-07-02T23:59:59.999Z')
    expect(dayOfStored(noonStored('2026-07-02'))).toBe('2026-07-02')
  })
})
