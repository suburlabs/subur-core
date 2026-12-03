'use client'

import { LogOutIcon } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { type FormEvent, type JSX, type ReactNode, useId, useMemo, useState } from 'react'

import { type AccountActions, createAccountActions, messageOf, PanelActionError, type PanelFieldError } from '../client/actions.js'
import type { AccountData } from '../data/account.js'
import { PASSWORD_MIN_LENGTH } from '../data/constants.js'
import { fill } from '../i18n/fill.js'
import type { PanelLocale, PanelStrings } from '../i18n/strings.js'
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
import { Badge } from '../ui/badge.js'
import { Button } from '../ui/button.js'
import { Card, CardAction, CardContent, CardDescription, CardHeader } from '../ui/card.js'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldTitle } from '../ui/field.js'
import { Input } from '../ui/input.js'
import { Separator } from '../ui/separator.js'
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.js'
import { TooltipProvider } from '../ui/tooltip.js'
import { BlockTitle } from './BlockTitle.js'
import { useNotify } from './notify.js'
import { ScreenHeader } from './ScreenHeader.js'

export type AccountScreenProps = {
  /** The writes; the browser's REST client for this account by default. */
  actions?: AccountActions
  data: AccountData
  /** The cookie the engine reads the panel language from (`<cookiePrefix>-lng`), for the default actions. */
  languageCookie: string
  /** The «language saved» confirmation in each language, said in the one just chosen (the view passes them in). */
  languageSaved: Record<PanelLocale, string>
  /** The engine's sign-in screen, where signing out everywhere leads. */
  loginHref: string
  /** After a successful write; reloads the server data by default. */
  onChanged?: () => void
  /** Once every session is closed, this one included; a full navigation to `loginHref` by default. */
  onSignedOut?: () => void
  strings: PanelStrings
  /** The light/dark button bound to the engine's theme (the sidebar's own), passed in to keep this file engine-free. */
  themeToggle?: ReactNode
}

/** Each language by its own name, the same in every panel language. */
const LANGUAGES: readonly { locale: PanelLocale; name: string }[] = [
  { locale: 'ca', name: 'Català' },
  { locale: 'es', name: 'Español' },
  { locale: 'en', name: 'English' },
]

const ROLE_KEYS = { admin: 'teamRoleAdmin', member: 'teamRoleMember' } as const

const isLocale = (value: string): value is PanelLocale => LANGUAGES.some((language) => language.locale === value)

/** The field a refusal names, when it is one of `paths`. */
const fieldOf = (failure: unknown, paths: readonly string[]): PanelFieldError | null =>
  failure instanceof PanelActionError && failure.field && paths.includes(failure.field.path) ? failure.field : null

/**
 * «El meu compte», for owners and members: the profile (name and email), the panel's preferences (language and theme)
 * and the security of the account (a new password, signing out everywhere). The role is shown, never offered: nobody
 * changes their own. A new email or a new password asks for the current password, which the server checks. The server
 * decides every write; its refusal shows here with its message, on the field it names.
 * Every write is built for `data.id`, which the view takes from the signed-in user's session (`AccountView`).
 */
export function AccountScreen({
  actions: given,
  data,
  languageCookie,
  languageSaved,
  loginHref,
  onChanged: givenOnChanged,
  onSignedOut: givenOnSignedOut,
  strings,
  themeToggle,
}: AccountScreenProps): JSX.Element {
  const router = useRouter()
  const actions = useMemo(() => given ?? createAccountActions({ id: data.id, languageCookie }), [given, data.id, languageCookie])
  const onChanged = givenOnChanged ?? (() => router.refresh())
  const onSignedOut = givenOnSignedOut ?? (() => window.location.assign(loginHref))
  return (
    // The theme button names itself in a tooltip, as in the sidebar.
    <TooltipProvider>
      <div className="@container flex flex-col gap-6 px-(--gutter-h) pt-2 pb-12 text-base text-foreground" data-testid="account-screen">
        <ScreenHeader lead={strings.accountLead} title={strings.navAccount} />
        {/* One column at a readable width: a form does not stretch across the screen. */}
        <div className="flex w-full max-w-2xl flex-col gap-4">
          {/* Keyed by what the server stored: after a save and its reload the fields show the engine's values (it trims
              and lower-cases the email), as the sidebar does. A refused save changes nothing, so what was typed stays. */}
          <ProfileCard data={data} key={JSON.stringify([data.name, data.email])} onChanged={onChanged} saveProfile={actions.saveProfile} strings={strings} />
          <PreferencesCard
            language={data.language}
            languageSaved={languageSaved}
            onChanged={onChanged}
            setLanguage={actions.setLanguage}
            strings={strings}
            themeToggle={themeToggle}
          />
          <SecurityCard actions={actions} onSignedOut={onSignedOut} strings={strings} />
        </div>
      </div>
    </TooltipProvider>
  )
}

