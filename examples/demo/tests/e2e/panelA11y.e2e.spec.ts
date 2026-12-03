import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { getPayload } from 'payload'

import { addDays, PANEL_TIMEZONE, todayIn } from '../../../../packages/core/src/panel/data/today.js'
import { fill } from '../../../../packages/core/src/panel/i18n/fill.js'
import { panelStrings } from '../../../../packages/core/src/panel/i18n/strings.js'
import config from '../../src/payload.config.js'
import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, type TestUser } from '../helpers/seedUser'

// The panel's own screens (Home, Contacts and its summary, board and calendar, Service, Team, Site settings, Help, the
// own account) and our sidebar, folded too: axe finds no serious or critical WCAG 2.2 AA violation in light or dark, the
// two most used dialogs and the account's errors included; the whole Contacts flow, a follow-up's new date from the
// calendar, a chart's table, a board move undone from its toast and the board's own sideways scroll work from the
// keyboard with a visible focus at every step; and at 390px no screen scrolls sideways. The home with visits exists only
// in the demo: its block runs against a demo server (SUBUR_DEMO_E2E=1), and the rest against the usual one. Selectors are
// test ids and the panel's own strings: the panel follows the account's language and Playwright browses in English.
const DEMO = process.env.SUBUR_DEMO_E2E === '1'
const en = panelStrings.en

const OWNER: TestUser = { email: 'panel-a11y-owner@subur.dev', password: 'test', role: 'admin' }
const MEMBER: TestUser = { email: 'panel-a11y-member@subur.dev', password: 'test', role: 'member' }
const PREFIX = 'Panel A11y'
const INVITED = 'panel-a11y-invited@example.com'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/**
 * Regions axe does not judge: the engine's own markup, which the panel does not render and cannot fix. Each entry names
 * the violation it hides. Our sidebar and our screens are never excluded.
 */
const ENGINE_EXCLUDES: string[] = []

type Theme = 'light' | 'dark'

/**
 * The panel's screens; Contacts with a contact open, and its summary, board and calendar; Help as the list and as one
 * guide; the own account. On this server the home has no source of visits (its block says so).
 */
const screensOf = (contactId: number): { path: string; ready: string[] }[] => [
  { path: '/admin', ready: ['home-screen'] },
  { path: `/admin/contacts?tab=todo&id=${contactId}`, ready: ['contacts-screen', 'contact-detail'] },
  { path: '/admin/contacts?view=summary', ready: ['agenda-summary', 'summary-weekly'] },
  { path: '/admin/contacts?view=board', ready: ['agenda-board', 'board-scroll'] },
  { path: '/admin/contacts?view=calendar', ready: ['agenda-calendar'] },
  { path: '/admin/me', ready: ['account-screen'] },
  { path: '/admin/service', ready: ['service-screen'] },
  { path: '/admin/team', ready: ['team-screen'] },
  { path: '/admin/site', ready: ['site-screen'] },
  { path: '/admin/help', ready: ['help-screen'] },
  { path: '/admin/help/answer-a-contact', ready: ['help-screen', 'help-guide'] },
]

/** Today in Madrid, as the panel counts days. */
const today = () => todayIn(PANEL_TIMEZONE, new Date())

async function createContact(name: string, status: 'new' | 'contacted' = 'new', followUpOn: string | null = null): Promise<number> {
  const payload = await getPayload({ config })
  const contact = await payload.create({
    collection: 'contacts',
    data: {
      channel: 'form',
      email: 'panel-a11y@example.com',
      followUpOn: followUpOn ? `${followUpOn}T12:00:00.000Z` : null,
      message: 'Voldria un pressupost per pintar el pis.',
      name,
      status,
      subject: 'Pintar el pis',
    },
  })
  return contact.id
}

/** The stored follow-up day of a contact. */
async function followUpOf(id: number): Promise<string | null> {
  const payload = await getPayload({ config })
  const contact = await payload.findByID({ collection: 'contacts', depth: 0, id })
  return contact.followUpOn ? contact.followUpOn.slice(0, 10) : null
}

async function removeSeed(): Promise<void> {
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'contacts', where: { name: { like: PREFIX } } })
  await payload.delete({ collection: 'users', where: { email: { equals: INVITED } } })
}

const sidebar = (page: Page) => page.getByTestId('panel-sidebar')
const html = (page: Page) => page.locator('html')

/**
 * The engine's template has taken its navigation state in the browser. The server draws the navigation open; on a phone
 * the browser closes it once hydrated, and until then the engine's own header is wider than the screen.
 */
const navHydrated = (page: Page) => expect(page.locator('.template-default--nav-hydrated')).toHaveCount(1)

