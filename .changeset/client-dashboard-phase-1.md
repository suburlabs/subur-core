---
"@suburlabs/core": minor
"create-subur-app": minor
---

Panell nou per al client: una barra lateral pròpia a totes les pantalles (components de shadcn/ui a `src/panel/ui`) i les pantalles Inici (que substitueix el tauler del motor), Contactes, Servei, Equip, Configuració del web i Ajuda, en clar i fosc. Els textos són en català, castellà i anglès, sempre en tracte informal (els del panell que ja hi eren passen també al tracte informal). El panell no importa el motor des de les pantalles: tot el que en fa servir és a `src/panel/engine/surface.ts`, amb una prova que falla si una actualització del motor en treu alguna cosa. Les seccions de la barra lateral són a un registre (`src/panel/sections.ts`): cada una declara els rols que la veuen i, si cal, el mòdul que la governa i si sense el mòdul s'amaga o es mostra bloquejada.

Fitxer generat nou: `src/app/(subur)/panel.css`. Un client que actualitza l'obté amb `subur sync` (que corre a `predev`, `prebuild` i `preseed`, i per tant al build de la imatge); `subur update` reescriu el `.dockerignore` (plantilla exacta) i afegeix al `.gitignore` les línies que hi falten, però no escriu el fitxer, i `subur check` demana el `sync` fins que el fitxer hi és. El `layout.tsx` generat del panell l'importa. El paquet exporta `./css/panel.css`, i les fonts locals del panell es serveixen per la ruta d'assets que ja hi havia, sota `/_subur/fonts/`.

Col·lecció nova `contacts` (taules `contacts`, `contacts_notes` i `contacts_history`), que reben tots els enviaments del formulari i que es poden crear a mà; guarda dades personals. Dues migracions, que corren quan el servei arrenca (`SUBUR_RUN_MIGRATIONS=1`, com les anteriors) o amb `subur migrate`: `panel_member_role` (el valor nou `member` del rol d'usuari) i `panel_contacts` (crea les taules i hi porta un contacte per cada enviament que ja existia, en estat «contactat», amb la seva línia d'historial). Els usuaris existents conserven el rol.

Rols: `admin` passa a ser el propietari de la web i gestiona l'equip; el rol nou `member` és un membre de l'equip sense accés a Servei ni a Equip. Un propietari convida amb `POST /api/users/invite` i `POST /api/users/:id/invite`: per correu si la web té correu de sortida, i si no, amb un enllaç per copiar.

Opcions noves de `buildSuburConfig`: `demo` (també s'activa amb la variable d'entorn `SUBUR_DEMO=1`; apagat per defecte), que per a un compte compartit d'una demo pública només deixa canviar l'estat, la data de seguiment i el responsable d'un contacte, respon amb un 403 a la resta d'escriptures, no desa els enviaments del formulari públic i no envia cap correu; i `panel.suburMark` (per defecte `true`), que amb `false` treu del panell el nom i el logotip de Subur, per a un client que deixa el servei.

`runSeed` també esborra `contacts` (abans dels enviaments d'on venen). Les columnes per defecte de la llista de pàgines canvien.

Interfície del client: canvia la llista de fitxers generats i la plantilla de `.gitignore` i `.dockerignore`; per això és un salt `minor` (0.x). Cal executar `pnpm install && pnpm exec subur update`, revisar el `diff`, i el `sync` següent (a `dev` o `build`) escriu el fitxer nou.
