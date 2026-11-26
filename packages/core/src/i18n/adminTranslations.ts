import { type PanelKey, panelStrings } from '../panel/i18n/strings.js'
import type { SupportedLocale } from './catalog.js'

/**
 * Traduccions pròpies del panell, connectades a `i18n.translations`
 * (`buildSuburConfig`). Dos espais de noms conviuen aquí: `subur` és
 * nostre (les cadenes del panell) i `general` sobreescriu una clau del motor,
 * `general:payloadSettings`, la capçalera de `/admin/account` que anomena
 * el motor pel seu nom en comptes de «Subur». El motor fa un `deepMerge`
 * de les traduccions pròpies sobre les seves
 * (`node_modules/@payloadcms/translations/dist/utilities/init.js`), així que
 * sobreescriure una clau de `general` no esborra la resta de l’espai.
 */

/**
 * Sobreescriptura de `general:payloadSettings` (capçalera de `/admin/account`).
 * Confirmat el text exacte i la clau a
 * `node_modules/@payloadcms/translations/dist/languages/{es,ca,en}.js`.
 */
type GeneralKey = 'payloadSettings'

const generalEs: Record<GeneralKey, string> = {
  payloadSettings: 'Configuración de Subur',
}

const generalCa: Record<GeneralKey, string> = {
  payloadSettings: 'Configuració de Subur',
}

const generalEn: Record<GeneralKey, string> = {
  payloadSettings: 'Subur settings',
}

/**
 * El connector de redireccions (`@payloadcms/plugin-redirects`) porta les seves etiquetes en `en, es, fr, ja, pt, sv`,
 * però no en català: un panell `ca` mostrava les claus nues (`key not found: plugin-redirects:*`). Les claus són les de
 * `node_modules/@payloadcms/plugin-redirects/dist/translations/languages/en.js`; el connector fa un `deepMergeSimple`
 * de les seves traduccions per sota de les de la configuració (`dist/index.js`), així que aquest bloc s'hi afegeix.
 */
type RedirectsKey = 'customUrl' | 'documentToRedirect' | 'fromUrl' | 'internalLink' | 'redirectType' | 'toUrlType'

const redirectsCa: Record<RedirectsKey, string> = {
  customUrl: 'URL personalitzada',
  documentToRedirect: 'Document de destinació',
  fromUrl: 'URL d’origen',
  internalLink: 'Enllaç intern',
  redirectType: 'Tipus de redirecció',
  toUrlType: 'Tipus de destinació',
}

type PanelTranslations = {
  general: Record<GeneralKey, string>
  'plugin-redirects'?: Record<RedirectsKey, string>
  subur: Record<PanelKey, string>
}

export const adminTranslations: Record<SupportedLocale, PanelTranslations> = {
  ca: { general: generalCa, 'plugin-redirects': redirectsCa, subur: panelStrings.ca },
  en: { general: generalEn, subur: panelStrings.en },
  es: { general: generalEs, subur: panelStrings.es },
}
