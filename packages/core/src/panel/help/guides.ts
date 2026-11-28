import { adminTranslations } from '../../i18n/adminTranslations.js'
import { type PanelLocale, type PanelStrings, panelStrings } from '../i18n/strings.js'

/** One short guide of the Help screen: what it is for and the steps, in order. */
export type Guide = { slug: string; title: string; intro: string; steps: string[] }

export const GUIDE_SLUGS = [
  'edit-a-page',
  'upload-an-image',
  'answer-a-contact',
  'invite-someone',
  'change-panel-language',
  'how-figures-are-counted',
] as const

/**
 * Where each label of the engine's translations that a guide names comes from (`namespace:key` in
 * `@payloadcms/translations/languages/{ca,es,en}`). `panelHelp.int.spec.ts` fails when the installed engine no longer
 * shows the text below for one of them.
 */
export const ENGINE_LABEL_KEYS = {
  /** The list's button that opens an empty form (Media). */
  createNew: 'general:createNew',
  /** The panel language selector on the account screen. */
  language: 'general:language',
  /** The content language selector in the header of a page's editor. */
  locale: 'general:locale',
  /** The main button of a page's editor (pages keep drafts, saved on their own). */
  publishChanges: 'version:publishChanges',
  /** The button that saves a new file. */
  save: 'general:save',
  /** The button that picks the file to upload. */
  selectFile: 'upload:selectFile',
} as const

type ScreenLabel = keyof typeof ENGINE_LABEL_KEYS | 'altText' | 'content' | 'settings'

/**
 * The labels the guides name on the engine's screens, as each language shows them: the engine's own (keys above) and the
 * project's labels on those screens — `altText` is the Media `alt` field (`collections/Media.ts`), `content` the first tab
 * of a page (`config/pages.ts`) and `settings` the account screen's heading (`i18n/adminTranslations.ts`). The test checks
 * every one against its source.
 */
export const SCREEN_LABELS: Record<PanelLocale, Record<ScreenLabel, string>> = {
  ca: {
    altText: 'Text alternatiu',
    content: 'Contingut',
    createNew: 'Crear nou',
    language: 'Idioma',
    locale: 'Idioma',
    publishChanges: 'Publicar canvis',
    save: 'Desa',
    selectFile: 'Selecciona un fitxer',
    settings: adminTranslations.ca.general.payloadSettings,
  },
  en: {
    altText: 'Alternative text',
    content: 'Content',
    createNew: 'Create New',
    language: 'Language',
    locale: 'Locale',
    publishChanges: 'Publish changes',
    save: 'Save',
    selectFile: 'Select a file',
    settings: adminTranslations.en.general.payloadSettings,
  },
  es: {
    altText: 'Texto alternativo',
    content: 'Contenido',
    createNew: 'Crear',
    language: 'Idioma',
    locale: 'Idioma',
    publishChanges: 'Publicar cambios',
    save: 'Guardar',
    selectFile: 'Selecciona un archivo',
    settings: adminTranslations.es.general.payloadSettings,
  },
}

/**
 * The most contacts the home's «to do today» list shows: `TODAY_LIMIT` in `data/home.ts`, repeated so the help needs no
 * data layer; `panelHelp.int.spec.ts` fails when the two differ.
 */
const TODAY_LIST_LIMIT = 50

type Write = (s: PanelStrings, l: Record<ScreenLabel, string>, q: (text: string) => string) => Guide[]

/** «Espera des de fa {time}» → «Espera des de fa…»: the waiting line as the screens print it, without the time. */
const waiting = (s: PanelStrings) => `${s.contactWaiting.replace(/\s*\{time\}/, '')}…`

