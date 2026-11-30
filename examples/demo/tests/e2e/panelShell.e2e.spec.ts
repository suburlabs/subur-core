import { expect, test, type Page } from '@playwright/test'

import { panelStrings } from '../../../../packages/core/src/panel/i18n/strings.js'
import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, testClientUser, testMemberUser } from '../helpers/seedUser'

// The panel's shell on the engine's screens: our sidebar replaces the engine's navigation, the theme switch is the engine's
// theme state, and on a phone the sidebar folds into a panel opened from the header. Selectors are test ids and hrefs: the
// panel follows the account's language and Playwright browses in English.
const sidebar = (page: Page) => page.getByTestId('panel-sidebar')
const column = (page: Page) => page.locator('aside.nav')

test.describe('panel shell', () => {
  test.beforeAll(async () => {
    await seedTestUser(testClientUser)
    await seedTestUser(testMemberUser)
  })

  test.afterAll(async () => {
    await cleanupTestUser(testMemberUser)
    await cleanupTestUser(testClientUser)
  })

  test('the home is the general summary for an owner and for a member, without a source of visits and never a zero', async ({ browser }) => {
    for (const user of [testClientUser, testMemberUser]) {
      const context = await browser.newContext()
      const page = await context.newPage()
      await login({ page, user })
      const home = page.getByTestId('home-screen')
      // This server is not the demo: no source of visits is connected, so the block says so and shows no figure.
      const web = home.getByTestId('home-web')
      await expect(web, user.email).toHaveAttribute('data-state', 'disconnected')
      await expect(web).not.toContainText(/\d/)
      for (const id of ['web-visitors', 'web-pageviews', 'web-bounce', 'web-daily']) await expect(home.getByTestId(id)).toHaveCount(0)
      // The rest of the home is all there, the status ring loaded, and the service card is gone.
      for (const id of ['home-contacts', 'home-today', 'home-pages', 'home-ring', 'home-activity']) await expect(home.getByTestId(id), `${user.email} ${id}`).toBeVisible()
      await expect(home.getByTestId('status-ring-open')).toBeVisible()
      await expect(home.getByTestId('home-service')).toHaveCount(0)
      await expect(home.getByTestId('home-contacts').locator('a[href="/admin/contacts?tab=todo"]')).toBeVisible()
      await expect(home.getByTestId('home-pages').locator('a[href="/admin/collections/pages"]')).toBeVisible()
      await expect(home.getByTestId('home-ring').locator('a[href="/admin/contacts?tab=todo&view=summary"]')).toBeVisible()
      await expect(home.getByTestId('home-activity').locator('a[href="/admin/contacts?tab=todo&view=board"]')).toBeVisible()
      await context.close()
    }
  })

  test('the sidebar is on the dashboard, the pages list, a page editor and the media list', async ({ page }) => {
    await login({ page, user: testClientUser })
    await expect(sidebar(page)).toBeVisible()
    await expect(column(page)).not.toHaveAttribute('inert')

    await page.goto('/admin/collections/pages')
    await expect(sidebar(page)).toBeVisible()
    await expect(sidebar(page).locator('a[href="/admin/collections/pages"]')).toHaveAttribute('aria-current', 'page')

    const firstPage = page.locator('table tbody tr').first().locator('a').first()
    await firstPage.click()
    await page.waitForURL(/\/admin\/collections\/pages\/\d+/)
    await expect(page.locator('input[name="title"]')).toBeVisible()
    await expect(sidebar(page)).toBeVisible()
    await expect(sidebar(page).locator('a[href="/admin/collections/pages"]')).toHaveAttribute('aria-current', 'page')

    await page.goto('/admin/collections/media')
    await expect(sidebar(page)).toBeVisible()
    await expect(sidebar(page).locator('a[href="/admin/collections/media"]')).toHaveAttribute('aria-current', 'page')
  })

  test('the theme button sets the engine theme, says which theme it switches to, and the choice survives a reload', async ({ page }) => {
    await login({ page, user: testClientUser })
    const toggle = sidebar(page).getByTestId('theme-toggle')
    // Start from the light theme, whatever the browser prefers.
    if ((await page.locator('html').getAttribute('data-theme')) === 'dark') await toggle.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect(toggle).toHaveAccessibleName(panelStrings.en.themeToDark)

    await toggle.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(sidebar(page).getByTestId('theme-toggle')).toHaveAccessibleName(panelStrings.en.themeToLight)

    await sidebar(page).getByTestId('theme-toggle').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  })

  test("folding the sidebar narrows the engine's navigation column to the rail, and unfolding widens it back", async ({ page }) => {
    await login({ page, user: testClientUser })
    const fold = sidebar(page).getByTestId('sidebar-collapse')
    const wide = (await column(page).boundingBox())!.width
    await fold.click()
    await expect(sidebar(page)).toHaveAttribute('data-collapsible', 'icon')
    // The default template's grid sizes the column by `--nav-width`, which panel-engine.css narrows to the rail.
    await expect.poll(async () => (await column(page).boundingBox())!.width).toBeLessThan(wide / 3)
    await fold.click()
    await expect(sidebar(page)).toHaveAttribute('data-collapsible', '')
    await expect.poll(async () => (await column(page).boundingBox())!.width).toBe(wide)
  })

  test('signs out from the sidebar', async ({ page }) => {
    await login({ page, user: testClientUser })
    await sidebar(page).getByTestId('panel-logout').click()
    await page.waitForURL(/\/admin\/login/)
    await expect(page.locator('#field-email')).toBeVisible()
    // Signed out for real: the panel sends back to the sign-in page.
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/admin\/login/)
  })

  test('at 390px the sidebar folds away and opens and closes from the header', async ({ page }) => {
    await page.setViewportSize({ height: 844, width: 390 })
    await login({ page, user: testClientUser })
    // Closed, the engine's column is transparent and inert (it does not leave the viewport).
    await expect(column(page)).toHaveAttribute('inert')
    await expect(column(page)).toHaveCSS('opacity', '0')
    const pages = sidebar(page).locator('a[href="/admin/collections/pages"]')

    // The engine header's menu button: the only toggle, ours or theirs.
    await page.locator('.app-header__mobile-nav-toggler').click()
    await expect(column(page)).not.toHaveAttribute('inert')
    await expect(column(page)).toHaveCSS('opacity', '1')
    await expect(pages).toBeInViewport()

    await column(page).getByRole('button', { name: 'Close the menu' }).click()
    await expect(column(page)).toHaveAttribute('inert')
    await expect(column(page)).toHaveCSS('opacity', '0')
  })
})
