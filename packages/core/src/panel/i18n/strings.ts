/**
 * Panel strings (sidebar, groups, theme, demo). New strings address the user informally.
 * Each later task adds its own keys to all three languages; the test checks they stay in sync.
 */
const ca = {
  clientPanel: 'Panell del client',
  closeMenu: 'Tanca el menú',
  contactAssigneeNotTeam: "Tria una persona de l'equip.",
  contactNeedsIdentity: 'Indica com a mínim un nom, un correu o un telèfon.',
  contactNoteEmpty: 'La nota no pot estar buida.',
  demoBlocked: 'A la demo no es desa',
  demoNotice: 'Demo amb dades fictícies',
  groupClients: 'Clients',
  groupContent: 'Contingut',
  groupOperator: 'Operador',
  groupService: 'Servei',
  lastOwner: 'La web ha de tenir com a mínim un propietari. Fes propietari algú altre abans.',
  locked: 'No inclòs al teu pla',
  navAccount: 'El meu compte',
  navContacts: 'Contactes',
  navHelp: 'Ajuda',
  navHome: 'Inici',
  navLabel: 'Seccions del panell',
  navLogout: 'Tanca la sessió',
  navMedia: 'Mitjans',
  navPages: 'Pàgines',
  navRedirects: 'Redireccions',
  navService: 'El teu servei',
  navSite: 'Web',
  navSubmissions: 'Enviaments de formulari',
  navSubscription: 'Subscripció',
  navTeam: 'Equip',
  navUsers: 'Usuaris',
  themeDark: 'Fosc',
  themeLabel: 'Tema',
  themeLight: 'Clar',
}

const es: Record<keyof typeof ca, string> = {
  clientPanel: 'Panel del cliente',
  closeMenu: 'Cierra el menú',
  contactAssigneeNotTeam: 'Elige a una persona del equipo.',
  contactNeedsIdentity: 'Indica al menos un nombre, un correo o un teléfono.',
  contactNoteEmpty: 'La nota no puede estar vacía.',
  demoBlocked: 'En la demo no se guarda',
  demoNotice: 'Demo con datos ficticios',
  groupClients: 'Clientes',
  groupContent: 'Contenido',
  groupOperator: 'Operador',
  groupService: 'Servicio',
  lastOwner: 'La web debe tener al menos un propietario. Haz propietario a otra persona antes.',
  locked: 'No incluido en tu plan',
  navAccount: 'Mi cuenta',
  navContacts: 'Contactos',
  navHelp: 'Ayuda',
  navHome: 'Inicio',
  navLabel: 'Secciones del panel',
  navLogout: 'Cerrar sesión',
  navMedia: 'Medios',
  navPages: 'Páginas',
  navRedirects: 'Redirecciones',
  navService: 'Tu servicio',
  navSite: 'Web',
  navSubmissions: 'Envíos de formulario',
  navSubscription: 'Suscripción',
  navTeam: 'Equipo',
  navUsers: 'Usuarios',
  themeDark: 'Oscuro',
  themeLabel: 'Tema',
  themeLight: 'Claro',
}

const en: Record<keyof typeof ca, string> = {
  clientPanel: 'Client panel',
  closeMenu: 'Close the menu',
  contactAssigneeNotTeam: 'Choose someone on the team.',
  contactNeedsIdentity: 'Enter at least a name, an email or a phone number.',
  contactNoteEmpty: 'The note cannot be empty.',
  demoBlocked: 'Nothing is saved in the demo',
  demoNotice: 'Demo with fictitious data',
  groupClients: 'Clients',
  groupContent: 'Content',
  groupOperator: 'Operator',
  groupService: 'Service',
  lastOwner: 'The site needs at least one owner. Make someone else an owner first.',
  locked: 'Not included in your plan',
  navAccount: 'My account',
  navContacts: 'Contacts',
  navHelp: 'Help',
  navHome: 'Home',
  navLabel: 'Panel sections',
  navLogout: 'Sign out',
  navMedia: 'Media',
  navPages: 'Pages',
  navRedirects: 'Redirects',
  navService: 'Your service',
  navSite: 'Site',
  navSubmissions: 'Form submissions',
  navSubscription: 'Subscription',
  navTeam: 'Team',
  navUsers: 'Users',
  themeDark: 'Dark',
  themeLabel: 'Theme',
  themeLight: 'Light',
}

export type PanelLocale = 'ca' | 'es' | 'en'
export type PanelKey = keyof typeof ca
export type PanelStrings = Record<PanelKey, string>

export const panelStrings: Record<PanelLocale, PanelStrings> = { ca, en, es }

/** Strings for a language code; an unknown language falls back to Catalan. */
export function stringsFor(language: string): PanelStrings {
  return Object.hasOwn(panelStrings, language) ? panelStrings[language as PanelLocale] : panelStrings.ca
}
