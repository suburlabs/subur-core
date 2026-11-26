// @vitest-environment node
import config from '../fixtures/app/src/payload.config.js'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { paragraph, richText } from '../../src/seed/helpers.js'
import { backfillContacts } from '../../src/collections/Contacts/backfill.js'
import { contactFromSubmission, formFieldsOf } from '../../src/collections/Contacts/fromSubmission.js'
import type { Contact, Form, FormSubmission } from '../../src/types/subur-types.js'

const PREFIX = 't5-backfill-'

/** The engine's form requires a confirmation; the tests never show it. */
const confirmation = { confirmationMessage: richText(paragraph('Gràcies')), confirmationType: 'message' as const }

let payload: Payload
let defaultLocale: string
let sequence = 0
const formIds: number[] = []

type Data = { field: string; value: string }[]

const makeForm = async (fields: NonNullable<Form['fields']>, locale?: 'ca' | 'en' | 'es'): Promise<Form> => {
  sequence += 1
  const form = await payload.create({
    collection: 'forms',
    data: { ...confirmation, fields, title: `${PREFIX}${sequence}` },
    locale,
  })
  formIds.push(form.id)
  return form
}

const submit = (form: Form, submissionData: Data, context: Record<string, unknown> = {}) =>
  payload.create({ collection: 'form-submissions', context, data: { form: form.id, submissionData } })

const orphan = (form: Form, submissionData: Data) => submit(form, submissionData, { skipContact: true })

const contactsOf = async (submissions: FormSubmission[]): Promise<Contact[]> => {
  const { docs } = await payload.find({
    collection: 'contacts',
    depth: 0,
    limit: 0,
    pagination: false,
    sort: 'id',
    where: { submission: { in: submissions.map((s) => s.id) } },
  })
  return docs
}

const identity = ({ email, message, name, phone }: Contact) => ({ email, message, name, phone })

const db = () => payload.db.drizzle

beforeAll(async () => {
  payload = await getPayload({ config })
  const { localization } = payload.config
  if (!localization) throw new Error('The fixture has localization')
  defaultLocale = localization.defaultLocale
})

afterAll(async () => {
  const { docs } = await payload.find({
    collection: 'form-submissions',
    depth: 0,
    limit: 0,
    pagination: false,
    where: { form: { in: formIds } },
  })
  await payload.delete({ collection: 'contacts', where: { submission: { in: docs.map((d) => d.id) } } })
  await payload.delete({ collection: 'form-submissions', where: { form: { in: formIds } } })
  await payload.delete({ collection: 'forms', where: { id: { in: formIds } } })
})

