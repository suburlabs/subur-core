import { BOARD_CLOSED_DAYS, SUMMARY_WEEKS, UNDATED_LIMIT } from '../data/constants.js'
import { fill } from '../i18n/fill.js'
import { type PanelLocale, type PanelStrings, panelStrings } from '../i18n/strings.js'

/** One short guide of the Help screen: what it is for and the steps, in order. */
export type Guide = { slug: string; title: string; intro: string; steps: string[] }

export const GUIDE_SLUGS = [
  'edit-a-page',
  'upload-an-image',
  'answer-a-contact',
  'use-the-board-and-calendar',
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
  /** The content language selector in the header of a page's editor. */
  locale: 'general:locale',
  /** The main button of a page's editor (pages keep drafts, saved on their own). */
  publishChanges: 'version:publishChanges',
  /** The button that saves a new file. */
  save: 'general:save',
  /** The button that picks the file to upload. */
  selectFile: 'upload:selectFile',
} as const

type ScreenLabel = keyof typeof ENGINE_LABEL_KEYS | 'altText' | 'content'

/**
 * The labels the guides name on the engine's screens, as each language shows them: the engine's own (keys above) and the
 * project's labels on those screens — `altText` is the Media `alt` field (`collections/Media.ts`) and `content` the first
 * tab of a page (`config/pages.ts`). The test checks every one against its source.
 */