/** The theme button switches to the other theme: it is pressed only when the page is not in `theme` yet. */
async function setTheme(page: Page, theme: Theme): Promise<void> {
  if ((await html(page).getAttribute('data-theme')) !== theme) await sidebar(page).getByTestId('theme-toggle').click()
  await expect(html(page)).toHaveAttribute('data-theme', theme)
}

async function open(page: Page, path: string, ready: string[], theme: Theme): Promise<void> {
  await page.goto(path)
  for (const id of ready) await expect(page.getByTestId(id)).toBeVisible()
  // The theme is the engine's cookie: every screen must come up in the theme axe is about to judge.
  await expect(html(page)).toHaveAttribute('data-theme', theme)
  await page.evaluate(() => document.fonts.ready)
}

/** Serious and critical violations on the page, one line each with the nodes that carry it. */
async function seriousViolations(page: Page, where: string): Promise<string[]> {
  // At rest: a dialog fading in, or a colour mid-transition, gives contrasts that never reach the screen.
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== 'running'))
  let builder = new AxeBuilder({ page }).withTags(TAGS)
  for (const selector of ENGINE_EXCLUDES) builder = builder.exclude(selector)
  const { violations } = await builder.analyze()
  return violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => `${where} — ${violation.id} (${violation.impact}): ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`)
}

/**
 * Where the focus is and whether it shows: an outline, or a ring (a box-shadow layer with no offset and no blur, as the
 * components draw it). Some components draw it around the element that has the focus: a contact row (and a board card)
 * around its link, and an input group around its input. Installed in the page, so a Tab stop costs one round trip.
 */
function installFocusProbe(): void {
  const shows = (element: Element) => {
    const style = getComputedStyle(element)
    if (style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) > 0) return true
    if (style.boxShadow === 'none') return false
    // Layers split at commas outside parentheses; a ring is "<colour> 0px 0px 0px <spread>" with a visible colour.
    return style.boxShadow.split(/,(?![^(]*\))/).some((layer) => {
      const lengths = (layer.match(/-?[\d.]+px/g) ?? []).map(Number.parseFloat)
      const transparent = /rgba\([^)]*,\s*0\)|transparent|\/ 0\)/.test(layer)
      return lengths.length >= 4 && lengths[0] === 0 && lengths[1] === 0 && lengths[2] === 0 && lengths[3]! > 0 && !transparent
    })
  }
  ;(globalThis as Record<string, unknown>).__focusState = async () => {
    const active = document.activeElement
    if (!active || active === document.body) return { ours: false, target: false, visible: false, what: 'nothing (body)' }
    const row = active.tagName === 'A' ? active.closest('[data-slot="item"], [data-testid^="board-card-"]') : null
    const group = active.closest('[data-slot="input-group"]')
    // A native date field: Chrome does not always match `:focus-visible` on the segment it enters on (it does on the others,
    // and the group draws its ring then), but highlights the focused segment itself, inside the control.
    const nativeDate = active instanceof HTMLInputElement && active.type === 'date'
    const visible = () => nativeDate || shows(active) || (row !== null && shows(row)) || (group !== null && shows(group))
    // The ring grows in with a CSS transition (on a group, after its `:has()` matches): read it for up to a second.
    let seen = visible()
    for (let tries = 0; !seen && tries < 10; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 100))
      seen = visible()
    }
    const label = active.getAttribute('aria-label') ?? active.getAttribute('id') ?? active.textContent?.trim().slice(0, 40) ?? ''
    return {
      ours: active.closest('[data-panel]') !== null,
      target: active.hasAttribute('data-tab-target'),
      visible: seen,
      what: `<${active.tagName.toLowerCase()}> ${label}`,
    }
  }
}

type FocusState = { ours: boolean; target: boolean; visible: boolean; what: string }
const focusState = (page: Page): Promise<FocusState> =>
  page.evaluate(() => (globalThis as unknown as { __focusState: () => Promise<FocusState> }).__focusState())

async function expectFocusVisible(page: Page, step: string): Promise<void> {
  const focus = await focusState(page)
  expect(focus.visible, `${step}: focus not visible on ${focus.what}`).toBe(true)
}

const isFocused = (locator: Locator) => locator.evaluate((element) => element === document.activeElement, undefined, { timeout: 5000 })

