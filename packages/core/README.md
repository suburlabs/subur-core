# @suburlabs/core

El nucli de les webs de Subur: les col·leccions, els blocs, els camps, els hooks, les migracions i la interfície compartida que cada web de client importa per subcamins (`@suburlabs/core/site`, `@suburlabs/core/ui`, `@suburlabs/core/contract`, …). Es publica amb llicència MIT (vegeu `LICENSE`); el codi viu a [suburlabs/subur-core](https://github.com/suburlabs/subur-core). Els consumidors compilen amb `"moduleResolution": "bundler"` (com la plantilla) o amb `skipLibCheck`: les declaracions de `dist` importen `next/cache`, `next/headers` i `next/server`, que `next` no exposa amb un mapa `exports` i que, sota `NodeNext` sense `skipLibCheck`, no es resolen.

## Dependències

El nucli porta el motor (`payload` i els `@payloadcms/*`), Next, React, Tailwind (`tailwindcss` i `@tailwindcss/postcss`), `eslint-config-next` i `graphql` com a **dependències exactes**: una versió del nucli fixa tota la pila. Un client **no els declara** al seu `package.json`; el `.npmrc` de la plantilla els hissa a l'arrel de `node_modules` (bins inclosos), de manera que `next`, el `postcss.config` i l'`eslint.config` del client els resolen sense declarar-los. `subur check` vigila que cap client no els torni a declarar. La demo del *workspace* (`examples/demo`, amb el paquet injectat) sí que els declara, a les mateixes versions exactes que el nucli, perquè resolgui el motor al seu propi context i la còpia injectada en vegi la mateixa variant; `tests/int/engineDeps.int.spec.ts` ho comprova.

## Un client

```sh
npx create-subur-app <dir> --slug <id> --domain <domini> --locale ca|es --name "<nom>"
```

La CLI crea el repositori d'un client amb la versió del nucli que porta, l'instal·la, en comprova el build i en fa el primer commit. El repositori té tres menes de fitxers:

- **Del client** (versionats; els edita qui fa la web): `src/site/` (`site.config.ts`, que només importa `@suburlabs/core/site`; `theme.css`; `fonts.ts`; el contingut i els mitjans del seed), `next.config.ts` (`export default withSubur({ … })`), `public/site/`, `vendor/`, els `.env*.example` i el `package.json` (els scripts `dev` i `start` són seus; la resta, del contracte). Tot `src/site/` importa només l'API del client: `@suburlabs/core/site`, `@suburlabs/core/seed`, `@suburlabs/core/types` i `@suburlabs/core/ui` (i `fonts.ts`, `next/font/google`).
- **Plantilles exactes** (versionades, però del nucli): `Dockerfile`, `.dockerignore`, `docker-compose.dev.yml`, `eslint.config.mjs`, `next-sitemap.config.cjs`, `postcss.config.js`, `src/payload.config.ts`, `src/subur-env.d.ts` i `tsconfig.json`; i, a l'arrel del repositori, `.github/workflows/image.yml`, `.npmrc`, `pnpm-workspace.yaml` i `renovate.json`. No s'editen a mà: `subur check` les compara byte a byte amb les de la versió instal·lada.
- **Generats** (propietat del nucli, ni versionats ni editats): els escriu `subur sync`.

## `subur sync`

Corre a `predev`, a `prebuild` (i, per tant, al build de la imatge) i a `preseed`. Escriu una llista tancada de fitxers propietat del nucli tal com són a `templates/generated/` del paquet: els fitxers de ruta de `src/app/` (el web públic, el panell i l'API), `src/app/(frontend)/globals.css`, `src/app/(subur)/panel.css` (el full d'estils del panell: el `layout.tsx` generat del panell l'importa, i ell importa `@suburlabs/core/css/panel.css`), `src/proxy.ts` i `src/site/seed/run.ts`; després, el motor hi genera el mapa d'imports del panell, `src/app/(subur)/admin/importMap.js`. Només reescriu el que ha canviat, i de manera atòmica; no necessita base de dades ni secrets. Aquests fitxers són al `.gitignore` i al `.dockerignore` de la plantilla (amb els claudàtors escapats) i **no s'editen**: el `sync` següent desfà qualsevol canvi. Un client pot afegir rutes pròpies fora de la llista.

## `subur check`

Comprova que el client del directori actual té la forma que el nucli espera, i surt amb codi 1 i un problema per línia si no la té (`check: ok (N comprovacions)` si la té). Corre al CI del client, després de `subur sync`. Les 11 comprovacions:

1. El client és un repositori git (sense repositori no se n'avalua cap altra).
2. Les plantilles exactes de l'app són, byte a byte, les de la versió instal·lada.
3. Les plantilles exactes del repositori (`.github/workflows/image.yml`, `.npmrc`, `pnpm-workspace.yaml`, `renovate.json`), també.
4. El `.gitignore` porta cada línia obligatòria (en pot portar més).
5. Cada fitxer generat i el mapa d'imports hi són, no estan versionats i git els ignora.
6. El `package.json`: `@suburlabs/core` a la versió exacta instal·lada (o el seu *tarball* de `vendor/`), cap paquet del motor declarat (ni a `dependencies`, `devDependencies`, `optionalDependencies` o `peerDependencies`, ni re-fixat amb `overrides`, `resolutions`, `pnpm.overrides` o `pnpm.packageExtensions`), cap `.pnpmfile.cjs` ni `.pnpmfile.mjs` a l'arrel (en un membre, tampoc en cap directori fins a l'arrel del repositori), i `packageManager`, `type`, `engines.node` i els scripts del contracte com a la plantilla.
7. `theme.css` defineix al `:root` clar cada token que el CSS del nucli consumeix, i no redefineix cap propietat que el nucli ja defineix a `:root` o a `.dark`.
8. `themeColor` de `site.config.ts` té exactament `light` i `dark`, iguals al `--background` de `:root` i de `.dark` de `theme.css`.
9. `src/site/` (llevat dels generats) importa només l'API del client; `site.config.ts`, només `@suburlabs/core/site`. Els enllaços simbòlics sota `src/site/` no s'escanegen (no se segueixen ni es llegeixen).
10. `next.config.ts` importa `withSubur` de `@suburlabs/core/next` i l'exporta per defecte.
11. Hi ha un directori `vendor/` (el `Dockerfile` el copia; n'hi ha prou amb un `README.md`).

En un membre d'un *workspace* (com `examples/demo`, que no és l'arrel del seu repositori) la (3) s'omet i ho diu (`check: membre d'un workspace: 4 fitxers de repositori no comprovats …`), i la (6) hi admet `workspace:*` per al nucli i els paquets del motor (només a `dependencies` i `devDependencies`) a la versió exacta que en porta el nucli, i que `preseed` porti una sola ordre simple davant del de la plantilla (`<ordre> && subur sync`; la demo hi verifica la base abans del seed): hi corren 10 comprovacions.

## `buildSuburConfig`: opcions del panell

`buildSuburConfig(siteConfig, { baseDir, … })` (a `src/payload.config.ts`, plantilla exacta) accepta, a més de les que ja hi eren:

- `demo` (`boolean`): activa el mode demo. Sense valor, el decideix la variable d'entorn `SUBUR_DEMO=1`; per defecte és apagat. En mode demo el servidor només deixa canviar l'estat, la data de seguiment i el responsable d'un contacte, respon amb un 403 a la resta d'escriptures (notes, invitacions, restabliment de contrasenya i, a El meu compte, el nom, el correu, la contrasenya i «Tanca la sessió a tot arreu» incloses; l'idioma del panell, que és una galeta del navegador, sí que es canvia), el formulari públic respon com sempre però no desa res i no s'envia cap correu. Un avís damunt de totes les pantalles del panell, a qualsevol amplada, diu que és una demo amb dades fictícies, i l'Inici hi mostra visites generades, marcades com a exemple. Serveix per a un compte compartit d'una demo pública.
- `panel.suburMark` (`boolean`, per defecte `true`): `false` treu del panell el nom i el text del logotip de Subur (per a un client que deixa el servei).

## El panell

El panell és la interfície que veu el client: una barra lateral pròpia a totes les pantalles i les pantalles Inici (que substitueix el tauler del motor), Contactes, Servei, Equip, Ajustos de la web, Ajuda i El meu compte; en clar i fosc, i en català, castellà i anglès, en tracte informal. Viu a `src/panel/`: `shell/` (la barra lateral), `screens/` i `views/` (les pantalles i la seva càrrega de dades), `data/` (les lectures), `client/` (les escriptures des del navegador), `help/` (les guies), `i18n/` (els textos), `ui/` i `hooks/` (components de shadcn/ui) i `reui/` (components de ReUI); vegeu [Components de tercers](#components-de-tercers-shadcnui-i-reui).

Rols: `admin` és el propietari de la web i gestiona l'equip; `member` és un membre de l'equip (no veu Servei ni Equip); `superadmin` és l'operador. Un propietari convida amb `POST /api/users/invite`: per correu si la web té correu de sortida, i si no, amb un enllaç per copiar. `POST /api/users/:id/invite` envia un enllaç nou a algú que ja és a l'equip, i només per correu: qui té l'enllaç posa la contrasenya d'aquell compte i hi entra, de manera que a un propietari no se li retorna mai (sense correu de sortida respon 409 abans d'emetre res; si l'enviament falla, 502). Al superadministrador sí que se li retorna. La pantalla Equip no ofereix «Torna a enviar l'enllaç» on no pot arribar (`TeamData.canResend`).

Credencials, regles del servidor (`collections/Users/hooks/guardCredentialChanges.ts`): tota contrasenya que es posa per l'API té com a mínim 10 caràcters (canvi, creació i l'enllaç d'una invitació o d'una contrasenya oblidada; l'API local sense usuari — arrencada, sembrat, CLI — no hi queda subjecta); només el superadministrador escriu el correu o la contrasenya d'una altra persona; i un propietari o un membre que canvia el seu correu o la seva contrasenya ha d'enviar `currentPassword`, que el servidor comprova amb l'entrada del motor (els intents equivocats compten per al bloqueig) i no desa. El superadministrador, que treballa des de les pantalles del motor, només queda subjecte al mínim. Per GraphQL no es pot canviar la contrasenya ni el correu propis: l'esquema no té on dir l'actual.

Dues proteccions generals de `buildSuburConfig`: tota escriptura amb una clau `__proto__` a les dades, a qualsevol profunditat, es rebutja amb un 400 a totes les col·leccions i globals (`hooks/refuseProtoKeys.ts`: cap client legítim n'envia, i el que porta a dins no passa per les regles dels camps); i les respostes REST d'un error de validació conserven el camp que l'error assenyala encara que el build de producció doni a la ruta una còpia pròpia de les classes d'error del motor (`hooks/keepFieldErrors.ts`).

Les pantalles **no importen mai el motor**: el que el panell en fa servir és a `src/panel/engine/surface.ts`. `tests/int/engineSurface.int.spec.ts` comprova contra el motor instal·lat les claus de configuració, les importacions d'execució, les variables CSS i els selectors de la llista, i falla si una importació d'execució del motor dins de `src/panel/` (fora d'`ui/`) no hi és o si la llista en porta una que ja no es fa servir. La resta de dependències del comportament del motor (la capa CSS on declara els estils, els noms d'operació que reben els *hooks*, el bloqueig de files dins de la transacció, les rutes REST, entre d'altres) són a la llista `behaviours`, cadascuna amb la prova que la fixa. Qualsevol cosa nova que el panell prengui del motor s'hi afegeix en el mateix canvi.

### Les pantalles

- **Inici** (`/admin`): el resum general de la web. Les visites dels últims 28 dies (visitants, pàgines vistes, rebot, cadascuna amb la comparació amb els 28 dies previs, i la gràfica diària), els contactes rebuts en 28 dies (i quants pel formulari), «Per fer avui», l'anell dels contactes per estat (tots els estats, amb el nombre d'oberts al centre), les pàgines i l'activitat recent. Sense font de visites (avui, totes les webs reals) l'Inici comença per «Per fer avui» i els contactes, i les visites són un sol bloc que diu que no estan connectades, sense cap xifra; vegeu [Les visites](#les-visites-webfigures).
- **Contactes** (`/admin/contacts`): l'agenda, amb quatre vistes que tria el paràmetre `view` de l'adreça: `list` (la llista, per defecte i quan el valor no és conegut), `summary` (el resum: quatre xifres, els rebuts per setmana de les últimes 12 setmanes, l'embut per etapes, els canals, el temps fins a la primera resposta, l'activitat i, des de 10 contactes, el flux de canal a resultat), `board` (el tauler: una columna per estat; les de guanyats i perduts només porten els tancats dels últims 90 dies) i `calendar` (el calendari del mes dels seguiments, amb `month=AAAA-MM`, i la llista dels oberts sense data: els 50 més recents, `UNDATED_LIMIT`, amb el total a la capçalera i un enllaç a la llista quan n'hi ha més). La llista sempre es carrega (porta el contacte obert, l'equip i els recomptes); cada altra vista hi afegeix només les seves dades. Moure una targeta o un seguiment desa el canvi i mostra un avís amb «Desfés»; al telèfon el calendari és una llista per dies i la data es canvia a la fitxa del contacte.
- **El meu compte** (`/admin/me`), per a propietaris i membres: el nom, el correu, l'idioma del panell (es desa en aquest navegador, a la galeta d'idioma del motor; no al compte), la contrasenya (cal escriure l'actual; la nova té com a mínim 10 caràcters, i la pantalla ho diu sota el camp) i «Tanca la sessió a tot arreu». Un correu nou també demana la contrasenya actual. El superadministrador hi és redirigit a la pantalla de compte del motor (`/admin/account`). **Límits actuals**: un correu nou no es verifica; les altres sessions continuen obertes després de canviar la contrasenya (la pantalla ho diu i apunta a tancar-les totes); i comprovar la contrasenya actual obre una sessió que ningú no fa servir i que caduca sola.
- **La barra lateral** es plega a una columna d'icones (amb el nom de cada enllaç en un *tooltip*) i ho recorda entre pàgines amb la galeta `panel_sidebar` (`collapsed` o `expanded`), que el servidor llegeix per dibuixar-la ja plegada. El botó de tema, a la dreta de l'usuari, canvia entre clar i fosc i escriu la preferència del motor (la seva galeta i `html[data-theme]`), l'única que hi ha.
- **Els avisos** (*toasts*) són els del motor: un sol contenidor, i les pantalles els llancen amb `useNotify()`.
- **Ajuda**: set guies; «Com es compten les xifres» defineix cada xifra de l'Inici i del resum (període inclòs) i «Fes servir el tauler i el calendari» explica les vistes noves. `tests/int/panelHelp.int.spec.ts` comprova que cada xifra hi té la seva definició en els tres idiomes.

La vista de prova temporal dels components de tercers i l'interruptor `SUBUR_PANEL_PREVIEW` ja no existeixen.

### Les visites (`WebFigures`)

`WebFigures` (a `src/panel/data/types.ts`) té tres estats:

- `ok`: les xifres d'un període de 28 dies (`periodDays`): `visitors`, `pageviews` i `bounceRate` (percentatge), cadascuna amb el valor del període i el dels 28 dies previs; `daily`, els visitants de cada dia del calendari de Madrid (`AAAA-MM-DD`), del més antic al més recent, un per dia; `sample`, si són xifres generades; i `lastDayInProgress`.
- `disconnected`: la web no té font de visites.
- `unavailable`: la font hi és però ara no s'ha pogut llegir.

Una font torna les xifres mesurades (`MeasuredWebFigures`, sense `lastDayInProgress`) i el lector de `src/panel/data/web.ts` hi afegeix `lastDayInProgress` amb `withDayInProgress`: és cert només quan l'últim dia de `daily` és avui a Madrid, i llavors la gràfica en dibuixa el tram discontinu i diu que el dia encara es compta. Una font que respon fins ahir no té cap dia en curs. Avui cap web real no té font: `getWebFigures` torna `disconnected`. En mode demo torna xifres generades (`sample: true`), marcades a cada xifra amb «Exemple» i a la gràfica amb «Dades d'exemple». Una web sense connexió o amb la font no disponible mai no mostra un zero: mostra un sol bloc que ho diu. **El pas 2** (un canvi posterior) hi connecta la font real d'analítica: la font tornarà `MeasuredWebFigures` (o `unavailable` quan no respongui) i el contracte és pensat perquè les pantalles no s'hagin de tocar.

Les regles de les xifres: cada xifra diu el seu període («últims 28 dies», «últims 7 dies», «últims 90 dies»); una comparació sobre una base de menys de 20 s'escriu com a diferència absoluta («+2»), i des de 20, com a percentatge (`TREND_PERCENT_MIN_BASE`, a `screens/figureFormat.ts`); i tots els dies i les setmanes (de dilluns a diumenge) es compten al calendari de Madrid.

### Pes de la primera càrrega

Les peces pesades (les gràfiques, el tauler i el calendari) es carreguen a part, quan una vista les necessita (`lazy` a `screens/ContactsScreen.tsx` i a `screens/charts/lazy.tsx`). Cap mòdul del navegador no arriba a la taula de textos dels tres idiomes: cada pantalla rep els del seu idioma del servidor, i `fill` viu a part (`i18n/fill.ts`); `tests/int/useClient.int.spec.ts` ho comprova sobre `dist`. Mesurat a la 0.3.0, amb un build de producció de la demo, la primera càrrega de JavaScript de `/admin` és de 872,8 KB amb gzip (856,7 KB a la 0.2.0, mesurat igual: els fitxers d'entrada del *layout* del panell i de la seva pàgina, segons els manifests del build). Els components nous afegeixen uns 55 KB (8,3 KB amb gzip) al full d'estils del panell que compila cada client: 136 KB (21,5 KB amb gzip) a la demo a la 0.3.0, abans 81 KB (13,3 KB). Són mesures d'una versió, per comparar, no límits.

### Accessibilitat

`examples/demo/tests/e2e/panelA11y.e2e.spec.ts` passa l'anàlisi automàtica (en clar i en fosc, i falla amb qualsevol violació greu o crítica) per les pantalles del panell, hi fa recorreguts amb teclat i comprova que a 390 px cap pantalla no es desplaça de costat. No hi ha cap regla desactivada ni cap element exclòs. Decisions preses:

- El calendari dona cada seguiment al mes del component com un esdeveniment d'hora d'un dia sencer (`allDay: false`, de mitjanit a mitjanit a Madrid) i el dibuixa amb `renderEvent`: així queda dins de la cel·la del seu dia, i no a la capa dels esdeveniments de tot el dia, que el component posa fora de les cel·les de la fila. `tests/int/agendaCalendarView.int.spec.tsx` ho fixa.
- El desplaçament lateral del tauler és una regió amb nom i una parada de tabulació, amb el focus visible, a qualsevol amplada (també quan no desplaça res).
- Les gràfiques d'àrea prenen el teclat (les fletxes en recorren els punts) amb un contorn visible, i cada gràfica es pot veure com a taula amb l'interruptor de la seva capçalera.
- L'anell d'estats i l'embut queden amagats a les tecnologies d'assistència (amb la capa d'accessibilitat de la biblioteca de gràfiques apagada): la llista del costat diu el mateix.
- A l'Inici, des de 1024 px, el focus segueix l'ordre del document per blocs (les visites, després els contactes i «Per fer avui»), encara que la targeta de contactes es vegi a la primera fila; per sota de 1024 px els blocs s'apilen en aquest mateix ordre.
- Els avisos s'anuncien (regió `aria-live`) i «Desfés» s'arriba amb el teclat: Alt+T i després Tab.

### Fulls d'estils, fonts i exports

`@suburlabs/core/css/panel.css` és un punt d'entrada públic del paquet (subcamí d'`exports`): és el full d'estils del panell (Tailwind sense el seu *reset*), i el client només l'arriba a veure a través del fitxer generat `src/app/(subur)/panel.css`. Retirar-lo seria un salt trencador. Les tipografies del panell són fitxers locals, que es serveixen per la ruta d'assets del nucli sota `/_subur/fonts/`.

### Registre de seccions

`src/panel/sections.ts` (`BASE_SECTIONS`) és la llista de seccions de la barra lateral. Cada secció declara el seu `id`, l'`href`, el grup, la icona i el text, els `roles` que la veuen i, si cal, el `module` que la governa i `whenMissing`: `hidden` (per defecte) la treu quan el mòdul no és actiu, `locked` la mostra bloquejada. `resolveSections` en fa la llista per rol i pels mòduls de la subscripció de la web. Un `id` es pot repetir amb rols que no es toquen: la secció `account` té dues entrades, `/admin/me` per a propietaris i membres i `/admin/account` per al superadministrador, i cada rol en rep una. Una secció d'un mòdul es declara amb el mòdul: la mateixa entrada porta el `module`, i el mateix canvi activa per mòdul les seves col·leccions i endpoints, de manera que una web sense el mòdul no en necessita les credencials.

### Components de tercers (shadcn/ui i ReUI)

El panell porta còpies del codi de dos conjunts de components, tal com els publiquen els seus registres: shadcn/ui a `src/panel/ui/` (i `src/panel/hooks/`) i ReUI a `src/panel/reui/` (el tauler, `kanban.tsx`; el calendari, `event-calendar/`; i `timeline`, `icon-tile`, `icon-stack`, `frame` i `badge`). Aquests fitxers **no s'editen per dins**: només se'n reescriuen les línies d'importació a la convenció del paquet (camins relatius acabats en `.js`, i `cn` des de `src/utilities/ui.ts`). Qualsevol adaptació es fa des de fora, amb les propietats i els punts d'extensió del component (per exemple, `renderEvent` del calendari) o embolcallant-lo en una pantalla pròpia. `THIRD_PARTY_NOTICES.md`, que es publica amb el paquet, porta la llicència MIT de tots dos i diu quins fitxers en vénen. `eslint.config.mjs` hi apaga tres regles de `react-hooks` només per a `src/panel/reui/**`, perquè és codi de tercers. `tests/int/panelThirdParty.int.spec.ts` comprova que només hi ha importacions relatives, que res de fora de `src/panel/` no els importa (ni els seus paquets), que les dependències que han portat són a versions exactes i que els avisos es publiquen.

Les dependències d'execució que han portat, totes a versió exacta:

- `recharts`: les gràfiques (el component `chart` de shadcn/ui s'hi basa).
- `react-is`, a la mateixa versió que React: la biblioteca de gràfiques el necessita i, sense fixar-lo, se'n resolia una versió que no reconeix els fragments de React 19.
- `@dnd-kit/core`, `@dnd-kit/sortable` i `@dnd-kit/utilities`: arrossegar al tauler i al calendari.
- `date-fns` i `@date-fns/tz`: les dates del calendari de ReUI.

`react-day-picker` és una dependència **de desenvolupament**: només la importen el selector de dies de shadcn/ui (`ui/calendar.tsx`) i la navegació del calendari de ReUI (`reui/event-calendar/event-calendar-nav.tsx`), que es conserven a `src` amb el seu conjunt per a una funció posterior però que cap mòdul publicat no importa (no arriben a `dist`). La necessita el `typecheck`. Si un dia una pantalla els importa, la prova «the built package never imports react-day-picker» falla i la dependència ha de tornar a `dependencies`.

Per afegir o actualitzar un component, la CLI de shadcn **mai no corre dins del repositori**: reescriuria components que ja hi són, posaria al full d'estils del panell les variables de color i els tokens globals de shadcn (que ja tenim definits a `panel-tokens.css`), afegiria el paquet `cn` (no cal: el `cn` de `src/utilities/ui.ts` fa el mateix, `clsx` més `tailwind-merge`, a més amb les mides de text del tema) i escriuria les dependències amb rangs. El procediment:

1. Copia `packages/core` (sense `node_modules`, `dist` ni `.build`) a una carpeta fora del repositori. `components.json` ja hi porta el registre `@reui`.
2. A la còpia, `pnpm dlx shadcn@latest add <component>… --yes --overwrite`, amb el nom de shadcn/ui (`chart`) o el del registre de ReUI (`@reui/kanban`).
3. Porta al repositori només els fitxers del component: els de `src/panel/ui/` nous o actualitzats i els de `src/components/reui/**` a `src/panel/reui/**`. Si el component en necessita d'altres, es porten igual.
4. Reescriu-ne només les importacions: `src/<camí>` a un camí relatiu acabat en `.js`, i `cn` a `../../utilities/ui.js` (o `../../../utilities/ui.js` des de `event-calendar/`). Un `diff` amb la sortida de la CLI no ha de mostrar cap altra línia.
5. Afegeix les dependències noves a `package.json` a la versió exacta que la CLI ha resolt, i el component a `THIRD_PARTY_NOTICES.md` si és d'un conjunt nou.
6. Els components que usen estat o gestors porten la directiva `'use client'`; `tests/int/useClient.int.spec.ts` fixa quants mòduls de `src` la porten (i quins no s'importen enlloc), i s'hi actualitza el recompte.

Els colors d'estat que llegeixen els components de ReUI (`--success`, `--warning`, `--info`, `--focus`, `--invert` i els seus `-foreground`) i els de les gràfiques (`--chart-1…5`, `--chart-stage-*`) els defineix `panel-tokens.css` per a tots dos temes; un client no n'ha de definir cap. Les insígnies d'estat sòlides de ReUI no es fan servir (el text blanc no arriba al contrast en tots dos temes): el panell usa les variants `-light`.

### Dades personals

La col·lecció `contacts` (taules `contacts`, `contacts_notes` i `contacts_history`) guarda dades personals: nom, contacte i notes de qui escriu pel formulari. La reben tots els enviaments del formulari i també es poden crear a mà. Un contacte i l'enviament d'on ve s'esborren junts, en la mateixa transacció, s'esborri el que s'esborri; esborrar-los és cosa del propietari o de l'operador. Dues migracions la porten: `…_panel_member_role` (el valor `member` del rol) i `…_panel_contacts` (les taules, i un contacte per enviament existent, en estat «contactat» i amb la línia d'historial «Importat dels enviaments anteriors al panell nou»); corren quan el servei arrenca (`SUBUR_RUN_MIGRATIONS=1`) o amb `subur migrate`.

L'historial d'un contacte només l'escriu el servidor: una línia en arribar i una per cada canvi d'estat, amb qui i quan. Un canvi que desfà exactament l'últim (de B a A just després d'A a B), fet per la mateixa persona en dos minuts com a màxim (`REVERT_WINDOW_MS`), esborra aquella línia en lloc d'afegir-ne una: un moviment desfet des de l'avís, o corregit de seguida a la llista, no deixa rastre ni compta a les xifres. La primera línia no s'esborra mai.

### Desenvolupament

- Després de reconstruir `dist` amb `next dev` en marxa, el full d'estils del panell en desenvolupament pot quedar antic: atura el servidor, esborra `examples/demo/.next/dev` i torna'l a arrencar.
- `pnpm seed:panel` (a `examples/demo`) crea vint contactes inventats repartits per les últimes dotze setmanes, amb dates relatives al moment en què corre: els escriu pel camí normal i després hi posa les dates amb SQL (`contacts`, `contacts_history`, `contacts_notes`). Vegeu el README de la demo.
- L'e2e del mode demo necessita un servidor arrencat amb `SUBUR_DEMO=1` (`SUBUR_DEMO=1 pnpm dev`, a `examples/demo`) i, a un altre terminal, `SUBUR_DEMO_E2E=1 pnpm test:e2e tests/e2e/demo.e2e.spec.ts tests/e2e/panelA11y.e2e.spec.ts`. Sense `SUBUR_DEMO_E2E=1`, aquestes proves de demo se salten.

## Actualitzar el nucli

- **Sense canvi d'interfície** (*patch*, i *minor* que no la toca): la PR de Renovate, sola. Mou alhora `@suburlabs/core` i el `uses:` d'`image.yml` a la mateixa versió; el CI del client la valida amb `subur check` i la porta.
- **Amb canvi d'interfície** (un salt trencador: *minor* en `0.x`, *major* a partir de l'1.0): `pnpm install && pnpm exec subur update`, que torna a escriure les plantilles de la versió nova, i revisar-ne el `diff` abans de fer-ne commit. `subur check` ho demana amb aquesta mateixa ordre quan una plantilla exacta no és la de la versió instal·lada.
