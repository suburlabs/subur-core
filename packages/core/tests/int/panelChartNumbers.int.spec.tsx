// The charts' numbers in the panel's language (thousands grouped from four digits) and their axis labels in the muted token.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { panelStrings } from '../../src/panel/i18n/strings.js'
import { AreaTrendChart } from '../../src/panel/screens/charts/AreaTrendChart.js'
import { StageFunnel } from '../../src/panel/screens/charts/StageFunnel.js'
import { StatusRing } from '../../src/panel/screens/charts/StatusRing.js'
import { ICONS } from '../../src/panel/screens/HelpScreen.js'
import { GUIDE_SLUGS } from '../../src/panel/help/guides.js'

afterEach(cleanup)

const WRITTEN = { ca: '1.780', en: '1,780', es: '1.780' } as const
const AXIS_1350 = { ca: '1.350', en: '1,350', es: '1.350' } as const
const counts = { contacted: 0, lost: 1780, new: 1780, quoted: 0, won: 2 }

describe('status ring numbers', () => {
  for (const locale of ['ca', 'es', 'en'] as const)
    it(`groups thousands in ${locale}`, () => {
      render(<StatusRing counts={counts} locale={locale} strings={panelStrings[locale]} />)
      expect(screen.getByTestId('status-ring-open').textContent).toContain(WRITTEN[locale])
      const items = screen.getAllByRole('listitem').map((item) => item.textContent)
      expect(items.filter((text) => text?.endsWith(WRITTEN[locale]))).toHaveLength(2)
    })
})

describe('stage funnel numbers', () => {
  for (const locale of ['ca', 'es', 'en'] as const)
    it(`groups thousands in ${locale}`, () => {
      render(<StageFunnel funnel={{ contacted: 1780, quoted: 3, received: 1780, won: 1 }} locale={locale} strings={panelStrings[locale]} />)
      expect(screen.getByTestId('stage-funnel').textContent).toContain(WRITTEN[locale])
    })
})

describe('area chart axes', () => {
  for (const locale of ['ca', 'es', 'en'] as const)
    it(`draws tick labels in the muted token and groups the value axis in ${locale}`, () => {
      const { container } = render(
        <div style={{ height: 300, width: 600 }}>
          <AreaTrendChart
            data={[
              { label: 'a', value: 0 },
              { label: 'b', value: 1800 },
            ]}
            locale={locale}
            seriesLabel="x"
          />
        </div>,
      )
      const ticks = [...container.querySelectorAll('.recharts-cartesian-axis-tick-value')]
      expect(ticks.length).toBeGreaterThan(0)
      for (const tick of ticks) expect(tick.getAttribute('fill')).toBe('var(--muted-foreground)')
      expect(ticks.map((tick) => tick.textContent).join(' ')).toContain(AXIS_1350[locale])
    })
})

describe('help guide icons', () => {
  it('every guide has an icon of its own', () => {
    for (const slug of GUIDE_SLUGS) expect(ICONS[slug], slug).toBeDefined()
    expect(new Set(GUIDE_SLUGS.map((slug) => ICONS[slug])).size).toBe(GUIDE_SLUGS.length)
  })
})
