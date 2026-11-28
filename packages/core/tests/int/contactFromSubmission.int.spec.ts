import { describe, expect, it } from 'vitest'

import { contactFromSubmission } from '../../src/collections/Contacts/fromSubmission.js'

describe('contactFromSubmission', () => {
  it('maps email, first text and first textarea', () => {
    expect(
      contactFromSubmission(
        [
          { blockType: 'text', label: 'Nom', name: 'nom' },
          { blockType: 'email', name: 'email' },
          { blockType: 'textarea', name: 'missatge' },
          { blockType: 'checkbox', name: 'privacitat' },
        ],
        [
          { field: 'nom', value: 'Ada Prova' },
          { field: 'email', value: 'ada@prova.example' },
          { field: 'missatge', value: 'Hola' },
          { field: 'privacitat', value: 'true' },
        ],
      ),
    ).toEqual({ email: 'ada@prova.example', message: 'Hola', name: 'Ada Prova', phone: null })
  })

  it('recognises a phone field and keeps unknown fields as lines', () => {
    expect(
      contactFromSubmission(
        [
          { blockType: 'text', label: 'Telèfon', name: 'telefon' },
          { blockType: 'text', label: 'Nom', name: 'nom' },
          { blockType: 'text', label: 'Població', name: 'poblacio' },
          { blockType: 'email', name: 'correu' },
          { blockType: 'textarea', name: 'missatge' },
          { blockType: 'checkbox', label: 'Privacitat', name: 'privacitat' },
        ],
        [
          { field: 'telefon', value: '600 000 000' },
          { field: 'nom', value: 'Ada Prova' },
          { field: 'poblacio', value: 'Vila Exemple' },
          { field: 'correu', value: 'ada@prova.example' },
          { field: 'missatge', value: 'Voldria un pressupost' },
          { field: 'privacitat', value: 'true' },
        ],
      ),
    ).toEqual({
      email: 'ada@prova.example',
      message: 'Voldria un pressupost\nPoblació: Vila Exemple',
      name: 'Ada Prova',
      phone: '600 000 000',
    })
  })

  it('a form with only a textarea still yields a draft', () => {
    const draft = contactFromSubmission(
      [{ blockType: 'textarea', name: 'missatge' }],
      [{ field: 'missatge', value: 'Només text' }],
    )
    expect(draft).toEqual({ email: null, message: 'Només text', name: null, phone: null })
  })

  it('recognises phone names in every language and never takes them as the name', () => {
    for (const name of ['tel', 'Telefono', 'phone_number', 'mobil', 'movil']) {
      expect(
        contactFromSubmission([{ blockType: 'text', name }], [{ field: name, value: '600 000 000' }]),
        name,
      ).toEqual({ email: null, message: null, name: null, phone: '600 000 000' })
    }
  })

  it('trims values, skips empty ones and labels lines with the name when there is no label', () => {
    expect(
      contactFromSubmission(
        [
          { blockType: 'text', name: 'nombre' },
          { blockType: 'text', label: '  ', name: 'empresa' },
          { blockType: 'text', label: 'Ciudad', name: 'ciudad' },
          { blockType: 'textarea', name: 'mensaje' },
        ],
        [
          { field: 'nombre', value: '  Ada Prova \n' },
          { field: 'empresa', value: ' Prova SL ' },
          { field: 'ciudad', value: '   ' },
          { field: 'mensaje', value: '' },
          { field: 'origen', value: 'Fira' },
        ],
      ),
    ).toEqual({ email: null, message: 'empresa: Prova SL\norigen: Fira', name: 'Ada Prova', phone: null })
  })

  it('a submission without any value yields an empty draft', () => {
    expect(contactFromSubmission([{ blockType: 'email', name: 'email' }], [])).toEqual({
      email: null,
      message: null,
      name: null,
      phone: null,
    })
  })
})
