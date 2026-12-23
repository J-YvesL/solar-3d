---
name: mcp-v2
description: Patterns validés dans solar-3d pour le serveur MCP avec le SDK TypeScript v2 (@modelcontextprotocol/server 2.x, spec 2026-07-28 + repli 2025-11-25, Hono sur Cloudflare Workers). À charger avant d'écrire ou de modifier du code sous apps/mcp/src/, d'ajouter un tool ou une ressource MCP, ou de tester /mcp. Écarte les exemples SDK v1 (@modelcontextprotocol/sdk).
---

# MCP SDK v2 dans solar-3d

Validé le 2026-11-19 avec `@modelcontextprotocol/server` **2.4.0** et zod **4.6**, sur le code de `apps/mcp/src/`. Ces fichiers servent de référence vivante : lis-les avant de copier ce qui suit.

## Règle n° 1 : pas de SDK v1

- Le paquet à utiliser est `@modelcontextprotocol/server` (v2), avec ses dépendances `@modelcontextprotocol/core` et zod 4.
- **Jamais** `@modelcontextprotocol/sdk`, ni ses imports `.../server/mcp.js` ou `StreamableHTTPServerTransport`. C'est la v1 : elle plafonne à la spec 2025-11-25 et `ext-apps` 2.x ne la supporte plus.
- Beaucoup d'exemples publiés sont en v1, dont ceux du plugin officiel `mcp-server-dev` (retiré du projet). N'en garde que les idées (conception des tools, CSP, sandbox, taille des réponses).
- En cas de doute sur l'API, la référence est dans `node_modules/@modelcontextprotocol/server/dist/*.d.mts` (types documentés). Les fichiers utiles :
  - `index.d.mts` ;
  - `createMcpHandler-*.d.mts` ;
  - `mcp-*.d.mts`, qui contient `McpServer`, `ServerOptions` et `ServerContext`.

## Imports exacts

```ts
import {
  McpServer, createMcpHandler, type McpRequestContext, type McpHttpHandler,
  hostHeaderValidationResponse, originValidationResponse,
  localhostAllowedHostnames, localhostAllowedOrigins,
} from "@modelcontextprotocol/server";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/server/validators/cf-worker";
import { z } from "zod"; // zod 4
```

## Serveur : une fabrique, appelée à chaque requête

- `createMcpHandler(factory, options)` crée **une instance de serveur par requête HTTP**, en mode sans état.
  - Il sert la spec 2026-07-28, mode « modern » : pas d'`initialize`, mais un envelope `_meta` sur chaque requête.
  - Il sert aussi le repli 2025, mode « legacy » (`legacy: 'stateless'`, le défaut).
  - Une seule fabrique sert les deux versions.
- La fabrique reçoit `ctx: McpRequestContext`, avec `ctx.era` (`'modern' | 'legacy'`) et `ctx.requestInfo` (la `Request`).
- `new McpServer({ name, title, version }, options)`. Options utilisées dans le projet :
  - `instructions` : le texte d'accueil pour le modèle.
  - `jsonSchemaValidator: new CfWorkerJsonSchemaValidator()` : fonctionne à la fois sur Workers et sur Node. Avec ajv par défaut, Node fonctionne, mais Workers interdit `new Function`.
  - `cacheHints: { "tools/list": {ttlMs, cacheScope}, "server/discover": … }` : remplit `ttlMs`/`cacheScope`, exigés en 2026-07-28. Sans eux, le SDK met `ttlMs: 0` et `private`.
- `createMcpHandler` ne connaît pas l'`env` du Worker : on garde un handler par objet `env` (`WeakMap`), et la fabrique capture `env`. Voir `server/serveMcp.ts`.
- Options du handler : `maxRequestBodySize` (64 Kio ici, réponse 413 au-delà) et `onerror` (journalisation seulement).

## Montage Hono / Workers

```ts
app.all("/mcp", (c) => serveMcp(c.req.raw, c.env));
// serveMcp : Host, Origin, débit, corps, puis SDK
const rejected =
  hostHeaderValidationResponse(request, [...localhostAllowedHostnames(), "solar.jynfra.com"]) ??
  originValidationResponse(request, [...localhostAllowedOrigins(), "solar.jynfra.com"]);
if (rejected) return rejected;
// puis utils/rateLimit.ts (429), utils/requestBody.ts (413 ; batch JSON-RPC : 400),
// handlerFor(env).fetch(…) et utils/sseToJson.ts (réponse SSE à un message → JSON)
```

