import type { CollectionAfterChangeHook } from 'payload'

import { isLocale } from '../../i18n/config.js'
import type { Form, FormSubmission } from '../../types/subur-types.js'

export type FormFieldDef = { blockType: string; name: string; label?: string | null }
export type ContactDraft = { name: string | null; email: string | null; phone: string | null; message: string | null }

/**
 * A text field whose name starts like this is the phone, never the name. Field names are identifiers the editor
 * writes in the site's language (`telefon`, `telefono`, `phone`, `mobil`, `movil`). `backfill.ts` applied this rule in
 * SQL for the migration that opened contacts for older submissions; that file is frozen with the migration, and the
 * test that compares both on the same data records what the migration did. A later change here is not repeated there.
 */
const PHONE_NAME = /^(tel|phone|mobil|movil)/i

const clean = (value: null | string | undefined): null | string => {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

/**
 * The contact's identity from a form submission. Recognition goes by block type, because the field names differ from
 * one language to another:
 * - email: the first `email` field;
 * - phone: the first `text` field whose name looks like a phone (`PHONE_NAME`);
 * - name: the first other `text` field;
 * - message: the first `textarea`, followed by one `label: value` line per remaining submitted value, in submission
 *   order. Checkboxes (the privacy consent) are left out; a value whose field is no longer in the form keeps its name
 *   as the label.
 *
 * Values are trimmed and empty ones count as missing.
 */
export function contactFromSubmission(fields: FormFieldDef[], data: { field: string; value: string }[]): ContactDraft {
  const valueOf = (field: FormFieldDef | undefined) =>
    field ? clean(data.find((entry) => entry.field === field.name)?.value) : null
  const defOf = (name: string) => fields.find((field) => field.name === name)

  const email = fields.find((field) => field.blockType === 'email')
  const phone = fields.find((field) => field.blockType === 'text' && PHONE_NAME.test(field.name))
  const name = fields.find((field) => field.blockType === 'text' && !PHONE_NAME.test(field.name))
  const message = fields.find((field) => field.blockType === 'textarea')
  const used = new Set([email, phone, name, message].flatMap((field) => (field ? [field.name] : [])))

  const lines = data.flatMap((entry) => {
    const def = defOf(entry.field)
    const value = clean(entry.value)
    if (used.has(entry.field) || def?.blockType === 'checkbox' || !value) return []
    return [`${clean(def?.label) ?? entry.field}: ${value}`]
  })

  return {
    email: valueOf(email),
    message: [valueOf(message), ...lines].filter(Boolean).join('\n') || null,
    name: valueOf(name),
    phone: valueOf(phone),
  }
}

/** The named fields of a form (the `message` block, a rich text shown in the form, has no name and no value). */
export const formFieldsOf = (form: Pick<Form, 'fields'>): FormFieldDef[] =>
  (form.fields ?? []).flatMap((block) =>
    'name' in block && typeof block.name === 'string'
      ? [{ blockType: block.blockType, label: block.label ?? null, name: block.name }]
      : [],
  )

/**
 * Every new form submission opens a contact (`channel: 'form'`, `status: 'new'`) linked to it, in the same
 * transaction. `context.skipContact` turns this off: demo mode sets it for a visitor's submission (which it discards),
 * and the tests use it to make submissions without a contact.
 *
 * The form is read in the default language without fallback, as `backfillContacts` does in SQL, so both produce the
 * same labels. It is read without `req` on purpose: passing a language with `req` would change the language of the
 * whole request. Forms are edited long before anyone submits them, so the committed version is the one to read.
 */
export const createContactFromSubmission: CollectionAfterChangeHook<FormSubmission> = async ({
  context,
  doc,
  operation,
  req,
}) => {
  if (operation !== 'create' || context.skipContact) return doc

  const { localization } = req.payload.config
  const defaultLocale = localization ? localization.defaultLocale : undefined
  const form = await req.payload.findByID({
    collection: 'forms',
    depth: 0,
    fallbackLocale: false,
    id: typeof doc.form === 'object' ? doc.form.id : doc.form,
    locale: defaultLocale && isLocale(defaultLocale) ? defaultLocale : undefined,
  })
  const data = (doc.submissionData ?? []).map(({ field, value }) => ({ field, value }))

  await req.payload.create({
    collection: 'contacts',
    data: { ...contactFromSubmission(formFieldsOf(form), data), channel: 'form', status: 'new', submission: doc.id },
    depth: 0,
    req,
  })

  return doc
}
