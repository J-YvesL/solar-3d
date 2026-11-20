# 01 — Architecture & Tooling

## Monorepo layout

pnpm workspace with three packages under `packages/` — two apps and one shared library:

```
solar-3d/
├── CLAUDE.md
├── README.md
├── docs/
├── package.json              # root: scripts + shared dev tooling
├── pnpm-workspace.yaml
├── tsconfig.base.json        # shared compiler options, packages extend it
├── .prettierrc
├── wrangler.jsonc            # Cloudflare Workers deployment descriptor (see Deployment)
├── .gitignore                # node_modules, dist, dist-widget, .env, *.local, .cache/, .wrangler/, .dev.vars
├── scripts/
│   └── download-textures.mjs # one-shot dev script (doc 08)
└── packages/
    ├── shared/               # @solar/shared — everything shared by the site and the MCP side
    │   └── src/
    │       ├── index.ts      # entry "@solar/shared": API DTO types
    │       ├── bodies.ts     # BodyDto, BodiesResponse, BodyType…
    │       ├── showBody.ts   # ShowBodyResult: structuredContent of the MCP tool show_body
    │       ├── text/         # entry "@solar/shared/text": UI strings, fact formatting, panel content (pure TS)
    │       ├── three/        # entry "@solar/shared/three": scene building blocks and asset loaders
    │       └── react/        # entry "@solar/shared/react": InfoPanel + infoPanel.css
    ├── backend/              # @solar/backend — Hono API, deployed as a Cloudflare Worker
    │   └── src/              # layout in doc 02
    └── frontend/             # @solar/frontend — Vite + React + Three.js
        ├── index.html
        ├── public/
        │   ├── textures/     # committed assets (doc 08)
        │   ├── models/       # committed iss.glb; generated iss-widget.glb (gitignored) (doc 08)
        │   └── _headers      # CORS on /textures and /models for the MCP widget (doc 08)
        ├── vite.widget.config.ts # second build: the MCP widget → dist-widget/body-viewer.html (doc 04)
        └── src/              # layout in doc 04
```

Each package has its own `package.json`, `tsconfig.json` and ESLint flat config (`eslint.config.js` for the frontend, `eslint.config.mjs` for backend and shared).

### pnpm-workspace.yaml

```yaml
packages:
  - "packages/*"
```

### Packages and current dependencies

| Package | Name | Dependencies |
|---|---|---|
| `packages/shared` | `@solar/shared` | peer (optional): `three`, `react` — needed only by the `three` and `react` entries; dev: `three`, `react`, `@types/three`, `@types/react` |
| `packages/backend` | `@solar/backend` | `@solar/shared` (workspace:\*), `hono`, `@modelcontextprotocol/server`, `@modelcontextprotocol/ext-apps`, `zod`; dev: `@hono/node-server`, `tsx`, `@types/node`, `@modelcontextprotocol/client` and `esbuild` (widget preview, dev only) |
| `packages/frontend` | `@solar/frontend` | `@solar/shared` (workspace:\*), `react`, `react-dom`, `three`; for the MCP widget only: `@modelcontextprotocol/ext-apps` and its peers `@modelcontextprotocol/client`, `@modelcontextprotocol/core`, `zod`; dev: `vite`, `@vitejs/plugin-react`, `vite-plugin-singlefile` (widget build), `@gltf-transform/*` + `meshoptimizer` (widget ISS model), `@types/*` |

All three packages share the dev toolchain: `typescript`, `vitest`, `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-config-prettier` (frontend and shared add `eslint-plugin-react-hooks`). Root devDependencies: `concurrently`, `prettier`, `wrangler`. All packages carry the same version (currently `2.3.0`).

`@solar/shared` is consumed **as TypeScript source**; there is no build step for it — both apps' bundler/runtime compile it. It holds everything the site and the MCP side (tool texts and widget) share, behind four entry points (`exports` in its `package.json`):