export const SCREEN_LABELS: Record<PanelLocale, Record<ScreenLabel, string>> = {
  ca: {
    altText: 'Text alternatiu',
    content: 'Contingut',
    createNew: 'Crear nou',
    locale: 'Idioma',
    publishChanges: 'Publicar canvis',
    save: 'Desa',
    selectFile: 'Selecciona un fitxer',
  },
  en: {
    altText: 'Alternative text',
    content: 'Content',
    createNew: 'Create New',
    locale: 'Locale',
    publishChanges: 'Publish changes',
    save: 'Save',
    selectFile: 'Select a file',
  },
  es: {
    altText: 'Texto alternativo',
    content: 'Contenido',
    createNew: 'Crear',
    locale: 'Idioma',
    publishChanges: 'Publicar cambios',
    save: 'Guardar',
    selectFile: 'Selecciona un archivo',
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

/** «N pel formulari · últims 28 dies»: the home's line of the contacts that came through the form, with N for the number. */
const viaForm = (s: PanelStrings) => fill(s.homeContactsViaForm, { count: 'N' })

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
    slug: 'use-the-board-and-calendar',
    title: 'Fes servir el tauler i el calendari',
    intro: `A ${q(s.navContacts)} pots veure els contactes de quatre maneres. Al tauler i al calendari els mous d'un cop d'ull.`,
    steps: [
      `Al menú, obre ${q(s.navContacts)} i, a dalt, tria ${q(s.agendaViewBoard)} o ${q(s.agendaViewCalendar)}. ${q(s.agendaViewList)} és la vista de sempre i ${q(s.agendaViewSummary)} té les xifres.`,
      `Al tauler, cada columna és un estat. Arrossega una targeta a una altra columna per canviar-ne l'estat, o obre el menú ${q(s.boardMoveTo)} de la targeta i tria'l. Amb el teclat, el menú s'obre amb Retorn i l'estat es tria amb les fletxes.`,
      `Les columnes ${q(s.contactStatusWon)} i ${q(s.contactStatusLost)} només tenen els contactes tancats els últims ${BOARD_CLOSED_DAYS} dies. La resta són a ${q(s.agendaViewList)}, a ${q(s.contactsTabClosed)}.`,
      `Al calendari, cada seguiment surt el dia que toca. Arrossega'l a un altre dia per canviar-ne la data. A ${q(s.calendarUndatedTitle)} hi ha els contactes oberts que encara no en tenen cap: els ${UNDATED_LIMIT} més recents, si n'hi ha més, i la resta a ${q(s.agendaViewList)}.`,
      `Al mòbil, el calendari és una llista per dies. Per canviar la data d'un seguiment, obre el contacte i tria-la a ${q(s.contactFollowUp)}.`,
      `Cada canvi es desa de seguida i surt un avís amb ${q(s.agendaUndo)}. Si t'has equivocat, prem-lo i el contacte torna on era.`,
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
      `A ${q(s.accountPreferences)}, busca ${q(s.accountLanguage)}.`,
      'Tria el teu idioma. El panell canvia de seguida, en aquest navegador.',
    ],
  },
  {
    slug: 'how-figures-are-counted',
    title: 'Com es compten les xifres',
    intro: "Què vol dir cada número del panell i d'on surt.",
    steps: [
      "Un contacte és algú que ha escrit des d'un formulari de la web, o algú que l'equip ha apuntat a mà. Els clics als botons de telèfon o de WhatsApp de la web no són contactes i no es compten enlloc del panell.",
      `${q(s.homeFigureReceived)}, a ${q(s.navHome)}: els contactes arribats els últims 28 dies, per qualsevol canal. ${q(viaForm(s))} diu quants d'aquests han arribat pel formulari de la web. ${q(s.contactsTabTodo)}: els contactes en estat ${q(s.contactStatusNew)}, ara mateix. ${q(s.contactsTabActive)}: els que estan en ${q(s.contactStatusContacted)} o ${q(s.contactStatusQuoted)}, ara. ${q(s.contactsTabClosed)}: els que estan en ${q(s.contactStatusWon)} o ${q(s.contactStatusLost)}, en total.`,
      `${q(s.homeTodayTitle)}: els contactes nous i els que estan en curs amb el seguiment per avui o abans. La llista en mostra com a màxim ${TODAY_LIST_LIMIT}, del més antic al més recent. Per això el número de ${q(s.contactsTabTodo)} i la llargada de la llista de ${q(s.homeTodayTitle)} poden no coincidir. ${q(waiting(s))} compta des de l'últim canvi d'estat (o des que va arribar, si encara no n'ha canviat).`,
      `Les visites: ${q(s.homeVisitors)} són les persones diferents que han entrat a la web els últims 28 dies; qui torna un altre dia compta una sola vegada, per això no és la suma dels dies del gràfic. ${q(s.homePageviews)}: totes les pàgines que s'han obert aquests dies, també les repetides. ${q(s.homeBounce)}: de cada 100 visites, quantes han marxat després de veure una sola pàgina; com més baix, millor. ${s.homeVisitsConsent} Si no hi ha cap font de visites connectada, el panell diu ${q(s.sourceNotConnected)} i no mostra cap número.`,
      `A ${q(s.agendaViewSummary)} de l'agenda, ${q(s.summaryTodoLabel)} i ${q(s.summaryActiveLabel)} són ara mateix. ${q(s.summaryReceivedLabel)}: els contactes arribats, comparats amb els 7 dies d'abans.`,
      `${q(s.summaryResponseTitle)}: la mediana del temps que passa des que arriba un contacte fins al primer canvi d'estat. Només compta els contactes arribats pel formulari els últims 90 dies que ja han tingut aquest canvi; al costat diu quants en queden sense resposta, perquè no contestar no faci semblar més ràpid.`,
      `${q(s.summaryWonLabel)}: els contactes que han passat a ${q(s.contactStatusWon)} aquests dies, comptats pel dia en què hi van passar, sobre els tancats (guanyats i perduts) dels mateixos dies.`,
      `Cada període acaba avui i compta dies sencers segons l'hora de Madrid: «últims 7 dies» són avui i els 6 dies anteriors, i igual amb els 28 i els 90. Les setmanes van de dilluns a diumenge, i els gràfics del Resum mostren les últimes ${SUMMARY_WEEKS}, l'actual inclosa. El dia o la setmana que encara està en curs es dibuixa amb una línia discontínua: encara pot créixer.`,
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
    slug: 'use-the-board-and-calendar',
    title: 'Usa el tablero y el calendario',
    intro: `En ${q(s.navContacts)} puedes ver los contactos de cuatro maneras. En el tablero y en el calendario los mueves de un vistazo.`,
    steps: [
      `En el menú, abre ${q(s.navContacts)} y, arriba, elige ${q(s.agendaViewBoard)} o ${q(s.agendaViewCalendar)}. ${q(s.agendaViewList)} es la vista de siempre y ${q(s.agendaViewSummary)} tiene las cifras.`,
      `En el tablero, cada columna es un estado. Arrastra una tarjeta a otra columna para cambiar su estado, o abre el menú ${q(s.boardMoveTo)} de la tarjeta y elígelo. Con el teclado, el menú se abre con Intro y el estado se elige con las flechas.`,
      `Las columnas ${q(s.contactStatusWon)} y ${q(s.contactStatusLost)} solo tienen los contactos cerrados en los últimos ${BOARD_CLOSED_DAYS} días. El resto están en ${q(s.agendaViewList)}, en ${q(s.contactsTabClosed)}.`,
      `En el calendario, cada seguimiento sale el día que toca. Arrástralo a otro día para cambiar su fecha. En ${q(s.calendarUndatedTitle)} están los contactos abiertos que aún no tienen ninguno: los ${UNDATED_LIMIT} más recientes, si hay más, y el resto en ${q(s.agendaViewList)}.`,
      `En el móvil, el calendario es una lista por días. Para cambiar la fecha de un seguimiento, abre el contacto y elígela en ${q(s.contactFollowUp)}.`,
      `Cada cambio se guarda enseguida y sale un aviso con ${q(s.agendaUndo)}. Si te has equivocado, púlsalo y el contacto vuelve a donde estaba.`,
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
      `En ${q(s.accountPreferences)}, busca ${q(s.accountLanguage)}.`,
      'Elige tu idioma. El panel cambia enseguida, en este navegador.',
    ],
  },
  {
    slug: 'how-figures-are-counted',
    title: 'Cómo se cuentan las cifras',
    intro: 'Qué quiere decir cada número del panel y de dónde sale.',
    steps: [
      'Un contacto es alguien que ha escrito desde un formulario de la web, o alguien que el equipo ha apuntado a mano. Los clics en los botones de teléfono o de WhatsApp de la web no son contactos y no se cuentan en ninguna parte del panel.',
      `${q(s.homeFigureReceived)}, en ${q(s.navHome)}: los contactos llegados en los últimos 28 días, por cualquier canal. ${q(viaForm(s))} dice cuántos de ellos han llegado por el formulario de la web. ${q(s.contactsTabTodo)}: los contactos en estado ${q(s.contactStatusNew)}, ahora mismo. ${q(s.contactsTabActive)}: los que están en ${q(s.contactStatusContacted)} o ${q(s.contactStatusQuoted)}, ahora. ${q(s.contactsTabClosed)}: los que están en ${q(s.contactStatusWon)} o ${q(s.contactStatusLost)}, en total.`,
      `${q(s.homeTodayTitle)}: los contactos nuevos y los que están en curso con el seguimiento para hoy o antes. La lista muestra como máximo ${TODAY_LIST_LIMIT}, del más antiguo al más reciente. Por eso el número de ${q(s.contactsTabTodo)} y la longitud de la lista de ${q(s.homeTodayTitle)} pueden no coincidir. ${q(waiting(s))} cuenta desde el último cambio de estado (o desde que llegó, si aún no ha cambiado).`,
      `Las visitas: ${q(s.homeVisitors)} son las personas distintas que han entrado en la web en los últimos 28 días; quien vuelve otro día cuenta una sola vez, por eso no es la suma de los días del gráfico. ${q(s.homePageviews)}: todas las páginas que se han abierto en esos días, también las repetidas. ${q(s.homeBounce)}: de cada 100 visitas, cuántas se han ido después de ver una sola página; cuanto más bajo, mejor. ${s.homeVisitsConsent} Si no hay ninguna fuente de visitas conectada, el panel dice ${q(s.sourceNotConnected)} y no muestra ningún número.`,
      `En ${q(s.agendaViewSummary)} de la agenda, ${q(s.summaryTodoLabel)} y ${q(s.summaryActiveLabel)} son ahora mismo. ${q(s.summaryReceivedLabel)}: los contactos llegados, comparados con los 7 días de antes.`,
      `${q(s.summaryResponseTitle)}: la mediana del tiempo que pasa desde que llega un contacto hasta el primer cambio de estado. Solo cuenta los contactos llegados por el formulario en los últimos 90 días que ya han tenido ese cambio; al lado dice cuántos quedan sin respuesta, para que no contestar no parezca más rápido.`,
      `${q(s.summaryWonLabel)}: los contactos que han pasado a ${q(s.contactStatusWon)} en esos días, contados por el día en que pasaron, sobre los cerrados (ganados y perdidos) de los mismos días.`,
      `Cada periodo acaba hoy y cuenta días enteros según la hora de Madrid: «últimos 7 días» son hoy y los 6 días anteriores, e igual con los 28 y los 90. Las semanas van de lunes a domingo, y los gráficos del Resumen muestran las últimas ${SUMMARY_WEEKS}, la actual incluida. El día o la semana que todavía está en curso se dibuja con una línea discontinua: aún puede crecer.`,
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
    slug: 'use-the-board-and-calendar',
    title: 'Use the board and the calendar',
    intro: `${q(s.navContacts)} shows your contacts in four ways. On the board and the calendar you move them at a glance.`,
    steps: [
      `In the menu, open ${q(s.navContacts)} and, at the top, choose ${q(s.agendaViewBoard)} or ${q(s.agendaViewCalendar)}. ${q(s.agendaViewList)} is the usual view and ${q(s.agendaViewSummary)} has the figures.`,
      `On the board, each column is a status. Drag a card to another column to change its status, or open the card’s ${q(s.boardMoveTo)} menu and choose one. With the keyboard, Enter opens the menu and the arrow keys choose the status.`,
      `The ${q(s.contactStatusWon)} and ${q(s.contactStatusLost)} columns only hold the contacts closed in the last ${BOARD_CLOSED_DAYS} days. The rest are in the ${q(s.agendaViewList)}, under ${q(s.contactsTabClosed)}.`,
      `On the calendar, each follow-up shows on its day. Drag it to another day to change its date. ${q(s.calendarUndatedTitle)} lists the open contacts that have none yet: the ${UNDATED_LIMIT} most recent if there are more, and the rest in the ${q(s.agendaViewList)}.`,
      `On a phone, the calendar is a list by day. To change a follow-up’s date, open the contact and pick it under ${q(s.contactFollowUp)}.`,
      `Every change is saved at once, and a message offers ${q(s.agendaUndo)}. If you got it wrong, press it and the contact goes back where it was.`,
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
      `Under ${q(s.accountPreferences)}, find ${q(s.accountLanguage)}.`,
      'Choose your language. The panel switches straight away, in this browser.',
    ],
  },
  {
    slug: 'how-figures-are-counted',
    title: 'How the figures are counted',
    intro: 'What each number in the panel means and where it comes from.',
    steps: [
      'A contact is someone who wrote through a form on the site, or someone the team added by hand. Clicks on the site’s phone or WhatsApp buttons are not contacts and are not counted anywhere in the panel.',
      `${q(s.homeFigureReceived)}, on ${q(s.navHome)}: the contacts that arrived in the last 28 days, through any channel. ${q(viaForm(s))} says how many of them came through the site’s form. ${q(s.contactsTabTodo)}: the contacts with the status ${q(s.contactStatusNew)}, right now. ${q(s.contactsTabActive)}: the ones that are ${q(s.contactStatusContacted)} or ${q(s.contactStatusQuoted)}, now. ${q(s.contactsTabClosed)}: the ones that are ${q(s.contactStatusWon)} or ${q(s.contactStatusLost)}, in total.`,
      `${q(s.homeTodayTitle)}: the new contacts plus the ones in progress whose follow-up is today or earlier. The list shows at most ${TODAY_LIST_LIMIT}, oldest first. That is why the ${q(s.contactsTabTodo)} figure and the length of the ${q(s.homeTodayTitle)} list can differ. ${q(waiting(s))} counts from the last change of status (or from when it arrived, if it has not changed yet).`,
      `The visits: ${q(s.homeVisitors)} are the different people who came to the site in the last 28 days; someone who comes back another day counts once, so it is not the sum of the days in the chart. ${q(s.homePageviews)}: every page opened in those days, repeats included. ${q(s.homeBounce)}: out of every 100 visits, how many left after seeing a single page; lower is better. ${s.homeVisitsConsent} When no source of visits is connected, the panel says ${q(s.sourceNotConnected)} and shows no number.`,
      `In the agenda’s ${q(s.agendaViewSummary)}, ${q(s.summaryTodoLabel)} and ${q(s.summaryActiveLabel)} are right now. ${q(s.summaryReceivedLabel)}: the contacts that arrived, compared with the 7 days before.`,
      `${q(s.summaryResponseTitle)}: the median time from a contact arriving to its first change of status. It only counts the contacts that came through the form in the last 90 days and have had that change; beside it, how many are still unanswered, so that not answering never looks faster.`,
      `${q(s.summaryWonLabel)}: the contacts that moved to ${q(s.contactStatusWon)} in those days, counted by the day they moved, out of the closed ones (won and lost) of the same days.`,
      `Every period ends today and counts whole days in Madrid time: “last 7 days” is today and the 6 days before, and the same with 28 and 90. Weeks run Monday to Sunday, and the Summary’s charts show the last ${SUMMARY_WEEKS}, the current one included. The day or week still in progress is drawn with a dashed line: it can still grow.`,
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
