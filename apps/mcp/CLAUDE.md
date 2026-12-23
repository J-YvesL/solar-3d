# @solar/mcp — MCP Worker and its widget

Hono app deployed as the Worker `solar-3d-mcp`, routed on `solar.jynfra.com/mcp*`: the MCP server (SDK v2, stateless) with the tools `show_body` and `where_is_iss` and their widgets (MCP Apps: the body viewer and the ISS map), each embedded in the Worker as one HTML file.

Overview, diagram and how to try it locally: `README.md`.

**Load the project skill `mcp-v2` (repo root `.claude/skills/mcp-v2/`) before touching `src/`**: SDK v2 patterns, CSP and widget pitfalls.

| Path | What |
|---|---|
| `src/worker.ts`, `src/app.ts` | Worker entry, Hono app |
| `src/server/` | `serveMcp.ts` (Host/Origin, SDK handler per bindings, order of the steps), `createServer.ts` (one `McpServer` per request) |
| `src/tools/` | one folder per tool (`showBody/`, `whereIsIss/`), bound in `index.ts` (`registerTools`); `shared/` only for what several tools use — call the libs directly, never `/api` |
| `src/resources/` | the `ui://` resources (`index.ts` registers them all, each through `widget.ts`); `widgets.generated.ts` (gitignored) holds the built widgets |
| `src/types/`, `src/utils/` | Worker bindings (`env.ts`); the steps of `/mcp`, one per file (`rateLimit.ts`, `requestBody.ts`, `sseToJson.ts`, `rpcError.ts`), and Claude's outbound IP ranges |
| `src/test/` | integration tests of `/mcp`, one file per subject; `helpers.ts` is shared by them only (never imported by the Worker) |
| `src/dev.ts`, `preview/` | Node dev server on :3002, fake MCP Apps host at `/mcp/preview` (dev only): `mount.ts` (Node, typechecked with `src/`), `host.ts` (browser, `preview/tsconfig.json`) |
| `widget/` | the widgets: `src/shared/` (host bridge `startWidget`, footer, status line, guards), body viewer in `src/body-viewer/` (React + Three.js), ISS map in `src/iss-map/` (React + SVG); list in `widgets.json`, one Vite build per widget (`--mode`), `tsconfig.json` with the DOM lib |
| `scripts/build-widgets.mjs`, `scripts/embed-widget.mjs` | build each widget of `widget/widgets.json`; write the built widgets into `src/resources/` |

- The root of `src/` holds only the entries. Unit tests sit beside their file. `#src/*` is the alias of `src/*`, used for imports that go up a folder.
- Commands: `pnpm --filter @solar/mcp dev` (embeds the widget, then watches it), `dev:online` (fresh TLE), `build:widget` (rebuilds the ISS models in `apps/web`, then the widgets), `embed-widget`, `test`, `lint`, `typecheck`.
- New tool: a folder `src/tools/<name>/` — `<name>.tool.ts` (name, title, description, schemas, annotations, `_meta`), `<name>.handler.ts` (a `ToolHandler`, typed by its schemas), `<name>.schemas.ts` (input; the output schema and its inferred type go in `libs/types/src/dto/`, exported by `@solar/types/dto`, the type also by `@solar/types`), `<name>.mappers.ts` (pure result, models into DTOs field by field), `<name>.text.ts`, `<name>.test.ts` —, bound in `src/tools/index.ts` (timed and logged there), and tested over the protocol in `src/test/`; its computation goes in a lib (positions and dates: `@solar/ephemeris`), never in the tool. Name it in the server `INSTRUCTIONS` (`server/createServer.ts`); document it in doc 02 "MCP server" and in the tool lists of doc 00, the root README and this app's README.
- New widget: an entry page `widget/src/<name>.html` and its folder (a `main.tsx` calling `startWidget`), a line in `widget/widgets.json`, a resource file in `src/resources/` registered in its `index.ts`, `_meta.ui.resourceUri` on its tool.
- Server, tools, resource, CSP, preview, rate limit, tests: doc 02 "MCP server". Widget code and behavior: doc 04 "MCP widget".
- The widget shares the site's card and 3D through `@solar/body-card/react` and `@solar/scene3d`: a visual change belongs in those libs. `widget/src/body-viewer/scene/` holds the WebGL code and no React; `src/` (the Worker) imports neither `three` nor `react` nor `widget/` (lint).

## Pitfalls

- A widget only shows after `build:widget`: otherwise a placeholder page is embedded (tests skip the real-build check, `deploy` fails on purpose).
- Assets: in production the widgets load `/textures` and `/models` from the same origin (the API Worker's assets); in dev, `dev.ts` serves them from `apps/web/public`. Under `wrangler dev` there are none.
- The host's iframe CSP forbids `eval`/`new Function`, WebAssembly and fetching `blob:`/`data:` URLs: see the skill before adding a dependency to the widget.
- The resource URI is fixed and carries a one-hour cache hint: after a deploy, a host can keep showing the previous widget for up to an hour (a fingerprinted URI did not help, it was reverted).
