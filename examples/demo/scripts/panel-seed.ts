import type { flushSiteCacheAfterSeed } from '@suburlabs/core/seed'
import type { Contact, User } from '@suburlabs/core/types'

// The client panel of the public demo: two accounts and a dozen contacts of «Reformes Exemple», a business that does not
// exist. Every person here is invented and says so by name, and every address is on a reserved `.example` domain. The
// demo runs with `SUBUR_DEMO=1`: visitors move contacts on, set follow-ups and assign them, and nothing else is saved.

/** The engine's instance, as the core seed takes it: this file lives in `scripts/`, outside the client-shaped `src/site/`, and imports only from the package. */
type BasePayload = Parameters<typeof flushSiteCacheAfterSeed>[0]

type DemoRole = 'admin' | 'member'
type DemoUser = { email: string; name: string; role: DemoRole; password: string }

/** The shared public accounts of the demo (owner and team member). The password is public on purpose: it is a demo. */
export const demoUsers: DemoUser[] = [
  { email: 'propietari@demo.example', name: 'Laia Propietària', role: 'admin', password: 'reformes-exemple-demo' },
  { email: 'equip@demo.example', name: 'Pau Equip', role: 'member', password: 'reformes-exemple-demo' },
]

type Who = 'owner' | 'team'
type DemoContact = Pick<Contact, 'channel' | 'email' | 'message' | 'name' | 'phone' | 'status' | 'subject'> & {
  assignee?: Who
  /** Days from today (in Madrid) of the follow-up: 0 is today, negative is overdue. */
  followUpInDays?: number
  notes?: { body: string; by: Who }[]
}

/** The order a contact moves through before reaching its status: the seed walks it, so the history reads as it would. */
const PATH: Record<Contact['status'], Contact['status'][]> = {
  contacted: ['contacted'],
  lost: ['contacted', 'lost'],
  new: [],
  quoted: ['contacted', 'quoted'],
  won: ['contacted', 'quoted', 'won'],
}

