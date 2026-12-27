# Agents — {{name}}

Aquest repositori és la web de {{name}} (`{{slug}}`, {{domain}}). Les instruccions compartides per a qualsevol agent són aquí; `CLAUDE.md` només les importa.

## Abans de treballar

- Llegeix `README.md`, `PRODUCT.md`, `DESIGN.md` i `node_modules/@suburlabs/core/README.md` de la versió instal·lada. Comprova `git status` i conserva els canvis locals.
- Les ordres del projecte es corren des de l'arrel d'aquest repositori. Per a Next.js o el CMS, consulta la documentació i els tipus de les versions instal·lades.
- Les decisions, els canvis, les comprovacions executades i els pendents es desen al document de treball de `docs/client/`. El xat i la memòria d'una eina no en són l'únic registre.

## Què es pot editar

- La identitat i el contingut del client són a `src/site/`, `public/site/`, `PRODUCT.md`, `DESIGN.md` i `docs/client/`. Conserva la seva marca; no hi apliquis la de Subur.
- Les rutes i altres fitxers que genera `subur sync` no s'editen: el següent sync els sobreescriu. Les plantilles exactes del nucli tampoc no s'editen a mà. La llista i el contracte són al README del nucli instal·lat.
- Les funcionalitats comunes i les migracions compartides es desenvolupen a `subur-core`; evita copiar el nucli o afegir-hi excepcions pel nom d'aquest client.
- `.subur/` i el bloc `subur:start` de més avall els genera `subur-business`. No els editis ni dedueixis drets del contingut de demostració. Si falta la projecció, segueix el pas pendent del README abans de donar per confirmat el servei.
- Mai secrets, dades personals privades, bolcats de producció ni credencials al codi, als documents o al xat. Els `.env*.example` només descriuen variables.

## Comprovar i operar

- Executa les comprovacions pertinents (`pnpm check`, `pnpm typecheck`, `pnpm lint`) amb les dependències instal·lades. `subur sync` escriu fitxers generats; no el presentis com una lectura.
- Tot canvi d'esquema necessita una migració i comprovació amb dades existents en un entorn de prova. No apuntis proves o migracions a producció.
- L'operació de producció es prepara des del checkout de `subur-ops`, llegint-ne `AGENTS.md` i el runbook, i passant aquest clon amb `--repo <camí>`. Els desplegaments, la instal·lació de secrets, els `--apply` i les baixes de producció els executa l'operador.
- Commit, push, publicació i missatges al client segueixen l'autorització de la tasca. No són implícits en una petició d'edició.
- Indica què has comprovat i qualsevol comprovació pendent; no declaris executada una prova que no has pogut fer.

## Servei contractat

<!-- subur:start -->
Servei pendent de projecció. Des de `subur-business`, genera'l amb `pnpm -s subur client project {{slug}} --repo <camí a aquest clon>`.
<!-- subur:end -->
