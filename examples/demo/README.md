# Demo

Web de mostra del nucli (`@suburlabs/core`): una empresa de reformes inventada, «Reformes Exemple», a `demo.example`. Fa servir el paquet com ho farà un client i serveix per construir-lo, provar-lo i generar-ne les migracions (`pnpm -C ../.. migrate:create`).

`.subur/` és una fixture escrita a mà: en un repo de client el genera `subur-business` i no s'edita.

## En local

```bash
docker exec <contenidor-postgres> createdb -U subur subur_demo_dev   # la base de la demo, mai la d'una altra web
cp .env.example .env
pnpm -C ../.. install && pnpm -C ../.. build                         # el paquet, des del workspace
pnpm -s exec subur migrate
pnpm seed                                                            # preseed: la guarda de la base i subur sync
pnpm dev                                                             # http://localhost:3200
```

El `seed` i el `dev` no necessiten cap `subur sync` previ: els fitxers generats (i el mapa d'imports del panell) els escriu `subur sync`, que corre a `predev`, `prebuild` i `preseed` (aquí, després de `scripts/assert-demo-db.mjs`).

## Demo pública (mode demo)

`pnpm seed:panel` (després de `pnpm seed`; `preseed:panel` hi passa la mateixa guarda de la base) crea els dos comptes de la demo (`propietari@demo.example` i `equip@demo.example`, contrasenya a `scripts/panel-seed.ts`) i vint contactes inventats, repartits per les últimes dotze setmanes amb dates relatives al moment en què corre (els escriu pel camí normal i després n'hi posa les dates amb SQL); cada vegada esborra i torna a crear els comptes i tots els contactes. L'e2e del compte propi i el bloc sense demo de `demo.e2e.spec.ts` els necessiten: corre `pnpm seed:panel` abans de `pnpm test:e2e`. Amb `SUBUR_DEMO=1 pnpm dev`, el servidor només desa el que no deixa text lliure ni fitxers (l'estat, la data de seguiment i el responsable d'un contacte), respon a la resta amb «A la demo no es desa», el formulari públic respon com sempre sense guardar res i no s'envia cap correu. L'e2e d'aquest mode (`tests/e2e/demo.e2e.spec.ts` i el bloc de l'Inici amb visites d'exemple de `tests/e2e/panelA11y.e2e.spec.ts`) només corre amb `SUBUR_DEMO_E2E=1` contra un servidor arrencat a mà amb `SUBUR_DEMO=1` (`pnpm seed && pnpm seed:panel`, el servidor amb `SUBUR_DEMO=1` i, a un altre terminal, `SUBUR_DEMO_E2E=1 pnpm test:e2e tests/e2e/demo.e2e.spec.ts tests/e2e/panelA11y.e2e.spec.ts`).

L'e2e (`pnpm test:e2e`) necessita `PREVIEW_SECRET`, `SUBUR_ADMIN_EMAIL` i `SUBUR_ADMIN_PASSWORD` al `.env`: `cp .env.example .env` hi posa els valors només locals.

El paquet hi arriba **injectat** (`dependenciesMeta` al `package.json`): una còpia que resol el motor (dependències exactes del nucli) amb les mateixes variants de peers que la demo, que el declara a les mateixes versions exactes: `next` i els `@payloadcms/*` es resolen en un sol context, sense les dues còpies del motor del panell (el bug de contextos duplicats). Just després d'instal·lar només té els `files` publicats; després de cada build del paquet corregut per pnpm (`pnpm -C ../.. build`, `syncInjectedDepsAfterScripts` a `pnpm-workspace.yaml`) hi reflecteix tot el directori del paquet llevat de `node_modules`. Un `tsx scripts/build.ts` sense pnpm no la sincronitza. La fidelitat als `files` la prova l'acceptació amb el tarball.

Els fitxers de `src/app/**`, `src/proxy.ts` i `src/site/seed/run.ts` són generats: rutes primes sobre les fàbriques del paquet que escriu `subur sync` (a `predev`, `prebuild` i `preseed`), com a qualsevol client. No es versionen (són al `.gitignore`) ni s'editen: el `sync` següent desfà qualsevol canvi.
