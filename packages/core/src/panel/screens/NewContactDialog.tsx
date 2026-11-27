'use client'

import { PlusIcon } from 'lucide-react'
import { type FormEvent, type JSX, useId, useState } from 'react'

import { type ContactActions, messageOf } from '../client/actions.js'
import type { ContactChannel } from '../data/types.js'
import type { PanelKey, PanelStrings } from '../i18n/strings.js'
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
import { Field, FieldError, FieldGroup, FieldLabel } from '../ui/field.js'
import { Input } from '../ui/input.js'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '../ui/select.js'
import { Textarea } from '../ui/textarea.js'

/** The channels of a contact added by hand: forms arrive on their own. */
const MANUAL_CHANNELS: readonly { key: PanelKey; value: Exclude<ContactChannel, 'form'> }[] = [
  { key: 'contactChannelPhone', value: 'phone' },
  { key: 'contactChannelWhatsapp', value: 'whatsapp' },
  { key: 'contactChannelEmail', value: 'email' },
  { key: 'contactChannelOther', value: 'other' },
]

type Draft = { email: string; message: string; name: string; phone: string; subject: string }
const EMPTY: Draft = { email: '', message: '', name: '', phone: '', subject: '' }

/** «Nou contacte»: a call, a WhatsApp or an email the owner writes down. The server rules apply; its message shows here. */
export function NewContactDialog({
  create,
  onCreated,
  strings,
}: {
  create: ContactActions['create']
  onCreated: (id: number) => void
  strings: PanelStrings
}): JSX.Element {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [channel, setChannel] = useState<Exclude<ContactChannel, 'form'>>('phone')
  const [needsIdentity, setNeedsIdentity] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const reset = () => {
    setDraft(EMPTY)
    setChannel('phone')
    setNeedsIdentity(false)
    setError(null)
  }
  const edit = (field: keyof Draft) => (event: { target: { value: string } }) =>
    setDraft((current) => ({ ...current, [field]: event.target.value }))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const filled = Object.fromEntries(
      Object.entries(draft)
        .map(([key, value]) => [key, value.trim()])
        .filter(([, value]) => value !== ''),
    ) as Partial<Draft>
    if (!filled.name && !filled.email && !filled.phone) {
      setNeedsIdentity(true)
      return
    }
    setNeedsIdentity(false)
    setError(null)
    setBusy(true)
    try {
      const created = await create({ channel, ...filled })
      setOpen(false)
      reset()
      onCreated(created.id)
    } catch (failure) {
      setError(messageOf(failure, strings.contactActionFailed))
    } finally {
      setBusy(false)
    }
  }

  const identityField = (field: 'email' | 'name' | 'phone', label: string, type: string) => (
    <Field data-invalid={needsIdentity || undefined}>
      <FieldLabel htmlFor={`${id}-${field}`}>{label}</FieldLabel>
      <Input
        aria-describedby={needsIdentity ? `${id}-identity` : undefined}
        aria-invalid={needsIdentity || undefined}
        autoComplete="off"
        id={`${id}-${field}`}
        onChange={edit(field)}
        type={type}
        value={draft[field]}
      />
    </Field>
  )

  return (
    <Dialog
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) reset()
      }}
      open={open}
    >
      <DialogTrigger asChild>
        <Button data-testid="contact-new">
          <PlusIcon data-icon="inline-start" />
          {strings.contactNew}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" showCloseButton={false}>
        <form className="flex flex-col gap-6" noValidate onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{strings.contactNew}</DialogTitle>
            <DialogDescription>{strings.contactNewDescription}</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            {identityField('name', strings.contactName, 'text')}
            {identityField('email', strings.contactEmail, 'email')}
            {identityField('phone', strings.contactPhone, 'tel')}
            {/* One message for the three fields: each of them points to it. */}
            {needsIdentity && <FieldError id={`${id}-identity`}>{strings.contactNeedsIdentity}</FieldError>}
            <Field>
              <FieldLabel htmlFor={`${id}-channel`}>{strings.contactChannel}</FieldLabel>
              <Select onValueChange={(value) => setChannel(MANUAL_CHANNELS.find((c) => c.value === value)?.value ?? 'phone')} value={channel}>
                <SelectTrigger className="w-full" id={`${id}-channel`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {MANUAL_CHANNELS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {strings[option.key]}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-subject`}>{strings.contactSubject}</FieldLabel>
              <Input
                autoComplete="off"
                id={`${id}-subject`}
                onChange={edit('subject')}
                placeholder={strings.contactSubjectPlaceholder}
                value={draft.subject}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-message`}>{strings.contactMessage}</FieldLabel>
              <Textarea id={`${id}-message`} onChange={edit('message')} value={draft.message} />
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
            <Button disabled={busy} type="submit">
              {strings.contactCreate}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
