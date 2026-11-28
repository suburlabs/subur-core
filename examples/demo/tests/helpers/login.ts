import type { Page } from '@playwright/test'
import { expect } from '@playwright/test'

export interface LoginOptions {
  page: Page
  serverURL?: string
  user: {
    email: string
    password: string
  }
}

/**
 * Logs the user into the admin panel via the login page.
 *
 * Sense `serverURL` les rutes es queden relatives i Playwright les resol
 * contra el `baseURL` del projecte: així una execució en un altre port no obre
 * mai una sessió —ni escriu— al servidor de sempre.
 */
export async function login({ page, serverURL = '', user }: LoginOptions): Promise<void> {
  await page.goto(`${serverURL}/admin/login`)

  await page.fill('#field-email', user.email)
  await page.fill('#field-password', user.password)
  await page.click('button[type="submit"]')

  await page.waitForURL(`${serverURL}/admin`)

  // The panel's own Home, where every role lands after signing in (not the engine's breadcrumb, which outlived its dashboard).
  await expect(page.getByTestId('home-screen')).toBeVisible()
}
