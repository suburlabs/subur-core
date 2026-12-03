// core/packages/core/tests/int/teamScreen.int.spec.tsx — the team screen, rendered with fixed data and mocked actions
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { PanelActionError, type TeamActions } from '../../src/panel/client/actions.js'
import { teamFixture } from '../../src/panel/data/fixtures.js'
import { fill } from '../../src/panel/i18n/fill.js'
import type { TeamData } from '../../src/panel/data/types.js'
import { panelStrings } from '../../src/panel/i18n/strings.js'
import { TeamScreen } from '../../src/panel/screens/TeamScreen.js'

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/team', useRouter: () => router }))

const ca = panelStrings.ca
const LINK = 'https://demo.example/admin/reset/abc'

type MockActions = { [K in keyof TeamActions]: Mock<TeamActions[K]> }
let mock: MockActions
let onChanged: Mock<() => void>

beforeAll(() => {
  // Radix's Select measures and captures the pointer; jsdom has none of it.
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
    invite: vi.fn<TeamActions['invite']>().mockResolvedValue({ sent: true }),
    remove: vi.fn<TeamActions['remove']>().mockResolvedValue(undefined),
    resend: vi.fn<TeamActions['resend']>().mockResolvedValue({ sent: true }),
    setRole: vi.fn<TeamActions['setRole']>().mockResolvedValue(undefined),
  }
  onChanged = vi.fn<() => void>()
  router.refresh.mockClear()
})

afterEach(cleanup)

/** The direct children of every list that are not list items: a list holds list items only (a separator included). */
const notListItems = (root: ParentNode) =>
  [...root.querySelectorAll('[role="list"]')].flatMap((list) =>
    [...list.children].filter((child) => child.getAttribute('role') !== 'listitem').map((child) => child.outerHTML.slice(0, 80)),
  )

const show = (data: TeamData = teamFixture) => render(<TeamScreen actions={mock} data={data} onChanged={onChanged} strings={ca} />)
const row = (id: number) => screen.getByTestId(`team-member-${id}`)

