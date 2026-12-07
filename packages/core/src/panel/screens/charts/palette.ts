// The charts' colours and orders, without the chart library: the screens import these eagerly, the charts lazily.
import type { AgendaSummary, ContactChannel } from '../../data/types.js'
import type { PanelKey } from '../../i18n/strings.js'

/** The one-hue stage scale, light to dark in the funnel's order, and the closed tone for a lost contact (decision E). */
export const STAGE_COLORS = ['var(--chart-stage-1)', 'var(--chart-stage-2)', 'var(--chart-stage-3)', 'var(--chart-stage-4)'] as const
export const CLOSED_COLOR = 'var(--chart-stage-closed)'

/** The axes' tick labels: the muted text token in both themes (the library's own `#666` default stays unreadable on dark). */
export const AXIS_TICK = { fill: 'var(--muted-foreground)' } as const

/** The funnel's stages in order, on the stage scale. */
export const FUNNEL_STAGES: readonly { color: string; key: keyof AgendaSummary['funnel']; label: PanelKey }[] = [
  { color: STAGE_COLORS[0], key: 'received', label: 'summaryStageReceived' },
  { color: STAGE_COLORS[1], key: 'contacted', label: 'summaryStageContacted' },
  { color: STAGE_COLORS[2], key: 'quoted', label: 'summaryStageQuoted' },
  { color: STAGE_COLORS[3], key: 'won', label: 'summaryStageWon' },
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
