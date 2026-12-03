import type { CollectionConfig } from 'payload'

import { authenticated } from '../../access/authenticated.js'
import { isOwnerOrSuperAdmin } from '../../access/roles.js'
import { adminLabel } from '../../i18n/adminLabel.js'

import { canCreateRole, canUpdateRole, manageUsers, readOrUpdateUsers } from './access.js'
import { inviteEndpoint, resendInviteEndpoint } from './endpoints/invite.js'
import { guardCredentialChanges } from './hooks/guardCredentialChanges.js'
import { guardTeamChanges } from './hooks/guardTeamChanges.js'
import { protectLastOwnerOnChange, protectLastOwnerOnDelete } from './hooks/protectLastOwner.js'
import {
  protectLastSuperAdminOnChange,
  protectLastSuperAdminOnDelete,
} from './hooks/protectLastSuperAdmin.js'

export const Users: CollectionConfig = {
  slug: 'users',
  access: {
    admin: authenticated,
    create: isOwnerOrSuperAdmin,
    delete: manageUsers,
    read: readOrUpdateUsers,
    unlock: manageUsers,
    update: readOrUpdateUsers,
  },
  admin: {
    defaultColumns: ['name', 'email', 'role'],
    // Comoditat, no seguretat: qui protegeix són les funcions d'`access`.
    // El client edita les seves dades des de la pàgina de compte.
    hidden: ({ user }) => user?.role !== 'superadmin',
    useAsTitle: 'name',
  },
  auth: true,
  // Tapa la ruta de «primer usuari» del motor: les rutes pròpies es registren
  // abans que les seves i el despatxador pren la primera que coincideix
  // (`dist/collections/config/sanitize.js` i `dist/utilities/handleEndpoints.js`
  // del paquet instal·lat). Qui garanteix el tancament és `guardTeamChanges`;
  // això només evita que la ruta existeixi.
  endpoints: [
    {
      handler: () => Response.json({ message: 'Not found' }, { status: 404 }),
      method: 'post',
      path: '/first-register',
    },
    inviteEndpoint,
    resendInviteEndpoint,
  ],
  labels: {
    plural: adminLabel({ ca: 'Usuaris', en: 'Users', es: 'Usuarios' }),
    singular: adminLabel({ ca: 'Usuari', en: 'User', es: 'Usuario' }),
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      label: adminLabel({ ca: 'Nom', en: 'Name', es: 'Nombre' }),
    },
    {
      name: 'role',
      type: 'select',
      access: { create: canCreateRole, update: canUpdateRole },
      defaultValue: 'admin',
      label: adminLabel({ ca: 'Rol', en: 'Role', es: 'Rol' }),
      options: [
        {
          label: adminLabel({
            ca: 'Superadministrador (Subur)',
            en: 'Superadmin (Subur)',
            es: 'Superadministrador (Subur)',
          }),
          value: 'superadmin',
        },
        {
          label: adminLabel({ ca: 'Propietari', en: 'Owner', es: 'Propietario' }),
          value: 'admin',
        },
        {
          label: adminLabel({ ca: "Membre de l'equip", en: 'Team member', es: 'Miembro del equipo' }),
          value: 'member',
        },
      ],
      required: true,
      saveToJWT: true,
    },
  ],
  hooks: {
    beforeChange: [protectLastSuperAdminOnChange, protectLastOwnerOnChange],
    beforeDelete: [protectLastSuperAdminOnDelete, protectLastOwnerOnDelete],
    beforeOperation: [guardTeamChanges, guardCredentialChanges],
  },
  timestamps: true,
}