/** Presses Tab (or Shift+Tab) until `target` has the focus, checking the focus is visible on every stop in our panel. */
async function tabTo(page: Page, target: Locator, step: string, backwards = false): Promise<void> {
  await target.evaluate((element) => element.setAttribute('data-tab-target', ''))
  const visited: string[] = []
  try {
    if ((await focusState(page)).target) return
    for (let presses = 0; presses < 150; presses++) {
      await page.keyboard.press(backwards ? 'Shift+Tab' : 'Tab')
      const focus = await focusState(page)
      visited.push(focus.ours ? focus.what : '(outside the panel)')
      if (focus.ours) expect(focus.visible, `${step} (on the way): focus not visible on ${focus.what}`).toBe(true)
      // The mark is lost when the target is drawn again (a chart that loads, a calendar that measures its cells): then the
      // focused element is compared with the target itself.
      if (focus.target || (focus.ours && (await isFocused(target)))) return
    }
    throw new Error(`${step}: the keyboard never reached the target. Stops: ${visited.join(' → ')}`)
  } finally {
    await target.evaluate((element) => element.removeAttribute('data-tab-target')).catch(() => undefined)
  }
}

/** In an open menu or listbox, moves with the arrow keys until `option` has the focus, then chooses it with Enter. */
async function choose(page: Page, option: Locator, step: string): Promise<void> {
  await expect(option).toBeVisible()
  for (const key of ['ArrowDown', 'ArrowUp'] as const)
    for (let presses = 0; presses < 10; presses++) {
      if (await isFocused(option)) {
        await page.keyboard.press('Enter')
        return
      }
      await page.keyboard.press(key)
    }
  throw new Error(`${step}: the arrow keys never reached the option`)
}

/** Presses Tab until the focus is on one of `targets`, and says which one it reached first (its index). */
async function firstReached(page: Page, targets: Locator[], step: string): Promise<number> {
  for (const [index, target] of targets.entries()) await target.evaluate((element, i) => element.setAttribute('data-tab-order', String(i)), index)
  try {
    for (let presses = 0; presses < 150; presses++) {
      await page.keyboard.press('Tab')
      const reached = await page.evaluate(() => document.activeElement?.getAttribute('data-tab-order') ?? null)
      if (reached !== null) return Number(reached)
    }
    throw new Error(`${step}: the keyboard reached none of the targets`)
  } finally {
    for (const target of targets) await target.evaluate((element) => element.removeAttribute('data-tab-order')).catch(() => undefined)
  }
}

