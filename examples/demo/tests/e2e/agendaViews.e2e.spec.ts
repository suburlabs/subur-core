import { expect, type Locator, type Page, test } from '@playwright/test'
import { getPayload } from 'payload'

import { addDays, PANEL_TIMEZONE, startOfDay, todayIn } from '../../../../packages/core/src/panel/data/today.js'
import { fill } from '../../../../packages/core/src/panel/i18n/fill.js'
import { panelStrings } from '../../../../packages/core/src/panel/i18n/strings.js'
import config from '../../src/payload.config.js'
import { demoContacts, demoUsers, seedPanel, statusOf } from '../../scripts/panel-seed'
import { assertDemoDb } from '../helpers/assertDemoDb'
import { login } from '../helpers/login'

// The agenda's board, calendar and summary end to end, on the seeded demo panel, as a member of the team: a move with the
// card's menu (by keyboard and by pointer) and by dragging is saved and survives a reload; «Undo» in the toast puts it
// back; the calendar shows a seeded follow-up and a dragged one changes its day; the sidebar folds and unfolds from the
// keyboard. The panel follows the account's language and Playwright browses in English. The panel is seeded before and
// after, so the demo is left as it was found.
const en = panelStrings.en
const member = demoUsers.find((user) => user.role === 'member')!
type Status = 'new' | 'contacted' | 'quoted' | 'won' | 'lost'

const column = (page: Page, status: Status) => page.getByTestId(`board-column-${status}`)
const cardIn = (scope: Page | Locator, name: string) => scope.getByTestId(/^board-card-/).filter({ hasText: name })
const menuOf = (scope: Page | Locator, name: string) => cardIn(scope, name).getByRole('button', { name: fill(en.boardMoveOf, { name }) })
const toast = (page: Page) => page.locator('.payload-toast-item')

/** The stored follow-up day of the contact called `name`, through the REST API with the member's session. */
async function followUpOf(page: Page, name: string): Promise<string | null> {
  const response = await page.request.get(`/api/contacts?where[name][equals]=${encodeURIComponent(name)}&depth=0`)
  const { docs } = (await response.json()) as { docs: { followUpOn?: string | null }[] }
  return docs[0]?.followUpOn ? docs[0].followUpOn.slice(0, 10) : null
}

/** Where an element is, once it is laid out (a view that has just loaded may still draw it again). */
async function boxOf(locator: Locator): Promise<{ height: number; width: number; x: number; y: number }> {
  let box: Awaited<ReturnType<Locator['boundingBox']>> = null
  await expect(async () => {
    box = await locator.boundingBox()
    expect(box).not.toBeNull()
  }).toPass()
  return box!
}

/**
 * Drags `source` onto `target` with the mouse, in small steps so the drag libraries see a real gesture. The source is
 * brought into the window first: the mouse cannot press a card that sits below the fold, as the last card of a full
 * column does.
 */
async function drag(page: Page, source: Locator, target: Locator, targetOffsetY = 0.5): Promise<void> {
  await source.scrollIntoViewIfNeeded()
  const from = await boxOf(source)
  const to = await boxOf(target)
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2 + 15, from.y + from.height / 2 + 15, { steps: 5 })
  await page.mouse.move(to.x + to.width / 2, to.y + to.height * targetOffsetY, { steps: 20 })
  await page.mouse.up()
}

