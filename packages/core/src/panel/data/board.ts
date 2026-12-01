import type { Contact } from '../../types/subur-types.js'
import type { PanelContext } from '../views/context.js'
import { BOARD_CLOSED_DAYS, BOARD_LIMIT } from './constants.js'
import { toRow } from './contacts.js'
import { callerOf, type People, readPeople } from './team.js'
import { addDays, PANEL_TIMEZONE, startOfDay, todayIn } from './today.js'
import type { BoardData, ContactRow, ContactStatus } from './types.js'

export { BOARD_LIMIT } from './constants.js'

/** The most contacts one board reads before narrowing the closed ones down by their history. */
const BOARD_READ_LIMIT = 1000

const OPEN: ContactStatus[] = ['new', 'contacted', 'quoted']
const CLOSED: ContactStatus[] = ['won', 'lost']

/** The Madrid day a closed contact was closed: its latest move into the status it has, or its last change without one. */
function closedOn(doc: Contact): string {
  const closing = (doc.history ?? []).filter((line) => line.to === doc.status).at(-1)
  return todayIn(PANEL_TIMEZONE, new Date(closing?.at ?? doc.updatedAt))
}

/**
 * The agenda's board, read with the caller's access: every open contact and the contacts closed in the last
 * BOARD_CLOSED_DAYS Madrid days (today included), by the day of their latest move into won or lost. Closing a contact
 * writes `updatedAt`, so only the closed ones changed since the window opened are read. Above BOARD_LIMIT cards, the most
 * recent ones and `truncated`.
 */
export async function getBoardData(ctx: PanelContext, peopleRead: Promise<People> = readPeople(ctx.payload)): Promise<BoardData> {
  const closedSince = addDays(todayIn(PANEL_TIMEZONE, ctx.now), -(BOARD_CLOSED_DAYS - 1))
  const [people, found] = await Promise.all([
    peopleRead,
    ctx.payload.find({
      collection: 'contacts',
      depth: 0,
      limit: BOARD_READ_LIMIT,
      overrideAccess: false,
      sort: ['-createdAt', '-id'],
      user: callerOf(ctx),
      where: {
        or: [
          { status: { in: OPEN } },
          { and: [{ status: { in: CLOSED } }, { updatedAt: { greater_than_equal: startOfDay(PANEL_TIMEZONE, closedSince).toISOString() } }] },
        ],
      },
    }),
  ])

  const cards = found.docs.filter((doc) => OPEN.includes(doc.status as ContactStatus) || closedOn(doc) >= closedSince)
  const columns: Record<ContactStatus, ContactRow[]> = { contacted: [], lost: [], new: [], quoted: [], won: [] }
  for (const doc of cards.slice(0, BOARD_LIMIT)) columns[doc.status as ContactStatus].push(toRow(doc, people))

  return {
    closedWindowDays: BOARD_CLOSED_DAYS,
    columns,
    team: people.team,
    truncated: cards.length > BOARD_LIMIT || found.hasNextPage,
  }
}
