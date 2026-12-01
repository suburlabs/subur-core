import { sql } from '@payloadcms/db-postgres'
import type { flushSiteCacheAfterSeed } from '@suburlabs/core/seed'
import type { Contact, User } from '@suburlabs/core/types'

// The client panel of the public demo: two accounts and twenty contacts of «Reformes Exemple», a business that does not
// exist, spread over the last twelve weeks as a real agenda would be. Every person here is invented and says so by name,
// and every address is on a reserved `.example` domain. The demo runs with `SUBUR_DEMO=1`: visitors move contacts on, set
// follow-ups and assign them, and nothing else is saved.

/** The engine's instance, as the core seed takes it: this file lives in `scripts/`, outside the client-shaped `src/site/`, and imports only from the package (and the database adapter's `sql`). */
type BasePayload = Parameters<typeof flushSiteCacheAfterSeed>[0]

type DemoRole = 'admin' | 'member'
type DemoUser = { email: string; name: string; role: DemoRole; password: string }

/** The shared public accounts of the demo (owner and team member). The password is public on purpose: it is a demo. */
export const demoUsers: DemoUser[] = [
  { email: 'propietari@demo.example', name: 'Laia Propietària', role: 'admin', password: 'reformes-exemple-demo' },
  { email: 'equip@demo.example', name: 'Pau Equip', role: 'member', password: 'reformes-exemple-demo' },
]

type Who = 'owner' | 'team'
type Status = Contact['status']
type DemoContact = Pick<Contact, 'channel' | 'email' | 'message' | 'name' | 'phone' | 'subject'> & {
  /**
   * When it arrived, always relative to the moment the seed runs: whole days before today (in Madrid) at a Madrid time of
   * day, or a number of hours ago (for today, so it is never in the future).
   */
  arrived: { at: string; daysAgo: number } | { hoursAgo: number }
  assignee?: Who
  /** Days from today (in Madrid) of the follow-up: 0 is today, negative is overdue. */
  followUpInDays?: number
  /** Each note, some hours after the contact arrived. */
  notes?: { afterHours: number; body: string; by: Who }[]
  /** Its status changes in order, each some hours after the one before (the first, after it arrived). The last is its status. */
  steps?: [Status, number][]
}

/** A contact's status: the last of its steps, or new. */
export const statusOf = (contact: DemoContact): Status => contact.steps?.at(-1)?.[0] ?? 'new'

const DAY_HOURS = 24

