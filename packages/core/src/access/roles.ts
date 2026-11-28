import type { Access } from 'payload'

export type WithRole = { role?: null | string } | null | undefined

export const isSuperAdminUser = (user: WithRole): boolean => user?.role === 'superadmin'

/** The site owner: the `admin` value, which the client's existing users keep. */
export const isOwnerUser = (user: WithRole): boolean => user?.role === 'admin'

/** Anyone who works on the site: owner, team member or superadmin. */
export const isTeamUser = (user: WithRole): boolean =>
  user?.role === 'admin' || user?.role === 'member' || user?.role === 'superadmin'

export const isSuperAdmin: Access = ({ req: { user } }) => isSuperAdminUser(user)

export const isTeam: Access = ({ req: { user } }) => isTeamUser(user)

export const isOwnerOrSuperAdmin: Access = ({ req: { user } }) =>
  isOwnerUser(user) || isSuperAdminUser(user)