export const demoContacts: DemoContact[] = [
  {
    channel: 'form',
    email: 'marta.inventada@correu.example',
    message: 'Hola! Voldria canviar la banyera per un plat de dutxa. El bany fa uns 4 m². Quan podríeu venir a veure-ho?',
    name: 'Marta Inventada',
    status: 'new',
    subject: 'Canviar la banyera per un plat de dutxa',
  },
  {
    channel: 'whatsapp',
    message: "L'aixeta de la cuina goteja des de fa dies. És urgent?",
    name: 'Jordi Fictici',
    phone: '+34 600 000 101',
    status: 'new',
    subject: 'Aixeta de la cuina que goteja',
  },
  {
    channel: 'email',
    email: 'nuria.exemple@correu.example',
    message: 'Busquem algú per pintar el menjador i el passadís el mes que ve.',
    name: 'Núria Exemple',
    status: 'new',
    subject: 'Pintar el menjador i el passadís',
  },
  {
    assignee: 'owner',
    channel: 'phone',
    followUpInDays: 0,
    message: 'Vol renovar els mobles de la cuina i el taulell. Té fotos de com ho vol.',
    name: 'Arnau Imaginari',
    notes: [{ body: 'Trucada feta. Li envio pressupost avui mateix.', by: 'owner' }],
    phone: '+34 600 000 102',
    status: 'contacted',
    subject: 'Renovar mobles i taulell de cuina',
  },
  {
    assignee: 'team',
    channel: 'form',
    email: 'clara.suposada@correu.example',
    followUpInDays: 2,
    message: 'Les rajoles de la paret del bany es desenganxen. Ho podeu arreglar?',
    name: 'Clara Suposada',
    notes: [{ body: 'Visita concertada per dijous a les 10.', by: 'team' }],
    status: 'contacted',
    subject: 'Rajoles del bany desenganxades',
  },
  {
    channel: 'other',
    followUpInDays: 5,
    message: "Ens va parar pel carrer: vol saber si fem reformes de terrasses.",
    name: 'Oriol Provisional',
    phone: '+34 600 000 103',
    status: 'contacted',
    subject: 'Reforma de terrassa',
  },
  {
    assignee: 'owner',
    channel: 'email',
    email: 'mireia.ficticia@correu.example',
    followUpInDays: -2,
    message: 'Necessitem canviar totes les finestres del pis, sis en total.',
    name: 'Mireia Fictícia',
    notes: [
      { body: 'Mesures preses. Sis finestres d’alumini.', by: 'team' },
      { body: 'Pressupost enviat. Si no respon, trucar-la.', by: 'owner' },
    ],
    status: 'quoted',
    subject: 'Canvi de finestres',
  },
  {
    assignee: 'team',
    channel: 'whatsapp',
    followUpInDays: 7,
    message: 'Una porta interior que no tanca bé i un endoll que no funciona.',
    name: 'Pere Inventat',
    notes: [{ body: 'Pressupost petit enviat per WhatsApp.', by: 'team' }],
    phone: '+34 600 000 104',
    status: 'quoted',
    subject: 'Porta i endoll',
  },
  {
    assignee: 'owner',
    channel: 'form',
    email: 'anna.exemple@correu.example',
    message: 'Volem fer el bany nou: plat de dutxa, mampara i rajoles.',
    name: 'Anna Exemple',
    notes: [{ body: 'Acceptat. Comencem la setmana vinent.', by: 'owner' }],
    status: 'won',
    subject: 'Bany nou complet',
  },
  {
    assignee: 'team',
    channel: 'phone',
    message: 'Canvi del termo elèctric.',
    name: 'Marc Imaginari',
    phone: '+34 600 000 105',
    status: 'won',
    subject: 'Canvi del termo',
  },
  {
    channel: 'email',
    email: 'laura.suposada@correu.example',
    message: 'Ens podeu fer pressupost per pintar tot el pis?',
    name: 'Laura Suposada',
    notes: [{ body: 'Ha triat una altra empresa més barata.', by: 'owner' }],
    status: 'lost',
    subject: 'Pintar tot el pis',
  },
  {
    channel: 'other',
    message: 'Preguntava per una cuina sencera, però ho ajorna un any.',
    name: 'Joan Fictici',
    phone: '+34 600 000 106',
    status: 'lost',
    subject: 'Cuina sencera',
  },
]

/** The calendar day (`YYYY-MM-DD`) `days` from today in Madrid, as the panel counts days. */
const dayFromToday = (days: number, now = new Date()): string => {
  const today = new Intl.DateTimeFormat('en-CA', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Madrid', year: 'numeric' }).format(now)
  const date = new Date(`${today}T12:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/**
 * Deletes and recreates the demo accounts and every contact. Run after the content seed (`pnpm seed:panel`). The notes
 * and status changes are written as the account behind them, through the local API without access control, so the
 * history and the notes are signed as they would be in use and demo mode does not stand in the way.
 */
export async function seedPanel(payload: BasePayload): Promise<void> {
  await payload.delete({ collection: 'contacts', where: { id: { exists: true } } })
  await payload.delete({ collection: 'users', where: { email: { in: demoUsers.map((user) => user.email) } } })

  const accounts = {} as Record<Who, User & { collection: 'users' }>
  for (const [who, user] of [['owner', demoUsers[0]!], ['team', demoUsers[1]!]] as const) {
    const doc = await payload.create({ collection: 'users', data: user })
    accounts[who] = { ...doc, collection: 'users' }
  }

  for (const { assignee, followUpInDays, notes = [], status, ...fields } of demoContacts) {
    const by = accounts[assignee ?? 'owner']
    const contact = await payload.create({
      collection: 'contacts',
      data: {
        ...fields,
        assignee: assignee ? accounts[assignee].id : null,
        followUpOn: followUpInDays === undefined ? null : `${dayFromToday(followUpInDays)}T12:00:00.000Z`,
        status: 'new',
      },
      user: by,
    })
    for (const next of PATH[status]) await payload.update({ collection: 'contacts', data: { status: next }, id: contact.id, user: by })
    for (const note of notes) {
      await payload.update({ collection: 'contacts', data: { notes: [{ body: note.body }] }, id: contact.id, user: accounts[note.by] })
    }
  }
}
