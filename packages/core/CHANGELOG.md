# @suburlabs/core

## 0.3.0

### Minor Changes

- 895a66d: Segona passada visual del panell del client. L'Inici passa a ser el resum general de la web: les visites dels últims 28 dies (visitants, pàgines vistes i rebot, amb la comparació amb els 28 dies previs i una gràfica diària), els contactes rebuts, «Per fer avui», l'anell dels contactes per estat (amb els oberts al centre), les pàgines i l'activitat. Una web real encara no té font de visites: l'Inici ho diu en un sol bloc, sense cap xifra (mai un zero), i comença per «Per fer avui» i els contactes; el pas 2 hi connectarà la font real. En mode demo l'Inici mostra visites generades, marcades com a exemple. L'agenda de contactes té quatre vistes, triades pel paràmetre `view` de l'adreça: Llista (la de sempre, per defecte), Resum (xifres, la gràfica setmanal, l'embut, els canals, el temps de resposta i l'activitat), Tauler (arrossegar una targeta en canvia l'estat) i Calendari (arrossegar un seguiment en canvia la data; la llista dels oberts sense data en mostra els 50 més recents, amb el total i un enllaç a la Llista quan n'hi ha més); els moviments es poden desfer des de l'avís. Canvi de comportament de l'historial del contacte: un canvi d'estat que desfà l'últim, fet per la mateixa persona en dos minuts com a màxim, esborra aquella línia en lloc d'afegir-ne una, de manera que no deixa rastre. Pantalla nova El meu compte, a `/admin/me`, per a propietaris i membres: nom, correu, idioma del panell (per navegador), contrasenya (la pantalla en demana 10 caràcters) i tancar la sessió a tot arreu; el superadministrador continua a la pantalla de compte del motor. La barra lateral es pot plegar (ho recorda la galeta `panel_sidebar`) i el tema clar o fosc és un sol botó al costat de l'usuari. L'ajuda té una guia nova per al tauler i el calendari, i la de les xifres defineix cada xifra amb el seu període. Les gràfiques, el tauler i el calendari es carreguen només a la vista que els fa servir.
  
  Canvis d'interfície del paquet (tipus i registres interns del panell, que cap subcamí d'`exports` no publica): `ContactsScreenProps.view` passa a ser obligatori; `PanelActionError` porta `field` (el camp que el servidor ha rebutjat, si en diu un); la secció `account` del registre de seccions té dues entrades per rol, propietaris i membres a `/admin/me` i superadministrador a `/admin/account`, amb el mateix `id`; `WebFigures` en estat `ok` porta `lastDayInProgress`, que posa el lector (`withDayInProgress`), no la font; `AccountScreenProps` porta `languageSaved` (la confirmació en cada idioma, que passa la vista), obligatori; `HomeData` porta `todayTotal` i `CalendarData`, `undatedTotal`; el resum de l'agenda ja no porta `figures.dueToday`; `fill` passa de `i18n/strings.ts` a `i18n/fill.ts`; i la vista de prova temporal i la variable `SUBUR_PANEL_PREVIEW` desapareixen.
  
  Dependències d'execució noves, a versió exacta: `recharts` i `react-is` (les gràfiques), `@dnd-kit/core`, `@dnd-kit/sortable` i `@dnd-kit/utilities` (arrossegar) i `date-fns` i `@date-fns/tz` (el calendari). El paquet porta còpies de components de shadcn/ui i de ReUI (`src/panel/ui/`, `src/panel/reui/`), amb les seves llicències a `THIRD_PARTY_NOTICES.md`, que ara es publica. Cap migració ni canvi d'esquema.
  
  Per actualitzar una web: la interfície del client (plantilles, fitxers generats, tokens CSS consumits i subcamins d'`exports`) no canvia: `subur update` només hi mou la versió del nucli al `uses:` d'`image.yml`, com ja fa la PR de Renovate, i n'hi ha prou amb aquesta PR i el `subur check` del CI. Cal comprovar: que el build de la imatge passa amb les dependències noves; que l'Inici mostra el bloc de visites no connectades; que propietaris i membres arriben a El meu compte des de la fila d'usuari de la barra lateral; i, si la web té proves pròpies que renderitzen `ContactsScreen` o que esperaven l'Inici anterior, adaptar-les. El full d'estils del panell que compila cada client creix uns 55 KB (8 KB amb gzip) pels components nous, i la primera càrrega de JavaScript del panell, uns 16 KB amb gzip (872,8 KB a la demo, abans 856,7 KB). Límits que no canvien amb aquesta versió: el servidor no demana la contrasenya actual ni aplica el mínim de 10 caràcters, i un propietari pot escriure el nom, el correu i la contrasenya d'un membre a través de l'API.

## 0.2.0

### Minor Changes

- 8aeceb3: Panell nou per al client: una barra lateral pròpia a totes les pantalles (components de shadcn/ui a `src/panel/ui`) i les pantalles Inici (que substitueix el tauler del motor), Contactes, Servei, Equip, Ajustos de la web i Ajuda, en clar i fosc. Els textos són en català, castellà i anglès, sempre en tracte informal (els del panell que ja hi eren passen també al tracte informal). El panell no importa el motor des de les pantalles: el que en fa servir és a `src/panel/engine/surface.ts`. Una prova hi comprova contra el motor instal·lat les claus de configuració, les importacions d'execució, les variables CSS i els selectors, i que cada importació d'execució del motor dins de `src/panel/` (fora d'`ui/`) hi sigui; la resta de dependències del comportament del motor hi són a `behaviours`, cadascuna amb la prova que la fixa. Les seccions de la barra lateral són a un registre (`src/panel/sections.ts`): cada una declara els rols que la veuen i, si cal, el mòdul que la governa i si sense el mòdul s'amaga o es mostra bloquejada.
  
  Fitxer generat nou: `src/app/(subur)/panel.css`. Un client que actualitza l'obté amb `subur sync` (que corre a `predev`, `prebuild` i `preseed`, i per tant al build de la imatge); `subur update` reescriu el `.dockerignore` (plantilla exacta) i afegeix al `.gitignore` les línies que hi falten, però no escriu el fitxer, i `subur check` demana el `sync` fins que el fitxer hi és. El `layout.tsx` generat del panell l'importa. El paquet exporta `./css/panel.css`, i les fonts locals del panell es serveixen per la ruta d'assets que ja hi havia, sota `/_subur/fonts/`.
  
  Col·lecció nova `contacts` (taules `contacts`, `contacts_notes` i `contacts_history`), que reben tots els enviaments del formulari i que es poden crear a mà; guarda dades personals. Un contacte i el seu enviament s'esborren junts, s'esborri el que s'esborri, i esborrar un enviament del formulari passa a ser només del propietari o de l'operador (abans, de qualsevol usuari amb sessió). Dues migracions, que corren quan el servei arrenca (`SUBUR_RUN_MIGRATIONS=1`, com les anteriors) o amb `subur migrate`: `panel_member_role` (el valor nou `member` del rol d'usuari) i `panel_contacts` (crea les taules i hi porta un contacte per cada enviament que ja existia, en estat «contactat», amb una línia d'historial que diu que s'ha importat dels enviaments anteriors al panell nou). Els usuaris existents conserven el rol.
  
  Rols: `admin` passa a ser el propietari de la web i gestiona l'equip; el rol nou `member` és un membre de l'equip sense accés a Servei ni a Equip. Un propietari convida amb `POST /api/users/invite` i `POST /api/users/:id/invite`: per correu si la web té correu de sortida, i si no, amb un enllaç per copiar.
  
  Opcions noves de `buildSuburConfig`: `demo` (també s'activa amb la variable d'entorn `SUBUR_DEMO=1`; apagat per defecte), que per a un compte compartit d'una demo pública només deixa canviar l'estat, la data de seguiment i el responsable d'un contacte, respon amb un 403 a la resta d'escriptures, no desa els enviaments del formulari públic, no envia cap correu i mostra un avís de demo damunt de totes les pantalles; i `panel.suburMark` (per defecte `true`), que amb `false` treu del panell el nom i el logotip de Subur, per a un client que deixa el servei.
  
  `runSeed` també esborra `contacts` (abans dels enviaments d'on venen). Les columnes per defecte de la llista de pàgines canvien.
  
  Interfície del client: canvia la llista de fitxers generats i la plantilla de `.gitignore` i `.dockerignore`; per això és un salt `minor` (0.x). Cal executar `pnpm install && pnpm exec subur update`, revisar el `diff`, i el `sync` següent (a `dev` o `build`) escriu el fitxer nou.

## 0.1.2

### Patch Changes

- 8a99c2b: Hero: quan el navegador no deixa reproduir el film fins que hi ha un gest (Safari amb el mode de baix consum, al Mac i a l’iPhone), l’escenari passa a l’estat nou `ready` i un botó sobre la imatge el demana: «Haga clic y desplácese», o «Toque y desplácese» en una pantalla tàctil (dos textos nous de la interfície, `heroFilmPlay` i `heroFilmPlayTouch`). Al mòbil ocupa la franja del carril fins que el film arrenca. Fer scroll no és un gest: fins ara, el visitant només veia les fotos. Afegeix la migració `20261111_105420_hero_film_play` (dues columnes que admeten nul a `site_settings_locales`).

## 0.1.1

### Patch Changes

- f34a16d: Primera publicació des del CI (trusted publishing i procedència).

## 0.1.0

### Minor Changes

- 9e509ee: Primera versió dels dos paquets: `create-subur-app`, `subur sync`, `subur check`, `subur update`, les plantilles del client, el motor com a dependència exacta del nucli i els workflows de publicació i de client.
