// The charts' colours and orders, without the chart library: the screens import these eagerly, the charts lazily.
import type { AgendaSummary, ContactChannel } from '../../data/types.js'
import type { PanelKey } from '../../i18n/strings.js'

/** The funnel's stages in order, on the one-hue stage scale from light to dark (decision E). */
export const FUNNEL_STAGES: readonly { color: string; key: keyof AgendaSummary['funnel']; label: PanelKey }[] = [
  { color: 'var(--chart-stage-1)', key: 'received', label: 'summaryStageReceived' },
  { color: 'var(--chart-stage-2)', key: 'contacted', label: 'summaryStageContacted' },
  { color: 'var(--chart-stage-3)', key: 'quoted', label: 'summaryStageQuoted' },
  { color: 'var(--chart-stage-4)', key: 'won', label: 'summaryStageWon' },
]

/** The channels in a fixed order: the form first, then by how direct the contact is. */
export const CHANNELS: readonly ContactChannel[] = ['form', 'phone', 'whatsapp', 'email', 'other']

/** One categorical colour per channel, the same wherever channels are drawn. Only the flow chart uses them (decision E). */
export const CHANNEL_COLORS: Record<ContactChannel, string> = {
  email: 'var(--chart-4)',
  form: 'var(--chart-1)',
  other: 'var(--chart-5)',
  phone: 'var(--chart-2)',
  whatsapp: 'var(--chart-3)',
}
