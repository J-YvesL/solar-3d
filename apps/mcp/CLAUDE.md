# @solar/mcp — MCP Worker and its widget

Hono app deployed as the Worker `solar-3d-mcp`, routed on `solar.jynfra.com/mcp*`: the MCP server (SDK v2, stateless) with the tools `show_body` and `where_is_iss` and their widgets (MCP Apps: the body viewer and the ISS map), each embedded in the Worker as one HTML file.

**Load the project skill `mcp-v2` (repo root `.claude/skills/mcp-v2/`) before touching `src/`**: SDK v2 patterns, CSP and widget pitfalls.

| Path | What |
|---|---|
| `src/worker.ts`, `src/app.ts`, `src/handler.ts`, `src/server.ts` | Worker entry, Hono app, Host/Origin + rate limit, one `McpServer` per request |
| `src/tools/` | `showBody.ts`, `whereIsIss.ts` — call the libs directly, never `/api` |
| `src/resource/` | the `ui://` resources (`widget.ts` registers each); `widgets.generated.ts` (gitignored) holds the built widgets |
| `src/dev.ts`, `src/preview.ts`, `preview/` | Node dev server on :3002, fake MCP Apps host at `/mcp/preview` (dev only) |
| `widget/` | the widgets: `src/shared/` (host bridge `startWidget`, footer, status line, guards), body viewer in `src/body-viewer/` (React + Three.js), ISS map in `src/iss-map/` (React + SVG); list in `widgets.json`, one Vite build per widget (`--mode`), `tsconfig.json` with the DOM lib |
| `scripts/build-widgets.mjs`, `scripts/embed-widget.mjs` | build each widget of `widget/widgets.json`; write the built widgets into `src/resource/` |

- Commands: `pnpm --filter @solar/mcp dev` (embeds the widget, then watches it), `build:widget` (rebuilds the ISS model in `apps/web`, then the widget), `embed-widget`, `test`, `lint`, `typecheck`.
- New tool: a file in `src/tools/` (input/output schemas, text result), registered in `server.ts`, tested in `mcp.test.ts`; its computation goes in a lib (positions and dates: `@solar/ephemeris`), never in the tool. Document it in doc 02 "MCP server" and in the tool lists of doc 00 and the README.
- New widget: an entry page `widget/src/<name>.html` and its folder (a `main.tsx` calling `startWidget`), a line in `widget/widgets.json`, a resource file in `src/resource/`, `_meta.ui.resourceUri` on its tool.
- Server, tools, resource, CSP, preview, rate limit, tests: doc 02 "MCP server". Widget code and behavior: doc 04 "MCP widget".
- The widget shares the site's card and 3D through `@solar/body-card/react` and `@solar/scene3d`: a visual change belongs in those libs. `widget/src/body-viewer/scene/` holds the WebGL code and no React; `src/` (the Worker) imports neither `three` nor `react` nor `widget/` (lint).

## Pitfalls

- A widget only shows after `build:widget`: otherwise a placeholder page is embedded (tests skip the real-build check, `deploy` fails on purpose).
- Assets: in production the widgets load `/textures` and `/models` from the same origin (the API Worker's assets); in dev, `dev.ts` serves them from `apps/web/public`. Under `wrangler dev` there are none.
- The host's iframe CSP forbids `eval`/`new Function`, WebAssembly and fetching `blob:`/`data:` URLs: see the skill before adding a dependency to the widget.
- The resource URI is fixed and carries a one-hour cache hint: after a deploy, a host can keep showing the previous widget for up to an hour (a fingerprinted URI did not help, it was reverted).
