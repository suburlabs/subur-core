import { Fragment, type JSX } from 'react'

import type { ServiceData } from '../data/types.js'
import { supportedLocales } from '../../i18n/catalog.js'

/** How the screens name a plan: a product name, the same in every language. */
export const PLAN_NAMES: Record<ServiceData['plan'], string> = { business: 'Business', starter: 'Starter' }

/** How many languages the core's catalog offers: the most a site can have, whatever its plan. */
export const CATALOG_LANGUAGES = Object.keys(supportedLocales).length

/** A language as its own speakers write it (the core's catalog, which imports nothing); an unknown code shows itself. */
export const languageName = (code: string): string =>
  Object.hasOwn(supportedLocales, code) ? supportedLocales[code as keyof typeof supportedLocales].name : code.toUpperCase()

/** The active languages, comma-separated, each written in its own language and marked with it. */
export function LanguageNames({ codes }: { codes: readonly string[] }): JSX.Element {
  return (
    <>
      {codes.map((code, index) => (
        <Fragment key={code}>
          {index > 0 && ', '}
          <span lang={code}>{languageName(code)}</span>
        </Fragment>
      ))}
    </>
  )
}
