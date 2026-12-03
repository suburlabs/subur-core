import { expect, test, type Page } from '@playwright/test'
import { getPayload } from 'payload'

import { panelStrings } from '../../../../packages/core/src/panel/i18n/strings.js'
import config from '../../src/payload.config.js'
import { demoUsers } from '../../scripts/panel-seed'
import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

// «El meu compte» end to end: a member reaches it from the sidebar's user row and changes their own name, the panel
// language follows the choice at once, and the superadmin is sent to the engine's own account screen. The seeded member
// is left as it was found (its name is restored; the language is a cookie of this browser only). Its password and email
// are never changed here (one refused attempt aside): the integration tests cover those on users they create. Playwright browses in English.
const member = demoUsers.find((user) => user.role === 'member')!
const en = panelStrings.en
const ca = panelStrings.ca
const NEW_NAME = 'Pau Equip E2E'

const sidebar = (page: Page) => page.getByTestId('panel-sidebar')

async function memberName(): Promise<string | null | undefined> {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({ collection: 'users', depth: 0, limit: 1, where: { email: { equals: member.email } } })
  if (!docs[0]) throw new Error('The seeded member is missing: run `pnpm seed:panel` first.')
  return docs[0].name
}

async function restoreMemberName(): Promise<void> {
  const payload = await getPayload({ config })
  await payload.update({ collection: 'users', data: { name: member.name }, where: { email: { equals: member.email } } })
}

test.describe('own account', () => {
  test.beforeAll(async () => {
    expect(await memberName()).toBe(member.name)
    await seedTestUser(testUser)
  })

  test.afterAll(async () => {
    await restoreMemberName()
    await cleanupTestUser(testUser)
  })

  test('a member changes their own name from the account', async ({ page }) => {
    await login({ page, user: member })
    // The user row of the sidebar leads to the own account.
    await sidebar(page).locator('a[href="/admin/me"]').click()
    await page.waitForURL(/\/admin\/me$/)
    const screen = page.getByTestId('account-screen')
    await expect(screen.getByRole('heading', { level: 1, name: en.navAccount })).toBeVisible()
    await expect(screen.getByText(`Role: ${en.teamRoleMember}`)).toBeVisible()
    await expect(screen.getByRole('combobox')).toHaveCount(0)

    try {
      await screen.getByTestId('account-name').fill(NEW_NAME)
      await screen.getByTestId('account-save').click()
      await expect(page.locator('.payload-toast-container').getByText(en.accountSaved)).toBeVisible()
      // The panel reloads its data: the sidebar's user row says the new name.
      await expect(sidebar(page).locator('a[href="/admin/me"]')).toContainText(NEW_NAME)
      expect(await memberName()).toBe(NEW_NAME)
    } finally {
      await restoreMemberName()
    }
  })

  test('a wrong current password is refused by the server, and the refusal lands on its own field', async ({ page }) => {
    // The server's answer must still name the field in a production build, where the engine's own error formatting
    // loses it (see `keepFieldErrors`): without it the screen can only show a summary above the button. Nothing is
    // changed: the password stays the seeded one, and the next sign-in clears the one failed attempt this counts.
    await login({ page, user: member })
    await page.goto('/admin/me')
    const screen = page.getByTestId('account-screen')
    const current = screen.getByTestId('account-current-password')
    await current.fill('not-the-current-password')
    await screen.getByTestId('account-password').fill('a-new-password-never-set')
    await screen.getByTestId('account-password-repeat').fill('a-new-password-never-set')
    await screen.getByTestId('account-change-password').click()
    await expect(current).toHaveAttribute('aria-invalid', 'true')
    await expect(current).toHaveAccessibleDescription(en.accountCurrentPasswordWrong)
    await expect(screen.getByTestId('account-password')).not.toHaveAttribute('aria-invalid', 'true')
    await expect(page.locator('.payload-toast-container').getByText(en.accountPasswordChanged)).toHaveCount(0)
  })

  test('the panel language changes with the choice', async ({ page }) => {
    await login({ page, user: member })
    await page.goto('/admin/me')
    const language = page.getByRole('radiogroup', { name: en.accountLanguage })
    await expect(language.getByRole('radio', { name: 'English' })).toHaveAttribute('aria-checked', 'true')

    await language.getByRole('radio', { name: 'Català' }).click()
    await expect(page.getByRole('heading', { level: 1, name: ca.navAccount })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'ca')
    await expect(sidebar(page).getByText(ca.navContacts, { exact: true })).toBeVisible()

    // Back to English: the cookie belongs to this browser alone, nothing is left on the account.
    await page.getByRole('radiogroup', { name: ca.accountLanguage }).getByRole('radio', { name: 'English' }).click()
    await expect(page.getByRole('heading', { level: 1, name: en.navAccount })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })

  test('the superadmin is sent to the engine’s account screen', async ({ page }) => {
    await login({ page, user: testUser })
    await expect(sidebar(page).locator('a[href="/admin/account"]')).toBeVisible()
    await expect(sidebar(page).locator('a[href="/admin/me"]')).toHaveCount(0)
    await page.goto('/admin/me')
    await page.waitForURL(/\/admin\/account$/)
    await expect(page.getByTestId('account-screen')).toHaveCount(0)
  })
})