test.describe('agenda views', () => {
  test.beforeAll(async () => {
    assertDemoDb()
    await seedPanel(await getPayload({ config }))
  })
  test.afterAll(async () => {
    assertDemoDb()
    await seedPanel(await getPayload({ config }))
  })

  test('a member moves a contact with the menu, by keyboard and by pointer, and it stays moved after a reload', async ({ page }) => {
    await login({ page, user: member })
    await page.goto('/admin/contacts?view=board')
    const name = 'Jordi Fictici'
    await expect(cardIn(column(page, 'new'), name)).toBeVisible()

    // Keyboard: the card's menu opens with Enter, the arrow keys go through the other statuses, Enter picks one.
    await menuOf(page, name).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: en.contactStatusContacted })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('menuitem', { name: en.contactStatusQuoted })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(cardIn(column(page, 'quoted'), name)).toBeVisible()
    await expect(cardIn(column(page, 'new'), name)).toHaveCount(0)
    await expect(toast(page).filter({ hasText: fill(en.boardMovedTo, { status: en.contactStatusQuoted }) })).toBeVisible()
    // The keyboard stays with the card, now in its new column.
    await expect(menuOf(column(page, 'quoted'), name)).toBeFocused()

    await page.reload()
    await expect(cardIn(column(page, 'quoted'), name)).toBeVisible()

    // Pointer: the same menu, clicked.
    await menuOf(page, name).click()
    await page.getByRole('menuitem', { name: en.contactStatusContacted }).click()
    await expect(cardIn(column(page, 'contacted'), name)).toBeVisible()
    await page.reload()
    await expect(cardIn(column(page, 'contacted'), name)).toBeVisible()
    // The seeded contacted ones, and this one.
    const contacted = demoContacts.filter((contact) => statusOf(contact) === 'contacted').length + 1
    await expect(column(page, 'contacted').getByTestId('board-count')).toHaveText(String(contacted))
  })

  // The engine's toast with its action, in the browser (`engine-toast` in the core's engine/surface.ts).
  test('undoing a move from the toast puts the card back', async ({ page }) => {
    await login({ page, user: member })
    await page.goto('/admin/contacts?view=board')
    const name = 'Marta Inventada'
    await menuOf(column(page, 'new'), name).click()
    await page.getByRole('menuitem', { name: en.contactStatusLost }).click()
    await expect(cardIn(column(page, 'lost'), name)).toBeVisible()

    const moved = toast(page).filter({ hasText: fill(en.boardMovedTo, { status: en.contactStatusLost }) })
    // The action keeps its label on one line.
    const undo = moved.getByRole('button', { name: en.agendaUndo })
    await expect(undo).toHaveCSS('white-space', 'nowrap')
    await undo.click()
    await expect(cardIn(column(page, 'new'), name)).toBeVisible()
    await expect(cardIn(column(page, 'lost'), name)).toHaveCount(0)
    // The card moves back on screen before the undo is saved: its own toast says it is, and a reload before that loses it.
    await expect(toast(page).filter({ hasText: fill(en.boardMovedTo, { status: en.contactStatusNew }) })).toBeVisible()
    await page.reload()
    await expect(cardIn(column(page, 'new'), name)).toBeVisible()
  })

  test('dragging a card to another column changes its status', async ({ page }) => {
    await login({ page, user: member })
    await page.goto('/admin/contacts?view=board')
    const name = 'Núria Exemple'
    await expect(cardIn(column(page, 'new'), name)).toBeVisible()
    await drag(page, cardIn(column(page, 'new'), name), column(page, 'won'), 0.4)
    await expect(cardIn(column(page, 'won'), name)).toBeVisible()
    await expect(toast(page).filter({ hasText: fill(en.boardMovedTo, { status: en.contactStatusWon }) })).toBeVisible()
    await page.reload()
    await expect(cardIn(column(page, 'won'), name)).toBeVisible()
    // A click after the drag did not open the contact.
    await expect(page).not.toHaveURL(/[?&]id=/)
  })

  test('the calendar shows a seeded follow-up, and dragging it to another day changes its date', async ({ page }) => {
    await login({ page, user: member })
    await page.goto('/admin/contacts?view=calendar')
    // Arnau Imaginari's follow-up is seeded for today.
    const today = todayIn(PANEL_TIMEZONE, new Date())
    expect(await followUpOf(page, 'Arnau Imaginari')).toBe(today)
    const chip = page.locator('[data-slot="event-calendar-event"]').filter({ hasText: 'Arnau Imaginari' })
    await expect(chip).toBeVisible()

    const tomorrow = addDays(today, 1)
    const cell = page.locator(`[data-slot="event-calendar-month-cell"][data-ec-day="${startOfDay(PANEL_TIMEZONE, tomorrow).getTime()}"]`)
    await drag(page, chip, cell)
    await expect(toast(page).filter({ hasText: 'Follow-up moved to' })).toBeVisible()
    await expect.poll(() => followUpOf(page, 'Arnau Imaginari')).toBe(tomorrow)

    await toast(page).getByRole('button', { name: en.agendaUndo }).click()
    await expect.poll(() => followUpOf(page, 'Arnau Imaginari')).toBe(today)

    // A follow-up opens its contact beside the calendar.
    await chip.click()
    await expect(page.getByTestId('contact-detail').getByRole('heading', { name: 'Arnau Imaginari' })).toBeVisible()
    await expect(page).toHaveURL(/view=calendar.*id=\d+/)
  })

  test('at 390px the calendar lists the month day by day, each day in English order, today marked', async ({ page }) => {
    await page.setViewportSize({ height: 844, width: 390 })
    await login({ page, user: member })
    await page.goto('/admin/contacts?view=calendar')
    const list = page.getByTestId('calendar-day-list')
    await expect(list).toBeVisible()
    // Arnau Imaginari's follow-up is seeded for today: its day heads the group, written as "Monday 30 November" is, marked today.
    const today = todayIn(PANEL_TIMEZONE, new Date())
    const dayName = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC', weekday: 'long' }).format(new Date(`${today}T12:00:00Z`))
    const group = list.locator('section[aria-current="date"]')
    await expect(group.getByRole('heading', { name: dayName })).toBeVisible()
    await expect(group.getByText(en.calendarToday)).toBeVisible()
    await group.getByRole('link', { name: 'Arnau Imaginari' }).click()
    await expect(page.getByTestId('contact-detail').getByRole('heading', { name: 'Arnau Imaginari' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  })

  test('the summary shows', async ({ page }) => {
    await login({ page, user: member })
    await page.goto('/admin/contacts?view=summary')
    await expect(page.getByTestId('agenda-summary')).toBeVisible()
  })

  test('the sidebar folds and unfolds from the keyboard, and stays folded across pages', async ({ page }) => {
    await login({ page, user: member })
    const sidebar = page.getByTestId('panel-sidebar')
    const nav = page.locator('aside.nav')
    const fold = page.getByTestId('sidebar-collapse')
    await expect(sidebar).toHaveAttribute('data-collapsible', '')
    const wide = (await nav.boundingBox())!.width

    await fold.focus()
    await expect(fold).toHaveAccessibleName(en.sidebarCollapse)
    await page.keyboard.press('Enter')
    await expect(sidebar).toHaveAttribute('data-collapsible', 'icon')
    await expect.poll(async () => (await nav.boundingBox())!.width).toBeLessThan(wide / 3)
    // Folded, every link keeps its name and the contacts link keeps its counter.
    await expect(sidebar.getByRole('link', { name: en.navContacts })).toBeVisible()
    await expect(sidebar.getByTestId('sidebar-badge-rail')).toBeVisible()
    await sidebar.getByRole('link', { name: en.navContacts }).hover()
    await expect(page.getByRole('tooltip', { name: en.navContacts })).toBeVisible()

    // Hydrated first: the server already draws it folded, from the cookie, before its button works.
    await page.goto('/admin/collections/pages', { waitUntil: 'networkidle' })
    await expect(page.getByTestId('panel-sidebar')).toHaveAttribute('data-collapsible', 'icon')

    await page.getByTestId('sidebar-collapse').focus()
    await expect(page.getByTestId('sidebar-collapse')).toHaveAccessibleName(en.sidebarExpand)
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('panel-sidebar')).toHaveAttribute('data-collapsible', '')
    await expect.poll(async () => (await nav.boundingBox())!.width).toBe(wide)
  })
})
