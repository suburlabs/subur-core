// Fixed, invented data for testing the screens without a database. Nobody here exists.
import type {
  ActivityItem,
  AgendaSummary,
  BoardData,
  CalendarData,
  ContactDetail,
  ContactRow,
  ContactsData,
  HomeData,
  ServiceData,
  StatusCounts,
  TeamData,
  TeamRef,
  WebFigures,
} from './types.js'

const ada: TeamRef = { id: 1, name: 'Ada Prova' }
const berta: TeamRef = { id: 2, name: 'Berta Exemple' }

const row = (id: number, rest: Partial<ContactRow> = {}): ContactRow => ({
  assignee: null,
  channel: 'form',
  createdAt: '2026-01-12T09:00:00.000Z',
  email: `contacte${id}@prova.example`,
  followUpOn: null,
  id,
  name: `Contacte ${id}`,
  phone: null,
  status: 'new',
  subject: null,
  waitingSince: '2026-01-12T09:00:00.000Z',
  ...rest,
})

/** A message long enough to test wrapping and truncation. */
const LONG_MESSAGE = `${'Bon dia, voldria saber si podeu fer-me un pressupost per a una reforma completa. '.repeat(24)}Gràcies.`

/** One contact for every status, with and without a name, assigned and not. */
const contactRows: ContactRow[] = [
  row(1, { channel: 'form', name: 'Carla Mostra', subject: 'Pressupost de reforma' }),
  row(2, { channel: 'phone', name: null, phone: '+34 600 000 002', email: null }),
  row(3, {
    assignee: ada,
    channel: 'whatsapp',
    followUpOn: '2026-01-15',
    status: 'contacted',
    subject: 'Visita al local',
    waitingSince: '2026-01-13T10:30:00.000Z',
  }),
  row(4, { channel: 'email', status: 'quoted', waitingSince: '2026-01-10T16:00:00.000Z' }),
  row(5, { assignee: berta, status: 'won', waitingSince: '2026-01-09T08:15:00.000Z' }),
  row(6, { channel: 'other', status: 'lost', waitingSince: '2026-01-08T12:00:00.000Z' }),
]

const detailOf = (contact: ContactRow, rest: Partial<ContactDetail> = {}): ContactDetail => ({
  ...contact,
  canDelete: true,
  history: [{ at: contact.createdAt, by: null, from: null, to: 'new' }],
  message: 'Bon dia, voldria més informació.',
  notes: [],
  ...rest,
})

const longDetail = detailOf(contactRows[2] as ContactRow, {
  history: [
    { at: '2026-01-12T09:00:00.000Z', by: null, from: null, to: 'new' },
    { at: '2026-01-13T10:30:00.000Z', by: 'Ada Prova', from: 'new', to: 'contacted' },
  ],
  message: LONG_MESSAGE,
  notes: [
    { author: 'Ada Prova', body: 'Trucada feta, demana pressupost.', createdAt: '2026-01-13T10:40:00.000Z', id: 'n1' },
    { author: 'Subur', body: 'Revisat des de l’agència.', createdAt: '2026-01-14T08:00:00.000Z', id: 'n2' },
  ],
})

export const emptyContacts: ContactsData = {
  counts: { active: 0, all: 0, closed: 0, todo: 0 },
  page: 1,
  query: '',
  rows: [],
  selected: null,
  tab: 'todo',
  team: [ada, berta],
  totalPages: 1,
}

export const fullContacts: ContactsData = {
  counts: { active: 2, all: 6, closed: 2, todo: 2 },
  page: 1,
  query: '',
  rows: contactRows,
  selected: longDetail,
  tab: 'all',
  team: [ada, berta],
  totalPages: 1,
}

/** The board: the six contacts above in their columns, the newest first. */
export const fullBoard: BoardData = {
  closedWindowDays: 90,
  columns: {
    contacted: contactRows.filter((r) => r.status === 'contacted'),
    lost: contactRows.filter((r) => r.status === 'lost'),
    new: contactRows.filter((r) => r.status === 'new'),
    quoted: contactRows.filter((r) => r.status === 'quoted'),
    won: contactRows.filter((r) => r.status === 'won'),
  },
  team: [ada, berta],
  truncated: false,
}

/** January 2026: two follow-ups in the grid (one on the 15th, one on the first Monday drawn) and one open contact without. */
export const fullCalendar: CalendarData = {
  events: [
    contactRows[2] as ContactRow,
    row(7, { channel: 'phone', followUpOn: '2025-12-29', name: 'Dídac Exemple', status: 'quoted', subject: 'Canvi de finestres' }),
  ],
  month: '2026-01',
  undated: [contactRows[3] as ContactRow],
  undatedTotal: 1,
}

export const webDisconnected: WebFigures = { state: 'disconnected' }
export const webUnavailable: WebFigures = { state: 'unavailable' }

const dailyVisitors = [52, 61, 48, 70, 66, 41, 38, 55, 63, 59, 72, 68, 44, 40, 57, 64, 60, 75, 69, 47, 43, 58, 66, 62, 78, 71, 49, 45]