- Un refus avant le SDK passe par `rpcError()` (`utils/rpcError.ts`) : erreur JSON-RPC avec `id: null`.

- Le handler n'applique **aucune** validation : Host et Origin sont à vérifier avant lui.
- Une requête **sans** Origin passe : c'est le cas de tous les clients MCP hors navigateur. Une requête sans Host est refusée (403).
- `apps/mcp/wrangler.jsonc` : `/mcp` est servi par la route `solar.jynfra.com/mcp*`, qui prime sur le domaine du Worker de l'API ; ce Worker n'a pas d'assets.
- En dev Node (`pnpm dev`), la route est servie telle quelle sur `http://localhost:3002/mcp`.

## Enregistrer un tool

Dans le projet, un dossier par tool sous `apps/mcp/src/tools/<nom>/` : `<nom>.tool.ts` (description seule, `{ name, config }`), `<nom>.handler.ts` (typé `ToolHandler<typeof input, typeof output>` : un résultat non conforme au schéma de sortie casse `pnpm typecheck`), `<nom>.schemas.ts` (entrée ; le schéma de sortie et le type qu'on en déduit sont dans `libs/types/src/dto/`, exportés par `@solar/types/dto`, sans `describe` ni `meta` ajoutés à la légère puisqu'ils sont publiés par `tools/list`), `<nom>.mappers.ts` (résultat pur ; les modèles passent en DTO champ par champ), `<nom>.text.ts`, `<nom>.test.ts`. `tools/index.ts` (`registerTools`) lie chaque description à son handler avec `registerAppTool` et chronomètre l'appel (`shared/timedCall.ts`) : c'est le seul endroit où ajouter un tool. Ce qui vient de la requête (source TLE, origine des assets, journal d'appel) passe par `ToolContext`.

La forme de base côté SDK :

```ts
server.registerTool("where_is_iss", {
  title, description,                          // la description guide le modèle
  inputSchema: z.object({ date: z.iso.datetime({ offset: true }).optional() }),
  outputSchema: z.object({ ... }),             // z.object(...) ; la forme « raw shape » est dépréciée
  annotations: { readOnlyHint: true, openWorldHint: false },
}, async ({ date }) => ({
  content: [{ type: "text", text }],           // repli lisible
  structuredContent: out,                      // doit respecter outputSchema
}));
```

- Une entrée invalide donne un **résultat d'outil** `isError: true` (« Input validation error… »), pas une erreur JSON-RPC.
- Enum construite depuis les données (`show_body`) : `z.enum(BODIES.map((b) => b.id) as [string, ...string[]])`. Pour les locales : `z.enum(SUPPORTED_LOCALES)`, avec `.default(DEFAULT_LOCALE)`.
- Pour un objet du `outputSchema` qui doit laisser passer des champs non listés (un DTO complet, par exemple), utiliser `z.looseObject({...})` (zod 4).
- Textes vus par l'utilisateur : ne jamais les reformater dans le tool. Ils viennent de `@solar/body-card` (`buildPanelContent`, `panelContextFor`, `isLocale`), importé par le Worker MCP sans `three` ni `react`. La localisation des données passe par `localizeBodies` (`libs/body-card/src/texts/localize.ts`), comme dans `/api/bodies`.
- Le callback reçoit `(args, ctx: ServerContext)`. `ctx.mcpReq.envelope` contient l'envelope 2026, et `ctx.http?.req` la requête.
- Version de protocole pour les logs : `ctx.era` dans la fabrique, plus l'en-tête `mcp-protocol-version` de `ctx.requestInfo`.
- Dépréciés en 2026-07-28 : logging MCP (`ctx.mcpReq.log`), sampling, elicitation poussée par le serveur. Pour demander une saisie, utiliser `inputRequired(...)` (MRTR).

## Widget MCP Apps (`@modelcontextprotocol/ext-apps` 2.1.0)

- Côté serveur, importer seulement `@modelcontextprotocol/ext-apps/server` (`registerAppTool`, `registerAppResource`, `RESOURCE_MIME_TYPE`) : quelques lignes sans dépendance, rien de lourd dans le Worker. Les types (`McpUiResourceMeta`) se prennent en `import type` depuis `@modelcontextprotocol/ext-apps`.
- `registerAppTool(server, name, { ..., _meta: { ui: { resourceUri } } }, cb)` ajoute aussi la clé ancienne `_meta["ui/resourceUri"]`. Le texte de repli (`content`) reste obligatoire pour les hôtes sans MCP Apps.
- `registerAppResource(server, name, uri, { _meta: { ui } }, read)` met le MIME `text/html;profile=mcp-app` par défaut dans la liste ; le callback de lecture doit remettre `mimeType` et `_meta.ui` (CSP) sur le contenu, qui prime sur la liste.
- Mettre `resources/list` et `resources/read` dans `cacheHints`, sinon `ttlMs: 0`.
- CSP de la ressource : toute origine réseau doit être déclarée. Ici, l'unique origine est celle de la requête `/mcp` (`new URL(ctx.requestInfo.url).origin` dans la fabrique), passée à la CSP (`resourceDomains` pour les images, `connectDomains` pour `fetch`) et au résultat du tool (`assetBaseUrl`). Comme le serveur est construit à chaque requête, la CSP est juste en prod comme sur localhost, sans configuration. Les tests (`app.request`) voient l'origine `http://localhost`.
- La CSP d'un hôte MCP Apps n'a ni `unsafe-eval` ni `wasm-unsafe-eval`, et aucun champ de `McpUiResourceCsp` ne les ouvre. Donc pas de `new Function` (zod : `zodJitless.ts`), pas de WebAssembly (le décodeur meshopt de three : le widget charge `iss-widget.glb`, décompressé et simplifié au build, ≤ 1 Mio car Cloudflare ne compresse pas `model/gltf-binary`), pas de `fetch` sur `blob:` ou `data:` (les images internes d'un GLB : `preloadSandboxedModels()` les décode via `<img>`). Avec `vite-plugin-singlefile`, un `import()` dynamique est inliné et exécuté au chargement : un module qui instancie du WASM casse la CSP même s'il n'est jamais appelé.
- Assets chargés par le widget : l'iframe a une origine opaque (`null`), il faut `Access-Control-Allow-Origin: *` sur les fichiers (WebGL refuse une image cross-origin sans CORS). Sur Workers : `apps/web/public/_headers`. En dev Node : `dev.ts` sert `/textures` et `/models` avec l'en-tête.
- Le HTML du widget est embarqué par un module TS généré (`scripts/embed-widget.mjs` → `src/resources/widgets.generated.ts`, gitignoré) : c'est le seul import qui marche tel quel avec wrangler, tsx et vitest. Les scripts `dev`, `test` et `typecheck` de l'app MCP le régénèrent ; `deploy` exige le vrai widget (`--require`).
- Widget → serveur : `app.callServerTool({ name, arguments })` passe par l'hôte (clic sur une lune). Pour que le modèle sache ce que l'utilisateur voit ensuite, `app.updateModelContext({ content })` (l'hôte le transmet avec le prochain message utilisateur). Le texte destiné au modèle (« ne recopie pas la fiche ») va dans un **second** bloc `text` du résultat, pas dans le texte de repli, qui reste la fiche seule.
- Contexte d'hôte côté widget : `applyDocumentTheme(ctx.theme)` (pose `data-theme` et `color-scheme`) et `applyHostStyleVariables(ctx.styles.variables)` ; page transparente, sinon un bloc noir en thème clair. Pas de bouton plein écran à nous : Claude dessine le sien et change `displayMode` (événement `hostcontextchanged`).
- Faux hôte : `pnpm dev` puis `http://localhost:3002/mcp/preview?body=mars&lang=fr&width=wide|narrow&theme=dark|light&date=<ISO>` (bouton « fullscreen » = changement de `displayMode` par l'hôte ; date invalide = état d'erreur) (`preview/mount.ts` + `preview/host.ts`, jamais dans le Worker). Il suit le vrai cycle (client MCP → `tools/call` → `resources/read` → iframe `sandbox="allow-scripts"` sous la CSP déclarée → `AppBridge`). `document.body.dataset.ready === "true"` quand le premier résultat est affiché ; dans l'iframe (session CDP enfant), `document.body.dataset.view` vaut l'id de l'astre une fois rendu en 3D.

## Format des requêtes (curl et tests)

- **2026-07-28**, en POST avec les en-têtes :
  - `content-type: application/json` ;
  - `accept: application/json, text/event-stream` ;
  - `mcp-protocol-version: 2026-07-28` ;
  - **`mcp-method: <méthode>`** (obligatoire, sinon erreur -32020 « headers and body disagree ») ;
  - **`mcp-name: <tool>`** pour `tools/call`, et **`mcp-name: <uri>`** pour `resources/read` (sinon -32020 aussi).

  Le corps porte l'envelope `params._meta` : `{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{},"io.modelcontextprotocol/clientInfo":{...}}`.

  La réponse est un JSON simple, avec `resultType: "complete"`. `server/discover` renvoie `supportedVersions`, `capabilities`, `instructions`, ainsi que `_meta["io.modelcontextprotocol/serverInfo"]`.
- **2025-11-25** : JSON-RPC classique (`initialize`, `tools/list`, `tools/call`) avec `mcp-protocol-version: 2025-11-25`, sans session. Le SDK répond en **SSE** (`event: message` / `data: {...}`), que `sseToJson` renvoie en JSON simple quand il n'y a qu'un message.
- Tests vitest (`apps/mcp/src/test/`, un fichier par sujet) : passer par `app.request("/mcp", …)` sans réseau, en mettant un en-tête **`host`** (une `Request` construite à la main n'en a pas, d'où un 403). Les helpers de `test/helpers.ts` (`modern`, `legacy`, `rpcBody`, qui lit indifféremment JSON ou SSE) sont à réutiliser.

## Vérifications locales qui marchent sur le Pi

- `curl` avec les en-têtes ci-dessus.
- `npx -y @modelcontextprotocol/inspector@latest --cli http://localhost:3002/mcp --transport http --method tools/list` (ou `--method tools/call --tool-name where_is_iss`). L'Inspector 2.16 parle encore 2025-11-25.
- Agent : `claude -p "..." --mcp-config <json {"mcpServers":{"solar":{"type":"http","url":"http://localhost:3002/mcp"}}}> --strict-mcp-config --allowedTools "mcp__solar__where_is_iss" --output-format stream-json --verbose`. Claude Code parle 2025-11-25, et le modèle reçoit le `structuredContent`.
- Bundle Worker : `npx wrangler deploy --dry-run --outdir <scratch>`. Vérifier qu'il ne contient ni ajv ni `new Function` (environ 630 Ko compressé, les deux widgets compris).

## Pièges rencontrés

- Faux hôte `AppBridge` : appeler `bridge.connect(new PostMessageTransport(win, win))` **avant** de remplir `iframe.srcdoc`. Le widget envoie `ui/initialize` dès que son script s'exécute ; si l'hôte se branche après l'événement `load`, le message est perdu et le widget reste vide. La `WindowProxy` de l'iframe est la même avant et après la navigation srcdoc.
- Chromium `--screenshot --virtual-time-budget` ne laisse pas le temps à l'aller-retour postMessage + `fetch` : capturer par CDP en temps réel (attendre quelques secondes, ou `document.body.dataset.ready`). Les violations de CSP d'une iframe srcdoc arrivent dans la console de la page.
- `AppBridge.connect()` installe lui-même `oncalltool` (relais vers le client MCP) : le remplacer affiche « oncalltool handler replaced ». Pour journaliser, après `connect()` : `bridge.oncalltool = undefined` puis le nouveau handler. `setHostContext()` prend le contexte **complet** (il calcule le diff) et `AppBridge` n'a pas de `getHostContext()` : garder l'objet côté hôte.
- Rebuild du widget avec `pnpm dev` lancé : Vite vide `widget/dist/` avant d'écrire ; `watchWidget()` ignore ce moment (fichier absent), sinon le serveur embarque la page de remplacement.
- Dans les logs du faux hôte, un 405 sur `GET /mcp` est normal : le client tente un flux SSE, que le serveur sans état refuse.

- `pkill -f "src/dev.ts"` tue aussi le shell qui lance la commande, car sa propre ligne de commande correspond au motif. Arrêter le serveur de dev par PID. Lancé via `npx tsx`, il laisse deux processus `node` enfants : les tuer aussi (`pgrep -af src/dev.ts` puis `kill <pids>`).
- Dans `claude -p`, les tools MCP sont différés : l'agent appelle d'abord `ToolSearch` puis le tool. C'est normal, il suffit de mettre le tool dans `--allowedTools`.
- Mesurer le bundle « avant » : un `git worktree` sur HEAD, avec des liens symboliques vers les `node_modules`, et un `apps/web/dist` vide (sinon wrangler refuse : `assets.directory` absent).
- `workerd` ne tourne pas sur le Pi : `pnpm dev:worker` n'y est pas testable, d'où le recours à `wrangler deploy --dry-run` pour le bundle.
- L'import du `package.json` (pour la version) demande `resolveJsonModule` dans le tsconfig de `apps/mcp`.