const ca: Write = (s, l, q) => [
  {
    slug: 'edit-a-page',
    title: 'Edita una pàgina',
    intro: 'Canvia el text i les imatges de qualsevol pàgina de la web.',
    steps: [
      `Al menú, obre ${q(s.navPages)} i tria la pàgina que vols canviar.`,
      `A ${q(l.content)}, obre el bloc que vols canviar i canvia'n el text o les imatges.`,
      `Si la web té més d'un idioma, tria'l a dalt a la dreta (${q(l.locale)}) i canvia també aquell text.`,
      `Els canvis es desen sols, però la web no els mostra fins que prems ${q(l.publishChanges)}.`,
    ],
  },
  {
    slug: 'upload-an-image',
    title: 'Puja una imatge',
    intro: `Les imatges es guarden a ${q(s.navMedia)}. Després les pots posar a qualsevol pàgina.`,
    steps: [
      `Al menú, obre ${q(s.navMedia)} i prem ${q(l.createNew)}.`,
      `Prem ${q(l.selectFile)} i tria la imatge.`,
      `A ${q(l.altText)}, descriu què s'hi veu, per a les persones que no la poden veure.`,
      `Prem ${q(l.save)}.`,
    ],
  },
  {
    slug: 'answer-a-contact',
    title: 'Respon un contacte',
    intro: `Quan algú t'escriu des del formulari de la web, el trobaràs a ${q(s.navContacts)}.`,
    steps: [
      `Al menú, obre ${q(s.navContacts)}. A ${q(s.contactsTabTodo)} hi ha els que encara esperen resposta.`,
      "Obre el contacte pel nom per veure què t'ha escrit, i respon-li per telèfon o per correu.",
      `Quan li hagis respost, prem ${q(s.contactAdvance)}: passa a ${q(s.contactStatusContacted)}.`,
      `Apunta què heu parlat a ${q(s.contactNoteLabel)} i prem ${q(s.contactNoteAdd)}.`,
      `Si has de tornar-hi, tria una data a ${q(s.contactFollowUp)} i prem ${q(s.contactSave)}. Aquell dia sortirà a ${q(s.homeTodayTitle)}, a ${q(s.navHome)}.`,
    ],
  },
  {
    slug: 'invite-someone',
    title: "Convida algú a l'equip",
    intro: 'Dona accés al panell a una persona del teu equip. Només ho poden fer els propietaris.',
    steps: [
      `Al menú, obre ${q(s.navTeam)} i prem ${q(s.teamInvite)}.`,
      'Escriu el nom i el correu de la persona.',
      `Tria el rol: ${q(s.teamRoleMember)} o ${q(s.teamRoleAdmin)}. ${s.teamRoleHint}`,
      `Prem ${q(s.teamInviteSend)}.`,
      `Rebrà un correu amb un enllaç per triar la contrasenya. Si la web no envia correus, prem ${q(s.teamCopy)} i passa-li l'enllaç tu mateix.`,
    ],
  },
  {
    slug: 'change-panel-language',
    title: "Canvia l'idioma del panell",
    intro: "Cada persona tria en quin idioma veu el panell. L'idioma de la web no canvia.",
    steps: [
      `Al menú, a baix, prem el teu nom, on diu ${q(s.navAccount)}.`,
      `A ${q(l.settings)}, obre la llista ${q(l.language)}.`,
      'Tria el teu idioma. El panell canvia de seguida.',
    ],
  },
  {
    slug: 'how-figures-are-counted',
    title: 'Com es compten les xifres',
    intro: "Què vol dir cada número del panell i d'on surt.",
    steps: [
      `${q(s.homeFigureReceived)}: els contactes que han arribat els ${s.periodLast7Days}.`,
      `${q(s.contactsTabTodo)}: els contactes en estat ${q(s.contactStatusNew)}, ara mateix. ${q(s.contactsTabActive)}: els que estan en ${q(s.contactStatusContacted)} o ${q(s.contactStatusQuoted)}, ara. ${q(s.contactsTabClosed)}: els que estan en ${q(s.contactStatusWon)} o ${q(s.contactStatusLost)}, en total.`,
      `${q(s.homeTodayTitle)}: els contactes nous i els que estan en curs amb el seguiment per avui o abans. La llista en mostra com a màxim ${TODAY_LIST_LIMIT}, del més antic al més recent. Per això el número de ${q(s.contactsTabTodo)} i la llargada de la llista de ${q(s.homeTodayTitle)} poden no coincidir. «Avui» és el dia del calendari segons l'hora de Madrid.`,
      `${q(waiting(s))} compta des de l'últim canvi d'estat (o des que va arribar, si encara no n'ha canviat).`,
      "Un contacte és algú que ha escrit des d'un formulari de la web, o algú que l'equip ha apuntat a mà. Els clics als botons de telèfon o de WhatsApp de la web no són contactes i no es compten enlloc del panell.",
      `${q(s.homeFigureVisits)}: encara no hi ha cap font de visites connectada. Per això el panell diu ${q(s.sourceNotConnected)} i no mostra cap número.`,
    ],
  },
]