export const demoContacts: DemoContact[] = [
  {
    arrived: { hoursAgo: 2 },
    channel: 'form',
    email: 'marta.inventada@correu.example',
    message: 'Hola! Voldria canviar la banyera per un plat de dutxa. El bany fa uns 4 m². Quan podríeu venir a veure-ho?',
    name: 'Marta Inventada',
    subject: 'Canviar la banyera per un plat de dutxa',
  },
  {
    arrived: { at: '19:40', daysAgo: 1 },
    channel: 'whatsapp',
    message: "L'aixeta de la cuina goteja des de fa dies. És urgent?",
    name: 'Jordi Fictici',
    phone: '+34 600 000 101',
    subject: 'Aixeta de la cuina que goteja',
  },
  {
    arrived: { at: '10:30', daysAgo: 2 },
    channel: 'form',
    email: 'biel.imaginari@correu.example',
    message: 'Tenim humitats a la paret del dormitori que dona al pati. Ens ho podeu mirar?',
    name: 'Biel Imaginari',
    subject: 'Humitats al dormitori',
  },
  {
    arrived: { at: '09:15', daysAgo: 4 },
    channel: 'email',
    email: 'nuria.exemple@correu.example',
    message: 'Busquem algú per pintar el menjador i el passadís el mes que ve.',
    name: 'Núria Exemple',
    subject: 'Pintar el menjador i el passadís',
  },
  {
    arrived: { at: '11:05', daysAgo: 6 },
    assignee: 'owner',
    channel: 'phone',
    followUpInDays: 0,
    message: 'Vol renovar els mobles de la cuina i el taulell. Té fotos de com ho vol.',
    name: 'Arnau Imaginari',
    notes: [{ afterHours: 0.5, body: 'Trucada feta. Li envio pressupost avui mateix.', by: 'owner' }],
    phone: '+34 600 000 102',
    steps: [['contacted', 0.4]],
    subject: 'Renovar mobles i taulell de cuina',
  },
  {
    arrived: { at: '08:30', daysAgo: 9 },
    assignee: 'team',
    channel: 'form',
    email: 'clara.suposada@correu.example',
    followUpInDays: 3,
    message: 'Les rajoles de la paret del bany es desenganxen. Ho podeu arreglar?',
    name: 'Clara Suposada',
    notes: [{ afterHours: 3.2, body: 'Visita concertada per dijous a les 10.', by: 'team' }],
    steps: [['contacted', 3]],
    subject: 'Rajoles del bany desenganxades',
  },
  {
    arrived: { at: '12:30', daysAgo: 13 },
    assignee: 'team',
    channel: 'whatsapp',
    followUpInDays: 1,
    message: 'Una porta interior que no tanca bé i un endoll que no funciona.',
    name: 'Pere Inventat',
    notes: [{ afterHours: 49, body: 'Pressupost petit enviat per WhatsApp.', by: 'team' }],
    phone: '+34 600 000 104',
    steps: [['contacted', 1], ['quoted', 2 * DAY_HOURS]],
    subject: 'Porta i endoll',
  },
  {
    arrived: { at: '10:00', daysAgo: 17 },
    assignee: 'owner',
    channel: 'email',
    email: 'mireia.ficticia@correu.example',
    followUpInDays: -2,
    message: 'Necessitem canviar totes les finestres del pis, sis en total.',
    name: 'Mireia Fictícia',
    notes: [
      { afterHours: 30, body: 'Mesures preses. Sis finestres d’alumini.', by: 'team' },
      { afterHours: 101, body: 'Pressupost enviat. Si no respon, trucar-la.', by: 'owner' },
    ],
    steps: [['contacted', 5], ['quoted', 4 * DAY_HOURS]],
    subject: 'Canvi de finestres',
  },
  {
    arrived: { at: '13:50', daysAgo: 20 },
    assignee: 'team',
    channel: 'form',
    email: 'toni.fictici@correu.example',
    followUpInDays: 9,
    message: 'Voldríem tirar un envà per fer la cuina oberta al menjador.',
    name: 'Toni Fictici',
    notes: [
      { afterHours: 41, body: 'Cal mirar si la paret és de càrrega abans de dir res.', by: 'team' },
      { afterHours: 185, body: 'No és de càrrega. Pressupost enviat.', by: 'team' },
    ],
    steps: [['contacted', 40], ['quoted', 6 * DAY_HOURS]],
    subject: 'Cuina oberta al menjador',
  },
  {
    arrived: { at: '18:05', daysAgo: 24 },
    assignee: 'owner',
    channel: 'form',
    email: 'bernat.exemple@correu.example',
    followUpInDays: 6,
    message: 'Volem aïllar la teulada abans de l’hivern. És una casa de dues plantes.',
    name: 'Bernat Exemple',
    notes: [{ afterHours: 128, body: 'Pressupost enviat amb dues opcions d’aïllament.', by: 'owner' }],
    steps: [['contacted', 30], ['quoted', 4 * DAY_HOURS]],
    subject: 'Aïllar la teulada',
  },
  {
    arrived: { at: '20:15', daysAgo: 29 },
    channel: 'whatsapp',
    message: 'Quant costaria posar parquet a tot el pis? Són uns 80 m².',
    name: 'Rosa Inventada',
    notes: [{ afterHours: 270, body: 'Ho farà ella mateixa amb un amic.', by: 'owner' }],
    phone: '+34 600 000 107',
    steps: [['contacted', 1], ['quoted', 2 * DAY_HOURS], ['lost', 9 * DAY_HOURS]],
    subject: 'Parquet a tot el pis',
  },
  {
    arrived: { at: '16:20', daysAgo: 33 },
    assignee: 'team',
    channel: 'phone',
    message: 'Canvi del termo elèctric.',
    name: 'Marc Imaginari',
    phone: '+34 600 000 105',
    steps: [['contacted', 0.2], ['quoted', DAY_HOURS], ['won', 5 * DAY_HOURS]],
    subject: 'Canvi del termo',
  },
  {
    arrived: { at: '09:00', daysAgo: 38 },
    channel: 'form',
    email: 'quim.provisional@correu.example',
    message: 'Una persiana que no puja. Si pot ser, aquesta setmana.',
    name: 'Quim Provisional',
    notes: [{ afterHours: 80, body: 'Ja li ha arreglat un veí.', by: 'owner' }],
    steps: [['contacted', 6], ['lost', 3 * DAY_HOURS]],
    subject: 'Persiana espatllada',
  },
  {
    arrived: { at: '17:00', daysAgo: 41 },
    channel: 'other',
    message: 'Ens va parar pel carrer: vol saber si fem reformes de terrasses.',
    name: 'Oriol Provisional',
    phone: '+34 600 000 103',
    steps: [['contacted', 20]],
    subject: 'Reforma de terrassa',
  },
  {
    arrived: { at: '11:30', daysAgo: 47 },
    channel: 'phone',
    message: 'Vol un pressupost per arrebossar la façana del pati.',
    name: 'Sílvia Suposada',
    phone: '+34 600 000 108',
    steps: [['contacted', 0.1], ['quoted', 2 * DAY_HOURS]],
    subject: 'Façana del pati',
  },
  {
    arrived: { at: '09:45', daysAgo: 52 },
    assignee: 'owner',
    channel: 'form',
    email: 'anna.exemple@correu.example',
    message: 'Volem fer el bany nou: plat de dutxa, mampara i rajoles.',
    name: 'Anna Exemple',
    notes: [{ afterHours: 362, body: 'Acceptat. Comencem la setmana vinent.', by: 'owner' }],
    steps: [['contacted', 2], ['quoted', 6 * DAY_HOURS], ['won', 9 * DAY_HOURS]],
    subject: 'Bany nou complet',
  },
  {
    arrived: { at: '15:10', daysAgo: 55 },
    assignee: 'team',
    channel: 'email',
    email: 'elena.exemple@correu.example',
    message: 'Necessitem pintar el local abans d’obrir la botiga.',
    name: 'Elena Exemple',
    steps: [['contacted', 4], ['quoted', 2 * DAY_HOURS], ['won', 14 * DAY_HOURS]],
    subject: 'Pintar el local',
  },
  {
    arrived: { at: '12:00', daysAgo: 61 },
    channel: 'email',
    email: 'laura.suposada@correu.example',
    message: 'Ens podeu fer pressupost per pintar tot el pis?',
    name: 'Laura Suposada',
    notes: [{ afterHours: 362, body: 'Ha triat una altra empresa més barata.', by: 'owner' }],
    steps: [['contacted', 26], ['quoted', 3 * DAY_HOURS], ['lost', 11 * DAY_HOURS]],
    subject: 'Pintar tot el pis',
  },
  {
    arrived: { at: '18:30', daysAgo: 70 },
    channel: 'other',
    message: 'Vol una cuina sencera, amb els mobles i els electrodomèstics nous.',
    name: 'Joan Fictici',
    phone: '+34 600 000 106',
    steps: [['contacted', 2 * DAY_HOURS], ['quoted', 5 * DAY_HOURS], ['won', 15 * DAY_HOURS]],
    subject: 'Cuina sencera',
  },
  {
    arrived: { at: '10:10', daysAgo: 75 },
    assignee: 'owner',
    channel: 'form',
    email: 'gemma.imaginaria@correu.example',
    message: 'Volem canviar el terra de la cuina i posar-hi rajola porcellànica.',
    name: 'Gemma Imaginària',
    notes: [{ afterHours: 270, body: 'Feina acabada. Molt contenta.', by: 'owner' }],
    steps: [['contacted', 0.75], ['quoted', 3 * DAY_HOURS], ['won', 8 * DAY_HOURS]],
    subject: 'Terra de la cuina',
  },
]