async function invite(name = 'Dana Mostra', email = 'dana@prova.example') {
  fireEvent.click(screen.getByRole('button', { name: ca.teamInvite }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText(ca.contactName), { target: { value: name } })
  fireEvent.change(within(dialog).getByLabelText(ca.contactEmail), { target: { value: email } })
  fireEvent.click(within(dialog).getByRole('button', { name: ca.teamInviteSend }))
  return dialog
}

async function chooseRole(id: number, label: string) {
  const trigger = within(row(id)).getByRole('combobox')
  fireEvent.keyDown(trigger, { key: 'ArrowDown' })
  fireEvent.click(await screen.findByRole('option', { name: label }))
}

describe('team screen', () => {
  it('lists each person with name, email and role, and a placeholder for a nameless one, never the email as a name', () => {
    show()
    expect(within(row(1)).getByText('Ada Prova')).toBeTruthy()
    expect(within(row(1)).getByText('ada@prova.example')).toBeTruthy()
    expect(within(row(1)).getByText(ca.teamRoleAdmin)).toBeTruthy()
    expect(within(row(2)).getByText('Berta Exemple')).toBeTruthy()
    expect(within(row(2)).getByRole('combobox').textContent).toContain(ca.teamRoleMember)
    expect(within(row(3)).getByText(ca.contactNoName)).toBeTruthy()
    expect(within(row(3)).getAllByText('cesc@prova.example')).toHaveLength(1)
  })

  it('the list holds list items only, the separators inside them', () => {
    const { container } = show()
    expect(notListItems(container)).toEqual([])
  })

  it('lists Subur as maintenance access without actions', () => {
    show()
    const maintenance = screen.getByTestId('team-maintenance')
    expect(maintenance.textContent).toContain(ca.teamMaintenance)
    expect(within(maintenance).queryAllByRole('button')).toHaveLength(0)
    expect(within(maintenance).queryAllByRole('combobox')).toHaveLength(0)
    cleanup()
    show({ ...teamFixture, hasMaintenanceAccess: false })
    expect(screen.queryByTestId('team-maintenance')).toBeNull()
  })

  it('offers no remove or role change on yourself', () => {
    show()
    expect(within(row(1)).queryAllByRole('button')).toHaveLength(0)
    expect(within(row(1)).queryAllByRole('combobox')).toHaveLength(0)
    expect(within(row(1)).getByText(ca.teamYou)).toBeTruthy()
    // The others have all three, labelled with their name.
    expect(within(row(2)).getByRole('combobox', { name: 'Rol de Berta Exemple' })).toBeTruthy()
    expect(within(row(2)).getByRole('button', { name: "Torna a enviar l'enllaç a Berta Exemple" })).toBeTruthy()
    expect(within(row(2)).getByRole('button', { name: "Treu Berta Exemple de l'equip" })).toBeTruthy()
  })

  it('shows the link, not «sent», when the site has no outgoing email', async () => {
    mock.invite.mockResolvedValue({ link: LINK, sent: false })
    show()
    const dialog = await invite()
    await waitFor(() => expect(screen.getByText(LINK)).toBeTruthy())
    expect(mock.invite).toHaveBeenCalledWith({ email: 'dana@prova.example', name: 'Dana Mostra', role: 'member' })
    expect(within(dialog).getByText(ca.inviteCopyLink)).toBeTruthy()
    expect(screen.queryByText(ca.inviteSent)).toBeNull()
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('says «sent» only when the server sent it', async () => {
    show()
    const dialog = await invite()
    await waitFor(() => expect(within(dialog).getByText(ca.inviteSent)).toBeTruthy())
    expect(screen.queryByText(ca.inviteCopyLink)).toBeNull()
    expect(screen.queryByTestId('invite-link')).toBeNull()
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('forgets the link once the dialog closes', async () => {
    mock.invite.mockResolvedValue({ link: LINK, sent: false })
    show()
    const dialog = await invite()
    await waitFor(() => expect(screen.getByText(LINK)).toBeTruthy())
    fireEvent.click(within(dialog).getByRole('button', { name: ca.teamDone }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: ca.teamInvite }))
    await screen.findByRole('dialog')
    expect(screen.queryByText(LINK)).toBeNull()
  })

  it('invites an owner when the owner role is chosen', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: ca.teamInvite }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(ca.contactName), { target: { value: 'Eva Prova' } })
    fireEvent.change(within(dialog).getByLabelText(ca.contactEmail), { target: { value: 'eva@prova.example' } })
    fireEvent.keyDown(within(dialog).getByRole('combobox', { name: ca.teamRole }), { key: 'ArrowDown' })
    fireEvent.click(await screen.findByRole('option', { name: ca.teamRoleAdmin }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: ca.teamInviteSend }))
    await waitFor(() => expect(mock.invite).toHaveBeenCalledWith({ email: 'eva@prova.example', name: 'Eva Prova', role: 'admin' }))
  })

  it('asks for a name and an email before inviting', async () => {
    show()
    const dialog = await invite('  ', '')
    expect(within(dialog).getByText(ca.teamInviteNeeds)).toBeTruthy()
    expect(mock.invite).not.toHaveBeenCalled()
  })

  it("shows the server's refusal inside the dialog, and nothing is reloaded", async () => {
    mock.invite.mockRejectedValue(new PanelActionError(ca.inviteEmailTaken, 409))
    show()
    const dialog = await invite()
    await waitFor(() => expect(within(dialog).getByText(ca.inviteEmailTaken)).toBeTruthy())
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('copies the link, and selects it when the clipboard refuses', async () => {
    mock.invite.mockResolvedValue({ link: LINK, sent: false })
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    show()
    const dialog = await invite()
    const copy = await within(dialog).findByRole('button', { name: ca.teamCopy })
    await act(async () => fireEvent.click(copy))
    expect(writeText).toHaveBeenCalledWith(LINK)
    expect(within(dialog).getByRole('button', { name: ca.teamCopied })).toBeTruthy()

    writeText.mockRejectedValue(new Error('denied'))
    await act(async () => fireEvent.click(within(dialog).getByRole('button', { name: ca.teamCopied })))
    expect(window.getSelection()?.toString()).toBe(LINK)
    expect(within(dialog).getByText(ca.teamCopyFailed)).toBeTruthy()
  })

  it('where a new link cannot reach the person, the action is not offered at all', () => {
    show({ ...teamFixture, canResend: false })
    expect(within(row(2)).queryByRole('button', { name: "Torna a enviar l'enllaç a Berta Exemple" })).toBeNull()
    // The rest of the row stays: the role menu and removing.
    expect(within(row(2)).getByRole('combobox')).toBeTruthy()
    expect(within(row(2)).getByRole('button', { name: fill(ca.teamRemoveFrom, { name: 'Berta Exemple' }) })).toBeTruthy()
  })

  it('a refused new link shows the server message in the dialog and no link', async () => {
    mock.resend.mockRejectedValue(new PanelActionError(ca.inviteResendFailed, 502))
    show()
    fireEvent.click(within(row(2)).getByRole('button', { name: "Torna a enviar l'enllaç a Berta Exemple" }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: ca.teamResendSend }))
    expect(await within(dialog).findByText(ca.inviteResendFailed)).toBeTruthy()
    expect(within(dialog).queryByText(ca.inviteSent)).toBeNull()
  })

  it('a new link for someone shows the link to pass on', async () => {
    mock.resend.mockResolvedValue({ link: LINK, sent: false })
    show()
    fireEvent.click(within(row(2)).getByRole('button', { name: "Torna a enviar l'enllaç a Berta Exemple" }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: ca.teamResendSend }))
    await waitFor(() => expect(within(dialog).getByText(LINK)).toBeTruthy())
    expect(mock.resend).toHaveBeenCalledWith(2)
    expect(within(dialog).queryByText(ca.inviteSent)).toBeNull()
  })

  describe('a request still pending when its dialog closes', () => {
    /** A promise the test settles by hand. */
    function deferred<T>() {
      let resolve!: (value: T) => void
      let reject!: (reason: unknown) => void
      const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
      })
      return { promise, reject, resolve }
    }
    const closeDialog = async () => {
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: ca.contactCancel }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
    const openResend = async () => {
      fireEvent.click(within(row(2)).getByRole('button', { name: "Torna a enviar l'enllaç a Berta Exemple" }))
      return screen.findByRole('dialog')
    }

    it('an invitation that answers late shows no link on the next open, and the team still reloads once', async () => {
      const late = deferred<Awaited<ReturnType<TeamActions['invite']>>>()
      mock.invite.mockReturnValue(late.promise)
      show()
      await invite()
      await closeDialog()
      await act(async () => late.resolve({ link: LINK, sent: false }))
      // The person exists now: the list reloads so they appear, and «resend» gives a fresh link.
      expect(onChanged).toHaveBeenCalledTimes(1)
      fireEvent.click(screen.getByRole('button', { name: ca.teamInvite }))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByLabelText(ca.contactName)).toBeTruthy()
      expect(document.body.textContent).not.toContain(LINK)
      expect(within(dialog).queryByText(ca.inviteCopyLink)).toBeNull()
      expect((within(dialog).getByRole('button', { name: ca.teamInviteSend }) as HTMLButtonElement).disabled).toBe(false)
    })

    it('an invitation that fails late leaves no error on the next open', async () => {
      const late = deferred<Awaited<ReturnType<TeamActions['invite']>>>()
      mock.invite.mockReturnValue(late.promise)
      show()
      await invite()
      await closeDialog()
      await act(async () => late.reject(new PanelActionError(ca.inviteEmailTaken, 409)))
      expect(onChanged).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: ca.teamInvite }))
      await screen.findByRole('dialog')
      expect(screen.queryByText(ca.inviteEmailTaken)).toBeNull()
    })

    it('a new link that answers late shows no link on the next open, only the confirmation', async () => {
      const late = deferred<Awaited<ReturnType<TeamActions['resend']>>>()
      mock.resend.mockReturnValue(late.promise)
      show()
      fireEvent.click(within(await openResend()).getByRole('button', { name: ca.teamResendSend }))
      await closeDialog()
      await act(async () => late.resolve({ link: LINK, sent: false }))
      const dialog = await openResend()
      expect(within(dialog).getByText(ca.teamResendDescription)).toBeTruthy()
      expect((within(dialog).getByRole('button', { name: ca.teamResendSend }) as HTMLButtonElement).disabled).toBe(false)
      expect(document.body.textContent).not.toContain(LINK)
      expect(onChanged).not.toHaveBeenCalled()
    })

    it('a new link that fails late leaves no error on the next open', async () => {
      const late = deferred<Awaited<ReturnType<TeamActions['resend']>>>()
      mock.resend.mockReturnValue(late.promise)
      show()
      fireEvent.click(within(await openResend()).getByRole('button', { name: ca.teamResendSend }))
      await closeDialog()
      await act(async () => late.reject(new TypeError('Failed to fetch')))
      await openResend()
      expect(screen.queryByText(ca.teamActionFailed)).toBeNull()
    })
  })

  it('removes someone after confirming in the page, and reloads once', async () => {
    show()
    fireEvent.click(within(row(2)).getByRole('button', { name: "Treu Berta Exemple de l'equip" }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText("Vols treure Berta Exemple de l'equip?")).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: ca.teamRemove }))
    await waitFor(() => expect(mock.remove).toHaveBeenCalledWith(2))
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
  })

  it('changes a role and reloads once', async () => {
    show()
    await chooseRole(2, ca.teamRoleAdmin)
    await waitFor(() => expect(mock.setRole).toHaveBeenCalledWith(2, 'admin'))
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
  })

  it("shows the server's message when a change is refused, and a generic one on a network failure", async () => {
    mock.setRole.mockRejectedValue(new PanelActionError(ca.lastOwner, 400))
    show()
    await chooseRole(2, ca.teamRoleAdmin)
    await waitFor(() => expect(screen.getByTestId('team-error').textContent).toContain(ca.lastOwner))
    expect(onChanged).not.toHaveBeenCalled()
    // The role shown goes back to what the server has.
    expect(within(row(2)).getByRole('combobox').textContent).toContain(ca.teamRoleMember)

    mock.remove.mockRejectedValue(new TypeError('Failed to fetch'))
    fireEvent.click(within(row(3)).getByRole('button', { name: `Treu ${ca.contactNoName} de l'equip` }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: ca.teamRemove }))
    await waitFor(() => expect(screen.getByTestId('team-error').textContent).toContain(ca.teamActionFailed))
  })

  it('a write in progress holds only its own row', async () => {
    mock.remove.mockReturnValue(new Promise(() => {}))
    show()
    fireEvent.click(within(row(2)).getByRole('button', { name: "Treu Berta Exemple de l'equip" }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: ca.teamRemove }))
    await waitFor(() => expect((within(row(2)).getByRole('combobox') as HTMLButtonElement).disabled).toBe(true))
    expect((within(row(3)).getByRole('combobox') as HTMLButtonElement).disabled).toBe(false)
    await chooseRole(3, ca.teamRoleAdmin)
    await waitFor(() => expect(mock.setRole).toHaveBeenCalledWith(3, 'admin'))
    // Row 3 finishing does not free row 2.
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
    expect((within(row(2)).getByRole('combobox') as HTMLButtonElement).disabled).toBe(true)
    expect(mock.remove).toHaveBeenCalledTimes(1)
  })
})
