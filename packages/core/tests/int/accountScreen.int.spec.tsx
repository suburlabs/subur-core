// core/packages/core/tests/int/accountScreen.int.spec.tsx — «El meu compte», rendered with fixed data and mocked actions
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { type AccountActions, createAccountActions, PanelActionError } from '../../src/panel/client/actions.js'
import type { AccountData } from '../../src/panel/data/account.js'
import { PASSWORD_MIN_LENGTH } from '../../src/panel/data/constants.js'
import { fill } from '../../src/panel/i18n/fill.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import { AccountScreen } from '../../src/panel/screens/AccountScreen.js'
import { type PanelNotifier, PanelNotifierContext } from '../../src/panel/screens/notify.js'
import { ThemeToggle } from '../../src/panel/shell/ThemeToggle.js'

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/me', useRouter: () => router }))
// The view hands in the sidebar's own theme button; only the engine's theme state behind it is stood in for.
vi.mock('@payloadcms/ui', () => ({ useTheme: () => ({ setTheme: vi.fn(), theme: 'light' }) }))

const ca = panelStrings.ca
const DATA: AccountData = { email: 'marta@exemple.test', id: 7, language: 'ca', name: 'Marta Ribas', role: 'member' }

type MockActions = { [K in keyof AccountActions]: Mock<AccountActions[K]> }
let mock: MockActions
let notify: { error: Mock<PanelNotifier['error']>; success: Mock<PanelNotifier['success']> }
let onChanged: Mock<() => void>
let onSignedOut: Mock<() => void>

beforeAll(() => {
  // Radix measures and captures the pointer; jsdom has none of it.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
})

beforeEach(() => {
  mock = {
    changePassword: vi.fn<AccountActions['changePassword']>().mockResolvedValue(undefined),
    saveProfile: vi.fn<AccountActions['saveProfile']>().mockResolvedValue(undefined),
    setLanguage: vi.fn<AccountActions['setLanguage']>().mockResolvedValue(undefined),
    signOutEverywhere: vi.fn<AccountActions['signOutEverywhere']>().mockResolvedValue(undefined),
  }
  notify = { error: vi.fn<PanelNotifier['error']>(), success: vi.fn<PanelNotifier['success']>() }
  onChanged = vi.fn<() => void>()
  onSignedOut = vi.fn<() => void>()
  router.refresh.mockClear()
})

afterEach(cleanup)

const screenOf = (data: AccountData = DATA, themeToggle: ReactNode = <ThemeToggle toDark={ca.themeToDark} toLight={ca.themeToLight} />) => (
  <PanelNotifierContext.Provider value={notify}>
    <AccountScreen
      actions={mock}
      data={data}
      languageCookie="subur-lng"
      languageSaved={{ ca: ca.accountLanguageSaved, en: panelStrings.en.accountLanguageSaved, es: panelStrings.es.accountLanguageSaved }}
      loginHref="/admin/login"
      onChanged={onChanged}
      onSignedOut={onSignedOut}
      strings={ca}
      themeToggle={themeToggle}
    />
  </PanelNotifierContext.Provider>
)
const show = (data?: AccountData) => render(screenOf(data))

const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } })
/** The two «current password» fields share a label, so they are reached by their test ids. */
const field = (testId: string) => screen.getByTestId(testId) as HTMLInputElement
const typeIn = (testId: string, value: string) => fireEvent.change(field(testId), { target: { value } })
const CURRENT = 'la-contrasenya-actual'
const deferred = () => {
  let resolve!: () => void
  const promise = new Promise<void>((done) => (resolve = done))
  return { promise, resolve }
}