/** A card of the screen: its level-2 title, one line under it and, optionally, something at the right of the title. */
function AccountCard({ action, children, lead, testId, title }: { action?: ReactNode; children: ReactNode; lead: string; testId: string; title: string }) {
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <BlockTitle>{title}</BlockTitle>
        <CardDescription>{lead}</CardDescription>
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent className="flex flex-col gap-6">{children}</CardContent>
    </Card>
  )
}

function ProfileCard({
  data,
  onChanged,
  saveProfile,
  strings,
}: {
  data: AccountData
  onChanged: () => void
  saveProfile: AccountActions['saveProfile']
  strings: PanelStrings
}): JSX.Element {
  const id = useId()
  const notify = useNotify()
  const [name, setName] = useState(data.name)
  const [email, setEmail] = useState(data.email)
  /** The address the server holds: the one loaded, then the one just saved, until the reload brings it back. */
  const [stored, setStored] = useState(data.email)
  /** The current password, asked for only while the email typed is another address than the stored one. */
  const [current, setCurrent] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<PanelFieldError | null>(null)
  const nameError = fieldError?.path === 'name' ? fieldError.message : null
  const emailError = fieldError?.path === 'email' ? fieldError.message : null
  const currentError = fieldError?.path === 'currentPassword' ? fieldError.message : null
  // As the server compares them: it stores emails trimmed and in lower case.
  const emailChanged = email.trim().toLowerCase() !== stored.toLowerCase()

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError(null)
    if (emailChanged && current === '') {
      setFieldError({ message: strings.accountCurrentPasswordNeeded, path: 'currentPassword' })
      return
    }
    const input = { email: email.trim(), name: name.trim() }
    setBusy(true)
    setFieldError(null)
    try {
      await saveProfile(emailChanged ? { ...input, currentPassword: current } : input)
      setName(input.name)
      setEmail(input.email)
      setStored(input.email)
      setCurrent('')
      notify.success(strings.accountSaved)
      onChanged()
    } catch (failure) {
      // What was typed stays: a refused save loses nothing.
      const field = fieldOf(failure, ['name', 'email', 'currentPassword'])
      if (field) setFieldError(field)
      else setError(messageOf(failure, strings.accountActionFailed))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AccountCard
      action={<Badge variant="secondary">{fill(strings.accountRoleIs, { role: strings[ROLE_KEYS[data.role]] })}</Badge>}
      lead={strings.accountProfileLead}
      testId="account-profile"
      title={strings.accountProfile}
    >
      <form noValidate onSubmit={save}>
        <FieldGroup>
          <Field data-invalid={nameError !== null || undefined}>
            <FieldLabel htmlFor={`${id}-name`}>{strings.accountName}</FieldLabel>
            <Input
              aria-describedby={nameError ? `${id}-name-error` : undefined}
              aria-invalid={nameError !== null || undefined}
              autoComplete="name"
              data-testid="account-name"
              id={`${id}-name`}
              onChange={(event) => setName(event.target.value)}
              value={name}
            />
            {nameError && <FieldError id={`${id}-name-error`}>{nameError}</FieldError>}
          </Field>
          <Field data-invalid={emailError !== null || undefined}>
            <FieldLabel htmlFor={`${id}-email`}>{strings.accountEmail}</FieldLabel>
            <Input
              aria-describedby={emailError ? `${id}-email-hint ${id}-email-error` : `${id}-email-hint`}
              aria-invalid={emailError !== null || undefined}
              autoComplete="email"
              data-testid="account-email"
              id={`${id}-email`}
              onChange={(event) => setEmail(event.target.value)}
              type="email"
              value={email}
            />
            <FieldDescription id={`${id}-email-hint`}>{strings.accountEmailHint}</FieldDescription>
            {emailError && <FieldError id={`${id}-email-error`}>{emailError}</FieldError>}
          </Field>
          {emailChanged && (
            <Field data-invalid={currentError !== null || undefined}>
              <FieldLabel htmlFor={`${id}-current`}>{strings.accountCurrentPassword}</FieldLabel>
              <Input
                aria-describedby={currentError ? `${id}-current-hint ${id}-current-error` : `${id}-current-hint`}
                aria-invalid={currentError !== null || undefined}
                autoComplete="current-password"
                data-testid="account-email-password"
                id={`${id}-current`}
                onChange={(event) => setCurrent(event.target.value)}
                type="password"
                value={current}
              />
              <FieldDescription id={`${id}-current-hint`}>{strings.accountCurrentPasswordForEmail}</FieldDescription>
              {currentError && <FieldError id={`${id}-current-error`}>{currentError}</FieldError>}
            </Field>
          )}
          {error && (
            <Alert data-testid="account-profile-error" variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div>
            <Button data-testid="account-save" disabled={busy} type="submit">
              {strings.accountSave}
            </Button>
          </div>
        </FieldGroup>
      </form>
    </AccountCard>
  )
}

function PreferencesCard({
  language,
  languageSaved,
  onChanged,
  setLanguage,
  strings,
  themeToggle,
}: {
  language: PanelLocale
  languageSaved: Record<PanelLocale, string>
  onChanged: () => void
  setLanguage: AccountActions['setLanguage']
  strings: PanelStrings
  themeToggle: ReactNode
}): JSX.Element {
  const id = useId()
  const notify = useNotify()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function choose(next: string) {
    if (busy || !isLocale(next) || next === language) return
    setBusy(true)
    setError(null)
    try {
      await setLanguage(next)
      // Said in the language just chosen: the panel reloads in it.
      notify.success(languageSaved[next])
      onChanged()
    } catch (failure) {
      setError(messageOf(failure, strings.accountActionFailed))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AccountCard lead={strings.accountPreferencesLead} testId="account-preferences" title={strings.accountPreferences}>
      <div className="flex flex-col gap-3">
        <FieldTitle id={`${id}-language`}>{strings.accountLanguage}</FieldTitle>
        <ToggleGroup
          aria-labelledby={`${id}-language`}
          className="flex-wrap"
          data-testid="account-language"
          disabled={busy}
          onValueChange={(value) => void choose(value)}
          type="single"
          value={language}
          variant="outline"
        >
          {LANGUAGES.map(({ locale, name }) => (
            // The stock "on" tint is lost on a dark card: the chosen language takes the brand's.
            <ToggleGroupItem className="data-[state=on]:bg-primary/15 data-[state=on]:text-primary" key={locale} lang={locale} value={locale}>
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </div>
      <Separator />
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <FieldTitle>{strings.accountAppearance}</FieldTitle>
          <p className="text-sm text-muted-foreground">{strings.accountAppearanceHint}</p>
        </div>
        {themeToggle}
      </div>
    </AccountCard>
  )
}

function SecurityCard({ actions, onSignedOut, strings }: { actions: AccountActions; onSignedOut: () => void; strings: PanelStrings }): JSX.Element {
  const id = useId()
  const notify = useNotify()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  /** A problem with the current password: left empty, or refused by the server. */
  const [currentError, setCurrentError] = useState<string | null>(null)
  /** A problem with the new password, said on its field: caught here (empty, not repeated) or by the server. */
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [repeatError, setRepeatError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError(null)
    const tooShort = next.length < PASSWORD_MIN_LENGTH
    setCurrentError(current === '' ? strings.accountCurrentPasswordNeeded : null)
    setPasswordError(next === '' ? strings.accountPasswordNeeded : tooShort ? fill(strings.accountPasswordTooShort, { min: PASSWORD_MIN_LENGTH }) : null)
    setRepeatError(!tooShort && repeat !== next ? strings.accountPasswordMismatch : null)
    if (current === '' || tooShort || repeat !== next) return
    setBusy(true)
    try {
      await actions.changePassword({ current, next })
      setCurrent('')
      setNext('')
      setRepeat('')
      notify.success(strings.accountPasswordChanged)
    } catch (failure) {
      const field = fieldOf(failure, ['password', 'currentPassword'])
      if (field?.path === 'currentPassword') setCurrentError(field.message)
      else if (field) setPasswordError(field.message)
      else setError(messageOf(failure, strings.accountActionFailed))
    } finally {
      setBusy(false)
    }
  }

  async function signOutEverywhere() {
    if (signingOut) return
    setSigningOut(true)
    setSignOutError(null)
    try {
      await actions.signOutEverywhere()
      onSignedOut()
    } catch (failure) {
      setSignOutError(messageOf(failure, strings.accountActionFailed))
      setSigningOut(false)
    }
  }

  return (
    <AccountCard lead={strings.accountSecurityLead} testId="account-security" title={strings.accountSecurity}>
      <form noValidate onSubmit={changePassword}>
        <FieldGroup>
          <Field data-invalid={currentError !== null || undefined}>
            <FieldLabel htmlFor={`${id}-current`}>{strings.accountCurrentPassword}</FieldLabel>
            <Input
              aria-describedby={currentError ? `${id}-current-error` : undefined}
              aria-invalid={currentError !== null || undefined}
              autoComplete="current-password"
              data-testid="account-current-password"
              id={`${id}-current`}
              onChange={(event) => setCurrent(event.target.value)}
              type="password"
              value={current}
            />
            {currentError && <FieldError id={`${id}-current-error`}>{currentError}</FieldError>}
          </Field>
          <Field data-invalid={passwordError !== null || undefined}>
            <FieldLabel htmlFor={`${id}-password`}>{strings.accountNewPassword}</FieldLabel>
            <Input
              aria-describedby={passwordError ? `${id}-password-hint ${id}-password-error` : `${id}-password-hint`}
              aria-invalid={passwordError !== null || undefined}
              autoComplete="new-password"
              data-testid="account-password"
              id={`${id}-password`}
              onChange={(event) => setNext(event.target.value)}
              type="password"
              value={next}
            />
            <FieldDescription id={`${id}-password-hint`}>{fill(strings.accountPasswordHint, { min: PASSWORD_MIN_LENGTH })}</FieldDescription>
            {passwordError && <FieldError id={`${id}-password-error`}>{passwordError}</FieldError>}
          </Field>
          <Field data-invalid={repeatError !== null || undefined}>
            <FieldLabel htmlFor={`${id}-repeat`}>{strings.accountRepeatPassword}</FieldLabel>
            <Input
              aria-describedby={repeatError ? `${id}-repeat-error` : undefined}
              aria-invalid={repeatError !== null || undefined}
              autoComplete="new-password"
              data-testid="account-password-repeat"
              id={`${id}-repeat`}
              onChange={(event) => setRepeat(event.target.value)}
              type="password"
              value={repeat}
            />
            {repeatError && <FieldError id={`${id}-repeat-error`}>{repeatError}</FieldError>}
          </Field>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {/* The button, and right under it what a new password does not do. */}
          <div className="flex flex-col items-start gap-3">
            <Button data-testid="account-change-password" disabled={busy} type="submit" variant="outline">
              {strings.accountChangePassword}
            </Button>
            <p className="text-sm text-muted-foreground">{fill(strings.accountPasswordOtherDevices, { action: strings.accountSignOutEverywhere })}</p>
          </div>
        </FieldGroup>
      </form>
      <Separator />
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <FieldTitle>{strings.accountSignOutEverywhere}</FieldTitle>
          <p className="text-sm text-muted-foreground">{strings.accountSignOutEverywhereHint}</p>
        </div>
        {signOutError && (
          <Alert variant="destructive">
            <AlertDescription>{signOutError}</AlertDescription>
          </Alert>
        )}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button className="self-start" data-testid="account-sign-out-everywhere" disabled={signingOut} variant="outline">
              <LogOutIcon data-icon="inline-start" />
              {strings.accountSignOutEverywhere}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{strings.accountSignOutEverywhereTitle}</AlertDialogTitle>
              <AlertDialogDescription>{strings.accountSignOutEverywhereBody}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{strings.contactCancel}</AlertDialogCancel>
              <AlertDialogAction data-testid="account-sign-out-everywhere-confirm" onClick={() => void signOutEverywhere()} variant="destructive">
                {strings.accountSignOutEverywhere}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AccountCard>
  )
}
