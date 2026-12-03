'use client'

import { Trash2Icon, WrenchIcon } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { type JSX, useId, useMemo, useRef, useState } from 'react'

import { createRestActions, messageOf, type TeamActions } from '../client/actions.js'
import type { InviteResult, TeamData } from '../data/types.js'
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
import { Badge } from '../ui/badge.js'
import { Button } from '../ui/button.js'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from '../ui/item.js'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '../ui/select.js'
import { InviteDialog, isRole, ResendDialog, type TeamRole } from './InviteDialog.js'
import { ScreenHeader } from './ScreenHeader.js'
import { useKeepFocus } from './useKeepFocus.js'

export type TeamScreenProps = {
  /** The writes; the browser's REST client by default. */
  actions?: TeamActions
  data: TeamData
  /** After a successful write; reloads the server data by default. */
  onChanged?: () => void
  strings: PanelStrings
}

type Member = TeamData['members'][number]

const ROLE_KEYS = { admin: 'teamRoleAdmin', member: 'teamRoleMember' } as const

/**
 * «Equip»: who can sign in, inviting someone, and for everyone but yourself changing the role, a new link and removing
 * them. The server's team rules decide (an owner keeps their own role, the last owner stays); their message shows here.
 * The agency's own account is never listed: only one fixed row says the site has maintenance access.
 */