describe('account screen', () => {
  it('shows the three sections and no role control', () => {
    show()
    expect(screen.getByRole('heading', { level: 1, name: ca.navAccount })).toBeTruthy()
    for (const name of [ca.accountProfile, ca.accountPreferences, ca.accountSecurity]) expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy()
    // The role is said, never offered: no select, no field, no option for it.
    expect(screen.getByText(new RegExp(ca.teamRoleMember))).toBeTruthy()
    expect(screen.queryAllByRole('combobox')).toHaveLength(0)
    expect(screen.queryByLabelText(new RegExp(ca.teamRole, 'i'))).toBeNull()
    expect(screen.queryByRole('option')).toBeNull()
    // The theme control the view hands in sits in the preferences.
    expect(within(screen.getByTestId('account-preferences')).getByRole('button', { name: ca.themeToDark })).toBeTruthy()
  })

  it('fills the profile with visible labels and the right autocomplete tokens; the password never', () => {
    show()
    expect(input(ca.accountName).value).toBe('Marta Ribas')
    expect(input(ca.accountName).autocomplete).toBe('name')
    expect(input(ca.accountEmail).value).toBe('marta@exemple.test')
    expect(input(ca.accountEmail).autocomplete).toBe('email')
    expect(input(ca.accountEmail).type).toBe('email')
    for (const label of [ca.accountNewPassword, ca.accountRepeatPassword]) {
      expect(input(label).value).toBe('')
      expect(input(label).type).toBe('password')
      expect(input(label).getAttribute('autocomplete')).toBe('new-password')
    }
    // Every field's label is on screen, not only for screen readers.
    for (const label of [ca.accountName, ca.accountEmail, ca.accountNewPassword, ca.accountRepeatPassword])
      expect(screen.getByText(label).className).not.toContain('sr-only')
  })

  it('saves the profile, waits with the button disabled, then confirms with a toast and reloads', async () => {
    const pending = deferred()
    mock.saveProfile.mockReturnValue(pending.promise)
    show()
    type(ca.accountName, '  Marta Nova  ')
    type(ca.accountEmail, ' marta.nova@exemple.test ')
    typeIn('account-email-password', CURRENT)
    const save = screen.getByRole('button', { name: ca.accountSave })
    fireEvent.click(save)
    expect(mock.saveProfile).toHaveBeenCalledWith({ currentPassword: CURRENT, email: 'marta.nova@exemple.test', name: 'Marta Nova' })
    await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(true))
    await act(async () => pending.resolve())
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(ca.accountSaved))
    expect(onChanged).toHaveBeenCalled()
    expect((save as HTMLButtonElement).disabled).toBe(false)
  })

  it('a new name alone asks for no password and sends none', async () => {
    show()
    expect(screen.queryByTestId('account-email-password')).toBeNull()
    type(ca.accountName, 'Marta Nova')
    // The same address in other letters and with spaces is not a new email: the server stores it trimmed, in lower case.
    type(ca.accountEmail, ' Marta@Exemple.TEST ')
    expect(screen.queryByTestId('account-email-password')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: ca.accountSave }))
    await waitFor(() => expect(mock.saveProfile).toHaveBeenCalledWith({ email: 'Marta@Exemple.TEST', name: 'Marta Nova' }))
  })

  it('a new email asks for the current password, with a visible label and its hint, before anything is sent', async () => {
    show()
    type(ca.accountEmail, 'marta.nova@exemple.test')
    const current = field('account-email-password')
    expect(current.type).toBe('password')
    expect(current.autocomplete).toBe('current-password')
    expect(within(screen.getByTestId('account-profile')).getByLabelText(ca.accountCurrentPassword)).toBe(current)
    const hint = screen.getByText(ca.accountCurrentPasswordForEmail)
    expect(current.getAttribute('aria-describedby')?.split(' ')).toContain(hint.id)

    fireEvent.click(screen.getByRole('button', { name: ca.accountSave }))
    const message = await within(screen.getByTestId('account-profile')).findByText(ca.accountCurrentPasswordNeeded)
    expect(current.getAttribute('aria-invalid')).toBe('true')
    expect(current.getAttribute('aria-describedby')?.split(' ')).toEqual(expect.arrayContaining([hint.id, message.id]))
    expect(mock.saveProfile).not.toHaveBeenCalled()

    // Back to the stored address, the question goes away.
    type(ca.accountEmail, DATA.email)
    expect(screen.queryByTestId('account-email-password')).toBeNull()
  })

  it('a wrong current password on a new email shows the server message under that field and keeps what was typed', async () => {
    mock.saveProfile.mockRejectedValue(
      new PanelActionError('El camp no és vàlid: currentPassword', 400, { message: ca.accountCurrentPasswordWrong, path: 'currentPassword' }),
    )
    show()
    type(ca.accountEmail, 'marta.nova@exemple.test')
    typeIn('account-email-password', 'no-es-aquesta')
    fireEvent.click(screen.getByRole('button', { name: ca.accountSave }))
    expect(await screen.findByText(ca.accountCurrentPasswordWrong)).toBeTruthy()
    expect(field('account-email-password').getAttribute('aria-invalid')).toBe('true')
    expect(input(ca.accountEmail).value).toBe('marta.nova@exemple.test')
    expect(notify.success).not.toHaveBeenCalled()
  })

  it('after a save, the email field shows what the server stored (trimmed, in lower case)', async () => {
    const view = show()
    type(ca.accountEmail, ' Marta.Nova@Exemple.TEST ')
    typeIn('account-email-password', CURRENT)
    fireEvent.click(screen.getByRole('button', { name: ca.accountSave }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    // The reload brings the account as the engine stored it; the card takes it, as the sidebar does.
    view.rerender(screenOf({ ...DATA, email: 'marta.nova@exemple.test' }))
    expect(input(ca.accountEmail).value).toBe('marta.nova@exemple.test')
  })

  it('shows the server message when a save is refused', async () => {
    mock.saveProfile.mockRejectedValue(new PanelActionError('La demo no desa canvis', 403))
    show()
    type(ca.accountName, 'Marta Nova')
    fireEvent.click(screen.getByRole('button', { name: ca.accountSave }))
    expect(await screen.findByText('La demo no desa canvis')).toBeTruthy()
    // Nothing typed is lost, nothing reloads and no success is claimed.
    expect(input(ca.accountName).value).toBe('Marta Nova')
    expect(onChanged).not.toHaveBeenCalled()
    expect(notify.success).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: ca.accountSave }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('shows a refusal the engine gives on the email field under that field', async () => {
    mock.saveProfile.mockRejectedValue(new PanelActionError('El camp no és vàlid: correu', 400, { message: 'Aquest correu ja és en ús', path: 'email' }))
    show()
    type(ca.accountEmail, 'algu@exemple.test')
    typeIn('account-email-password', CURRENT)
    fireEvent.click(screen.getByRole('button', { name: ca.accountSave }))
    const message = await screen.findByText('Aquest correu ja és en ús')
    expect(input(ca.accountEmail).getAttribute('aria-invalid')).toBe('true')
    expect(input(ca.accountEmail).getAttribute('aria-describedby')).toContain(message.id)
    expect(input(ca.accountEmail).value).toBe('algu@exemple.test')
  })

  it('a mismatched or empty new password, or no current password, is caught before anything is sent', async () => {
    show()
    const change = screen.getByRole('button', { name: ca.accountChangePassword })
    fireEvent.click(change)
    expect(await screen.findByText(ca.accountPasswordNeeded)).toBeTruthy()
    const needed = screen.getByText(ca.accountCurrentPasswordNeeded)
    expect(field('account-current-password').getAttribute('aria-invalid')).toBe('true')
    expect(field('account-current-password').getAttribute('aria-describedby')).toBe(needed.id)
    // With the new one right and the current one still empty, nothing is sent either.
    type(ca.accountNewPassword, 'una-de-nova')
    type(ca.accountRepeatPassword, 'una-de-nova')
    fireEvent.click(change)
    expect(mock.changePassword).not.toHaveBeenCalled()
    typeIn('account-current-password', CURRENT)
    type(ca.accountNewPassword, 'una-de-nova')
    type(ca.accountRepeatPassword, 'una-altra')
    fireEvent.click(change)
    expect(await screen.findByText(ca.accountPasswordMismatch)).toBeTruthy()
    expect(mock.changePassword).not.toHaveBeenCalled()
  })

  it(`asks for at least ${PASSWORD_MIN_LENGTH} characters, says so under the field at all times, and sends from that length`, async () => {
    show()
    expect(PASSWORD_MIN_LENGTH).toBe(10)
    const hint = screen.getByText(fill(ca.accountPasswordHint, { min: PASSWORD_MIN_LENGTH }))
    expect(input(ca.accountNewPassword).getAttribute('aria-describedby')?.split(' ')).toContain(hint.id)

    const nine = 'a'.repeat(PASSWORD_MIN_LENGTH - 1)
    typeIn('account-current-password', CURRENT)
    type(ca.accountNewPassword, nine)
    type(ca.accountRepeatPassword, nine)
    fireEvent.click(screen.getByRole('button', { name: ca.accountChangePassword }))
    const message = await screen.findByText(fill(ca.accountPasswordTooShort, { min: PASSWORD_MIN_LENGTH }))
    expect(input(ca.accountNewPassword).getAttribute('aria-invalid')).toBe('true')
    // The rule stays said next to the error, and both describe the field.
    expect(input(ca.accountNewPassword).getAttribute('aria-describedby')?.split(' ')).toEqual(expect.arrayContaining([hint.id, message.id]))
    expect(mock.changePassword).not.toHaveBeenCalled()

    const ten = 'a'.repeat(PASSWORD_MIN_LENGTH)
    type(ca.accountNewPassword, ten)
    type(ca.accountRepeatPassword, ten)
    fireEvent.click(screen.getByRole('button', { name: ca.accountChangePassword }))
    await waitFor(() => expect(mock.changePassword).toHaveBeenCalledWith({ current: CURRENT, next: ten }))
  })

  it('says that a new password does not sign out the other devices, and what does', () => {
    show()
    expect(within(screen.getByTestId('account-security')).getByText(fill(ca.accountPasswordOtherDevices, { action: ca.accountSignOutEverywhere }))).toBeTruthy()
  })

  it('changes the password, then empties the three fields and confirms with a toast', async () => {
    show()
    const current = field('account-current-password')
    expect(current.type).toBe('password')
    expect(current.autocomplete).toBe('current-password')
    expect(within(screen.getByTestId('account-security')).getByLabelText(ca.accountCurrentPassword)).toBe(current)
    typeIn('account-current-password', CURRENT)
    type(ca.accountNewPassword, 'una-de-nova')
    type(ca.accountRepeatPassword, 'una-de-nova')
    fireEvent.click(screen.getByRole('button', { name: ca.accountChangePassword }))
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith(ca.accountPasswordChanged))
    expect(mock.changePassword).toHaveBeenCalledWith({ current: CURRENT, next: 'una-de-nova' })
    expect(current.value).toBe('')
    expect(input(ca.accountNewPassword).value).toBe('')
    expect(input(ca.accountRepeatPassword).value).toBe('')
  })

  it('a refused password shows the server message on the field and keeps what was typed', async () => {
    mock.changePassword.mockRejectedValue(new PanelActionError('El camp no és vàlid: contrasenya', 400, { message: 'Massa curta', path: 'password' }))
    show()
    typeIn('account-current-password', CURRENT)
    type(ca.accountNewPassword, 'prou-llarga-1')
    type(ca.accountRepeatPassword, 'prou-llarga-1')
    fireEvent.click(screen.getByRole('button', { name: ca.accountChangePassword }))
    expect(await screen.findByText('Massa curta')).toBeTruthy()
    expect(input(ca.accountNewPassword).getAttribute('aria-invalid')).toBe('true')
    expect(input(ca.accountNewPassword).value).toBe('prou-llarga-1')
    expect(notify.success).not.toHaveBeenCalled()
  })

  it('a wrong current password shows the server message under that field, not under the new one', async () => {
    mock.changePassword.mockRejectedValue(
      new PanelActionError('El camp no és vàlid: currentPassword', 400, { message: ca.accountCurrentPasswordWrong, path: 'currentPassword' }),
    )
    show()
    typeIn('account-current-password', 'no-es-aquesta')
    type(ca.accountNewPassword, 'prou-llarga-1')
    type(ca.accountRepeatPassword, 'prou-llarga-1')
    fireEvent.click(screen.getByRole('button', { name: ca.accountChangePassword }))
    const message = await screen.findByText(ca.accountCurrentPasswordWrong)
    expect(field('account-current-password').getAttribute('aria-describedby')).toBe(message.id)
    expect(input(ca.accountNewPassword).getAttribute('aria-invalid')).toBeNull()
    expect(input(ca.accountNewPassword).value).toBe('prou-llarga-1')
    expect(notify.success).not.toHaveBeenCalled()
  })

  it('signing out everywhere asks first in the panel’s dialog, never the browser’s', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    show()
    fireEvent.click(screen.getByRole('button', { name: ca.accountSignOutEverywhere }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(ca.accountSignOutEverywhereTitle)).toBeTruthy()
    expect(mock.signOutEverywhere).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: ca.accountSignOutEverywhere }))
    await waitFor(() => expect(onSignedOut).toHaveBeenCalled())
    expect(mock.signOutEverywhere).toHaveBeenCalledTimes(1)
    expect(confirm).not.toHaveBeenCalled()
    confirm.mockRestore()
  })

  it('a refused sign-out everywhere shows the server message and keeps the session', async () => {
    mock.signOutEverywhere.mockRejectedValue(new PanelActionError('A la demo no es desa', 403))
    show()
    fireEvent.click(screen.getByRole('button', { name: ca.accountSignOutEverywhere }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: ca.accountSignOutEverywhere }))
    expect(await screen.findByText('A la demo no es desa')).toBeTruthy()
    expect(onSignedOut).not.toHaveBeenCalled()
  })

  it('switching the language sets it, reloads the panel and confirms in the new language', async () => {
    show()
    // One choice of three, each language named in itself.
    const group = screen.getByRole('radiogroup', { name: ca.accountLanguage })
    expect(within(group).getAllByRole('radio').map((radio) => radio.getAttribute('lang'))).toEqual(['ca', 'es', 'en'])
    expect(within(group).getByRole('radio', { name: 'Català' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(within(group).getByRole('radio', { name: 'English' }))
    await waitFor(() => expect(mock.setLanguage).toHaveBeenCalledWith('en'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(notify.success).toHaveBeenCalledWith(panelStrings.en.accountLanguageSaved)
  })

  it('each language’s confirmation names it with the word its option shows', () => {
    show()
    const group = screen.getByRole('radiogroup', { name: ca.accountLanguage })
    for (const radio of within(group).getAllByRole('radio')) {
      const locale = radio.getAttribute('lang') as keyof typeof panelStrings
      expect(panelStrings[locale].accountLanguageSaved.toLowerCase(), locale).toContain(radio.textContent!.toLowerCase())
    }
  })
})

describe('account actions in the browser', () => {
  it('the language is the cookie the engine reads, for the whole site and a year', async () => {
    const actions = createAccountActions({ id: 7, languageCookie: 'subur-lng' }, vi.fn() as unknown as typeof fetch)
    const writes: string[] = []
    Object.defineProperty(document, 'cookie', { configurable: true, get: () => '', set: (value: string) => void writes.push(value) })
    try {
      await actions.setLanguage('es')
    } finally {
      // Back to the document's own cookie jar.
      Reflect.deleteProperty(document, 'cookie')
    }
    expect(writes).toEqual(['subur-lng=es; path=/; max-age=31536000'])
  })
})