| Entry | Contents | May import |
|---|---|---|
| `@solar/shared` | API DTO types (doc 02), `ShowBodyResult` (the `show_body` result, produced by the backend tool and rendered by the widget) | types of `text` only |
| `@solar/shared/text` | `Locale` + `resolveLocale`, UI dictionaries + `t()` (doc 09), `isPlanetLike`, fact formatters (`formatInteger`, `humanizeOrbitalPeriod`, `humanizeRotation`, `typeLabel`), `buildPanelContent()` — the info-panel texts (doc 06) | DTO types only — no `three`, no `react` |
| `@solar/shared/three` | `createStarfield`, `createSun`, `createBodyMesh`, `prepareSatelliteGltf`, `createSaturnRings`, `createEarthClouds`, `applyEarthNightLights`; body frame (`createOrbitFrame`, `setOrbitPosition`, `createTiltGroup`, `spinRadians`, `createBodyObject`, `decorateBody`); loaders `preloadTextures` (optional `only`, `textureNamesFor`), `preloadModels`, `preloadSandboxedModels` (optional `baseUrl` for the assets' origin) | `three`, DTO types — no `react` |
| `@solar/shared/react` | `InfoPanel` and `infoPanel.css` (the card look; placement and card sizing stay with the host page) | `react`, `text` — no `three` |

The separate entries keep the Worker free of `three` and `react`: importing `@solar/shared/text` bundles only that sub-module. `three` and `react` are optional peer dependencies, resolved from the consuming app (the frontend), so the bundle keeps a single copy of each. `packages/shared/eslint.config.mjs` encodes the "May import" column with `no-restricted-imports`.

## Root package.json scripts

```jsonc
{
  "engines": { "node": ">=24.22.1" },
  "scripts": {
    "dev": "concurrently -n api,web -c blue,green \"pnpm --filter @solar/backend dev\" \"pnpm --filter @solar/frontend dev\"",
    "build": "pnpm -r build",
    "deploy": "pnpm --filter @solar/frontend build:widget && pnpm --filter @solar/frontend build && pnpm --filter @solar/backend embed-widget --require && wrangler deploy",
    "dev:worker": "pnpm --filter @solar/backend embed-widget && wrangler dev --port 3001 --var ISS_TLE_OFFLINE:1",
    "test": "pnpm -r test",
    "lint": "pnpm -r lint",
    "typecheck": "pnpm -r typecheck",
    "download-textures": "node scripts/download-textures.mjs"
  }
}
```

## Tooling versions

| Tool | Version | Notes |
|---|---|---|
| Node | ≥ 24.22.1 | `engines` field in the root package.json (24.22.1 is the October 2026 security release, incl. CVE-2026-111497); scripts use the built-in `fetch` |
| pnpm | ≥ 9 | |
| TypeScript | ^5 | `strict: true` in every package (doc 07) |
| Vite | ^5 | frontend dev server + build |
| React | ^18 | |
| three | ^0.160.0 | addons imported from `three/examples/jsm/...` |
| Hono | ^4 | backend web framework — runs unchanged on Workers and Node |
| Wrangler | ^4 | Cloudflare CLI: `wrangler deploy`, `wrangler dev` |
| Vitest | ^2 | test runner for every package |
| tsx + @hono/node-server | ^4 / ^1 | local backend dev runner (`tsx watch src/dev.ts`) |
| ESLint + Prettier | ^9 / ^3 | config in doc 07 |

## Ports & proxy

- Backend listens on **3001** (`http://localhost:3001`); the MCP endpoint is `/mcp`, and `pnpm dev` adds the widget preview `/mcp/preview` (doc 02).
- Frontend dev server on **5173** (Vite default).
- Vite proxies `/api` → `http://localhost:3001`, so the frontend always calls relative `/api/bodies`:

```ts
// packages/frontend/vite.config.ts (abridged)
export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) }, // from package.json, shown in the footer
  server: { proxy: { "/api": "http://localhost:3001" } },
  test: { environment: "node" },
});
```

- Frontend and API share one origin (Vite proxy in dev, single Worker in production), so the site needs no CORS. The MCP widget, in a sandboxed iframe, loads `/textures` and `/models` cross-origin: those get `Access-Control-Allow-Origin: *` (doc 08).

## Deployment (Cloudflare Workers)

A **single Worker** serves everything (site, `/api`, `/mcp`), described by the root `wrangler.jsonc`:

- `routes: [{ pattern: "solar.jynfra.com", custom_domain: true }]` — the public URL (the `jynfra.com` zone is on Cloudflare, which manages the DNS record and certificate); `workers_dev: false` and `preview_urls: false`, so no `*.workers.dev` URL exposes it.
- `main: "packages/backend/src/worker.ts"` — the Hono app; `assets.directory: "packages/frontend/dist"` — the Vite build.
- `assets.not_found_handling: "single-page-application"` so path routes (`/earth`, doc 06) return `index.html`; `assets.run_worker_first: ["/api/*", "/mcp"]` so the API and the MCP endpoint always reach the Worker.
- `vars`: `ISS_TLE_OFFLINE: "0"` (production fetches the TLE), `LOG_LEVEL: "info"`.
- `kv_namespaces`: `TLE_CACHE` — the persistent ISS TLE cache (doc 02 step E), namespace id committed in `wrangler.jsonc`.
- `ratelimits`: `API_RATE_LIMITER` (60 requests per 60 s per client IP on `/api/*`) and `MCP_RATE_LIMITER` (120 per 60 s on `/mcp`) — doc 02; no dashboard rule needed.
- `observability.enabled: true` — logs land in Workers Logs.

`pnpm run deploy` builds the MCP widget and the frontend, embeds the widget HTML into the Worker source (`embed-widget --require` fails if the widget is missing, doc 02 — MCP server), then runs `wrangler deploy`. The embedded widget (3D view included) adds about 260 KiB gzip to the Worker (≈ 257 → 517 KiB gzip, within the Workers size limits). The static assets include the widget's ISS model `iss-widget.glb` (about 0.9 MB, simplified and generated by `build:widget`, doc 08). Local development does not need workerd: `pnpm dev` runs the same Hono app on Node (`packages/backend/src/dev.ts`, `@hono/node-server`), with a file-backed `TLE_CACHE` in `packages/backend/.cache/`. `pnpm dev:worker` runs `wrangler dev` (API only, :3001) instead, on hosts where workerd works (it does not on 39-bit-VA kernels such as Raspberry Pi OS).

## Runtime data flow

```mermaid
sequenceDiagram
    participant F as frontend
    participant B as backend

    F->>B: 1. GET /api/bodies?lang= (once, at app boot)
    Note over B: computes angles (Kepler / circular / TLE, doc 02)
    B-->>F: 2. BodiesResponse JSON
    Note over F: response carries:<br/>• static data (radius, color, period…)<br/>• orbitalAngleDeg + rotationAngleDeg at epoch t0 (= server "now")<br/>• epochIso = t0
    Note over F: 3. stores the response in SolarSystemModel (domain layer)
    loop 4. every animation frame — the API is called once per page load
        Note over F: extrapolates locally (real-time clock, doc 05):<br/>Δdays = simulated days since t0<br/>orbitalAngle(t) = angle0 + 360 · Δdays / orbitalPeriodDays<br/>rotationAngle(t) = rot0 + 360 · (Δdays·24) / rotationPeriodHours
    end
```

The backend gives a snapshot; all motion is computed client-side in the domain layer from periods. The Kepler/TLE math lives in the backend.

**ISS.** The ISS's elements come from a live TLE: at most once per 24 h the backend fetches it (CelesTrak, then wheretheiss.at as fallback), with an in-memory + KV cache and a committed snapshot as offline fallback (doc 02 step E). This is the system's only external request; the frontend calls only `/api`, once per page load. The ISS snapshot is extrapolated client-side like any moon; a page refresh re-anchors it.

## Access paths: web and agent (MCP)

Two kinds of clients reach the same Worker: browsers load the site and call `/api`; AI agents (Claude web, Desktop, Code) call the MCP server on `/mcp` (doc 02), whose `show_body` tool comes with an MCP Apps widget — a 3D view of the body next to its info panel, rendered by the host in a sandboxed iframe.

![Who calls what: web access and agent access over MCP](diagrams/access-flows.svg)

The MCP tools call the backend functions directly (`computeBodyStates`, `localizeBodies`, `issGroundPoint`, `getIssTle`); they do not go through `/api/bodies`. Both paths share the Worker, the static assets (the widget loads textures and the ISS model cross-origin, with CORS) and the TLE cache, so there is a single external call (flow 7). Each path has its own per-IP rate limit (doc 02).

Principle: the site and the MCP side (tool text and widget) show the same texts and the same visual components, produced by one code base in `@solar/shared`. The points where the two paths could have duplicated code, marked D1–D5 on the diagram, are all shared:

| | Where | Used by | Shared code |
|---|---|---|---|
| D1 | Localization of names and texts | `/api/bodies`, `show_body` | `localizeBodies()` (`packages/backend/src/data/localize.ts`) |
| D2 | Texts of the info panel (UI strings, formatted facts) | Site panel, widget panel, `show_body` text fallback | `@solar/shared/text`: `t()`, formatters, `buildPanelContent()`, `panelContextFor()` (parent and moon names) |
| D3 | 3D rendering | `SceneManager` (whole system), the widget's `BodyView` (one body) | `@solar/shared/three`: body mesh, rings, clouds, night lights, starfield, ISS model, loaders, body frame (orbit plane, tilt, spin, `bodyFrame.ts`); camera, picking, hitboxes and orbit lines stay site-specific, the widget has its own camera and render loop |
| D4 | Info panel component | Site, widget | `InfoPanel` + `infoPanel.css` (`@solar/shared/react`); the site adds placement and card sizing, the widget makes moons clickable (`onMoonSelect`) |
| D5 | ISS position | `computeBodyStates` (scene angles for `/api/bodies` and `show_body`), `where_is_iss` (ground point) | `propagateIss()` (`ephemeris/issOrbit.ts`): one TLE propagation with the J2 drift; `issGroundPoint()` adds GMST for latitude/longitude |

## Runtime configuration and state

- Configuration comes from Worker bindings (`ISS_TLE_OFFLINE`, `LOG_LEVEL`, `TLE_CACHE`, `API_RATE_LIMITER`, `MCP_RATE_LIMITER` — `packages/backend/src/env.ts`); `dev.ts` maps the same names from `process.env`. Ports are fixed (3001 / 5173).
- State: the only cache is the ISS TLE (module-level in-memory variable + `TLE_CACHE` KV / `.cache/` file). No database.
- No Docker image or CI pipeline today; deployment is `pnpm run deploy` from a workstation.