const es: Write = (s, l, q) => [
  {
    slug: 'edit-a-page',
    title: 'Edita una página',
    intro: 'Cambia el texto y las imágenes de cualquier página de la web.',
    steps: [
      `En el menú, abre ${q(s.navPages)} y elige la página que quieres cambiar.`,
      `En ${q(l.content)}, abre el bloque que quieres cambiar y cambia su texto o sus imágenes.`,
      `Si la web tiene más de un idioma, elígelo arriba a la derecha (${q(l.locale)}) y cambia también ese texto.`,
      `Los cambios se guardan solos, pero la web no los muestra hasta que pulsas ${q(l.publishChanges)}.`,
    ],
  },
  {
    slug: 'upload-an-image',
    title: 'Sube una imagen',
    intro: `Las imágenes se guardan en ${q(s.navMedia)}. Luego puedes ponerlas en cualquier página.`,
    steps: [
      `En el menú, abre ${q(s.navMedia)} y pulsa ${q(l.createNew)}.`,
      `Pulsa ${q(l.selectFile)} y elige la imagen.`,
      `En ${q(l.altText)}, describe lo que se ve, para las personas que no pueden verla.`,
      `Pulsa ${q(l.save)}.`,
    ],
  },
  {
    slug: 'answer-a-contact',
    title: 'Responde a un contacto',
    intro: `Cuando alguien te escribe desde el formulario de la web, lo encontrarás en ${q(s.navContacts)}.`,
    steps: [
      `En el menú, abre ${q(s.navContacts)}. En ${q(s.contactsTabTodo)} están los que aún esperan respuesta.`,
      'Abre el contacto por su nombre para ver qué te ha escrito, y respóndele por teléfono o por correo.',
      `Cuando le hayas respondido, pulsa ${q(s.contactAdvance)}: pasa a ${q(s.contactStatusContacted)}.`,
      `Apunta lo que habéis hablado en ${q(s.contactNoteLabel)} y pulsa ${q(s.contactNoteAdd)}.`,
      `Si quieres volver a contactar más adelante, elige una fecha en ${q(s.contactFollowUp)} y pulsa ${q(s.contactSave)}. Ese día saldrá en ${q(s.homeTodayTitle)}, en ${q(s.navHome)}.`,
    ],
  },
  {
    slug: 'invite-someone',
    title: 'Invita a alguien al equipo',
    intro: 'Da acceso al panel a una persona de tu equipo. Solo pueden hacerlo los propietarios.',
    steps: [
      `En el menú, abre ${q(s.navTeam)} y pulsa ${q(s.teamInvite)}.`,
      'Escribe el nombre y el correo de la persona.',
      `Elige el rol: ${q(s.teamRoleMember)} o ${q(s.teamRoleAdmin)}. ${s.teamRoleHint}`,
      `Pulsa ${q(s.teamInviteSend)}.`,
      `Recibirá un correo con un enlace para elegir su contraseña. Si la web no envía correos, pulsa ${q(s.teamCopy)} y pásale el enlace tú.`,
    ],
  },
  {
    slug: 'change-panel-language',
    title: 'Cambia el idioma del panel',
    intro: 'Cada persona elige en qué idioma ve el panel. El idioma de la web no cambia.',
    steps: [
      `En el menú, abajo, pulsa tu nombre, donde pone ${q(s.navAccount)}.`,
      `En ${q(l.settings)}, abre la lista ${q(l.language)}.`,
      'Elige tu idioma. El panel cambia enseguida.',
    ],
  },
  {
    slug: 'how-figures-are-counted',
    title: 'Cómo se cuentan las cifras',
    intro: 'Qué quiere decir cada número del panel y de dónde sale.',
    steps: [
      `${q(s.homeFigureReceived)}: los contactos que han llegado en los ${s.periodLast7Days}.`,
      `${q(s.contactsTabTodo)}: los contactos en estado ${q(s.contactStatusNew)}, ahora mismo. ${q(s.contactsTabActive)}: los que están en ${q(s.contactStatusContacted)} o ${q(s.contactStatusQuoted)}, ahora. ${q(s.contactsTabClosed)}: los que están en ${q(s.contactStatusWon)} o ${q(s.contactStatusLost)}, en total.`,
      `${q(s.homeTodayTitle)}: los contactos nuevos y los que están en curso con el seguimiento para hoy o antes. La lista muestra como máximo ${TODAY_LIST_LIMIT}, del más antiguo al más reciente. Por eso el número de ${q(s.contactsTabTodo)} y la longitud de la lista de ${q(s.homeTodayTitle)} pueden no coincidir. «Hoy» es el día del calendario según la hora de Madrid.`,
      `${q(waiting(s))} cuenta desde el último cambio de estado (o desde que llegó, si aún no ha cambiado).`,
      'Un contacto es alguien que ha escrito desde un formulario de la web, o alguien que el equipo ha apuntado a mano. Los clics en los botones de teléfono o de WhatsApp de la web no son contactos y no se cuentan en ninguna parte del panel.',
      `${q(s.homeFigureVisits)}: aún no hay ninguna fuente de visitas conectada. Por eso el panel dice ${q(s.sourceNotConnected)} y no muestra ningún número.`,
    ],
  },
]

