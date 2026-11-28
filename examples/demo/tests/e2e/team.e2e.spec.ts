import { expect, test, type Page } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, testClientUser, testUser } from '../helpers/seedUser'

// The team, the service and the site settings end to end: an owner invites a member and, since the demo sends no email,
// gets the link; the member sets a password with it and signs in; a member sees neither the service nor the team, and is
// sent home from their addresses; the member reaches the four editors from the site settings; the superadmin sees the
// operator group. Selectors are test ids and hrefs: the panel follows the account's language and Playwright browses in English.
const MEMBER = { email: 'team-e2e-member@example.com', name: 'Equip E2E', password: 'Equip-E2E-contrasenya-1' }

const sidebar = (page: Page) => page.getByTestId('panel-sidebar')

async function deleteMember(): Promise<void> {
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'users', where: { email: { equals: MEMBER.email } } })
}

test.describe('team, service and site settings', () => {
  test.beforeAll(async () => {
    await deleteMember()
    await seedTestUser(testClientUser)
    await seedTestUser(testUser)
  })

  test.afterAll(async () => {
    await deleteMember()
    await cleanupTestUser(testClientUser)
    await cleanupTestUser(testUser)
  })

  test('an owner invites a member, who sets a password from the link, signs in and only reaches what a member may', async ({
    browser,
    page,
  }, testInfo) => {
    await login({ page, user: testClientUser })

    await page.goto('/admin/service')
    await expect(page.getByTestId('service-plan')).toBeVisible()
    await expect(page.getByTestId('service-support').locator('a[href^="mailto:"]')).toBeVisible()

    await page.goto('/admin/team')
    await expect(page.getByTestId('team-maintenance')).toBeVisible()
    await expect(page.getByTestId('team-maintenance').getByRole('button')).toHaveCount(0)

    await page.getByTestId('team-invite').click()
    const dialog = page.getByTestId('invite-dialog')
    await dialog.getByTestId('invite-name').fill(MEMBER.name)
    await dialog.getByTestId('invite-email').fill(MEMBER.email)
    await dialog.getByTestId('invite-submit').click()
    // No outgoing email in the demo: the link to pass on, never «sent».
    const linkText = dialog.getByTestId('invite-link')
    await expect(linkText).toBeVisible()
    await expect(dialog.getByTestId('invite-sent')).toHaveCount(0)
    const link = new URL((await linkText.textContent()) ?? '')
    expect(link.pathname).toMatch(/^\/admin\/reset\/[^/]+$/)
    expect(page.url()).not.toContain(link.pathname)

    await dialog.getByRole('button', { name: 'Done' }).click()
    await expect(dialog).toHaveCount(0)
    const row = page.getByTestId(/^team-member-/).filter({ hasText: MEMBER.email })
    await expect(row).toBeVisible()
    await expect(row.getByRole('combobox')).toContainText('Member')

    // The invited person, in a browser of their own.
    const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, locale: 'en-US' })
    const member = await context.newPage()
    // Hydrated first: typed into before hydration, the engine's form keeps empty values and refuses them.
    await member.goto(link.pathname, { waitUntil: 'networkidle' })
    await member.locator('#field-password').fill(MEMBER.password)
    await member.locator('#field-confirm-password').fill(MEMBER.password)
    await member.locator('button[type="submit"]').click()
    await member.waitForURL(/\/admin$/)
    await expect(sidebar(member)).toBeVisible()

    await expect(sidebar(member).locator('a[href="/admin/service"]')).toHaveCount(0)
    await expect(sidebar(member).locator('a[href="/admin/team"]')).toHaveCount(0)
    for (const path of ['/admin/service', '/admin/team']) {
      await member.goto(path)
      await member.waitForURL(/\/admin$/)
    }

    const editors: [string, RegExp][] = [
      ['header', /\/admin\/globals\/header$/],
      ['footer', /\/admin\/globals\/footer$/],
      ['business', /\/admin\/globals\/site-settings$/],
      ['forms', /\/admin\/collections\/forms$/],
    ]
    for (const [id, address] of editors) {
      await member.goto('/admin/site')
      await member.getByTestId(`site-card-${id}`).click()
      await member.waitForURL(address)
      // The engine's editor or list, not its "unauthorized" or "not found" page.
      await expect(member.locator(id === 'forms' ? '.collection-list' : 'form.collection-edit__form')).toBeVisible()
    }
    await context.close()

    // Back to the owner: remove the member, confirming in the page.
    await row.getByRole('button', { name: /^Remove .* from the team$/ }).click()
    await page.getByTestId('team-remove-confirm').click()
    await expect(row).toHaveCount(0)
  })

  test('the superadmin sees the operator group', async ({ page }) => {
    await login({ page, user: testUser })
    for (const href of ['/admin/collections/users', '/admin/globals/subscription', '/admin/collections/redirects', '/admin/collections/form-submissions'])
      await expect(sidebar(page).locator(`a[href="${href}"]`)).toBeVisible()
    await expect(sidebar(page).getByText('Operator', { exact: true })).toBeVisible()
  })
})
