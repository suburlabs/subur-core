import { expect, test } from '@playwright/test'

import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, type TestUser } from '../helpers/seedUser'

// Distinct from tests/helpers/seedUser's default `testUser`: admin.e2e.spec.ts
// and this file run concurrently in different Playwright workers, and both
// previously raced to delete/create the same "users" row, which occasionally
// made the dashboard render as "create your first user" instead of logging in.
const testUser: TestUser = { email: 'branding-e2e@subur.dev', password: 'test', role: 'superadmin' }
const clientUser: TestUser = { email: 'branding-e2e-client@subur.dev', password: 'test', role: 'admin' }

test.describe('Subur branding', () => {
  test.beforeAll(async () => {
    await seedTestUser(testUser)
    await seedTestUser(clientUser)
  })

  test.afterAll(async () => {
    await cleanupTestUser(clientUser)
    await cleanupTestUser(testUser)
  })

  test('the login page shows Subur', async ({ page }) => {
    await page.goto('/admin/login')
    await expect(page).toHaveTitle(/Subur/)
    await expect(page.getByText('Subur').first()).toBeVisible()
    expect(await page.locator('body').innerText()).not.toMatch(/payload/i)
  })

  test('the dashboard and the panel screens never mention the engine', async ({ page }) => {
    await login({ page, user: testUser })
    // The panel follows the user's admin language: the screen's test id, not translated text, confirms it loaded.
    const screens: [string, string][] = [
      ['/admin', 'home-screen'],
      ['/admin/contacts', 'contacts-screen'],
      ['/admin/service', 'service-screen'],
      ['/admin/team', 'team-screen'],
      ['/admin/site', 'site-screen'],
      ['/admin/help', 'help-screen'],
    ]
    for (const [path, testId] of screens) {
      await page.goto(path)
      await expect(page.getByTestId(testId)).toBeVisible()
      expect(await page.locator('body').innerText(), path).not.toMatch(/payload/i)
    }
  })

  test('the account page never mentions the engine (superadmin)', async ({ page }) => {
    await login({ page, user: testUser })
    await page.goto('/admin/account')
    expect(await page.locator('body').innerText()).not.toMatch(/payload/i)
  })

  test('the account page never mentions the engine (client)', async ({ page }) => {
    await login({ page, user: clientUser })
    await page.goto('/admin/account')
    expect(await page.locator('body').innerText()).not.toMatch(/payload/i)
    // The own account screen the sidebar leads owners and members to.
    await page.goto('/admin/me')
    await expect(page.getByTestId('account-screen')).toBeVisible()
    expect(await page.locator('body').innerText()).not.toMatch(/payload/i)
  })

  test('public pages never mention the engine', async ({ page }) => {
    for (const path of ['/ca', '/ca/contacte', '/en/serveis']) {
      await page.goto(path)
      expect(await page.locator('body').innerText()).not.toMatch(/payload/i)
    }
  })
})
