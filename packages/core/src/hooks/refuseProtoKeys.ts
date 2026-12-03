import { APIError, type CollectionBeforeOperationHook, type CollectionConfig, type Config, type GlobalBeforeOperationHook, type GlobalConfig } from 'payload'

const isPlain = (value: object): boolean => {
  const proto: unknown = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/**
 * Whether the data carries its own `__proto__` key, at any depth. Only what a body can hold is walked: plain objects
 * and arrays. Files, dates and the like are not data a request spells out key by key.
 */
export function hasProtoKey(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  if (Array.isArray(value)) return value.some(hasProtoKey)
  if (!isPlain(value)) return false
  if (Object.hasOwn(value, '__proto__')) return true
  return Object.values(value).some(hasProtoKey)
}

/** A body no client of ours ever sends: refused as malformed, in the engine's own plain wording for such errors. */
const refusal = () => new APIError('The request body carries a key that is not allowed.', 400)

/**
 * Refuses any write whose data carries a `__proto__` key. `JSON.parse` keeps that key as an ordinary one, so no guard
 * and no field access sees what is under it. The engine then copies the data key by key (its `deepCopyObjectSimple`,
 * `dist/utilities/deepCopyObject.js` of the installed package), and assigning that key gives the copy a prototype: the
 * operation reads `password`, `email` or any other field from it as if it had been sent in the open, past every rule.
 * It runs for every caller, the local API included: nothing legitimate carries the key.
 */
export const refuseProtoKeys: CollectionBeforeOperationHook = ({ args }) => {
  if (hasProtoKey((args as { data?: unknown }).data)) throw refusal()
  return args
}

const refuseGlobalProtoKeys: GlobalBeforeOperationHook = ({ args }) => {
  if (hasProtoKey((args as { data?: unknown }).data)) throw refusal()
  return args
}

const withCollectionGuard = (collection: CollectionConfig): CollectionConfig => ({
  ...collection,
  // The engine appends fields to a collection's own array while sanitizing: a copy keeps that out of the shared module
  // object, which another config built in the same process starts from.
  fields: [...collection.fields],
  hooks: { ...collection.hooks, beforeOperation: [refuseProtoKeys, ...(collection.hooks?.beforeOperation ?? [])] },
})

const withGlobalGuard = (global: GlobalConfig): GlobalConfig => ({
  ...global,
  hooks: { ...global.hooks, beforeOperation: [refuseGlobalProtoKeys, ...(global.hooks?.beforeOperation ?? [])] },
})

/**
 * The guard on every collection and global, as a plugin that runs after the others so it sees their collections too
 * (forms, submissions, redirects), and on the media folders, which the engine creates itself. The engine's internal
 * collections (preferences, document locks, jobs) come after the plugins and are not guarded: they hold a user's own
 * settings and have no field rules to get past. Nothing is changed in place.
 */
export function guardProtoKeys<T extends Config>(config: T): T {
  return {
    ...config,
    collections: config.collections?.map(withCollectionGuard),
    folders: config.folders === false
      ? false
      : {
          ...config.folders,
          collectionOverrides: [...(config.folders?.collectionOverrides ?? []), ({ collection }) => withCollectionGuard(collection)],
        },
    globals: config.globals?.map(withGlobalGuard),
  }
}
