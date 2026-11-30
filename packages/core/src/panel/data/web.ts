import { panelOptionsOf } from '../options.js'
import type { PanelContext } from '../views/context.js'
import type { WebFigures } from './types.js'
import { sampleWebFigures } from './webSample.js'

/**
 * The website's visits. A real site has no source yet, so it is `disconnected` (the screens say so and never draw a
 * zero); only the demo gets generated figures, marked as a sample.
 */
export async function getWebFigures(ctx: PanelContext): Promise<WebFigures> {
  return panelOptionsOf(ctx.payload.config).demo ? sampleWebFigures(ctx.now) : { state: 'disconnected' }
}
