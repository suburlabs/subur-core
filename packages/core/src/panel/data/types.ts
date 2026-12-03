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

/** A figure and the same figure for the period before; null when there is nothing to compare with. */
export type Trend = { current: number; previous: number | null }

export type StatusCounts = Record<ContactStatus, number>

/** One thing that happened to a contact. `by` and `contactName` are names to show, never emails; null when unknown. */
export type ActivityItem =
  | { at: string; by: string | null; channel: ContactChannel; contactId: number; contactName: string | null; kind: 'arrived' }
  | { at: string; by: string | null; contactId: number; contactName: string | null; from: ContactStatus; kind: 'moved'; to: ContactStatus }

/** The visits of the website. `disconnected`: no source is connected (never a zero); `unavailable`: there is one and it failed. */
export type WebFigures =
  | { state: 'disconnected' }
  | { state: 'unavailable' }
  | {
      /** Percent, 0 to 100. */
      bounceRate: Trend
      /** The visitors of each Madrid calendar day of the period (`YYYY-MM-DD`), oldest first, one entry per day. */
      daily: { day: string; visitors: number }[]
      /** The last day of `daily` is today in Madrid, so it is still being counted. Set by the reader, not the source. */
      lastDayInProgress: boolean
      pageviews: Trend
      periodDays: 28
      /** Generated figures of the demo, not measured ones. */
      sample: boolean
      state: 'ok'
      visitors: Trend
    }

export type AgendaSummary = {
  activity: ActivityItem[]
  byChannel: Record<ContactChannel, number>
  byStatus: StatusCounts
  figures: {
    active: number
    oldestTodoDay: string | null
    /** Always compared: the seven days before are counted even when they are empty. */
    received7d: { current: number; previous: number }
    todo: number
    won90d: { closed: number; won: number }
  }
  /** Null below SANKEY_MIN contacts in the period. */
  flows: { channel: ContactChannel; count: number; status: ContactStatus }[] | null
  response: { answered: number; medianHours: number | null; unanswered: number; withinDay: number }
  /** Contacts received in the last SUMMARY_WEEKS weeks, by the furthest stage each one reached. */
  funnel: { contacted: number; quoted: number; received: number; won: number }
  weekly: { count: number; inProgress: boolean; weekStart: string }[]
}

/**
 * The agenda's board (decision P): every open contact, and in the won and lost columns only those closed in the last
 * `closedWindowDays` days by their history. Above BOARD_LIMIT cards the most recent ones, with `truncated`.
 */
export type BoardData = { closedWindowDays: 90; columns: Record<ContactStatus, ContactRow[]>; team: TeamRef[]; truncated: boolean }

/**
 * The agenda's calendar for `month` (`YYYY-MM`): `events`, the open contacts with a follow-up inside the visible grid
 * (Monday to Sunday, six weeks); `undated`, the most recent open contacts without one. A closed contact is in neither.
 */
export type CalendarData = {
  events: ContactRow[]
  month: string
  /** The most recent UNDATED_LIMIT open contacts without a follow-up. */
  undated: ContactRow[]
  /** Every open contact without a follow-up, the ones past the limit included. */
  undatedTotal: number
}

export type HomeData = {
  activity: ActivityItem[]
  byStatus: StatusCounts
  contacts: { received28d: number; todo: number; viaForm28d: number }
  recentPages: { href: string; id: number; title: string; updatedAt: string }[]
  /** The first TODAY_LIMIT contacts due today, oldest first. */
  today: ContactRow[]
  /** Every contact due today, the ones past the limit included. */
  todayTotal: number
  userName: string
  web: WebFigures
}

export type ServiceData = {
  activeLocales: string[]
  maxLanguages: number
  plan: 'starter' | 'business'
  supportEmail: string
}

export type TeamData = {
  /** Whether a new link can reach someone already on the team: by email, or handed to the agency. An owner never holds it. */
  canResend: boolean
  hasMaintenanceAccess: boolean
  members: { email: string; id: number; isSelf: boolean; name: string; role: 'admin' | 'member' }[]
}
