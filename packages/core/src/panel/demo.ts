import {
  APIError,
  type CollectionAfterChangeHook,
  type CollectionAfterLogoutHook,
  type CollectionBeforeOperationHook,
  type CollectionConfig,
  type Config,
  type Endpoint,
  type GlobalBeforeOperationHook,
  type GlobalConfig,
  type PayloadRequest,
} from 'payload'

import { isSuperAdminUser } from '../access/roles.js'
import { stringsFor } from './i18n/strings.js'

/**
 * Demo mode: one shared, public account on a fictitious site. Whatever a visitor writes the next visitor would see, and
 * whatever they upload would be served from our domain, so visitors only do what leaves no free text and no file
 * behind: move a contact through its states, set its follow-up date, assign it. Everything else is refused on the
 * server with `DemoBlocked`. Off by default; `buildSuburConfig` applies it when the `demo` option resolves to true.
 */

/** The only contact fields a visitor changes in the demo. An update carrying any other key is refused whole. */
export const DEMO_ALLOWED_CONTACT_KEYS = ['status', 'followUpOn', 'assignee'] as const

/** The demo's refusal: a 403 whose message is the panel's `demoBlocked` string in the request's language. */
export class DemoBlocked extends APIError {
  constructor(req: Pick<PayloadRequest, 'i18n'>) {
    super(stringsFor(req.i18n.language).demoBlocked, 403, null, true)
  }
}

/**
 * Operations that write nothing a visitor chooses: reading, and keeping a session (signing in, refreshing it). The
 * names are the ones the engine gives `beforeOperation`: it maps its collection operations onto them first, so reading
 * a version (`findVersions`, `findVersionByID`) arrives as `read`; a global's version reads run no such hook. The
 * operations left out all write: `create`, `update`, `delete`, `restoreVersion`, `forgotPassword`, `resetPassword`,
 * `unlock`. `engineSurface.int.spec.ts` checks these names against the installed engine.
 */
export const DEMO_ALLOWED_OPERATIONS: readonly string[] = ['count', 'countVersions', 'login', 'read', 'readDistinct', 'refresh']
const ALLOWED_OPERATIONS = new Set(DEMO_ALLOWED_OPERATIONS)

/** Set on the request by the guard when a visitor sends the public form: the submission is discarded once created. */
const DISCARD_SUBMISSION = 'demoDiscardSubmission'

/**
 * Whether a visitor is behind the operation. Not restricted: a superadmin, and the local API when nobody outside is
 * behind it, that is without a user (boot, seed, CLI) or with a user but without access control (a seed signing notes).
 * Restricted: every request over REST or GraphQL, including the local calls its hooks and endpoints make with its
 * `req`, and the local API acting for a user under access control, which is how the admin's server functions (copying a
 * locale) and the scheduled-publish job write.
 */
const isRestricted = (req: PayloadRequest, overrideAccess?: boolean): boolean =>
  !isSuperAdminUser(req.user) && !(req.payloadAPI === 'local' && (!req.user || overrideAccess === true))

const isAllowedContactUpdate = (data: unknown): boolean =>
  typeof data === 'object' &&
  data !== null &&
  !Array.isArray(data) &&
  Object.keys(data).every((key) => (DEMO_ALLOWED_CONTACT_KEYS as readonly string[]).includes(key))

const guardCollection = (slug: string): CollectionBeforeOperationHook => {
  const demoGuard: CollectionBeforeOperationHook = ({ args, context, operation, overrideAccess, req }) => {
    if (ALLOWED_OPERATIONS.has(operation) || !isRestricted(req, overrideAccess)) return args
    // The engine types `args` as the union of every operation's arguments; create and update carry `data`.
    const { data } = args as { data?: unknown }
    if (slug === 'contacts' && operation === 'update' && isAllowedContactUpdate(data)) return args
    if (slug === 'form-submissions' && operation === 'create') {
      // The public form answers as always. No contact is opened (the contact hook honours `skipContact`) and the
      // submission itself is deleted in the same request, after the engine has created it.
      context.skipContact = true
      context[DISCARD_SUBMISSION] = true
      return args
    }
    throw new DemoBlocked(req)
  }
  return demoGuard
}

const demoGlobalGuard: GlobalBeforeOperationHook = ({ args, operation, overrideAccess, req }) => {
  if (ALLOWED_OPERATIONS.has(operation) || !isRestricted(req, overrideAccess)) return args
  throw new DemoBlocked(req)
}

