# create-subur-app

## 0.3.1

### Patch Changes

- f2bf5fa: Seguretat del compte i de l'equip, i correccions petites del panell. El servidor fa complir el mínim de 10 caràcters de les contrasenyes, que fins ara només comprovava la pantalla «El meu compte»: val per a qualsevol contrasenya que es posi per l'API (canvi, creació o l'enllaç d'una invitació o d'una contrasenya oblidada), també per al superadministrador; l'arrencada, el sembrat i la CLI, que treballen sense usuari, no hi queden subjectes. Per canviar la pròpia contrasenya o el propi correu, propietaris i membres han d'escriure la contrasenya actual: «El meu compte» té el camp nou a Seguretat i el demana al Perfil quan el correu canvia; el servidor la comprova amb l'entrada del motor, de manera que cinc intents equivocats bloquen el compte com a la pantalla d'entrada. Només el superadministrador pot canviar el correu o la contrasenya d'una altra persona: un propietari que ho intenti rep un 403 (abans podia, i així entrar com ella); encara en pot canviar el nom i el rol. Pel mateix motiu, «Torna a enviar l'enllaç» ja no retorna mai a un propietari l'enllaç d'algú que ja és a l'equip: l'envia per correu, i en una web sense correu de sortida l'acció no s'ofereix i l'API respon 409 (a una persona que encara no ha entrat mai se la treu de l'equip i se la torna a convidar; la invitació nova sí que mostra l'enllaç). Canvis de comportament de l'API d'usuaris: un `PATCH /api/users/:id` amb `password`, o amb un `email` diferent, sobre el propi compte necessita `currentPassword`, i per GraphQL ja no es poden canviar; `POST /api/users/:id/invite` només retorna `link` al superadministrador.
  
  Dues proteccions generals noves. Tota escriptura amb una clau `__proto__` a les dades es rebutja amb un 400, a totes les col·leccions i globals: cap client legítim n'envia, i el que portés a dins no passava per les regles dels camps. I les respostes REST dels errors de validació tornen a dir el camp que falla quan el build de producció dona a la ruta una còpia pròpia de les classes d'error del motor: sense això, «El meu compte» mostrava el resum de l'error («El següent camp no és vàlid: email») en lloc del missatge sota el camp.
  
  Correccions del panell: les etiquetes dels eixos de les gràfiques fan servir el color de text atenuat en els dos temes (en fosc quedaven en un gris gairebé il·legible); la guia d'ajuda del tauler i el calendari té icona pròpia; les xifres de l'anell, de l'embut, dels fluxos, dels eixos i de les taules del Resum agrupen els milers com la resta del panell; i l'enllaç «Veure'ls tots» del Calendari té, en castellà i en anglès, un nom accessible que comença pel text visible.
  
  Canvis d'interfície del paquet (tipus interns del panell, que cap subcamí d'`exports` no publica): `AccountActions.changePassword` rep `{ current, next }` i `saveProfile` accepta `currentPassword`; `PASSWORD_MIN_LENGTH` passa de la pantalla a `panel/data/constants.ts`; `TeamData` porta `canResend`, obligatori; `StatusRing`, `AreaTrendChart`, `FlowChart` i `StageFunnel` reben `locale`, obligatori. Cap migració ni canvi d'esquema.

## 0.3.0

No changes in this release.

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

No changes in this release.

## 0.1.1

### Patch Changes

- f34a16d: Primera publicació des del CI (trusted publishing i procedència).

## 0.1.0

### Minor Changes

- 9e509ee: Primera versió dels dos paquets: `create-subur-app`, `subur sync`, `subur check`, `subur update`, les plantilles del client, el motor com a dependència exacta del nucli i els workflows de publicació i de client.
