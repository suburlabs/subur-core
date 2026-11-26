import type { CollectionConfig, FieldAccess } from 'payload'

import { isOwnerOrSuperAdmin, isTeam } from '../../access/roles.js'
import { adminLabel } from '../../i18n/adminLabel.js'

import { addNote } from './endpoints/addNote.js'
import { deleteSubmission } from './hooks/deleteSubmission.js'
import { recordHistory } from './hooks/recordHistory.js'
import { requireIdentity } from './hooks/requireIdentity.js'
import { assigneeLabel, requireTeamAssignee } from './hooks/requireTeamAssignee.js'
import { stampNotes } from './hooks/stampNotes.js'

/**
 * No client writes these fields, whatever its role: without access the engine drops the value it receives and keeps
 * the stored one. The system writes them through the local API (the hooks and the notes endpoint).
 */
const systemOnly: FieldAccess = () => false
const systemField = { create: systemOnly, update: systemOnly }

const statusOptions = [
  { label: adminLabel({ ca: 'Nou', en: 'New', es: 'Nuevo' }), value: 'new' },
  { label: adminLabel({ ca: 'Contactat', en: 'Contacted', es: 'Contactado' }), value: 'contacted' },
  { label: adminLabel({ ca: 'Pressupostat', en: 'Quoted', es: 'Presupuestado' }), value: 'quoted' },
  { label: adminLabel({ ca: 'Guanyat', en: 'Won', es: 'Ganado' }), value: 'won' },
  { label: adminLabel({ ca: 'Perdut', en: 'Lost', es: 'Perdido' }), value: 'lost' },
]

/**
 * The working record of each request a business receives: opened by every form submission or by hand by the team,
 * with a status, an assignee, notes and a history the system writes. It holds personal data, so the rules live on the
 * server: the team reads, creates and edits; owners and superadmins delete.
 */
export const Contacts: CollectionConfig = {
  slug: 'contacts',
  access: {
    create: isTeam,
    delete: isOwnerOrSuperAdmin,
    read: isTeam,
    update: isTeam,
  },
  admin: {
    defaultColumns: ['name', 'status', 'channel', 'assignee', 'createdAt'],
    // Convenience, not security: the panel's own screens show contacts to the team; the access functions protect them.
    hidden: ({ user }) => user?.role !== 'superadmin',
    useAsTitle: 'name',
  },
  endpoints: [addNote],
  labels: {
    plural: adminLabel({ ca: 'Contactes', en: 'Contacts', es: 'Contactos' }),
    singular: adminLabel({ ca: 'Contacte', en: 'Contact', es: 'Contacto' }),
  },
  fields: [
    { name: 'name', type: 'text', label: adminLabel({ ca: 'Nom', en: 'Name', es: 'Nombre' }) },
    { name: 'email', type: 'text', label: adminLabel({ ca: 'Correu', en: 'Email', es: 'Correo' }) },
    { name: 'phone', type: 'text', label: adminLabel({ ca: 'Telèfon', en: 'Phone', es: 'Teléfono' }) },
    { name: 'subject', type: 'text', label: adminLabel({ ca: 'Assumpte', en: 'Subject', es: 'Asunto' }) },
    {
      name: 'channel',
      type: 'select',
      label: adminLabel({ ca: 'Canal', en: 'Channel', es: 'Canal' }),
      options: [
        { label: adminLabel({ ca: 'Formulari', en: 'Form', es: 'Formulario' }), value: 'form' },
        { label: adminLabel({ ca: 'Telèfon', en: 'Phone', es: 'Teléfono' }), value: 'phone' },
        { label: adminLabel({ ca: 'WhatsApp', en: 'WhatsApp', es: 'WhatsApp' }), value: 'whatsapp' },
        { label: adminLabel({ ca: 'Correu', en: 'Email', es: 'Correo' }), value: 'email' },
        { label: adminLabel({ ca: 'Altres', en: 'Other', es: 'Otros' }), value: 'other' },
      ],
      required: true,
    },
    { name: 'message', type: 'textarea', label: adminLabel({ ca: 'Missatge', en: 'Message', es: 'Mensaje' }) },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'new',
      label: adminLabel({ ca: 'Estat', en: 'Status', es: 'Estado' }),
      options: statusOptions,
      required: true,
    },
    {
      name: 'followUpOn',
      type: 'date',
      admin: { date: { pickerAppearance: 'dayOnly' } },
      label: adminLabel({ ca: 'Seguiment el', en: 'Follow up on', es: 'Seguimiento el' }),
    },
    {
      name: 'assignee',
      type: 'relationship',
      label: assigneeLabel,
      relationTo: 'users',
    },
    {
      name: 'notes',
      type: 'array',
      access: systemField,
      label: adminLabel({ ca: 'Notes', en: 'Notes', es: 'Notas' }),
      fields: [
        { name: 'body', type: 'textarea', label: adminLabel({ ca: 'Text', en: 'Text', es: 'Texto' }), required: true },
        {
          name: 'author',
          type: 'relationship',
          label: adminLabel({ ca: 'Autor', en: 'Author', es: 'Autor' }),
          relationTo: 'users',
        },
        { name: 'createdAt', type: 'date', label: adminLabel({ ca: 'Data', en: 'Date', es: 'Fecha' }) },
      ],
    },
    {
      name: 'history',
      type: 'array',
      access: systemField,
      label: adminLabel({ ca: 'Historial', en: 'History', es: 'Historial' }),
      fields: [
        { name: 'from', type: 'select', label: adminLabel({ ca: 'De', en: 'From', es: 'De' }), options: statusOptions },
        {
          name: 'to',
          type: 'select',
          label: adminLabel({ ca: 'A', en: 'To', es: 'A' }),
          options: statusOptions,
          required: true,
        },
        { name: 'by', type: 'relationship', label: adminLabel({ ca: 'Per', en: 'By', es: 'Por' }), relationTo: 'users' },
        { name: 'at', type: 'date', label: adminLabel({ ca: 'Data', en: 'Date', es: 'Fecha' }), required: true },
      ],
    },
    {
      name: 'submission',
      type: 'relationship',
      access: systemField,
      label: adminLabel({ ca: 'Enviament', en: 'Submission', es: 'Envío' }),
      relationTo: 'form-submissions',
      unique: true,
    },
  ],
  hooks: {
    afterDelete: [deleteSubmission],
    beforeChange: [requireTeamAssignee, requireIdentity, recordHistory, stampNotes],
  },
  timestamps: true,
}
