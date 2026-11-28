import { expect, test, type Page } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, testClientUser } from '../helpers/seedUser'

// The contacts agenda end to end: a message sent through the public form arrives as a new contact, the owner moves it on,
// writes a note, finds it under "In progress", and the sidebar's badge drops by one. Selectors are test ids: the panel
// follows the account's language and Playwright browses in English.
const PREFIX = 'Agenda E2E'

const badgeCount = async (page: Page): Promise<number> => {
  const badge = page.getByTestId('panel-sidebar').locator('a[href="/admin/contacts"] ~ [data-sidebar="menu-badge"]')
  return (await badge.count()) === 0 ? 0 : Number(await badge.textContent())
}

async function sendPublicForm(page: Page, name: string): Promise<void> {
  // Hydrated first: on a cold dev server, a click before hydration submits the form natively, as a GET.
  await page.goto('/ca/contacte', { waitUntil: 'networkidle' })
  await page.getByLabel('Nom').fill(name)
  await page.getByLabel('Correu').fill('agenda-e2e@example.com')
  await page.getByLabel('Missatge').fill('Voldria un pressupost.\n<b>No és HTML</b>')
  await page.getByRole('checkbox', { name: /política de privacitat/i }).click()
  await page.getByRole('button', { name: 'Envia' }).click()
  await expect(page.getByRole('status')).toContainText('Hem rebut el missatge')
}

const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)

async function attend(page: Page, name: string): Promise<void> {
  await page.goto('/admin/contacts')
  const before = await badgeCount(page)
  const row = page.getByTestId(/^contact-row-/).filter({ hasText: name })
  await expect(row).toBeVisible()
  await expect(row.locator('[data-status]')).toHaveAttribute('data-status', 'new')
  expect(await noHorizontalScroll(page)).toBe(true)

  await row.getByRole('link', { name }).click()
  const detail = page.getByTestId('contact-detail')
  await expect(detail.getByRole('heading', { name })).toBeVisible()
  await expect(detail.getByTestId('contact-message')).toContainText('<b>No és HTML</b>')
  expect(await noHorizontalScroll(page)).toBe(true)

  await detail.getByTestId('contact-advance').click()
  await expect(detail.locator('[data-status]').first()).toHaveAttribute('data-status', 'contacted')
  // Moved on, it leaves the "To attend to" list and the badge counts one fewer.
  await expect(row).toHaveCount(0)
  await expect.poll(() => badgeCount(page)).toBe(before - 1)

  await detail.getByTestId('contact-note-input').fill('Trucada feta, envio pressupost dilluns.')
  await detail.getByTestId('contact-note-add').click()
  await expect(detail.getByText('Trucada feta, envio pressupost dilluns.')).toBeVisible()
  await expect(detail.getByTestId('contact-note-input')).toHaveValue('')

  await page.getByTestId('contacts-tab-active').click()
  await page.waitForURL(/tab=active/)
  const moved = page.getByTestId(/^contact-row-/).filter({ hasText: name })
  await expect(moved).toBeVisible()
  await expect(moved.locator('[data-status]')).toHaveAttribute('data-status', 'contacted')
  expect(await noHorizontalScroll(page)).toBe(true)
}

test.describe('contacts agenda', () => {
  test.beforeAll(async () => {
    await seedTestUser(testClientUser)
  })

  test.afterAll(async () => {
    const payload = await getPayload({ config })
    await payload.delete({ collection: 'contacts', where: { name: { like: PREFIX } } })
    await payload.delete({ collection: 'form-submissions', where: { 'submissionData.value': { like: PREFIX } } })
    await cleanupTestUser(testClientUser)
  })

  test('a form message arrives as new, is moved on, gets a note and lands in progress', async ({ page }) => {
    const name = `${PREFIX} ${Date.now()}`
    await sendPublicForm(page, name)
    await login({ page, user: testClientUser })
    await attend(page, name)
  })

  test('the same, on a 390px phone, without horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ height: 844, width: 390 })
    const name = `${PREFIX} ${Date.now()}`
    await sendPublicForm(page, name)
    await login({ page, user: testClientUser })
    await attend(page, name)
  })
})