export const webOk: Extract<WebFigures, { state: 'ok' }> = {
  bounceRate: { current: 41.5, previous: 44.2 },
  daily: dailyVisitors.map((visitors, i) => ({ day: new Date(Date.UTC(2025, 11, 19 + i)).toISOString().slice(0, 10), visitors })),
  // The series ends on 15 January, the day the screen tests run on.
  lastDayInProgress: true,
  pageviews: { current: 3120, previous: 2860 },
  periodDays: 28,
  sample: false,
  state: 'ok',
  visitors: { current: dailyVisitors.reduce((sum, n) => sum + n, 0), previous: 1480 },
}

/** The first period of a site: there is nothing to compare with. */
export const webOkNoPrevious: Extract<WebFigures, { state: 'ok' }> = {
  ...webOk,
  bounceRate: { current: 41.5, previous: null },
  pageviews: { current: 3120, previous: null },
  visitors: { ...webOk.visitors, previous: null },
}

const noStatus: StatusCounts = { contacted: 0, lost: 0, new: 0, quoted: 0, won: 0 }

const activityFixture: ActivityItem[] = [
  { at: '2026-01-14T09:30:00.000Z', by: null, channel: 'form', contactId: 1, contactName: 'Carla Mostra', kind: 'arrived' },
  { at: '2026-01-13T10:30:00.000Z', by: 'Ada Prova', contactId: 3, contactName: null, from: 'new', kind: 'moved', to: 'contacted' },
  { at: '2026-01-12T16:00:00.000Z', by: 'Berta Exemple', contactId: 5, contactName: 'Contacte 5', from: 'quoted', kind: 'moved', to: 'won' },
]

export const emptySummary: AgendaSummary = {
  activity: [],
  byChannel: { email: 0, form: 0, other: 0, phone: 0, whatsapp: 0 },
  byStatus: noStatus,
  figures: {
    active: 0,
    dueToday: 0,
    oldestTodoDay: null,
    received7d: { current: 0, previous: 0 },
    todo: 0,
    won90d: { closed: 0, won: 0 },
  },
  flows: null,
  response: { answered: 0, medianHours: null, unanswered: 0, withinDay: 0 },
  funnel: { contacted: 0, quoted: 0, received: 0, won: 0 },
  weekly: Array.from({ length: 12 }, (_, i) => ({
    count: 0,
    inProgress: i === 11,
    weekStart: new Date(Date.UTC(2025, 9, 27 + 7 * i)).toISOString().slice(0, 10),
  })),
}

export const fullSummary: AgendaSummary = {
  activity: activityFixture,
  byChannel: { email: 3, form: 14, other: 1, phone: 6, whatsapp: 4 },
  byStatus: { contacted: 5, lost: 4, new: 6, quoted: 3, won: 10 },
  figures: {
    active: 8,
    dueToday: 5,
    oldestTodoDay: '2026-01-09',
    received7d: { current: 6, previous: 4 },
    todo: 6,
    won90d: { closed: 14, won: 10 },
  },
  flows: [
    { channel: 'form', count: 6, status: 'won' },
    { channel: 'form', count: 5, status: 'new' },
    { channel: 'form', count: 3, status: 'lost' },
    { channel: 'phone', count: 4, status: 'won' },
    { channel: 'phone', count: 2, status: 'contacted' },
    { channel: 'whatsapp', count: 4, status: 'quoted' },
    { channel: 'email', count: 3, status: 'contacted' },
    { channel: 'other', count: 1, status: 'lost' },
  ],
  response: { answered: 11, medianHours: 5.5, unanswered: 3, withinDay: 9 },
  funnel: { contacted: 20, quoted: 13, received: 28, won: 10 },
  weekly: emptySummary.weekly.map((week, i) => ({ ...week, count: [1, 0, 2, 3, 1, 2, 4, 3, 2, 5, 3, 2][i] ?? 0 })),
}

export const emptyHome: HomeData = {
  activity: [],
  byStatus: noStatus,
  contacts: { received28d: 0, todo: 0, viaForm28d: 0 },
  recentPages: [],
  today: [],
  todayTotal: 0,
  userName: 'Ada Prova',
  web: webDisconnected,
}

export const fullHome: HomeData = {
  activity: activityFixture,
  byStatus: { contacted: 1, lost: 1, new: 2, quoted: 1, won: 1 },
  contacts: { received28d: 6, todo: 2, viaForm28d: 3 },
  recentPages: [
    { href: '/admin/collections/pages/1', id: 1, title: 'Inici', updatedAt: '2026-01-14T09:00:00.000Z' },
    { href: '/admin/collections/pages/2', id: 2, title: 'Serveis', updatedAt: '2026-01-13T17:20:00.000Z' },
  ],
  today: contactRows.slice(0, 3),
  todayTotal: 3,
  userName: 'Ada Prova',
  web: webOk,
}

/** The same home as another member of the team sees it. */
export const memberHome: HomeData = { ...fullHome, userName: 'Berta Exemple' }

export const serviceFixture: ServiceData = {
  activeLocales: ['ca', 'es'],
  maxLanguages: 3,
  plan: 'business',
  supportEmail: 'suport@prova.example',
}

export const teamFixture: TeamData = {
  hasMaintenanceAccess: true,
  members: [
    { email: 'ada@prova.example', id: 1, isSelf: true, name: 'Ada Prova', role: 'admin' },
    { email: 'berta@prova.example', id: 2, isSelf: false, name: 'Berta Exemple', role: 'member' },
    { email: 'cesc@prova.example', id: 3, isSelf: false, name: '', role: 'member' },
  ],
}
