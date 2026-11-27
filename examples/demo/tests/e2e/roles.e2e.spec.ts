import { expect, type Page, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, type TestUser } from '../helpers/seedUser'

const superUser: TestUser = { email: 'roles-super@subur.dev', password: 'test', role: 'superadmin' }
const clientUser: TestUser = { email: 'roles-client@subur.dev', password: 'test', role: 'admin' }
const memberUser: TestUser = { email: 'roles-member@subur.dev', password: 'test', role: 'member' }

/** Users a test creates over HTTP: removed before and after, whatever the outcome. */
const created = ['planf-intruso@subur.dev', 'planf-alta-owner@subur.dev', 'planf-alta-member@subur.dev']
const removeCreated = async () => {
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'users', where: { email: { in: created } } })
}

test.describe('panel según el rol', () => {
  test.beforeAll(async () => {
    await removeCreated()
    await seedTestUser(superUser)
    await seedTestUser(clientUser)
    await seedTestUser(memberUser)
  })

  test.afterAll(async () => {
    await removeCreated()
    await cleanupTestUser(memberUser)
    await cleanupTestUser(clientUser)
    await cleanupTestUser(superUser)
  })

  test('el administrador del cliente no ve usuarios ni redirecciones', async ({ page }) => {
    await login({ page, user: clientUser })

    // Hrefs, no el text visible: el panell d'un client segueix l'idioma del
    // seu compte (Tasca 4) i Playwright navega en anglès (en-US).
    const nav = page.locator('nav')
    await expect(nav.locator('a[href="/admin/collections/pages"]')).toBeVisible()
    await expect(nav.locator('a[href="/admin/collections/users"]')).toHaveCount(0)
    await expect(nav.locator('a[href="/admin/collections/redirects"]')).toHaveCount(0)
    await expect(nav.locator('a[href="/admin/globals/subscription"]')).toHaveCount(0)
    expect((await page.request.get('/api/globals/subscription')).status()).toBe(403)
    expect((await page.request.get('/api/redirects')).status()).toBe(403)

    await page.goto('/admin/collections/users')
    await expect(page.locator('table')).toHaveCount(0)
  })

  test('an owner reads the owners and the members, never a superadmin', async ({ page }) => {
    await login({ page, user: clientUser })

    const response = await page.request.get('/api/users?limit=100')
    expect(response.status()).toBe(200)
    const body = (await response.json()) as { docs: { email: string; role: string }[] }
    const emails = body.docs.map((doc) => doc.email)
    expect(emails).toContain(clientUser.email)
    expect(emails).toContain(memberUser.email)
    expect(emails).not.toContain(superUser.email)
    expect(body.docs.map((doc) => doc.role).filter((role) => role === 'superadmin')).toEqual([])

    // Asking for the superadmin by email, or by id, finds nothing: the account does not show it exists.
    const byEmail = await page.request.get(`/api/users?where[email][equals]=${encodeURIComponent(superUser.email)}`)
    expect(((await byEmail.json()) as { totalDocs: number }).totalDocs).toBe(0)
    const payload = await getPayload({ config })
    const { docs } = await payload.find({ collection: 'users', where: { email: { equals: superUser.email } } })
    const superId = docs[0]!.id
    expect((await page.request.get(`/api/users/${superId}`)).status()).toBe(404)

    // Nor can the owner touch it: no update, no delete, no demotion.
    expect((await page.request.patch(`/api/users/${superId}`, { data: { name: 'x' } })).ok()).toBe(false)
    expect((await page.request.delete(`/api/users/${superId}`)).ok()).toBe(false)
    const after = await payload.findByID({ collection: 'users', id: superId })
    expect([after.name, after.role]).toEqual([superUser.email, 'superadmin'])
  })

  test('a member reads only themself', async ({ page }) => {
    await login({ page, user: memberUser })
    const response = await page.request.get('/api/users?limit=100')
    const body = (await response.json()) as { docs: { email: string }[] }
    expect(body.docs.map((doc) => doc.email)).toEqual([memberUser.email])
  })

  test('el administrador del cliente puede editar su cuenta, pero no su rol', async ({ page }) => {
    await login({ page, user: clientUser })
    await page.goto('/admin/account')
    await expect(page.locator('#field-email')).toHaveValue(clientUser.email)
    // El camp `role` és visible (`access.update` no n'amaga la lectura) però
    // de només lectura per a qui no és superadmin: comprovat al navegador,
    // el CMS el marca amb la classe `read-only` i deshabilita el `select`.
    await expect(page.locator('#field-role')).toHaveClass(/read-only/)
  })

  test('el superadministrador ve la lista de usuarios', async ({ page }) => {
    await login({ page, user: superUser })
    await page.goto('/admin/collections/users')
    await expect(page.locator('table')).toBeVisible()

    await page.goto('/admin/globals/subscription')
    await expect(page.locator('#field-plan')).toBeVisible()
  })

  test('an owner sees the contracted languages on the service screen and in the home service block', async ({ page }) => {
    const payload = await getPayload({ config })
    const { activeLocales } = (await payload.findGlobal({ slug: 'subscription' })) as { activeLocales: string[] }
    expect(activeLocales.length).toBeGreaterThan(0)

    await login({ page, user: clientUser })
    for (const [path, block] of [
      ['/admin/service', page.getByTestId('service-languages')],
      ['/admin', page.getByTestId('home-service').getByTestId('home-languages')],
    ] as const) {
      await page.goto(path)
      await expect(block).toBeVisible()
      // Exactly the contracted languages, none of them a link. The `lang` goes on each language's native name, not on
      // the whole row: the row also holds text in the user's admin language.
      await expect(block.locator('[lang]')).toHaveCount(activeLocales.length)
      expect(await block.locator('[lang]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('lang')))).toEqual(activeLocales)
      await expect(block.getByRole('link')).toHaveCount(0)
      await expect(block).not.toHaveAttribute('lang')
    }
  })

  test('a member sees no service, neither on its own screen nor on the home', async ({ page }) => {
    await login({ page, user: memberUser })
    await expect(page.getByTestId('home-service')).toHaveCount(0)
    await page.goto('/admin/service')
    await page.waitForURL(/\/admin$/)
  })

  test('creating users over HTTP: closed to anonymous callers and members, an owner creates owners and members only', async ({
    page,
    request,
  }) => {
    const intruder = 'planf-intruso@subur.dev'
    const payload = await getPayload({ config })
    const count = async (email: string) => (await payload.count({ collection: 'users', where: { email: { equals: email } } })).totalDocs

    // The engine's "first user" route no longer exists: the collection's own route covers it.
    const firstRegister = await request.post('/api/users/first-register', {
      data: { email: intruder, password: 'una-contrasena-larga-1', role: 'superadmin' },
    })
    expect(firstRegister.status()).toBe(404)
    // Nor does an anonymous create go through.
    const anonymous = await request.post('/api/users', {
      data: { email: intruder, name: 'x', password: 'una-contrasena-larga-1', role: 'admin' },
    })
    expect(anonymous.status()).toBe(403)
    expect(await count(intruder)).toBe(0)

    // A member creates nobody.
    await login({ page, user: memberUser })
    const asMember = await page.request.post('/api/users', {
      data: { email: intruder, name: 'x', password: 'una-contrasena-larga-1', role: 'member' },
    })
    expect(asMember.status()).toBe(403)
    expect(await count(intruder)).toBe(0)

    // An owner never creates a superadmin…
    await page.context().clearCookies()
    await login({ page, user: clientUser })
    const superByOwner = await page.request.post('/api/users', {
      data: { email: intruder, name: 'x', password: 'una-contrasena-larga-1', role: 'superadmin' },
    })
    expect(superByOwner.status()).toBe(403)
    expect(await count(intruder)).toBe(0)

    // …but does create owners and members, with the role asked for.
    for (const [email, role] of [
      ['planf-alta-owner@subur.dev', 'admin'],
      ['planf-alta-member@subur.dev', 'member'],
    ] as const) {
      const response = await page.request.post('/api/users', {
        data: { email, name: 'Alta', password: 'una-contrasena-larga-1', role },
      })
      expect(response.status()).toBe(201)
      const { docs } = await payload.find({ collection: 'users', where: { email: { equals: email } } })
      expect(docs.map((doc) => doc.role)).toEqual([role])
    }
  })

  test('el superadministrador crea el usuario del cliente desde el panel', async ({ page }) => {
    const created = 'planf-alta-super@subur.dev'
    const payload = await getPayload({ config })
    await payload.delete({ collection: 'users', where: { email: { equals: created } } })

    await login({ page, user: superUser })
    const response = await page.request.post('/api/users', {
      data: { email: created, name: 'Cliente', password: 'una-contrasena-larga-1', role: 'admin' },
    })
    expect(response.status()).toBe(201)

    try {
      const { docs } = await payload.find({
        collection: 'users',
        where: { email: { equals: created } },
      })
      expect(docs.map((doc) => doc.role)).toEqual(['admin'])
    } finally {
      await payload.delete({ collection: 'users', where: { email: { equals: created } } })
    }
  })

  test('only the superadmin has the subscription link, in the sidebar\'s operator group', async ({ page }) => {
    const link = (scope: Page) => scope.getByTestId('panel-sidebar').locator('a[href="/admin/globals/subscription"]')
    await login({ page, user: superUser })
    await expect(link(page)).toBeVisible()

    for (const user of [clientUser, memberUser]) {
      await page.context().clearCookies()
      await login({ page, user })
      await expect(page.getByTestId('panel-sidebar')).toBeVisible()
      await expect(link(page)).toHaveCount(0)
    }
  })
})
