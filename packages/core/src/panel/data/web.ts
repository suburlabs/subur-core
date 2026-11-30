import { panelOptionsOf } from '../options.js'
import type { PanelContext } from '../views/context.js'
import { PANEL_TIMEZONE, todayIn } from './today.js'
import type { WebFigures } from './types.js'
import { sampleWebFigures } from './webSample.js'

/** What a source of visits answers: the figures of the period, without what the reader works out from the date. */
export type MeasuredWebFigures = Omit<Extract<WebFigures, { state: 'ok' }>, 'lastDayInProgress'>

/**
 * A source's figures with `lastDayInProgress`: true only when the series ends on today's Madrid day. A source that
 * answers up to yesterday has no day in progress, whatever it is.
 */
export function withDayInProgress(figures: MeasuredWebFigures, now: Date): Extract<WebFigures, { state: 'ok' }> {
  const last = figures.daily.at(-1)
  return { ...figures, lastDayInProgress: last !== undefined && last.day === todayIn(PANEL_TIMEZONE, now) }
}

/**
 * The website's visits. A real site has no source yet, so it is `disconnected` (the screens say so and never draw a
 * zero); only the demo gets generated figures, marked as a sample.
 */
export async function getWebFigures(ctx: PanelContext): Promise<WebFigures> {
  return panelOptionsOf(ctx.payload.config).demo ? withDayInProgress(sampleWebFigures(ctx.now), ctx.now) : { state: 'disconnected' }
}
