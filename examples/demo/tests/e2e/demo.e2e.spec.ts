import { expect, type Page, test } from '@playwright/test'
import { getPayload } from 'payload'

import { fill } from '../../../../packages/core/src/panel/i18n/fill.js'
import { panelStrings } from '../../../../packages/core/src/panel/i18n/strings.js'
import config from '../../src/payload.config.js'
import { demoUsers, seedPanel } from '../../scripts/panel-seed'
import { assertDemoDb } from '../helpers/assertDemoDb'
import { login } from '../helpers/login'

// The public demo end to end, against a server started with `SUBUR_DEMO=1` (Playwright cannot start it in that mode, and
// only one demo server runs at a time): the notice is on every screen, the home shows sample visits marked as such,
// moving a contact on is saved (from its detail and on the board), a note and the own profile are refused with the demo's
// message and nothing is saved, and the public form answers as usual and keeps nothing. Against the usual server (without
// the demo), the home says the visits are not connected. Selectors are test ids: the panel follows the account's language
// and Playwright browses in English.
const DEMO = process.env.SUBUR_DEMO_E2E === '1'

const owner = demoUsers.find((user) => user.role === 'admin')!
const en = panelStrings.en
const NOTICES = Object.values(panelStrings).map((strings) => strings.demoNotice)
const REFUSALS = Object.values(panelStrings).map((strings) => strings.demoBlocked)
const SAMPLE = Object.values(panelStrings).map((strings) => strings.homeSample)
const SCREENS = ['/admin', '/admin/contacts', '/admin/collections/pages', '/admin/collections/media', '/admin/site', '/admin/service', '/admin/help', '/admin/me', '/admin/team']

const sidebar = (page: Page) => page.getByTestId('panel-sidebar')

/** The notice sits above every screen, outside the sidebar, and only once. */
const expectNotice = async (page: Page, where: string): Promise<void> => {
  const notice = page.getByTestId('demo-notice')
  await expect(notice, where).toHaveCount(1)
  await expect(notice, where).toBeVisible()
  await expect(notice, where).toHaveAttribute('role', 'note')
  expect(NOTICES, where).toContain((await notice.textContent())?.trim())
}