describe('backfillContacts', () => {
  it('creates a contacted contact per orphan submission and is idempotent', async () => {
    const form = await makeForm([
      { blockType: 'text', label: 'Nombre', name: 'nombre' },
      { blockType: 'email', label: 'Correo', name: 'email' },
      { blockType: 'textarea', label: 'Mensaje', name: 'mensaje' },
    ])
    const submissions = [
      await orphan(form, [
        { field: 'nombre', value: 'Ada Prova' },
        { field: 'email', value: 'ada@prova.example' },
        { field: 'mensaje', value: 'Hola' },
      ]),
      await orphan(form, [{ field: 'email', value: 'bea@prova.example' }]),
    ]
    expect(await contactsOf(submissions)).toEqual([])

    await backfillContacts(db())
    await backfillContacts(db())

    const contacts = await contactsOf(submissions)
    expect(contacts).toHaveLength(2)
    expect(contacts.every((c) => c.status === 'contacted' && c.channel === 'form')).toBe(true)
    expect(contacts.map((c) => c.submission)).toEqual(submissions.map((s) => s.id))
    expect(contacts.map(identity)).toEqual([
      { email: 'ada@prova.example', message: 'Hola', name: 'Ada Prova', phone: null },
      { email: 'bea@prova.example', message: null, name: null, phone: null },
    ])
    contacts.forEach((contact, index) => {
      expect(contact.history?.map((h) => [h.from ?? null, h.to, h.by ?? null])).toEqual([[null, 'contacted', null]])
      expect(contact.history?.[0]?.at).toBe(submissions[index]!.createdAt)
      expect(contact.createdAt).toBe(submissions[index]!.createdAt)
      expect(contact.notes ?? []).toEqual([])
    })
  })

  it('leaves submissions that already have a contact alone', async () => {
    const form = await makeForm([{ blockType: 'text', label: 'Nombre', name: 'nombre' }])
    const linked = await submit(form, [{ field: 'nombre', value: 'Ada Prova' }])
    const [before] = await contactsOf([linked])
    expect(before?.status).toBe('new')

    await backfillContacts(db(), defaultLocale)

    expect(await contactsOf([linked])).toEqual([before])
  })

  it('maps fields exactly as contactFromSubmission does', async () => {
    const cases: { data: Data; fields: NonNullable<Form['fields']>; locale?: 'ca' }[] = [
      {
        data: [
          { field: 'telefono', value: ' 600 000 000 ' },
          { field: 'nombre', value: 'Ada Prova' },
          { field: 'ciudad', value: 'Vila Exemple' },
          { field: 'correo', value: 'ada@prova.example' },
          { field: 'mensaje', value: 'Quisiera un presupuesto\n' },
          { field: 'privacidad', value: 'true' },
          { field: 'origen', value: 'Fira' },
        ],
        fields: [
          { blockType: 'text', label: 'Teléfono', name: 'telefono' },
          { blockType: 'text', label: 'Nombre', name: 'nombre' },
          { blockType: 'text', label: 'Ciudad', name: 'ciudad' },
          { blockType: 'email', label: 'Correo', name: 'correo' },
          { blockType: 'textarea', label: 'Mensaje', name: 'mensaje' },
          { blockType: 'checkbox', label: 'Privacidad', name: 'privacidad' },
        ],
      },
      {
        data: [{ field: 'mensaje', value: 'Solo texto' }],
        fields: [{ blockType: 'textarea', label: 'Mensaje', name: 'mensaje' }],
      },
      {
        data: [
          { field: 'Movil', value: '611 111 111' },
          { field: 'empresa', value: '  Prova SL ' },
          { field: 'notas', value: 'Primera' },
          { field: 'notas2', value: '   ' },
          { field: 'detalle', value: 'Segunda' },
        ],
        fields: [
          { blockType: 'text', label: 'Móvil', name: 'Movil' },
          { blockType: 'text', label: 'Empresa', name: 'empresa' },
          { blockType: 'text', name: 'notas2' },
          { blockType: 'textarea', label: 'Notas', name: 'notas' },
          { blockType: 'textarea', label: 'Detalle', name: 'detalle' },
        ],
      },
      {
        // Labels only in another language: both sides fall back to the field name.
        data: [
          { field: 'nom', value: 'Ada Prova' },
          { field: 'poblacio', value: 'Vila Exemple' },
        ],
        fields: [
          { blockType: 'text', label: 'Nom', name: 'nom' },
          { blockType: 'text', label: 'Població', name: 'poblacio' },
        ],
        locale: 'ca',
      },
      { data: [], fields: [{ blockType: 'email', label: 'Correo', name: 'email' }] },
    ]

    const viaHook: FormSubmission[] = []
    const viaBackfill: FormSubmission[] = []
    const expected: ReturnType<typeof contactFromSubmission>[] = []
    for (const { data, fields, locale } of cases) {
      const form = await makeForm(fields, locale)
      viaHook.push(await submit(form, data))
      viaBackfill.push(await orphan(form, data))
      const stored = await payload.findByID({ collection: 'forms', depth: 0, fallbackLocale: false, id: form.id })
      expected.push(contactFromSubmission(formFieldsOf(stored), data))
    }

    await backfillContacts(db(), defaultLocale)

    const hookContacts = await contactsOf(viaHook)
    const backfilled = await contactsOf(viaBackfill)
    expect(backfilled.map(identity)).toEqual(expected)
    expect(hookContacts.map(identity)).toEqual(expected)
    expect(expected[0]).toEqual({
      email: 'ada@prova.example',
      message: 'Quisiera un presupuesto\nCiudad: Vila Exemple\norigen: Fira',
      name: 'Ada Prova',
      phone: '600 000 000',
    })
    expect(expected[3]?.message).toBe('poblacio: Vila Exemple')
  })
})
