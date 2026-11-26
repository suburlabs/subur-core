/* eslint-disable @next/next/no-img-element */
import {
  CircleIcon,
  CornerUpRightIcon,
  CreditCardIcon,
  FileTextIcon,
  GlobeIcon,
  HouseIcon,
  ImageIcon,
  InboxIcon,
  InfoIcon,
  LayersIcon,
  LifeBuoyIcon,
  LockIcon,
  LogOutIcon,
  type LucideIcon,
  UserCogIcon,
  UserIcon,
  UsersIcon,
  UsersRoundIcon,
} from 'lucide-react'
import Link from 'next/link'
import type { CSSProperties, JSX, ReactNode } from 'react'

import type { PanelKey, PanelStrings } from '../i18n/strings.js'
import type { PanelGroup, ResolvedSection } from '../sections.js'
import { Alert, AlertTitle } from '../ui/alert.js'
import { Avatar, AvatarFallback } from '../ui/avatar.js'
import {
  Sidebar as SidebarRoot,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
} from '../ui/sidebar.js'
import { ActiveLink } from './ActiveLink.js'

/** No engine imports, so the tests render it with `renderToStaticMarkup`. `PanelNav` feeds it on the engine's screens and,
 *  through the same engine template, on ours. */
export type SidebarProps = {
  demo: boolean
  /** The engine's sign-out route; the sidebar replaces the engine's navigation, which held the only sign-out button. */
  logoutHref: string
  newContacts: number
  sections: ResolvedSection[]
  site: { logoMark: string; name: string }
  strings: PanelStrings
  suburMark: boolean
  /** The light/dark control: a client component bound to the engine's theme, passed in to keep this file engine-free. */
  themeToggle?: ReactNode
  user: { name: string }
}

/** The registry names its icons by string; this explicit map turns them into components (unknown names get a neutral dot). */
const ICONS: Record<string, LucideIcon> = {
  'corner-up-right': CornerUpRightIcon,
  'credit-card': CreditCardIcon,
  'file-text': FileTextIcon,
  globe: GlobeIcon,
  home: HouseIcon,
  image: ImageIcon,
  inbox: InboxIcon,
  layers: LayersIcon,
  'life-buoy': LifeBuoyIcon,
  user: UserIcon,
  'user-cog': UserCogIcon,
  users: UsersIcon,
  'users-round': UsersRoundIcon,
}

const GROUP_LABELS: Partial<Record<PanelGroup, PanelKey>> = {
  clients: 'groupClients',
  content: 'groupContent',
  operator: 'groupOperator',
  service: 'groupService',
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('')

/** Sections by group, in registry order. */
function groupsOf(sections: ResolvedSection[]): Array<[PanelGroup, ResolvedSection[]]> {
  const groups = new Map<PanelGroup, ResolvedSection[]>()
  for (const section of sections) groups.set(section.group, [...(groups.get(section.group) ?? []), section])
  return [...groups]
}

function Item({ newContacts, section, strings }: { newContacts: number; section: ResolvedSection; strings: PanelStrings }) {
  const Icon = ICONS[section.icon] ?? CircleIcon
  const label = strings[section.labelKey]
  if (section.locked) {
    return (
      <SidebarMenuItem>
        <SidebarMenuButton disabled size="lg">
          <Icon />
          <span className="grid flex-1 text-left leading-tight">
            <span className="truncate">{label}</span>
            <span className="truncate text-xs text-muted-foreground">{strings.locked}</span>
          </span>
          <LockIcon />
        </SidebarMenuButton>
      </SidebarMenuItem>
    )
  }
  const count = section.badge === 'newContacts' ? newContacts : 0
  return (
    <SidebarMenuItem>
      <ActiveLink exact={section.href === '/admin'} href={section.href}>
        <Icon />
        <span>{label}</span>
      </ActiveLink>
      {count > 0 && <SidebarMenuBadge>{count}</SidebarMenuBadge>}
    </SidebarMenuItem>
  )
}

function Menu({ items, newContacts, strings }: { items: ResolvedSection[]; newContacts: number; strings: PanelStrings }) {
  return (
    <SidebarMenu>
      {items.map((section) => (
        <Item key={section.id} newContacts={newContacts} section={section} strings={strings} />
      ))}
    </SidebarMenu>
  )
}

export function Sidebar({ demo, logoutHref, newContacts, sections, site, strings, suburMark, themeToggle, user }: SidebarProps): JSX.Element {
  const account = sections.filter((section) => section.group === 'account')
  const accountLink = account.find((section) => section.id === 'account')
  const accountItems = account.filter((section) => section !== accountLink)

  return (
    // The width is the engine's navigation column, which holds the sidebar; `data-panel` scopes the panel's reset.
    <SidebarProvider className="h-full min-h-0" data-panel="" style={{ '--sidebar-width': 'var(--nav-width)' } as CSSProperties}>
      <SidebarRoot collapsible="none" data-testid="panel-sidebar">
        {/* The header band lines up with the engine's: its menu button sits in the gutter left of the client's name. */}
        <SidebarHeader className="h-(--app-header-height) justify-center pl-(--gutter-h)">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild size="lg">
                <Link href="/admin">
                  <img alt="" className="size-8 rounded-md" height={32} src={site.logoMark} width={32} />
                  <span className="truncate font-semibold">{site.name}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <nav aria-label={strings.navLabel} className="flex min-h-0 flex-1 flex-col">
          <SidebarContent>
            {demo && (
              <SidebarGroup>
                <Alert role="note">
                  <InfoIcon />
                  <AlertTitle>{strings.demoNotice}</AlertTitle>
                </Alert>
              </SidebarGroup>
            )}
            {groupsOf(sections.filter((section) => section.group !== 'account')).map(([group, items]) => {
              const labelKey = GROUP_LABELS[group]
              return (
                <SidebarGroup key={group}>
                  {labelKey && <SidebarGroupLabel>{strings[labelKey]}</SidebarGroupLabel>}
                  <SidebarGroupContent>
                    <Menu items={items} newContacts={newContacts} strings={strings} />
                  </SidebarGroupContent>
                </SidebarGroup>
              )
            })}
          </SidebarContent>
        </nav>

        <SidebarSeparator className="mx-0" />
        <SidebarFooter>
          {accountItems.length > 0 && <Menu items={accountItems} newContacts={newContacts} strings={strings} />}
          {accountLink && (
            <SidebarMenu>
              <SidebarMenuItem>
                <ActiveLink exact={false} href={accountLink.href} size="lg">
                  <Avatar className="size-8">
                    <AvatarFallback>{initials(user.name)}</AvatarFallback>
                  </Avatar>
                  <span className="grid flex-1 text-left leading-tight">
                    <span className="truncate font-medium">{user.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{strings[accountLink.labelKey]}</span>
                  </span>
                </ActiveLink>
              </SidebarMenuItem>
            </SidebarMenu>
          )}
          <SidebarMenu>
            <SidebarMenuItem>
              {/* A full navigation: the engine's sign-out screen signs out on mount, so it is never prefetched. */}
              <SidebarMenuButton asChild>
                <a data-testid="panel-logout" href={logoutHref}>
                  <LogOutIcon />
                  <span>{strings.navLogout}</span>
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          {themeToggle}
          {suburMark && (
            <p className="flex items-baseline gap-2 px-2 pb-1">
              <span className="font-wordmark text-xl leading-none text-sidebar-primary">Subur</span>
              <span className="text-xs text-muted-foreground">{strings.clientPanel}</span>
            </p>
          )}
        </SidebarFooter>
      </SidebarRoot>
    </SidebarProvider>
  )
}