export function TeamScreen({ actions: given, data, onChanged: givenOnChanged, strings }: TeamScreenProps): JSX.Element {
  const router = useRouter()
  const actions = useMemo(() => given ?? createRestActions().team, [given])
  const onChanged = givenOnChanged ?? (() => router.refresh())
  const [error, setError] = useState<string | null>(null)
  /** Rows with a write in flight: each row waits for its own, never for another's. The ref answers at once, the state draws. */
  const busyRef = useRef(new Set<number>())
  const [busy, setBusy] = useState<ReadonlySet<number>>(() => new Set())
  /** A role chosen on a row, shown until the server data says otherwise (from the role it was chosen over). */
  const [chosen, setChosen] = useState<Record<number, { from: TeamRole; to: TeamRole }>>({})
  const listRef = useRef<HTMLDivElement>(null)

  const markBusy = (id: number, on: boolean) => {
    if (on) busyRef.current.add(id)
    else busyRef.current.delete(id)
    setBusy(new Set(busyRef.current))
  }

  /** One write on one row; on success the server data reloads once, on failure its message shows above the list. */
  async function run(id: number, write: () => Promise<void>): Promise<boolean> {
    if (busyRef.current.has(id)) return false
    markBusy(id, true)
    setError(null)
    try {
      await write()
      onChanged()
      return true
    } catch (failure) {
      setError(messageOf(failure, strings.teamActionFailed))
      return false
    } finally {
      markBusy(id, false)
    }
  }

  const roleOf = (member: Member): TeamRole => {
    const pick = chosen[member.id]
    return pick && pick.from === member.role ? pick.to : member.role
  }

  async function changeRole(member: Member, role: TeamRole) {
    if (role === roleOf(member)) return
    setChosen((current) => ({ ...current, [member.id]: { from: member.role, to: role } }))
    const saved = await run(member.id, () => actions.setRole(member.id, role))
    if (!saved)
      setChosen((current) => {
        const { [member.id]: _dropped, ...rest } = current
        return rest
      })
  }

  async function remove(member: Member) {
    // The row goes away with the reload: focus moves to the list rather than being lost with it.
    if (await run(member.id, () => actions.remove(member.id))) listRef.current?.focus()
  }

  return (
    <div className="@container flex flex-col gap-6 px-(--gutter-h) pt-2 pb-12 text-base text-foreground" data-testid="team-screen">
      <ScreenHeader action={<InviteDialog invite={actions.invite} onInvited={onChanged} strings={strings} />} lead={strings.teamLead} title={strings.navTeam} />

      {error && (
        <Alert data-testid="team-error" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <ItemGroup aria-label={strings.teamListLabel} className="rounded-xl border bg-card outline-none" ref={listRef} tabIndex={-1}>
        {data.members.map((member, index) => (
          <MemberRow
            busy={busy.has(member.id)}
            canResend={data.canResend}
            first={index === 0}
            key={member.id}
            member={member}
            onChangeRole={(role) => void changeRole(member, role)}
            onRemove={() => void remove(member)}
            onResend={() => actions.resend(member.id)}
            role={roleOf(member)}
            strings={strings}
          />
        ))}
        {data.hasMaintenanceAccess && (
          <div role="listitem">
            {data.members.length > 0 && <ItemSeparator />}
            <Item data-testid="team-maintenance" size="sm">
              <ItemMedia variant="icon">
                <WrenchIcon />
              </ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle>{strings.teamMaintenance}</ItemTitle>
                <ItemDescription>{strings.teamMaintenanceHint}</ItemDescription>
              </ItemContent>
            </Item>
          </div>
        )}
      </ItemGroup>
    </div>
  )
}

/**
 * One person: name (or a placeholder), email and role; for anyone but yourself, the role menu, a new link and removing.
 * The new link is offered only where it can reach the person (`canResend`): an owner is never shown it.
 */
function MemberRow({
  busy,
  canResend,
  first,
  member,
  onChangeRole,
  onRemove,
  onResend,
  role,
  strings,
}: {
  busy: boolean
  canResend: boolean
  first: boolean
  member: Member
  onChangeRole: (role: TeamRole) => void
  onRemove: () => void
  onResend: () => Promise<InviteResult>
  role: TeamRole
  strings: PanelStrings
}): JSX.Element {
  const emailId = useId()
  const name = member.name || strings.contactNoName
  const roleRef = useRef<HTMLButtonElement>(null)
  /** The row is disabled while its write runs: once done, the focus goes back to the role menu instead of the page. */
  const keepFocus = useKeepFocus(busy)
  return (
    // The separator sits inside the list item: a list holds list items only.
    <div role="listitem">
      {!first && <ItemSeparator />}
      <Item data-testid={`team-member-${member.id}`} size="sm">
        <ItemContent className="min-w-0 flex-[1_1_240px]">
          <ItemTitle className="w-full min-w-0 flex-wrap">
            <span className={member.name ? 'wrap-anywhere' : 'text-muted-foreground'}>{name}</span>
            {member.isSelf && <Badge variant="outline">{strings.teamYou}</Badge>}
          </ItemTitle>
          <ItemDescription className="wrap-anywhere" id={emailId}>
            {member.email}
          </ItemDescription>
        </ItemContent>
        <ItemActions className="flex-wrap">
          {member.isSelf ? (
            <Badge variant="secondary">{strings[ROLE_KEYS[member.role]]}</Badge>
          ) : (
            <>
              <Select
                disabled={busy}
                onValueChange={(value) => {
                  if (!isRole(value)) return
                  keepFocus(roleRef.current)
                  onChangeRole(value)
                }}
                value={role}
              >
                <SelectTrigger aria-describedby={emailId} aria-label={fill(strings.teamRoleOf, { name })} className="w-36" ref={roleRef} size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="admin">{strings.teamRoleAdmin}</SelectItem>
                    <SelectItem value="member">{strings.teamRoleMember}</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              {canResend && <ResendDialog describedBy={emailId} disabled={busy} name={name} onResend={onResend} strings={strings} />}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button aria-describedby={emailId} aria-label={fill(strings.teamRemoveFrom, { name })} disabled={busy} size="icon-sm" variant="ghost">
                    <Trash2Icon />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{fill(strings.teamRemoveTitle, { name })}</AlertDialogTitle>
                    <AlertDialogDescription>{strings.teamRemoveBody}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{strings.contactCancel}</AlertDialogCancel>
                    <AlertDialogAction data-testid="team-remove-confirm" onClick={onRemove} variant="destructive">
                      {strings.teamRemove}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          )}
        </ItemActions>
      </Item>
    </div>
  )
}
