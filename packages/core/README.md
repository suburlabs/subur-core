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

- `demo` (`boolean`): activa el mode demo. Sense valor, el decideix la variable d'entorn `SUBUR_DEMO=1`; per defecte és apagat. En mode demo el servidor només deixa canviar l'estat, la data de seguiment i el responsable d'un contacte, respon amb un 403 a la resta d'escriptures (notes, invitacions, restabliment de contrasenya incloses), el formulari públic respon com sempre però no desa res i no s'envia cap correu. Un avís damunt de totes les pantalles del panell, a qualsevol amplada, diu que és una demo amb dades fictícies. Serveix per a un compte compartit d'una demo pública.
- `panel.suburMark` (`boolean`, per defecte `true`): `false` treu del panell el nom i el text del logotip de Subur (per a un client que deixa el servei).

## El panell

El panell és la interfície que veu el client: una barra lateral pròpia a totes les pantalles i les pantalles Inici (que substitueix el tauler del motor), Contactes, Servei, Equip, Ajustos de la web i Ajuda; en clar i fosc, i en català, castellà i anglès, en tracte informal. Viu a `src/panel/`: `shell/` (la barra lateral), `screens/` i `views/` (les pantalles i la seva càrrega de dades), `ui/` (components de shadcn/ui) i `i18n/` (els textos).

Rols: `admin` és el propietari de la web i gestiona l'equip; `member` és un membre de l'equip (no veu Servei ni Equip); `superadmin` és l'operador. Un propietari convida amb `POST /api/users/invite` i `POST /api/users/:id/invite`: per correu si la web té correu de sortida, i si no, amb un enllaç per copiar.

Les pantalles **no importen mai el motor**: el que el panell en fa servir és a `src/panel/engine/surface.ts`. `tests/int/engineSurface.int.spec.ts` comprova contra el motor instal·lat les claus de configuració, les importacions d'execució, les variables CSS i els selectors de la llista, i falla si una importació d'execució del motor dins de `src/panel/` (fora d'`ui/`) no hi és o si la llista en porta una que ja no es fa servir. La resta de dependències del comportament del motor (la capa CSS on declara els estils, els noms d'operació que reben els *hooks*, el bloqueig de files dins de la transacció, les rutes REST, entre d'altres) són a la llista `behaviours`, cadascuna amb la prova que la fixa. Qualsevol cosa nova que el panell prengui del motor s'hi afegeix en el mateix canvi.

### Fulls d'estils, fonts i exports

`@suburlabs/core/css/panel.css` és un punt d'entrada públic del paquet (subcamí d'`exports`): és el full d'estils del panell (Tailwind sense el seu *reset*), i el client només l'arriba a veure a través del fitxer generat `src/app/(subur)/panel.css`. Retirar-lo seria un salt trencador. Les tipografies del panell són fitxers locals, que es serveixen per la ruta d'assets del nucli sota `/_subur/fonts/`.

### Registre de seccions

`src/panel/sections.ts` (`BASE_SECTIONS`) és la llista de seccions de la barra lateral. Cada secció declara el seu `id`, l'`href`, el grup, la icona i el text, els `roles` que la veuen i, si cal, el `module` que la governa i `whenMissing`: `hidden` (per defecte) la treu quan el mòdul no és actiu, `locked` la mostra bloquejada. `resolveSections` en fa la llista per rol i pels mòduls de la subscripció de la web. Una secció d'un mòdul es declara amb el mòdul: la mateixa entrada porta el `module`, i el mateix canvi activa per mòdul les seves col·leccions i endpoints, de manera que una web sense el mòdul no en necessita les credencials.

### Afegir un component de shadcn

`components.json` (a `packages/core/`) apunta els components a `src/panel/ui/`. No es fa servir `shadcn add` a seques: intentaria instal·lar una dependència que no existeix (un paquet `cn`) i escriuria al full d'estils del panell les variables de color i els tokens globals de shadcn, que ja tenim definits. Per això es porta només el codi oficial del component:

```sh
pnpm dlx shadcn@latest add <nom> --view
```

`--view` no escriu cap fitxer: imprimeix el codi oficial del component (l'argument opcional, `--view <fitxer>`, tria quin dels fitxers del component es mostra; no és una destinació). Aquest codi es desa a `src/panel/ui/<nom>.tsx` sense tocar-ne l'interior; només es reescriuen les línies d'importació a la convenció d'aquest paquet (`cn` des de `../../utilities/ui.js`, els germans com `./x.js`). Si el component en necessita d'altres (per exemple, `field` necessita `label` i `separator`), es porten igual.

Els components que usen estat o gestors porten la directiva `'use client'` pròpia de shadcn; `tests/int/useClient.int.spec.ts` fixa quants mòduls de `src` la porten, i s'hi actualitza el recompte.

### Dades personals

La col·lecció `contacts` (taules `contacts`, `contacts_notes` i `contacts_history`) guarda dades personals: nom, contacte i notes de qui escriu pel formulari. La reben tots els enviaments del formulari i també es poden crear a mà. Un contacte i l'enviament d'on ve s'esborren junts, en la mateixa transacció, s'esborri el que s'esborri; esborrar-los és cosa del propietari o de l'operador. Dues migracions la porten: `…_panel_member_role` (el valor `member` del rol) i `…_panel_contacts` (les taules, i un contacte per enviament existent, en estat «contactat» i amb la línia d'historial «Importat dels enviaments anteriors al panell nou»); corren quan el servei arrenca (`SUBUR_RUN_MIGRATIONS=1`) o amb `subur migrate`.

## Actualitzar el nucli

- **Sense canvi d'interfície** (*patch*, i *minor* que no la toca): la PR de Renovate, sola. Mou alhora `@suburlabs/core` i el `uses:` d'`image.yml` a la mateixa versió; el CI del client la valida amb `subur check` i la porta.
- **Amb canvi d'interfície** (un salt trencador: *minor* en `0.x`, *major* a partir de l'1.0): `pnpm install && pnpm exec subur update`, que torna a escriure les plantilles de la versió nova, i revisar-ne el `diff` abans de fer-ne commit. `subur check` ho demana amb aquesta mateixa ordre quan una plantilla exacta no és la de la versió instal·lada.
