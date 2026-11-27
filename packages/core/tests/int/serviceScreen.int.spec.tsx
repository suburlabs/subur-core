// core/packages/core/tests/int/serviceScreen.int.spec.tsx — the service screen, rendered with fixed data
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { serviceFixture } from '../../src/panel/data/fixtures.js'
import type { ServiceData } from '../../src/panel/data/types.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import { ServiceScreen } from '../../src/panel/screens/ServiceScreen.js'

const ca = panelStrings.ca

afterEach(cleanup)

/** The direct children of every list that are not list items: a list holds list items only (a separator included). */
const notListItems = (root: ParentNode) =>
  [...root.querySelectorAll('[role="list"]')].flatMap((list) =>
    [...list.children].filter((child) => child.getAttribute('role') !== 'listitem').map((child) => child.outerHTML.slice(0, 80)),
  )

const show = (data: ServiceData = serviceFixture) => render(<ServiceScreen data={data} strings={ca} />)

describe('service screen', () => {
  it('the list holds list items only, the separator inside one', () => {
    const { container } = show()
    expect(notListItems(container)).toEqual([])
  })

  it('service shows plan and languages and never a module id', () => {
    const { container } = show()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(ca.navService)
    expect(screen.getByTestId('service-plan').textContent).toContain('Business')
    const languages = screen.getByTestId('service-languages')
    // Each language in its own language, marked as such.
    expect(languages.querySelector('[lang="ca"]')?.textContent).toBe('Català')
    expect(languages.querySelector('[lang="es"]')?.textContent).toBe('Español')
    expect(languages.textContent).toContain('2 de 3')
    expect(container.textContent).not.toContain('advanced-seo')
    expect(container.textContent).not.toMatch(/€|\bEUR\b/)
  })

  it('tells how to reach support', () => {
    show()
    const support = screen.getByTestId('service-support')
    expect(support.querySelector('a')?.getAttribute('href')).toBe('mailto:suport@prova.example')
    expect(support.textContent).toContain('suport@prova.example')
  })

  it('says more languages can be added through support, only while the catalogue has more', () => {
    show()
    expect(screen.getByText(ca.serviceMoreLanguages)).toBeTruthy()
    cleanup()
    show({ ...serviceFixture, activeLocales: ['ca', 'es', 'en'] })
    expect(screen.getByTestId('service-languages').textContent).toContain('3 de 3')
    expect(screen.queryByText(ca.serviceMoreLanguages)).toBeNull()
  })
})