test.describe('the public demo', () => {
  test.skip(!DEMO, 'Needs a demo server started with SUBUR_DEMO=1 and SUBUR_DEMO_E2E=1 set.')
  // Starts and ends from the seeded panel, so the demo is left as it was found.
  test.beforeAll(async () => {
    assertDemoDb()
    await seedPanel(await getPayload({ config }))
  })
  test.afterAll(async () => {
    assertDemoDb()
    await seedPanel(await getPayload({ config }))
  })

  test('shows the demo notice on every screen, also in an editor, and the theme switch works', async ({ page }) => {
    await login({ page, user: owner })
    for (const screen of SCREENS) {
      await page.goto(screen)
      await expectNotice(page, screen)
    }
    // Opening an editor writes the engine's own records (document lock, preferences): demo mode leaves them alone.
    await page.goto('/admin/collections/pages')
    await page.locator('table tbody tr a').first().click()
    await page.waitForURL(/\/admin\/collections\/pages\/\d+/)
    await expectNotice(page, 'page editor')

    const theme = await page.locator('html').getAttribute('data-theme')
    await sidebar(page).getByTestId('theme-toggle').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme === 'dark' ? 'light' : 'dark')
    await sidebar(page).getByTestId('theme-toggle').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme === 'dark' ? 'dark' : 'light')
  })

  test('on a phone the notice shows without opening the navigation, on the home and on the pages list', async ({ page }) => {
    await page.setViewportSize({ height: 844, width: 390 })
    await login({ page, user: owner })
    for (const screen of ['/admin', '/admin/collections/pages']) {
      await page.goto(screen)
      // The navigation stays closed: transparent and inert (it does not leave the viewport).
      await expect(page.locator('aside.nav'), screen).toHaveAttribute('inert')
      await expectNotice(page, `${screen} at 390px`)
      await expect(page.getByTestId('demo-notice'), screen).toBeInViewport()
    }
  })

  test('moving a contact on is saved; a note is refused with the demo message and nothing is saved', async ({ page }) => {
    await login({ page, user: owner })
    await page.goto('/admin/contacts')
    const row = page.getByTestId(/^contact-row-/).filter({ has: page.locator('[data-status="new"]') }).first()
    const name = (await row.getByRole('link').first().textContent())!.trim()
    await row.getByRole('link', { name }).click()

    const detail = page.getByTestId('contact-detail')
    await expect(detail.getByRole('heading', { name })).toBeVisible()
    await detail.getByTestId('contact-advance').click()
    await expect(detail.locator('[data-status]').first()).toHaveAttribute('data-status', 'contacted')
    await expect(detail.getByTestId('contact-detail-error')).toHaveCount(0)

    const note = 'Aquesta nota no s’ha de desar mai'
    await detail.getByTestId('contact-note-input').fill(note)
    await detail.getByTestId('contact-note-add').click()
    const error = detail.getByTestId('contact-detail-error')
    await expect(error).toBeVisible()
    expect(REFUSALS).toContain((await error.textContent())?.trim())
    // The draft stays in the box so nothing typed is lost; it is not listed among the notes.
    await expect(detail.getByTestId('contact-note-input')).toHaveValue(note)
    await expect(detail.getByRole('listitem').filter({ hasText: note })).toHaveCount(0)

    const payload = await getPayload({ config })
    const { docs } = await payload.find({ collection: 'contacts', depth: 0, where: { name: { equals: name } } })
    expect(docs[0]?.status).toBe('contacted')
    expect((docs[0]?.notes ?? []).some((saved) => saved.body === note)).toBe(false)

    // After a reload: the status stayed, the note never existed.
    await page.reload()
    await page.getByTestId('contacts-tab-active').click()
    await page.getByTestId(/^contact-row-/).filter({ hasText: name }).getByRole('link', { name }).click()
    await expect(page.getByTestId('contact-detail').locator('[data-status]').first()).toHaveAttribute('data-status', 'contacted')
    await expect(page.getByTestId('contact-detail').getByText(note)).toHaveCount(0)
  })

  test('the home shows sample visits, marked as sample data', async ({ page }) => {
    await login({ page, user: owner })
    const web = page.getByTestId('home-screen').getByTestId('home-web')
    await expect(web).toHaveAttribute('data-state', 'ok')
    for (const id of ['web-visitors', 'web-pageviews', 'web-bounce', 'web-daily']) await expect(web.getByTestId(id)).toBeVisible()
    const sample = web.getByTestId('web-sample')
    await expect(sample).toBeVisible()
    expect(SAMPLE).toContain((await sample.textContent())?.trim())
  })

  test('moving a card on the board is saved', async ({ page }) => {
    await login({ page, user: owner })
    await page.goto('/admin/contacts?view=board')
    const card = (status: string) => page.getByTestId(`board-column-${status}`).getByTestId(/^board-card-/).filter({ hasText: 'Jordi Fictici' })
    await expect(card('new')).toBeVisible()
    await card('new').getByRole('button', { name: fill(en.boardMoveOf, { name: 'Jordi Fictici' }) }).click()
    await page.getByRole('menuitem', { name: en.contactStatusContacted }).click()
    await expect(page.locator('.payload-toast-item').filter({ hasText: fill(en.boardMovedTo, { status: en.contactStatusContacted }) })).toBeVisible()
    await page.reload()
    await expect(card('contacted')).toBeVisible()
    await expect(card('new')).toHaveCount(0)
  })

  test('saving the own profile is refused with the demo message, and nothing is saved', async ({ page }) => {
    await login({ page, user: owner })
    await page.goto('/admin/me')
    const screen = page.getByTestId('account-screen')
    await screen.getByTestId('account-name').fill('Un nom que no s’ha de desar')
    await screen.getByTestId('account-save').click()
    const error = screen.getByTestId('account-profile-error')
    await expect(error).toBeVisible()
    expect(REFUSALS).toContain((await error.textContent())?.trim())

    const payload = await getPayload({ config })
    const { docs } = await payload.find({ collection: 'users', depth: 0, where: { email: { equals: owner.email } } })
    expect(docs[0]?.name).toBe(owner.name)
  })

  test('the public form answers as usual and keeps nothing', async ({ page }) => {
    const payload = await getPayload({ config })
    const before = { contacts: (await payload.count({ collection: 'contacts' })).totalDocs, submissions: (await payload.count({ collection: 'form-submissions' })).totalDocs }

    // Hydrated first: on a cold dev server, a click before hydration submits the form natively, as a GET.
    await page.goto('/ca/contacte', { waitUntil: 'networkidle' })
    await page.getByLabel('Nom').fill('Visitant Fictici de la Demo')
    await page.getByLabel('Correu').fill('visitant@demo.example')
    await page.getByLabel('Missatge').fill('Un missatge que no ha de quedar enlloc.')
    await page.getByRole('checkbox', { name: /política de privacitat/i }).click()
    await page.getByRole('button', { name: 'Envia' }).click()
    await expect(page.getByRole('status')).toContainText('Hem rebut el missatge')

    expect((await payload.count({ collection: 'form-submissions' })).totalDocs).toBe(before.submissions)
    expect((await payload.count({ collection: 'contacts' })).totalDocs).toBe(before.contacts)
  })
})

test.describe('without the demo', () => {
  test.skip(DEMO, 'Runs against the usual server, without SUBUR_DEMO.')
  // Signs in as the demo's owner, as the demo does: the panel must have been seeded.
  test.beforeAll(async () => {
    const payload = await getPayload({ config })
    const { totalDocs } = await payload.count({ collection: 'users', where: { email: { equals: owner.email } } })
    if (totalDocs === 0) throw new Error('The seeded demo owner is missing: run `pnpm seed:panel` first.')
  })

  test('the home says the visits are not connected and shows no sample', async ({ page }) => {
    await login({ page, user: owner })
    const web = page.getByTestId('home-screen').getByTestId('home-web')
    await expect(web).toHaveAttribute('data-state', 'disconnected')
    await expect(web).toContainText(en.sourceNotConnected)
    await expect(page.getByTestId('web-sample')).toHaveCount(0)
  })
})
