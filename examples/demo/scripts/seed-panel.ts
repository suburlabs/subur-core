// The demo's client panel (accounts and contacts), after the content seed: `pnpm seed && pnpm seed:panel`.
import config from '@payload-config'
import { getPayload } from 'payload'

import { seedPanel } from '../src/site/seed/panel'

const payload = await getPayload({ config })
await seedPanel(payload)
payload.logger.info('Seed: demo panel accounts and contacts')
process.exit(0)
