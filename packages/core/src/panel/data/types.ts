/** What an invitation answers: the email went out, or it did not and the owner passes the link on. */
export type InviteResult = { sent: true } | { link: string; sent: false }

export type ContactStatus = 'new' | 'contacted' | 'quoted' | 'won' | 'lost'
export type ContactChannel = 'form' | 'phone' | 'whatsapp' | 'email' | 'other'

/** A person of the team as the screens show them. `name` is empty when the user has none: the screen shows a placeholder. */
export type TeamRef = { id: number; name: string }

export type ContactRow = {
  assignee: TeamRef | null
  channel: ContactChannel
  createdAt: string
  email: string | null
  /** Calendar day `YYYY-MM-DD`, or null. */
  followUpOn: string | null
  id: number
  name: string | null
  phone: string | null
  status: ContactStatus
  subject: string | null
  /** The date of the last history line. */
  waitingSince: string
}

export type ContactDetail = ContactRow & {
  canDelete: boolean
  /** `imported`: the line the upgrade wrote for a request that arrived before contacts existed (`backfillContacts`). */
  history: { at: string; by: string | null; from: ContactStatus | null; imported?: true; to: ContactStatus }[]
  message: string | null
  notes: { author: string | null; body: string; createdAt: string; id: string }[]
}

export type ContactsTab = 'todo' | 'active' | 'closed' | 'all'

export type ContactsData = {
  counts: Record<ContactsTab, number>
  page: number
  query: string
  rows: ContactRow[]
  selected: ContactDetail | null
  tab: ContactsTab
  team: TeamRef[]
  totalPages: number
}

export type HomeData = {
  figures: { active: number; received7d: number; todo: number; visits: { connected: false } }
  latestContacts: ContactRow[]
  recentPages: { href: string; id: number; title: string; updatedAt: string }[]
  /** Null for members. */
  service: { activeLocales: string[]; plan: 'starter' | 'business'; supportEmail: string } | null
  today: ContactRow[]
  userName: string
}

export type ServiceData = {
  activeLocales: string[]
  maxLanguages: number
  plan: 'starter' | 'business'
  supportEmail: string
}

export type TeamData = {
  hasMaintenanceAccess: boolean
  members: { email: string; id: number; isSelf: boolean; name: string; role: 'admin' | 'member' }[]
}