const MADRID = 'Europe/Madrid'
const HOUR_MS = 60 * 60 * 1000

/** The calendar day (`YYYY-MM-DD`) `days` from today in Madrid, as the panel counts days. */
const dayFromToday = (days: number, now: Date): string => {
  const today = new Intl.DateTimeFormat('en-CA', { day: '2-digit', month: '2-digit', timeZone: MADRID, year: 'numeric' }).format(now)
  const date = new Date(`${today}T12:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** The instant of a Madrid wall-clock time (`HH:MM`) on `day`. */
const atMadrid = (day: string, time: string): Date => {
  const guess = Date.parse(`${day}T${time}:00.000Z`)
  const parts = new Intl.DateTimeFormat('en-US', { day: 'numeric', hour: 'numeric', hourCycle: 'h23', minute: 'numeric', month: 'numeric', timeZone: MADRID, year: 'numeric' })
    .formatToParts(new Date(guess))
    .reduce<Record<string, number>>((all, part) => ({ ...all, [part.type]: Number(part.value) }), {})
  const shownAsUtc = Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!)
  return new Date(guess - (shownAsUtc - guess))
}

/**
 * The moments of a contact's life, from `now`: when it arrived, each status change and each note. None is later than a
 * few minutes before `now`, and each change comes after the one before.
 */
export function timelineOf(contact: DemoContact, now: Date): { arrived: Date; notes: Date[]; steps: Date[] } {
  const latest = now.getTime() - 5 * 60 * 1000
  const clamp = (time: number) => new Date(Math.min(time, latest))
  const arrived = clamp(
    'hoursAgo' in contact.arrived ? now.getTime() - contact.arrived.hoursAgo * HOUR_MS : atMadrid(dayFromToday(-contact.arrived.daysAgo, now), contact.arrived.at).getTime(),
  )
  let at = arrived.getTime()
  const steps = (contact.steps ?? []).map(([, afterHours]) => (at = clamp(at + afterHours * HOUR_MS).getTime()))
  return {
    arrived,
    notes: (contact.notes ?? []).map((note) => clamp(arrived.getTime() + note.afterHours * HOUR_MS)),
    steps: steps.map((time) => new Date(time)),
  }
}

type Execute = { drizzle: { execute: (query: ReturnType<typeof sql>) => Promise<unknown> } }

/**
 * Deletes and recreates the demo accounts and every contact. Run after the content seed (`pnpm seed:panel`). The notes
 * and status changes are written as the account behind them, through the local API without access control, so the
 * history and the notes are signed as they would be in use and demo mode does not stand in the way.
 *
 * That path dates every row at the moment it runs, so the contacts are then dated by their own life (`timelineOf`), from
 * `now`: the arrival (`created_at`), each history line, each note and the last change (`updated_at`) are written straight
 * to their rows with SQL, by the ids the local API returned. Nothing else is touched.
 */
export async function seedPanel(payload: BasePayload, now = new Date()): Promise<void> {
  await payload.delete({ collection: 'contacts', where: { id: { exists: true } } })
  await payload.delete({ collection: 'users', where: { email: { in: demoUsers.map((user) => user.email) } } })

  const accounts = {} as Record<Who, User & { collection: 'users' }>
  for (const [who, user] of [['owner', demoUsers[0]!], ['team', demoUsers[1]!]] as const) {
    const doc = await payload.create({ collection: 'users', data: user })
    accounts[who] = { ...doc, collection: 'users' }
  }

  const { drizzle } = payload.db as unknown as Execute
  for (const contact of demoContacts) {
    const { arrived: _arrived, assignee, followUpInDays, notes = [], steps = [], ...fields } = contact
    const by = accounts[assignee ?? 'owner']
    const created = await payload.create({
      collection: 'contacts',
      data: {
        ...fields,
        assignee: assignee ? accounts[assignee].id : null,
        followUpOn: followUpInDays === undefined ? null : `${dayFromToday(followUpInDays, now)}T12:00:00.000Z`,
        status: 'new',
      },
      user: by,
    })
    for (const [next] of steps) await payload.update({ collection: 'contacts', data: { status: next }, id: created.id, user: by })
    for (const note of notes) {
      await payload.update({ collection: 'contacts', data: { notes: [{ body: note.body }] }, id: created.id, user: accounts[note.by] })
    }

    const stored = await payload.findByID({ collection: 'contacts', depth: 0, id: created.id })
    const times = timelineOf(contact, now)
    const history = [times.arrived, ...times.steps]
    const lastChange = new Date(Math.max(...history.map(Number), ...times.notes.map(Number)))
    await drizzle.execute(sql`UPDATE contacts SET created_at = ${times.arrived.toISOString()}, updated_at = ${lastChange.toISOString()} WHERE id = ${created.id}`)
    for (const [index, row] of (stored.history ?? []).entries()) {
      await drizzle.execute(sql`UPDATE contacts_history SET at = ${history[index]!.toISOString()} WHERE id = ${row.id!}`)
    }
    for (const [index, row] of (stored.notes ?? []).entries()) {
      await drizzle.execute(sql`UPDATE contacts_notes SET created_at = ${times.notes[index]!.toISOString()} WHERE id = ${row.id!}`)
    }
  }
}
