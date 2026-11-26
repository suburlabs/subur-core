// Fixed, invented data for testing and previewing the screens without a database. Nobody here exists.
import type { ContactDetail, ContactRow, ContactsData, HomeData, ServiceData, TeamData, TeamRef } from './types.js'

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

export const emptyHome: HomeData = {
  figures: { active: 0, received7d: 0, todo: 0, visits: { connected: false } },
  latestContacts: [],
  recentPages: [],
  service: { activeLocales: ['ca'], plan: 'starter', supportEmail: 'suport@prova.example' },
  today: [],
  userName: 'Ada Prova',
}

export const fullHome: HomeData = {
  figures: { active: 2, received7d: 6, todo: 2, visits: { connected: false } },
  latestContacts: contactRows.slice(0, 5),
  recentPages: [
    { href: '/admin/collections/pages/1', id: 1, title: 'Inici', updatedAt: '2026-01-14T09:00:00.000Z' },
    { href: '/admin/collections/pages/2', id: 2, title: 'Serveis', updatedAt: '2026-01-13T17:20:00.000Z' },
  ],
  service: { activeLocales: ['ca', 'es', 'en'], plan: 'business', supportEmail: 'suport@prova.example' },
  today: contactRows.slice(0, 3),
  userName: 'Ada Prova',
}

/** The same home as a member sees it: no service block. */
export const memberHome: HomeData = { ...fullHome, service: null, userName: 'Berta Exemple' }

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
