# CLAUDE.md — solar-3d

Interactive 3D solar system: Three.js frontend in a React shell, Hono API (Cloudflare Worker) computing real body positions from Keplerian elements and the ISS TLE, plus an MCP server on `/mcp` (tools `show_body` with an MCP Apps 3D widget, and `where_is_iss`) for AI agents. pnpm monorepo, live at `solar.jynfra.com`.

The `docs/` folder describes the project as it is: architecture, API contract, data with sources, scene, UI, i18n, assets and conventions. It is the quickest way to find a value, a formula or the reason behind a design choice. The docs follow the code: when a change alters behavior, data or architecture, update the relevant doc in the same change.

## Commands

```bash
pnpm install
pnpm dev                 # backend :3001 (+ /mcp, dev-only widget preview /mcp/preview) + frontend :5173 (proxy /api → 3001)
pnpm dev:worker          # API under wrangler dev instead of Node (hosts where workerd runs)
pnpm test                # vitest, all packages
pnpm lint                # eslint, all packages
pnpm typecheck           # tsc --noEmit, all packages
pnpm download-textures   # one-shot asset download
pnpm --filter @solar/frontend build:widget   # build the MCP widget (single HTML file + iss-widget.glb)
pnpm run deploy          # build widget + frontend, embed the widget, wrangler deploy (Cloudflare Workers)
```

## Package map

| Path | Package | Contents |
|---|---|---|
| `packages/shared` | `@solar/shared` | Everything shared by the site and the MCP side, consumed as TS source: DTO types (`@solar/shared`), texts (`/text`), scene building blocks (`/three`), InfoPanel (`/react`) (doc 01) |
| `packages/backend` | `@solar/backend` | Hono Worker (root `wrangler.jsonc`), `/api/bodies` + `/api/health`, MCP server `/mcp` (`src/mcp/`), rate limits, ephemeris math, data tables (docs 02–03) |
| `packages/frontend` | `@solar/frontend` | Vite + React + Three.js, layers `domain / three / api / react`; the MCP widget in `src/widget/`, separate build (doc 04) |

## Where to look

| Topic | Doc |
|---|---|
| What the app does, current scope, glossary | `docs/00-overview.md` |
| Monorepo layout, scripts, ports, versions, deployment, data flow, web vs agent access paths | `docs/01-architecture.md` |
| API contract, DTO fields, MCP server (tools, widget resource, CSP, preview), rate limits, Kepler/TLE algorithms, backend tests | `docs/02-backend-spec.md` |
| Numbers (orbital elements, radii, periods, colors) with sources, info texts | `docs/03-astronomical-data.md` |
| Frontend folders, layers, SceneManager API, React ↔ Three bridge, MCP widget | `docs/04-frontend-architecture.md` |
| Scaling, lighting, materials, rings, clouds, starfield, camera, animation | `docs/05-threejs-scene-spec.md` |
| Picking, focus/zoom, info panel, nav bar, URL routing, CSS, responsive, edge cases | `docs/06-interactions-ui-spec.md` |
| TS/ESLint/Prettier/test/logging/git conventions, definition of done | `docs/07-coding-standards.md` |
| Texture & model sources, licenses, download script, loading | `docs/08-assets-textures.md` |
| Locales, detection, UI strings (5 languages), localized names, `?lang=` | `docs/09-i18n.md` |
| Project history and upcoming stories (S30+) | `docs/BACKLOG.md` |

## Architecture in brief

- **Frontend layers** (doc 04): `domain/` is pure TS (no `three`, no React), `three/` holds all WebGL and no React, `api/` maps DTOs, `react/` is the UI shell. ESLint `no-restricted-imports` encodes these boundaries, so a cross-layer import fails lint; changing the layering means updating the rules and doc 04 together.
- **Shared code** (doc 01): what the site shares with the MCP side lives in `@solar/shared`, one entry point per layer — `text` (pure TS: UI strings, formatters, panel content), `three` (scene building blocks, loaders; no React), `react` (InfoPanel). Its ESLint config enforces the same boundaries, and the Worker imports only the types and `text`.
- **React ↔ Three**: React keeps serializable UI state (`selectedBodyId`, load state) and talks to the scene through the `SceneManager` public API (method calls one way, registered callbacks the other). Scene objects stay in the three layer.
- **Assets** (doc 08): textures and the ISS model are downloaded once, committed, and served locally; the frontend calls only its own origin. The MCP widget loads them cross-origin (CORS from `public/_headers`, origin declared in the widget's CSP).
- **MCP** (doc 02): stateless SDK v2 server built per request, tools call the backend functions directly (not `/api`); the project skill `.claude/skills/mcp-v2/` holds the SDK v2 patterns and pitfalls — load it before touching `src/mcp/`.
- **External requests**: the backend's one external call is the ISS TLE (CelesTrak, wheretheiss.at as fallback), at most once per 24 h, cached in Workers KV (a `.cache/` file in local dev) with a committed snapshot as fallback; a fetch failure never breaks the API. `getIssTle()` is offline unless the caller opts in (`ISS_TLE_OFFLINE=0`, set in `wrangler.jsonc` for production), so dev and tests serve the cache/snapshot; the fetch-chain tests use a stubbed `fetchFn`.
- **TypeScript**: `strict` everywhere, no `any`, no `@ts-ignore` (doc 07).

## Workflow

- **Commit only when the user explicitly asks.** By default, when a unit of work is done, give a one-line commit message and let the user commit. Format: `feat: s<n> <summary>` for a backlog story, otherwise `feat:` / `fix:` / `docs:` / `chore:` + summary — all lowercase, no dashes, no `Co-Authored-By` line.
- When a value, formula or text comes from a doc, take it from there; if the doc lacks it and it matters (astronomical data, UI copy), ask rather than guess.
- Definition of done: `pnpm lint` + `pnpm typecheck` + `pnpm test` green, behavior checked in a real browser when the UI/scene changes, no leftover TODOs or `console.log`.
