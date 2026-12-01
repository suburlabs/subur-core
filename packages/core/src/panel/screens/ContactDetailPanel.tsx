'use client'

import { ArrowRightIcon, Trash2Icon, XIcon } from 'lucide-react'
import { type FormEvent, type JSX, useId, useRef, useState } from 'react'

import { type ContactActions, messageOf } from '../client/actions.js'
import type { ContactDetail, ContactStatus, TeamRef } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelStrings } from '../i18n/strings.js'
import { Alert, AlertDescription } from '../ui/alert.js'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '../ui/alert-dialog.js'
import { Button } from '../ui/button.js'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../ui/card.js'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '../ui/field.js'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '../ui/input-group.js'
import { Item, ItemContent, ItemDescription, ItemGroup } from '../ui/item.js'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '../ui/select.js'
import { Separator } from '../ui/separator.js'
import { Textarea } from '../ui/textarea.js'
import type { ContactFormat } from './contactFormat.js'
import { StatusControls, StatusPill } from './StatusPill.js'
import { useKeepFocus } from './useKeepFocus.js'

const UNASSIGNED = 'none'

const linkClass = 'rounded-sm text-panel-link underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50'

/** The open contact: what they wrote, who handles it, the follow-up, the notes, the history and, for owners, deleting it. */
export function ContactDetailPanel({
  actions,
  contact,
  format,
  onChanged,
  onClose,
  onDeleted,
  strings,
  team,
}: {
  actions: ContactActions
  contact: ContactDetail
  format: ContactFormat
  onChanged: () => void
  onClose: () => void
  onDeleted: () => void
  strings: PanelStrings
  team: TeamRef[]
}): JSX.Element {
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [subject, setSubject] = useState(contact.subject ?? '')
  const [followUp, setFollowUp] = useState(contact.followUpOn ?? '')
  const [assignee, setAssignee] = useState(contact.assignee ? String(contact.assignee.id) : UNASSIGNED)
  const [note, setNote] = useState('')
  const [noteEmpty, setNoteEmpty] = useState(false)
  const keepFocus = useKeepFocus(busy)
  const deleteRef = useRef<HTMLButtonElement>(null)
  const subjectRef = useRef<HTMLInputElement>(null)
  const assigneeRef = useRef<HTMLButtonElement>(null)
  const followUpRef = useRef<HTMLInputElement>(null)
  /** While a confirmed delete runs, the dialog does not hand the focus back to the delete button: the screen moves it. */
  const deleting = useRef(false)

  /**
   * Runs one write; on success the screen reloads its data, on failure the message stays here. `focusTarget` is where the
   * focus returns afterwards when it should not be the control that started it: a popover's item, or a save button that
   * the saved value disables.
   */
  async function run(write: () => Promise<void>, after?: () => void, focusTarget?: HTMLElement | null): Promise<boolean> {
    keepFocus(focusTarget)
    setBusy(true)
    setError(null)
    try {
      await write()
      after?.()
      onChanged()
      return true
    } catch (failure) {
      setError(messageOf(failure, strings.contactActionFailed))
      return false
    } finally {
      setBusy(false)
    }
  }

  const saveSubject = (event: FormEvent) => {
    event.preventDefault()
    void run(() => actions.setSubject(contact.id, subject.trim()), undefined, subjectRef.current)
  }
  const saveFollowUp = (event: FormEvent) => {
    event.preventDefault()
    void run(() => actions.setFollowUp(contact.id, followUp === '' ? null : followUp), undefined, followUpRef.current)
  }
  const changeAssignee = async (value: string) => {
    const previous = assignee
    setAssignee(value)
    const saved = await run(() => actions.setAssignee(contact.id, value === UNASSIGNED ? null : Number(value)), undefined, assigneeRef.current)
    if (!saved) setAssignee(previous)
  }
  const addNote = (event: FormEvent) => {
    event.preventDefault()
    const body = note.trim()
    setNoteEmpty(body === '')
    if (body !== '') void run(() => actions.addNote(contact.id, body), () => setNote(''))
  }
  const changeStatus = (status: ContactStatus, focusTarget?: HTMLElement | null) => void run(() => actions.setStatus(contact.id, status), undefined, focusTarget)
  const remove = async () => {
    deleting.current = true
    const done = run(() => actions.remove(contact.id), onDeleted)
    // If the delete fails, the focus comes back to the delete button, enabled again.
    keepFocus(deleteRef.current)
    // Done, the panel goes away; failed, the dialog has long closed.
    if (!(await done)) deleting.current = false
  }

  const authorOf = (author: string | null) => (author === null ? strings.contactNoteAuthorless : author || strings.contactNoName)

  return (
    <Card aria-labelledby={`${id}-title`} data-testid="contact-detail" role="region">
      <CardHeader>
        <CardTitle aria-level={2} className="font-serif text-3xl leading-tight font-normal wrap-anywhere" id={`${id}-title`} role="heading">
          {contact.name || strings.contactNoName}
        </CardTitle>
        <CardDescription>
          {format.channel(contact.channel)} · {fill(strings.contactReceived, { date: format.date(contact.createdAt) })}
        </CardDescription>
        <CardAction>
          <Button aria-label={strings.contactClose} onClick={onClose} size="icon-sm" variant="ghost">
            <XIcon />
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={contact.status} strings={strings} />
          <div className="ml-auto flex items-center gap-2">
            <StatusControls busy={busy} name={contact.name || strings.contactNoName} onChange={changeStatus} status={contact.status} strings={strings} />
          </div>
        </div>

        {error && (
          <Alert data-testid="contact-detail-error" variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {(contact.email || contact.phone) && (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            {contact.email && (
              <>
                <dt className="text-muted-foreground">{strings.contactEmail}</dt>
                <dd className="wrap-anywhere">
                  <a className={linkClass} href={`mailto:${contact.email}`}>
                    {contact.email}
                  </a>
                </dd>
              </>
            )}
            {contact.phone && (
              <>
                <dt className="text-muted-foreground">{strings.contactPhone}</dt>
                <dd className="wrap-anywhere">
                  <a className={linkClass} href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}>
                    {contact.phone}
                  </a>
                </dd>
              </>
            )}
          </dl>
        )}

        <section aria-labelledby={`${id}-message`} className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-muted-foreground" id={`${id}-message`}>
            {strings.contactMessage}
          </h3>
          {contact.message ? (
            <p className="rounded-md bg-muted p-3 text-sm whitespace-pre-wrap wrap-anywhere" data-testid="contact-message">
              {contact.message}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground" data-testid="contact-message">
              {strings.contactNoMessage}
            </p>
          )}
        </section>

        <Separator />

        <FieldGroup>
          <form onSubmit={saveSubject}>
            <Field>
              <FieldLabel htmlFor={`${id}-subject`}>{strings.contactSubject}</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  autoComplete="off"
                  id={`${id}-subject`}
                  onChange={(event) => setSubject(event.target.value)}
                  ref={subjectRef}
                  placeholder={strings.contactSubjectPlaceholder}
                  value={subject}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton disabled={busy || subject.trim() === (contact.subject ?? '')} type="submit">
                    {strings.contactSave}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </Field>
          </form>

          <Field>
            <FieldLabel htmlFor={`${id}-assignee`}>{strings.contactAssignee}</FieldLabel>
            <Select disabled={busy} onValueChange={(value) => void changeAssignee(value)} value={assignee}>
              <SelectTrigger className="w-full" data-testid="contact-assignee" id={`${id}-assignee`} ref={assigneeRef}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={UNASSIGNED}>{strings.contactUnassigned}</SelectItem>
                  {team.map((person) => (
                    <SelectItem key={person.id} value={String(person.id)}>
                      {person.name || strings.contactNoName}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          <form onSubmit={saveFollowUp}>
            <Field>
              <FieldLabel htmlFor={`${id}-follow-up`}>{strings.contactFollowUp}</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id={`${id}-follow-up`}
                  onChange={(event) => setFollowUp(event.target.value)}
                  ref={followUpRef}
                  type="date"
                  value={followUp}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton disabled={busy || followUp === (contact.followUpOn ?? '')} type="submit">
                    {strings.contactSave}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              <FieldDescription>{strings.contactFollowUpHint}</FieldDescription>
            </Field>
          </form>
        </FieldGroup>

        <Separator />

        <section aria-labelledby={`${id}-notes`} className="flex flex-col gap-3">
          <h3 className="text-sm font-medium text-muted-foreground" id={`${id}-notes`}>
            {strings.contactNotes}
          </h3>
          {contact.notes.length === 0 ? (
            <p className="text-sm text-muted-foreground">{strings.contactNoNotes}</p>
          ) : (
            <ItemGroup className="gap-2">
              {contact.notes.map((item) => (
                <Item key={item.id} role="listitem" size="sm" variant="muted">
                  <ItemContent className="min-w-0">
                    <ItemDescription>
                      {authorOf(item.author)} · {format.dateTime(item.createdAt)}
                    </ItemDescription>
                    <p className="text-sm whitespace-pre-wrap wrap-anywhere">{item.body}</p>
                  </ItemContent>
                </Item>
              ))}
            </ItemGroup>
          )}
          <form className="flex flex-col gap-3" noValidate onSubmit={addNote}>
            <Field data-invalid={noteEmpty || undefined}>
              <FieldLabel htmlFor={`${id}-note`}>{strings.contactNoteLabel}</FieldLabel>
              <Textarea
                aria-invalid={noteEmpty || undefined}
                data-testid="contact-note-input"
                id={`${id}-note`}
                onChange={(event) => setNote(event.target.value)}
                placeholder={strings.contactNotePlaceholder}
                value={note}
              />
              {noteEmpty && <FieldError>{strings.contactNoteEmpty}</FieldError>}
            </Field>
            <Button className="self-start" data-testid="contact-note-add" disabled={busy} size="sm" type="submit" variant="secondary">
              {strings.contactNoteAdd}
            </Button>
          </form>
        </section>

        <Separator />

        <section aria-labelledby={`${id}-history`} className="flex flex-col gap-3">
          <h3 className="text-sm font-medium text-muted-foreground" id={`${id}-history`}>
            {strings.contactHistory}
          </h3>
          <ol className="flex flex-col gap-2 text-sm">
            {contact.history.map((line, index) => (
              <li className="flex flex-wrap items-center gap-x-2 gap-y-1" key={`${line.at}-${index}`}>
                <time className="text-muted-foreground tabular-nums" dateTime={line.at}>
                  {format.dateTime(line.at)}
                </time>
                {line.from ? (
                  <>
                    <StatusPill status={line.from} strings={strings} />
                    <ArrowRightIcon aria-hidden className="size-3 text-muted-foreground" />
                    <span className="sr-only">→</span>
                  </>
                ) : (
                  <span>{line.imported ? strings.contactHistoryImported : strings.contactHistoryCreated}</span>
                )}
                <StatusPill status={line.to} strings={strings} />
                {line.by !== null && (
                  <span className="text-muted-foreground">{fill(strings.contactHistoryBy, { name: line.by || strings.contactNoName })}</span>
                )}
              </li>
            ))}
          </ol>
        </section>
      </CardContent>

      {contact.canDelete && (
        <CardFooter className="border-t">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button disabled={busy} ref={deleteRef} size="sm" variant="outline">
                <Trash2Icon data-icon="inline-start" />
                {strings.contactDelete}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent onCloseAutoFocus={(event) => deleting.current && event.preventDefault()}>
              <AlertDialogHeader>
                <AlertDialogTitle>{strings.contactDeleteTitle}</AlertDialogTitle>
                <AlertDialogDescription>{strings.contactDeleteBody}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{strings.contactCancel}</AlertDialogCancel>
                <AlertDialogAction onClick={() => void remove()} variant="destructive">
                  {strings.contactDelete}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardFooter>
      )}
    </Card>
  )
}