test.describe('panel accessibility', () => {
  test.skip(DEMO, 'Runs against the usual server; the demo server has its own block below.')
  test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: { height: 900, width: 1280 } })
  // axe over a whole panel screen takes seconds; a test walks up to twelve of them.
  test.describe.configure({ timeout: 300_000 })

  let openContact: number
  let dated: number

  test.beforeEach(async ({ page }) => {
    // `pnpm test:e2e` loads specs through tsx, whose `__name` helper does not exist inside the page (see contrast.e2e.spec.ts).
    await page.addInitScript(() => {
      const scope = globalThis as Record<string, unknown>
      if (typeof scope.__name !== 'function') scope.__name = (value: unknown) => value
    })
    await page.addInitScript(installFocusProbe)
  })

  test.beforeAll(async () => {
    await removeSeed()
    await seedTestUser(OWNER)
    await seedTestUser(MEMBER)
    openContact = await createContact(`${PREFIX} Alba Inventada`)
    // A follow-up in four days, a day the demo seed leaves free (its own follow-ups would fold this one into «+1 more»),
    // always inside the current month's grid of six weeks: the calendar has one to reach from the keyboard.
    dated = await createContact(`${PREFIX} Bru Suposat`, 'contacted', addDays(today(), 4))
    // A long name, newest of all: it heads Home's latest contacts and the agenda, where it must truncate, not widen the page.
    await createContact(`${PREFIX} Bartomeu-Fernández-Villanueva-Puigdomènech-Casademunt`)
  })

  test.afterAll(async () => {
    await removeSeed()
    await cleanupTestUser(MEMBER)
    await cleanupTestUser(OWNER)
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`an owner's screens have no serious or critical violation (${theme})`, async ({ page }) => {
      await login({ page, user: OWNER })
      await setTheme(page, theme)
      const found: string[] = []
      for (const screen of screensOf(openContact)) {
        await open(page, screen.path, screen.ready, theme)
        found.push(...(await seriousViolations(page, `owner ${screen.path}`)))
      }
      expect(found, `axe in the ${theme} theme`).toEqual([])
    })

    // A member's sidebar and screens differ (no service, no team, no delete): the screens a member reaches, too.
    test(`a member's screens have no serious or critical violation (${theme})`, async ({ page }) => {
      await login({ page, user: MEMBER })
      await setTheme(page, theme)
      const found: string[] = []
      for (const screen of screensOf(openContact).filter((s) => !/service|team/.test(s.path))) {
        await open(page, screen.path, screen.ready, theme)
        found.push(...(await seriousViolations(page, `member ${screen.path}`)))
      }
      expect(found, `axe in the ${theme} theme`).toEqual([])
    })

    test(`the new-contact and invite dialogs have no serious or critical violation (${theme})`, async ({ page }) => {
      await login({ page, user: OWNER })
      await setTheme(page, theme)
      const found: string[] = []

      await open(page, '/admin/contacts', ['contacts-screen'], theme)
      // Hydrated first: a click on the server-drawn button before the browser takes over opens nothing.
      await navHydrated(page)
      await page.getByTestId('contact-new').click()
      const newContact = page.getByRole('dialog')
      await expect(newContact).toBeVisible()
      found.push(...(await seriousViolations(page, 'new-contact dialog')))
      // With the "name, email or phone" error showing as well.
      await newContact.getByRole('button', { name: 'Add the contact' }).click()
      await expect(newContact.locator('[data-slot="field-error"]')).toBeVisible()
      found.push(...(await seriousViolations(page, 'new-contact dialog, with its error')))
      await page.keyboard.press('Escape')
      await expect(newContact).toHaveCount(0)

      await open(page, '/admin/team', ['team-screen'], theme)
      await navHydrated(page)
      await page.getByTestId('team-invite').click()
      const invite = page.getByTestId('invite-dialog')
      await expect(invite).toBeVisible()
      found.push(...(await seriousViolations(page, 'invite dialog')))
      await page.keyboard.press('Escape')
      await expect(invite).toHaveCount(0)

      expect(found, `axe on the dialogs in the ${theme} theme`).toEqual([])
    })
  }

  test('the whole contacts flow works from the keyboard, with the focus always visible', async ({ page }) => {
    const name = `${PREFIX} Carla Teclat ${Date.now()}`
    const id = await createContact(name)
    await login({ page, user: OWNER })
    await page.goto('/admin/contacts?tab=todo')
    await expect(page.getByTestId('contacts-screen')).toBeVisible()

    // Reach the list and open the contact.
    const link = page.getByTestId(`contact-row-${id}`).getByRole('link', { name })
    await tabTo(page, link, 'reach the contact in the list')
    await expectFocusVisible(page, 'the contact in the list')
    await page.keyboard.press('Enter')
    await page.waitForURL(new RegExp(`id=${id}`))
    const detail = page.getByTestId('contact-detail')
    await expect(detail.getByRole('heading', { name })).toBeVisible()

    // Move it to the next status: it leaves "To attend to", the open contact stays, and so does the focus.
    const advance = detail.getByTestId('contact-advance')
    await tabTo(page, advance, 'reach the next step')
    await expectFocusVisible(page, 'next step')
    await page.keyboard.press('Enter')
    await expect(detail.locator('[data-status]').first()).toHaveAttribute('data-status', 'contacted')
    await expect(page.getByTestId(`contact-row-${id}`)).toHaveCount(0)
    await expect.poll(() => isFocused(advance), { message: 'focus stays on the next step' }).toBe(true)
    await expectFocusVisible(page, 'next step, after the change')

    // Write and add a note.
    const note = detail.getByTestId('contact-note-input')
    await tabTo(page, note, 'reach the note')
    await expectFocusVisible(page, 'note')
    await page.keyboard.type('Trucada feta des del teclat.')
    const add = detail.getByTestId('contact-note-add')
    await tabTo(page, add, 'reach "add the note"')
    await expectFocusVisible(page, 'add the note')
    await page.keyboard.press('Enter')
    await expect(detail.getByText('Trucada feta des del teclat.')).toBeVisible()
    await expect(note).toHaveValue('')
    await expect.poll(() => isFocused(add), { message: 'focus stays on "add the note"' }).toBe(true)
    await expectFocusVisible(page, 'add the note, after adding')

    // Change the status through the menu: the menu's item goes away with it, and the focus comes back to the menu's button.
    const menu = detail.getByRole('button', { name: `Change the status of ${name}` })
    await tabTo(page, menu, 'reach the status menu', true)
    await expectFocusVisible(page, 'status menu')
    await page.keyboard.press('Enter')
    await choose(page, page.getByRole('menuitemradio', { name: 'Quote sent' }), 'choose "Quote sent"')
    await expect(detail.locator('[data-status]').first()).toHaveAttribute('data-status', 'quoted')
    await expect.poll(() => isFocused(menu), { message: 'focus back on the status menu' }).toBe(true)
    await expectFocusVisible(page, 'status menu, after the change')

    // Change the assignee through its list: the focus comes back to the list's button.
    const assignee = detail.getByTestId('contact-assignee')
    await tabTo(page, assignee, 'reach the assignee')
    await expectFocusVisible(page, 'assignee')
    await page.keyboard.press('Enter')
    await choose(page, page.getByRole('option', { name: OWNER.email }), 'choose the owner')
    await expect(assignee).toContainText(OWNER.email)
    await expect.poll(() => isFocused(assignee), { message: 'focus back on the assignee' }).toBe(true)
    await expectFocusVisible(page, 'assignee, after the change')
    // Saved, not only shown.
    const payload = await getPayload({ config })
    await expect
      .poll(async () => {
        const contact = await payload.findByID({ collection: 'contacts', depth: 1, id })
        return typeof contact.assignee === 'object' ? contact.assignee?.email : null
      })
      .toBe(OWNER.email)

    // Open and cancel the delete confirmation: focus comes back to the delete button.
    const remove = detail.getByRole('button', { name: 'Delete the contact' })
    await tabTo(page, remove, 'reach delete')
    await expectFocusVisible(page, 'delete')
    await page.keyboard.press('Enter')
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toBeVisible()
    await expectFocusVisible(page, 'inside the delete confirmation')
    await expect.poll(() => confirm.evaluate((element) => element.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(confirm).toHaveCount(0)
    await expect.poll(() => isFocused(remove), { message: 'focus back on delete' }).toBe(true)
    await expectFocusVisible(page, 'delete, after cancelling')

    // Open and close the new-contact dialog: focus comes back to its button.
    const create = page.getByTestId('contact-new')
    await tabTo(page, create, 'reach "new contact"', true)
    await expectFocusVisible(page, 'new contact')
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true)
    await expectFocusVisible(page, 'inside the new-contact dialog')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect.poll(() => isFocused(create), { message: 'focus back on "new contact"' }).toBe(true)
    await expectFocusVisible(page, 'new contact, after closing')
  })

  test('from the keyboard, a row moved out of its tab and a deleted contact leave the focus on the list', async ({ page }) => {
    const stamp = Date.now()
    const moved = `${PREFIX} Dani Fila ${stamp}`
    const deleted = `${PREFIX} Eva Esborrada ${stamp}`
    const movedId = await createContact(moved)
    const deletedId = await createContact(deleted)
    await login({ page, user: OWNER })
    await page.goto('/admin/contacts?tab=todo')
    const list = page.getByRole('region', { name: 'Contact list' })

    // The row's own next step: the row leaves "To attend to" and the focus is not lost with it.
    const rowAdvance = page.getByTestId(`contact-row-${movedId}`).getByTestId('contact-advance')
    await expect(rowAdvance).toHaveAccessibleName(`Next step for ${moved}`)
    await tabTo(page, rowAdvance, "reach the row's next step")
    await page.keyboard.press('Enter')
    await expect(page.getByTestId(`contact-row-${movedId}`)).toHaveCount(0)
    await expect.poll(() => isFocused(list), { message: 'focus on the list after the row left' }).toBe(true)
    await expectFocusVisible(page, 'the list, after the row left')

    // Deleting the open contact: the detail goes away and the focus lands on the list.
    await page.goto(`/admin/contacts?tab=todo&id=${deletedId}`)
    const detail = page.getByTestId('contact-detail')
    await expect(detail.getByRole('heading', { name: deleted })).toBeVisible()
    // The walk to an open contact is covered above: here it starts at the contact's own next step.
    await detail.getByTestId('contact-advance').focus()
    await tabTo(page, detail.getByRole('button', { name: 'Delete the contact' }), 'reach delete')
    await page.keyboard.press('Enter')
    const confirm = page.getByRole('alertdialog')
    await tabTo(page, confirm.getByRole('button', { name: 'Delete the contact' }), 'reach the confirmation')
    await page.keyboard.press('Enter')
    await expect(detail).toHaveCount(0)
    await expect(page.getByTestId(`contact-row-${deletedId}`)).toHaveCount(0)
    await expect.poll(() => isFocused(list), { message: 'focus on the list after deleting' }).toBe(true)
    await expectFocusVisible(page, 'the list, after deleting')
  })

  test("from the keyboard, a member's role changes and the focus comes back to the role menu", async ({ page }) => {
    await login({ page, user: OWNER })
    await page.goto('/admin/team')
    const role = page.getByTestId(/^team-member-/).filter({ hasText: MEMBER.email }).getByRole('combobox')
    await tabTo(page, role, 'reach the role menu')
    for (const label of ['Owner', 'Member']) {
      await page.keyboard.press('Enter')
      await choose(page, page.getByRole('option', { name: label }), `choose ${label}`)
      await expect(role).toContainText(label)
      // The server's answer reloads the team: the row is enabled again and the focus is back on its role menu.
      await expect(role).toBeEnabled()
      await expect.poll(() => isFocused(role), { message: `focus back on the role menu (${label})` }).toBe(true)
      await expectFocusVisible(page, `role menu, after choosing ${label}`)
    }
    const payload = await getPayload({ config })
    const { docs } = await payload.find({ collection: 'users', where: { email: { equals: MEMBER.email } } })
    expect(docs.map((doc) => doc.role)).toEqual(['member'])
  })

  test('the invitation link leaves no blank gap under it', async ({ page }) => {
    await login({ page, user: OWNER })
    await page.goto('/admin/team')
    await page.getByTestId('team-invite').click()
    const dialog = page.getByTestId('invite-dialog')
    await dialog.getByTestId('invite-name').fill('Convidada Inventada')
    await dialog.getByTestId('invite-email').fill(INVITED)
    await dialog.getByTestId('invite-submit').click()
    const link = dialog.getByTestId('invite-link')
    await expect(link).toBeVisible()
    // The outcome ends where the link's box ends: the copy message takes room only once there is one to read.
    const gap = await link.evaluate((element) => {
      const box = element.closest('[data-slot="item"]')!.getBoundingClientRect()
      const outcome = element.closest('[data-slot="item"]')!.parentElement!.getBoundingClientRect()
      return outcome.bottom - box.bottom
    })
    expect(gap).toBeLessThanOrEqual(0.5)
    await expect(dialog.locator('[aria-live="polite"]')).toHaveCount(1)
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`the folded sidebar names every link and the account's errors are tied to their fields (${theme})`, async ({ page }) => {
      await login({ page, user: OWNER })
      await setTheme(page, theme)
      const found: string[] = []

      await page.getByTestId('sidebar-collapse').click()
      await expect(sidebar(page)).toHaveAttribute('data-collapsible', 'icon')
      try {
        const links = sidebar(page).getByRole('link')
        expect(await links.count()).toBeGreaterThan(5)
        for (const link of await links.all()) await expect(link).toHaveAccessibleName(/\S/)
        found.push(...(await seriousViolations(page, 'home, sidebar folded')))
      } finally {
        await page.getByTestId('sidebar-collapse').click()
        await expect(sidebar(page)).toHaveAttribute('data-collapsible', '')
      }

      // Two different passwords: the error is announced on the field it belongs to.
      await open(page, '/admin/me', ['account-screen'], theme)
      const screen = page.getByTestId('account-screen')
      await screen.getByTestId('account-current-password').fill('la-contrasenya-d-ara')
      await screen.getByTestId('account-password').fill('una-contrasenya-llarga')
      await screen.getByTestId('account-password-repeat').fill('una-altra-contrasenya')
      await screen.getByTestId('account-change-password').click()
      const repeat = screen.getByTestId('account-password-repeat')
      await expect(repeat).toHaveAttribute('aria-invalid', 'true')
      await expect(repeat).toHaveAccessibleDescription(en.accountPasswordMismatch)
      await expect(screen.getByTestId('account-password')).toHaveAccessibleName(en.accountNewPassword)
      await expect(screen.getByTestId('account-current-password')).toHaveAccessibleName(en.accountCurrentPassword)
      found.push(...(await seriousViolations(page, 'account, with an error')))

      expect(found, `axe in the ${theme} theme`).toEqual([])
    })
  }

  test('from the keyboard, the home without visits and the own account are walked with the focus always visible', async ({ page }) => {
    await login({ page, user: OWNER })
    await setTheme(page, 'light')
    // The home on this server: today (wide), then the contacts card, then the footer links of the last row.
    await navHydrated(page)
    const home = page.getByTestId('home-screen')
    const stops: [Locator, string][] = [
      [home.getByTestId('home-today').getByRole('link').first(), 'the first contact of today'],
      [home.getByTestId('home-today').getByRole('link', { name: en.homeOpenAgenda }), '«Open the agenda»'],
      [home.getByTestId('home-contacts').getByRole('link'), 'the contacts card'],
      [home.getByTestId('home-pages').getByRole('link', { name: en.homePagesAll }), '«All pages»'],
      [home.getByTestId('home-ring').getByRole('link', { name: en.homeRingLink }), '«See the summary»'],
      [home.getByTestId('home-activity').getByRole('link', { name: en.homeActivityLink }), '«See the board»'],
    ]
    for (const [target, step] of stops) {
      await tabTo(page, target, `home: reach ${step}`)
      await expectFocusVisible(page, `home: ${step}`)
    }

    // The own account, in the order of its forms: the profile, then the password.
    await open(page, '/admin/me', ['account-screen'], 'light')
    await navHydrated(page)
    const account = page.getByTestId('account-screen')
    for (const id of ['account-name', 'account-save', 'account-current-password', 'account-password', 'account-password-repeat', 'account-change-password']) {
      await tabTo(page, account.getByTestId(id), `account: reach ${id}`)
      await expectFocusVisible(page, `account: ${id}`)
    }
  })

  test("from the keyboard, a follow-up's date changes from the calendar through its contact", async ({ page }) => {
    await login({ page, user: OWNER })
    await page.goto('/admin/contacts?view=calendar')
    const name = `${PREFIX} Bru Suposat`
    const chip = page.locator('[data-slot="event-calendar-event"]').filter({ hasText: name })
    await tabTo(page, chip, 'reach the follow-up in the calendar')
    await expectFocusVisible(page, 'the follow-up in the calendar')
    await page.keyboard.press('Enter')
    await page.waitForURL(new RegExp(`view=calendar.*id=${dated}`))
    const detail = page.getByTestId('contact-detail')
    await expect(detail.getByRole('heading', { name })).toBeVisible()

    // The date field, typed digit by digit in the browser's own order of its parts: month first in American English, day
    // first in most other languages (the order follows the browser's language, not the page's).
    const field = detail.getByLabel(en.contactFollowUp)
    await tabTo(page, field, 'reach the follow-up date')
    const next = addDays(today(), 5)
    const [year, month, day] = next.split('-')
    await page.keyboard.type(`${month}${day}${year}`)
    if ((await field.inputValue()) !== next) {
      // Back to the field's first part (Tab and Shift+Tab move between its parts), in the other order.
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.type(`${day}${month}${year}`)
    }
    await expect(field).toHaveValue(next)
    const save = detail.locator('form').filter({ has: page.getByLabel(en.contactFollowUp) }).getByRole('button', { name: en.contactSave, exact: true })
    await tabTo(page, save, 'reach «Save»')
    await expectFocusVisible(page, '«Save» of the follow-up')
    await page.keyboard.press('Enter')
    await expect.poll(() => followUpOf(dated)).toBe(next)
  })

  test("from the keyboard, a chart shows its table and a board move is undone from the toast", async ({ page }) => {
    await login({ page, user: OWNER })
    await page.goto('/admin/contacts?view=summary')
    // The weekly chart's «Chart / Table» switch, a pair of radios: the arrow keys move between the two, Enter picks one.
    const weekly = page.getByTestId('summary-weekly')
    const chartSide = weekly.getByRole('radio', { name: en.chartViewChart })
    await tabTo(page, chartSide, "reach the weekly chart's switch")
    await expectFocusVisible(page, "the weekly chart's switch")
    await page.keyboard.press('ArrowRight')
    await expect(weekly.getByRole('radio', { name: en.chartViewTable })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(weekly.getByRole('table', { name: fill(en.chartTableLabel, { title: en.summaryWeeklyTitle }) })).toBeVisible()
    await expectFocusVisible(page, "the weekly chart's switch, on the table")

    // A move from the card's menu raises a toast in a live region; Alt+T (the toast library's shortcut) reaches it and
    // Tab its «Undo».
    const name = `${PREFIX} Alba Inventada`
    await page.goto('/admin/contacts?view=board')
    const menu = page.getByTestId('board-column-new').getByRole('button', { name: fill(en.boardMoveOf, { name }) })
    await tabTo(page, menu, "reach the card's menu")
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: en.contactStatusContacted })).toBeFocused()
    await page.keyboard.press('Enter')
    const toast = page.locator('.payload-toast-item').filter({ hasText: fill(en.boardMovedTo, { status: en.contactStatusContacted }) })
    await expect(toast).toBeVisible()
    await expect(page.locator('section[aria-live="polite"]').filter({ has: toast })).toHaveCount(1)
    await page.keyboard.press('Alt+KeyT')
    const undo = toast.getByRole('button', { name: en.agendaUndo })
    for (let presses = 0; presses < 5 && !(await isFocused(undo)); presses++) await page.keyboard.press('Tab')
    await expect(undo).toBeFocused()
    await expectFocusVisible(page, '«Undo» in the toast')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('board-column-new').getByTestId(/^board-card-/).filter({ hasText: name })).toBeVisible()
    await expect.poll(async () => (await getPayload({ config })).findByID({ collection: 'contacts', depth: 0, id: openContact }).then((c) => c.status)).toBe('new')
  })

  test("at 390px the board's own sideways scroll is a named stop that the arrow keys scroll", async ({ page }) => {
    await page.setViewportSize({ height: 844, width: 390 })
    await login({ page, user: OWNER })
    await page.goto('/admin/contacts?view=board')
    const region = page.getByRole('region', { name: fill(en.chartScrollLabel, { title: en.agendaViewBoard }) })
    await expect(region).toBeVisible()
    await navHydrated(page)
    expect(await region.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
    await tabTo(page, region, 'reach the board')
    await expectFocusVisible(page, 'the board')
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => region.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
    // The page itself does not move sideways.
    expect(await page.evaluate(() => document.body.scrollWidth - document.body.clientWidth)).toBeLessThanOrEqual(0)
  })

  test('at 390px no screen scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ height: 844, width: 390 })
    await login({ page, user: OWNER })
    const wide: string[] = []
    for (const screen of screensOf(openContact)) {
      await page.goto(screen.path)
      for (const id of screen.ready) await expect(page.getByTestId(id)).toBeVisible()
      await navHydrated(page)
      await page.evaluate(() => document.fonts.ready)
      await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== 'running'))
      const measure = await page.evaluate(() => {
        // The engine's template scrolls <body>, not the document (its overflow-x is hidden, so the document never reports
        // a sideways scroll): measure the body, and the document in case that changes.
        const body = document.body
        const scroller = getComputedStyle(body).overflowY
        // What sticks out, to name it in the failure.
        const culprits = [...document.querySelectorAll('[data-panel] *, .app-header *')]
          .filter((element) => element.getBoundingClientRect().right > body.clientWidth + 0.5)
          .slice(0, 5)
          .map((element) => `<${element.tagName.toLowerCase()} class="${String(element.className).slice(0, 60)}"> "${(element.textContent ?? '').trim().slice(0, 40)}"`)
        return {
          body: body.scrollWidth - body.clientWidth,
          culprits,
          document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          scroller,
        }
      })
      expect(['auto', 'scroll'], 'the body is the scroll container').toContain(measure.scroller)
      if (measure.body > 0 || measure.document > 0)
        wide.push(`${screen.path}: body +${measure.body}px, document +${measure.document}px — ${measure.culprits.join(' | ')}`)
    }
    expect(wide).toEqual([])
  })
})