/**
 * Signing out everywhere ends the sessions of everyone on the shared account. The engine's sign-out runs no
 * `beforeOperation`, but it runs `afterLogout` before it removes any session, so the refusal is here. Over REST it is
 * the `allSessions=true` query; over GraphQL the hook cannot see the argument, so a visitor's GraphQL sign-out is refused
 * whole (the panel signs out over REST). Signing out of one's own session keeps working.
 *
 * Its limit: the hook receives the request, not the operation's arguments. A server-side caller of the engine's logout
 * operation that passes `allSessions` itself (rather than through the REST query) is not seen; nothing of ours makes
 * that call.
 */
const demoLogoutGuard: CollectionAfterLogoutHook = ({ req }) => {
  if (!isRestricted(req)) return
  if (req.payloadAPI === 'GraphQL' || req.searchParams.get('allSessions') === 'true') throw new DemoBlocked(req)
}

/**
 * Deletes the submission the guard marked, inside the request's transaction, straight through the database adapter: no
 * operation hook runs again (the guard would refuse the delete) and there is no contact or file to clean up.
 */
const demoDiscardSubmission: CollectionAfterChangeHook = async ({ context, doc, operation, req }) => {
  if (operation !== 'create' || !context[DISCARD_SUBMISSION]) return doc
  await req.payload.db.deleteOne({ collection: 'form-submissions', req, where: { id: { equals: doc.id } } })
  return doc
}

/**
 * Our own endpoints that change something (the contact notes, the invitations) write through the local API, so the
 * operation guard alone would not see a visitor behind them: they are refused before they run. Reading endpoints keep
 * working (the health check).
 */
const guardEndpoint = (endpoint: Endpoint): Endpoint => {
  if (endpoint.method === 'get') return endpoint
  const demoGuardedHandler: Endpoint['handler'] = (req) => {
    if (isRestricted(req)) throw new DemoBlocked(req)
    return endpoint.handler(req)
  }
  return { ...endpoint, handler: demoGuardedHandler }
}

const guardEndpoints = <T extends { endpoints?: Endpoint[] | false }>(entity: T): T['endpoints'] =>
  Array.isArray(entity.endpoints) ? entity.endpoints.map(guardEndpoint) : entity.endpoints

const withCollectionGuard = (collection: CollectionConfig): CollectionConfig => {
  const hooks = collection.hooks ?? {}
  return {
    ...collection,
    endpoints: guardEndpoints(collection),
    // The engine appends fields to a collection's own array while sanitizing (the folder field of `media`): a copy keeps
    // that out of the shared module object, which another config built in the same process starts from.
    fields: [...collection.fields],
    hooks: {
      ...hooks,
      ...(collection.slug === 'form-submissions' && { afterChange: [...(hooks.afterChange ?? []), demoDiscardSubmission] }),
      ...(collection.auth && { afterLogout: [demoLogoutGuard, ...(hooks.afterLogout ?? [])] }),
      // First, so no other hook does any work for an operation that is refused.
      beforeOperation: [guardCollection(collection.slug), ...(hooks.beforeOperation ?? [])],
    },
  }
}

const withGlobalGuard = (global: GlobalConfig): GlobalConfig => ({
  ...global,
  endpoints: guardEndpoints(global),
  hooks: { ...global.hooks, beforeOperation: [demoGlobalGuard, ...(global.hooks?.beforeOperation ?? [])] },
})

/**
 * The config with demo mode applied, as a plugin that runs after the others, so it sees their collections too (forms,
 * submissions, redirects). The engine adds its own internal collections (preferences, document locks, jobs) after the
 * plugins: they are not guarded, so the theme switch and opening an editor keep working. The media folders are the
 * exception: the engine creates their collection too, but a folder's name is free text the next visitor would see, so
 * it is guarded through the engine's override hook. Nothing is changed in place: the collection objects are shared with
 * every other config built in the process. There is no outgoing email at all.
 */
export function applyDemoMode<T extends Config>(config: T): T {
  return {
    ...config,
    collections: config.collections?.map(withCollectionGuard),
    email: undefined,
    endpoints: config.endpoints?.map(guardEndpoint),
    folders: config.folders === false
      ? false
      : {
          ...config.folders,
          collectionOverrides: [...(config.folders?.collectionOverrides ?? []), ({ collection }) => withCollectionGuard(collection)],
        },
    globals: config.globals?.map(withGlobalGuard),
    // A refusal is the demo working, not a server error: logged as the engine logs its own 403s, without a stack.
    loggingLevels: { ...config.loggingLevels, DemoBlocked: 'info' },
  }
}
