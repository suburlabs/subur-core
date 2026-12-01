'use client'

import { SendIcon, UserPlusIcon } from 'lucide-react'
import { type FormEvent, type JSX, useId, useRef, useState } from 'react'

import { messageOf, type TeamActions } from '../client/actions.js'
import type { InviteResult } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelStrings } from '../i18n/strings.js'
import { Alert, AlertDescription } from '../ui/alert.js'
import { Button } from '../ui/button.js'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog.js'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '../ui/field.js'
import { Input } from '../ui/input.js'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '../ui/select.js'
import { InviteOutcome } from './InviteOutcome.js'

export type TeamRole = 'admin' | 'member'

export const isRole = (value: string): value is TeamRole => value === 'admin' || value === 'member'

/** The footer once there is an outcome: one button that closes the dialog (and, with it, forgets the link). */
function DoneFooter({ autoFocus, strings }: { autoFocus: boolean; strings: PanelStrings }): JSX.Element {
  return (
    <DialogFooter>
      <DialogClose asChild>
        <Button autoFocus={autoFocus} type="button">
          {strings.teamDone}
        </Button>
      </DialogClose>
    </DialogFooter>
  )
}

/**
 * «Convida algú»: name, email and role. The server creates the user and answers whether the email went out; the dialog
 * then shows that outcome. The team reloads once, as soon as the person exists. The stock close «X» is off: its screen
 * reader text is fixed in English, so the footer carries translated buttons instead.
 */
export function InviteDialog({
  invite,
  onInvited,
  strings,
}: {
  invite: TeamActions['invite']
  onInvited: () => void
  strings: PanelStrings
}): JSX.Element {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<TeamRole>('member')
  const [incomplete, setIncomplete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<InviteResult | null>(null)
  /** The request whose answer the dialog still wants: closing moves it on, so a late answer is dropped, link included. */
  const current = useRef(0)

  const reset = () => {
    current.current += 1
    setBusy(false)
    setName('')
    setEmail('')
    setRole('member')
    setIncomplete(false)
    setError(null)
    setResult(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = { email: email.trim(), name: name.trim(), role }
    if (input.name === '' || input.email === '') {
      setIncomplete(true)
      return
    }
    setIncomplete(false)
    setError(null)
    setBusy(true)
    const request = ++current.current
    try {
      const answer = await invite(input)
      // The person exists even if the dialog was closed meanwhile: the team reloads so they appear («resend» gives a link).
      onInvited()
      if (request === current.current) setResult(answer)
    } catch (failure) {
      if (request === current.current) setError(messageOf(failure, strings.teamActionFailed))
    } finally {
      if (request === current.current) setBusy(false)
    }
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) reset()
      }}
      open={open}
    >
      <DialogTrigger asChild>
        <Button data-testid="team-invite">
          <UserPlusIcon data-icon="inline-start" />
          {strings.teamInvite}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" data-testid="invite-dialog" showCloseButton={false}>
        {result ? (
          <div className="flex flex-col gap-6">
            <DialogHeader>
              <DialogTitle>{strings.teamInvite}</DialogTitle>
              <DialogDescription className="sr-only">{strings.teamInviteDescription}</DialogDescription>
            </DialogHeader>
            <InviteOutcome result={result} strings={strings} />
            <DoneFooter autoFocus={result.sent} strings={strings} />
          </div>
        ) : (
          <form className="flex flex-col gap-6" noValidate onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>{strings.teamInvite}</DialogTitle>
              <DialogDescription>{strings.teamInviteDescription}</DialogDescription>
            </DialogHeader>
            <FieldGroup>
              <Field data-invalid={(incomplete && name.trim() === '') || undefined}>
                <FieldLabel htmlFor={`${id}-name`}>{strings.contactName}</FieldLabel>
                <Input
                  aria-invalid={(incomplete && name.trim() === '') || undefined}
                  autoComplete="off"
                  data-testid="invite-name"
                  id={`${id}-name`}
                  onChange={(event) => setName(event.target.value)}
                  value={name}
                />
              </Field>
              <Field data-invalid={(incomplete && email.trim() === '') || undefined}>
                <FieldLabel htmlFor={`${id}-email`}>{strings.contactEmail}</FieldLabel>
                <Input
                  aria-invalid={(incomplete && email.trim() === '') || undefined}
                  autoComplete="off"
                  data-testid="invite-email"
                  id={`${id}-email`}
                  onChange={(event) => setEmail(event.target.value)}
                  type="email"
                  value={email}
                />
              </Field>
              {incomplete && <FieldError>{strings.teamInviteNeeds}</FieldError>}
              <Field>
                <FieldLabel htmlFor={`${id}-role`}>{strings.teamRole}</FieldLabel>
                <Select onValueChange={(value) => isRole(value) && setRole(value)} value={role}>
                  <SelectTrigger className="w-full" data-testid="invite-role" id={`${id}-role`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="member">{strings.teamRoleMember}</SelectItem>
                      <SelectItem value="admin">{strings.teamRoleAdmin}</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <FieldDescription>{strings.teamRoleHint}</FieldDescription>
              </Field>
            </FieldGroup>
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  {strings.contactCancel}
                </Button>
              </DialogClose>
              <Button data-testid="invite-submit" disabled={busy} type="submit">
                {strings.teamInviteSend}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

/**
 * A new password link for someone already on the team, asked for in a dialog because it replaces the previous link. Nothing
 * the screen shows changes, so nothing reloads.
 */
export function ResendDialog({
  describedBy,
  disabled,
  name,
  onResend,
  strings,
}: {
  /** The id of the person's email on the row: it tells apart two people without a name. */
  describedBy: string
  disabled: boolean
  /** The name as the row shows it. */
  name: string
  onResend: () => Promise<InviteResult>
  strings: PanelStrings
}): JSX.Element {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<InviteResult | null>(null)
  /** As in the invitation: closing drops whatever answer is still on its way. */
  const current = useRef(0)

  async function resend() {
    setError(null)
    setBusy(true)
    const request = ++current.current
    try {
      const answer = await onResend()
      if (request === current.current) setResult(answer)
    } catch (failure) {
      if (request === current.current) setError(messageOf(failure, strings.teamActionFailed))
    } finally {
      if (request === current.current) setBusy(false)
    }
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          current.current += 1
          setBusy(false)
          setError(null)
          setResult(null)
        }
      }}
      open={open}
    >
      <DialogTrigger asChild>
        <Button aria-describedby={describedBy} aria-label={fill(strings.teamResendTo, { name })} disabled={disabled} size="sm" variant="ghost">
          <SendIcon data-icon="inline-start" />
          {strings.teamResend}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" data-testid="resend-dialog" showCloseButton={false}>
        <div className="flex flex-col gap-6">
          <DialogHeader>
            <DialogTitle>{fill(strings.teamResendTitle, { name })}</DialogTitle>
            <DialogDescription className={result ? 'sr-only' : undefined}>{strings.teamResendDescription}</DialogDescription>
          </DialogHeader>
          {result ? (
            <>
              <InviteOutcome result={result} strings={strings} />
              <DoneFooter autoFocus={result.sent} strings={strings} />
            </>
          ) : (
            <>
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline">
                    {strings.contactCancel}
                  </Button>
                </DialogClose>
                <Button data-testid="resend-submit" disabled={busy} onClick={() => void resend()} type="button">
                  {strings.teamResendSend}
                </Button>
              </DialogFooter>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