test.describe('panel accessibility, the home with visits (demo)', () => {
  test.skip(!DEMO, 'Needs a demo server started with SUBUR_DEMO=1 and SUBUR_DEMO_E2E=1 set: only the demo has visits.')
  test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: { height: 900, width: 1280 } })
  test.describe.configure({ timeout: 300_000 })

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const scope = globalThis as Record<string, unknown>
      if (typeof scope.__name !== 'function') scope.__name = (value: unknown) => value
    })
    await page.addInitScript(installFocusProbe)
  })
  test.beforeAll(async () => {
    await seedTestUser(OWNER)
  })
  test.afterAll(async () => {
    await cleanupTestUser(OWNER)
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`the home with sample visits has no serious or critical violation (${theme})`, async ({ page }) => {
      await login({ page, user: OWNER })
      await setTheme(page, theme)
      await open(page, '/admin', ['home-screen', 'web-daily'], theme)
      await expect(page.getByTestId('home-web')).toHaveAttribute('data-state', 'ok')
      expect(await seriousViolations(page, `home with visits (${theme})`)).toEqual([])
    })
  }

  test('the home reads block by block from the keyboard: the visits, then the contacts, then today', async ({ page }) => {
    // From 1024px the contacts card sits beside the visit figures, in the first row, and today under it. The focus goes
    // through the visits block (one labelled section: its chart's switch), then the contacts card, then today: the order
    // the page is written in and a screen reader reads, one block after the other (WCAG 2.4.3). Below 1024px the blocks
    // stack in that same order.
    await login({ page, user: OWNER })
    await setTheme(page, 'light')
    await open(page, '/admin', ['home-screen', 'web-daily'], 'light')
    const visits = page.getByTestId('web-daily').getByRole('radio', { name: en.chartViewChart })
    const contacts = page.getByTestId('home-contacts').getByRole('link')
    const todayCard = page.getByTestId('home-today').getByRole('link').first()
    await page.getByTestId('home-screen').getByRole('heading', { level: 1 }).click()
    expect(await firstReached(page, [visits, contacts, todayCard], 'the home')).toBe(0)
    await expectFocusVisible(page, "the visits chart's switch")
    expect(await firstReached(page, [contacts, todayCard], 'the home, after the visits')).toBe(0)
    await expectFocusVisible(page, 'the contacts card')
    expect(await firstReached(page, [todayCard], 'the home, after the contacts')).toBe(0)
    await expectFocusVisible(page, 'today')
  })

  test('at 390px the home with visits does not scroll sideways', async ({ page }) => {
    await page.setViewportSize({ height: 844, width: 390 })
    await login({ page, user: OWNER })
    await setTheme(page, 'light')
    await open(page, '/admin', ['home-screen', 'web-daily'], 'light')
    await navHydrated(page)
    expect(await page.evaluate(() => document.body.scrollWidth - document.body.clientWidth)).toBeLessThanOrEqual(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  })
})
