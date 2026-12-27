# Agents

Aquest repositori conté el nucli reutilitzable de les webs i la CLI que crea els repositoris dels clients. Les instruccions compartides són en aquest fitxer. `CLAUDE.md` només les importa.

## Abans de treballar

- Llegeix `README.md` i el README del paquet afectat: `packages/core/README.md` o `packages/create-subur-app/README.md`.
- Comprova `git status` i conserva els canvis locals que no siguin de la tasca.
- Consulta la documentació de les versions instal·lades quan treballis amb Next.js o el CMS. No suposis que les API coincideixen amb les d'una versió anterior.

## Límits del nucli

- El codi compartit viu a `packages/core/`. La CLI viu a `packages/create-subur-app/`. `examples/demo/` és una app de prova amb la forma d'un client, no la font de les funcionalitats comunes.
- Les funcionalitats web comunes s'organitzen en mòduls opcionals. L'activació ha de governar també els endpoints, les tasques i les connexions externes. Una web sense el mòdul no ha de necessitar les seves credencials.
- Les particularitats d'un client han de tenir punts d'extensió explícits quan siguin necessaris. No afegeixis excepcions pel nom d'un client ni modifiquis fitxers generats com a solució permanent.
- Les plantilles exactes i els fitxers generats són propietat del nucli. Abans de modificar-los, llegeix el contracte de `subur sync`, `subur check` i `subur update` a `packages/core/README.md`.
- Tot canvi d'esquema necessita migració. Conserva les migracions publicades i comprova l'actualització amb dades existents.
- Cada web té la seva identitat. Aquest repositori públic no conté dades de clients, credencials ni informació d'infraestructura privada. Els exemples utilitzen dades fictícies.

## Comprovacions i publicació

Les ordres i els requisits són al README. Cal construir els paquets abans de les comprovacions que importen `dist/`.

- Per canvis de codi, executa les comprovacions pertinents de tipus, lint i proves. Les proves d'integració necessiten PostgreSQL. L'acceptació de l'app generada necessita Docker.
- Per canvis als paquets publicats, afegeix el changeset que correspongui. El README defineix el salt de versió per als canvis d'interfície i de plantilles.
- Un mòdul opcional necessita verificació amb el mòdul activat i desactivat. Els canvis d'interfície necessiten també verificar un consumidor existent i una app generada amb la CLI.
- Per canvis només de documentació, comprova els enllaços i que les instruccions coincideixin amb els scripts i contractes reals.
- No declaris executada una comprovació que no has pogut fer. Indica el motiu i què falta.
- Publicar paquets, fusionar PR i fer push segueix l'autorització de la tasca. Cap d'aquestes accions és implícita en editar fitxers locals.

## Continuïtat entre eines

Les decisions i l'estat de la feina es conserven al pla, document tècnic, issue o PR que segueix la tasca. Quan la deixis oberta, registra l'abast confirmat, els canvis, les comprovacions i el pròxim pas. Identifica les propostes pendents com a pendents.

Les memòries i els xats de l'eina no són l'única font del projecte. Les regles compartides no depenen d'eines exclusives de Claude Code o Codex. La configuració de connectors, hooks i permisos pròpia de cada eina es manté separada de les instruccions del projecte.

## Col·laboració i portabilitat

Les instruccions comunes i els formats de tasca funcionen amb qualsevol agent. Mantén un responsable d’escriptura per fitxer; usa worktrees separats per a canvis independents, o resultats separats amb un integrador si es comparteix carpeta. L’integrador actualitza fonts compartides, generats i versions després de revisar els resultats. Les autoritzacions de publicació i producció continuen sent les de la tasca i d’aquest repositori.

Les skills pròpies tenen una sola font per repositori, descoberta des de `.agents/skills/` i `.claude/skills/`. Les adaptacions de tercers que són específiques d’una eina es conserven separades. Les connexions, hooks i permisos locals no es transfereixen pel fet de canviar de model. Les proves estructurals i de CLI no substitueixen provar una sessió real de cada eina.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
