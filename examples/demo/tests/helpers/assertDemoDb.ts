// Mirrors the rule of `scripts/assert-demo-db.mjs` (that script exits the process when imported, so it cannot be reused):
// the e2e seeds the panel, which deletes every contact, so it only runs against a demo, test or gate database.
export const assertDemoDb = (url = process.env.DATABASE_URL): void => {
  if (!url) throw new Error('demo e2e: DATABASE_URL is missing; refusing to seed.')
  let name: string
  try {
    name = decodeURIComponent(new URL(url).pathname.slice(1))
  } catch {
    // Never echo the URL: it carries the password.
    throw new Error('demo e2e: DATABASE_URL is not a valid URL; refusing to seed.')
  }
  const ok = /^subur_(demo|test|gate)/.test(name) || (process.env.CI === 'true' && name === 'subur')
  if (!ok) throw new Error(`demo e2e: database "${name}" is not allowed (subur_demo*, subur_test*, subur_gate*, or subur with CI=true); refusing to seed.`)
}