const en: Write = (s, l, q) => [
  {
    slug: 'edit-a-page',
    title: 'Edit a page',
    intro: 'Change the text and the images of any page of the site.',
    steps: [
      `In the menu, open ${q(s.navPages)} and choose the page you want to change.`,
      `Under ${q(l.content)}, open the block you want to change and edit its text or images.`,
      `If the site has more than one language, choose it at the top right (${q(l.locale)}) and change that text too.`,
      `Changes are saved on their own, but the site does not show them until you press ${q(l.publishChanges)}.`,
    ],
  },
  {
    slug: 'upload-an-image',
    title: 'Upload an image',
    intro: `Images are kept in ${q(s.navMedia)}. Then you can add them to any page.`,
    steps: [
      `In the menu, open ${q(s.navMedia)} and press ${q(l.createNew)}.`,
      `Press ${q(l.selectFile)} and choose the image.`,
      `Under ${q(l.altText)}, describe what it shows, for people who cannot see it.`,
      `Press ${q(l.save)}.`,
    ],
  },
  {
    slug: 'answer-a-contact',
    title: 'Answer a contact',
    intro: `When someone writes to you through the site’s form, you will find them in ${q(s.navContacts)}.`,
    steps: [
      `In the menu, open ${q(s.navContacts)}. ${q(s.contactsTabTodo)} has the ones still waiting for an answer.`,
      'Open the contact by their name to see what they wrote, and answer them by phone or email.',
      `Once you have answered, press ${q(s.contactAdvance)}: it moves to ${q(s.contactStatusContacted)}.`,
      `Write down what you talked about in ${q(s.contactNoteLabel)} and press ${q(s.contactNoteAdd)}.`,
      `If you need to get back to them, pick a date under ${q(s.contactFollowUp)} and press ${q(s.contactSave)}. On that day it shows up in ${q(s.homeTodayTitle)}, on ${q(s.navHome)}.`,
    ],
  },
  {
    slug: 'invite-someone',
    title: 'Invite someone to the team',
    intro: 'Give someone on your team access to the panel. Only owners can do it.',
    steps: [
      `In the menu, open ${q(s.navTeam)} and press ${q(s.teamInvite)}.`,
      'Enter the person’s name and email.',
      `Choose the role: ${q(s.teamRoleMember)} or ${q(s.teamRoleAdmin)}. ${s.teamRoleHint}`,
      `Press ${q(s.teamInviteSend)}.`,
      `They get an email with a link to choose their password. If the site does not send email, press ${q(s.teamCopy)} and pass the link on yourself.`,
    ],
  },
  {
    slug: 'change-panel-language',
    title: 'Change the panel language',
    intro: 'Each person chooses the language they see the panel in. The site’s language does not change.',
    steps: [
      `In the menu, at the bottom, press your name, where it says ${q(s.navAccount)}.`,
      `Under ${q(l.settings)}, open the ${q(l.language)} list.`,
      'Choose your language. The panel switches straight away.',
    ],
  },
  {
    slug: 'how-figures-are-counted',
    title: 'How the figures are counted',
    intro: 'What each number in the panel means and where it comes from.',
    steps: [
      `${q(s.homeFigureReceived)}: the contacts that arrived in the ${s.periodLast7Days}.`,
      `${q(s.contactsTabTodo)}: the contacts with the status ${q(s.contactStatusNew)}, right now. ${q(s.contactsTabActive)}: the ones that are ${q(s.contactStatusContacted)} or ${q(s.contactStatusQuoted)}, now. ${q(s.contactsTabClosed)}: the ones that are ${q(s.contactStatusWon)} or ${q(s.contactStatusLost)}, in total.`,
      `${q(s.homeTodayTitle)}: the new contacts plus the ones in progress whose follow-up is today or earlier. The list shows at most ${TODAY_LIST_LIMIT}, oldest first. That is why the ${q(s.contactsTabTodo)} figure and the length of the ${q(s.homeTodayTitle)} list can differ. “Today” is the calendar day in Madrid time.`,
      `${q(waiting(s))} counts from the last change of status (or from when it arrived, if it has not changed yet).`,
      'A contact is someone who wrote through a form on the site, or someone the team added by hand. Clicks on the site’s phone or WhatsApp buttons are not contacts and are not counted anywhere in the panel.',
      `${q(s.homeFigureVisits)}: no source of visits is connected yet. That is why the panel says ${q(s.sourceNotConnected)} and never shows a number.`,
    ],
  },
]

const quote: Record<PanelLocale, (text: string) => string> = {
  ca: (text) => `«${text}»`,
  en: (text) => `“${text}”`,
  es: (text) => `«${text}»`,
}

/**
 * The Help screen's guides in every panel language, in `GUIDE_SLUGS` order. The labels of the panel's own screens come
 * from the dictionary those screens use, so renaming a button there renames it here too.
 */
export const guides: Record<PanelLocale, Guide[]> = {
  ca: ca(panelStrings.ca, SCREEN_LABELS.ca, quote.ca),
  en: en(panelStrings.en, SCREEN_LABELS.en, quote.en),
  es: es(panelStrings.es, SCREEN_LABELS.es, quote.es),
}
