# 01 — Architecture & Tooling

## Monorepo layout

pnpm workspace with two kinds of packages. **An app is deployed; a lib is only a dependency.** Apps depend on libs, never on another app; libs depend only on libs lower in the graph below.

```
solar-3d/
├── CLAUDE.md                 # global rules; apps/CLAUDE.md, libs/CLAUDE.md and one per package below
├── README.md
├── docs/
├── package.json              # root: workspace scripts + shared dev tooling
├── pnpm-workspace.yaml       # apps/*, libs/*
├── tsconfig.base.json        # shared compiler options, every package extends it
├── eslint.base.mjs           # shared ESLint setup + restrict() for each package's layer rules
├── .prettierrc
├── .gitignore                # node_modules, dist, secrets (.env*, .dev.vars*, keys), local caches, generated files
├── .cache/                   # Node dev only: the file-backed ISS TLE cache of both dev servers (gitignored)
├── scripts/
│   ├── download-textures.mjs # one-shot dev script (doc 08)
│   ├── check-deploy.mjs      # deploy gate: clean master, format, lint, types, tests
│   ├── check-dist.mjs        # deploy gate: only expected files in apps/web/dist
│   └── clean.mjs             # pnpm clean: removes node_modules, builds, generated files, caches
├── apps/
│   ├── web/                  # @solar/web — the site: Vite + React + Three.js (doc 04)
│   │   ├── public/           # textures, models, _headers (CSP, cache, CORS for the MCP widget) — doc 08
│   │   ├── assets-src/       # original textures and ISS model, committed, not deployed — doc 08
│   │   └── scripts/build-models.mjs  # ISS models for the site and the MCP widget (doc 08)
│   ├── api/                  # @solar/api — API Worker: /api/* + the site's static assets (doc 02)
│   │   ├── wrangler.jsonc
│   │   └── scripts/generate-openapi.ts  # writes openapi.json, gitignored (doc 02)
│   └── mcp/                  # @solar/mcp — MCP Worker: /mcp, tools and the embedded widget (doc 02)
│       ├── wrangler.jsonc
│       ├── src/              # the Worker
│       ├── widget/           # the MCP App view (React + Three.js), its own Vite build → widget/dist/ (doc 04)
│       ├── preview/          # the fake MCP Apps host of /mcp/preview (dev only)
│       └── scripts/          # build-widgets.mjs, embed-widget.mjs
└── libs/
    ├── types/                # @solar/types — shared types: models and DTOs (+ zod schemas)
    ├── body-card/            # @solar/body-card — everything a body's card says, + the React card
    ├── scene3d/              # @solar/scene3d — Three.js building blocks of the site and the widget
    ├── ephemeris/            # @solar/ephemeris — where the bodies are (Kepler, rotation, ISS TLE math), body tables
    └── worker-kit/           # @solar/worker-kit — runtime pieces of both Workers (logger, rate limit, ISS TLE source)
```

Each package has its own `package.json`, `tsconfig.json` and `eslint.config.mjs`, built on the root `eslint.base.mjs`. `apps/mcp/widget/` and `apps/mcp/preview/` have their own `tsconfig.json` (DOM code beside the Worker).

### pnpm-workspace.yaml

```yaml
packages:
  - "apps/*"
  - "libs/*"
```

### Libs

Libs are consumed **as TypeScript source**: no build step, each app's bundler or runtime compiles them. Dependency graph (an arrow reads "depends on"):

```
types ← body-card ← ephemeris ← worker-kit
types ← scene3d
```

| Lib | Entry | Contents | Dependencies | May import |
|---|---|---|---|---|
| `@solar/types` | `.` | models (`Body`, `Locale`, the card content types `PanelContent` and `Fact`) and DTOs (`BodyDto`, `BodiesResponse`, `ErrorResponse`, `ShowBodyResult`, `WhereIsIssResult`; doc 02) | — | types only, no runtime code |
| | `./dto` | the zod schemas the DTOs are inferred from (`/api` and MCP tool results) | `zod` | no `three`, no `react` |
| `@solar/body-card` | `.` | languages (`SUPPORTED_LOCALES`, `isLocale`, `resolveLocale`), UI dictionaries + `t()` (doc 09), body-kind rules (`isPlanetLike`, `orbitsPlanet`, `planetSystemId`, `childrenOf`, `moonsOf`), `buildPanelContent()` and `panelContextFor()` (doc 06), `TEXTURES_CREDIT` (doc 08), the bodies' English texts (`bodyInfo`) and translations (`localizeBodies()`, `localizedTexts()`) | types | no `three`, no `react` |
| | `./react` | `InfoPanel` and `infoPanel.css` (the card look; placement and card sizing stay with the host page) | peer `react` (optional) | `react`, no `three` |
| `@solar/scene3d` | `.` | `createSky` (Milky Way and stars), `createSunLights`, `prepareSatelliteGltf`; the Sun (`createSunMesh`, `createSunHalo`, `timeUniform`, GLSL chunks); body frame (`createOrbitFrame`, `setOrbitPosition`, `createTiltGroup`, `spinRadians`, `createBodyObject`, `decorateBody` — which add the body mesh, Saturn's rings, Earth's animated clouds and night lights); loaders `preloadTextures` (optional `only`, `textureNamesFor`), `preloadModels`, `preloadSandboxedModels` (optional `baseUrl`), the site's texture slots (`TEXTURE_NAMES`, `createTextureSlots`, `loadTextureImage`, `setTextureImage`); `disposeObject`; `AnimationTime` (clock of the visual effects) | types, peer `three` | `three`, no `react` |
| `@solar/ephemeris` | `.` | `BODIES` (static table), `computeBodyStates(date, issTle)`, Kepler and circular motion, rotation, TLE parsing, validation and J2 propagation (`parseTle`, `issTleProblem`, `snapshotTle`), `issGroundPoint` and `issGroundTrack` — pure functions (doc 02) | types, body-card (English texts of the bodies) | no `three`, no `react`, no runtime API |
| `@solar/worker-kit` | `.` | `createLogger`, `requestLogger` (Hono middleware), `withinRateLimit`, `SharedBindings` + `tleSourceFor`, the ISS TLE source `getIssTle` / `getIssTleWithMeta` (fetch chain, in-memory + KV cache, snapshot fallback — doc 02 step E) | ephemeris, `hono` | no `three`, no `react` |

Each index exports only what another package imports; the rest stays internal to the lib. The separate `./react` entry keeps the Workers free of `react`: they import `@solar/body-card` only. `three` and `react` are peer dependencies resolved from the consuming app, so each bundle keeps a single copy. Each lib's `eslint.config.mjs` encodes the "May import" column with `no-restricted-imports`.

### Apps

| App | Name | Deployed as | Dependencies |
|---|---|---|---|
| `apps/web` | `@solar/web` | static assets of the API Worker (`apps/web/dist`) | types, body-card, scene3d, `react`, `react-dom`, `three`; dev: `vite`, `@vitejs/plugin-react`, `@gltf-transform/*` + `meshoptimizer` (widget ISS model), `@types/*` |
| `apps/api` | `@solar/api` | Worker `solar-3d`, custom domain `solar.jynfra.com` | types, body-card, ephemeris, worker-kit, `hono`, `@hono/zod-openapi`, `zod`; dev: `@hono/node-server`, `tsx`, `@types/node` |
| `apps/mcp` | `@solar/mcp` | Worker `solar-3d-mcp`, route `solar.jynfra.com/mcp*` | types, body-card, ephemeris, worker-kit, `hono`, `@modelcontextprotocol/server`, `@modelcontextprotocol/ext-apps`, `zod`; dev (widget and preview): scene3d, `react`, `react-dom`, `three`, `vite`, `@vitejs/plugin-react`, `vite-plugin-singlefile`, `@modelcontextprotocol/client` + `core`, `esbuild`, `@hono/node-server`, `tsx` |

Every package shares the dev toolchain: `typescript`, `vitest`, `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-config-prettier` (React packages add `eslint-plugin-react-hooks`). Root devDependencies: `concurrently`, `prettier`, `wrangler` and the ESLint packages `eslint.base.mjs` imports. All packages carry the same version (currently `2.4.3`).

## Root package.json scripts

```jsonc
{
  "packageManager": "pnpm@12.14.0+sha512.…",
  "engines": { "node": ">=24.22.1" },
  "scripts": {
    "dev": "concurrently -n api,mcp,web … \"pnpm --filter @solar/api dev\" \"pnpm --filter @solar/mcp dev\" \"pnpm --filter @solar/web dev\"",
    "build": "pnpm --filter @solar/web build && pnpm --filter @solar/mcp build:widget",
    "deploy": "node scripts/check-deploy.mjs && pnpm run build && pnpm --filter @solar/mcp embed-widget --require && node scripts/check-dist.mjs && wrangler deploy -c apps/mcp/wrangler.jsonc && wrangler deploy -c apps/api/wrangler.jsonc",
    "dev:worker": "pnpm --filter @solar/mcp embed-widget && concurrently … \"wrangler dev -c apps/api/wrangler.jsonc --port 3001 …\" \"wrangler dev -c apps/mcp/wrangler.jsonc --port 3002 …\"",
    "test": "pnpm -r test",
    "lint": "pnpm -r lint",
    "typecheck": "pnpm -r typecheck",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "download-textures": "node scripts/download-textures.mjs",
    "clean": "node scripts/clean.mjs"
  }
}
```

`pnpm clean` (`scripts/clean.mjs`) removes everything the workspace rebuilds: every `node_modules`, `apps/web/dist`, `apps/mcp/widget/dist`, the generated `iss-widget.glb`, `widgets.generated.ts` and `apps/api/openapi.json`, `.wrangler/` and the dev `.cache/`; never a committed file. `pnpm run clean --dry-run` lists them first (arguments need `run`: pnpm 12 has a built-in `clean`, which the script overrides, and it rejects unknown options). Then `pnpm install`.

## Tooling versions

| Tool | Version | Notes |
|---|---|---|
| Node | ≥ 24.22.1 | `engines` field in the root package.json (24.22.1 is the October 2026 security release, incl. CVE-2026-111497); scripts use the built-in `fetch` |
| pnpm | 12.14.0 | pinned with its hash in the `packageManager` field of the root package.json (see "pnpm and the supply chain") |
| TypeScript | ~6.0.3 | `strict: true` in every package (doc 07) |
| Vite | ^6 | site dev server + build, widget build |
| React | ^18 | |
| three | ^0.160.0 | addons imported from `three/examples/jsm/...` |
| Hono | ^4 | web framework of both Workers — runs unchanged on Workers and Node |
| Wrangler | ^4 | Cloudflare CLI: `wrangler deploy`, `wrangler dev` |
| Vitest | ^4 | test runner for every package |
| tsx + @hono/node-server | ^4 / ^2 | local dev runner of both Workers (`tsx watch src/dev.ts`) |
| ESLint + Prettier | ^9 / ^3 | config in doc 07 |

## pnpm and the supply chain

- **Version.** `packageManager` is the one place that names it. `setup.sh` reads it and installs that version through corepack, which checks the hash; with another pnpm already there, it only warns. pnpm itself switches to the pinned version inside the project (downloading it), but does not check the field's hash. It records the version and its integrity in the first document of `pnpm-lock.yaml`, so bumping the pin means regenerating the lockfile (`pnpm install`) and committing both; the hash is the hex form of the registry's `dist.integrity`.
- **Settings** (`pnpm-workspace.yaml`): `minimumReleaseAge: 1440` (a version is installed only a day after its publication; set explicitly, a younger one is refused rather than silently excluded from the rule), `blockExoticSubdeps: true` (no git or tarball-URL sub-dependency), `strictDepBuilds: true` (an install script outside `allowBuilds` fails the install).
- **nvm.** `setup.sh` runs nvm's installer only if it matches the SHA-256 written next to `NVM_VERSION`.

## Ports & proxy

- Dev servers listen on the loopback only (`127.0.0.1`), never on the network.
- API dev server on **3001** (`http://127.0.0.1:3001/api/…`).
- MCP dev server on **3002** (`http://127.0.0.1:3002/mcp`), plus the widget preview `/mcp/preview` and, for the widget, `/textures` and `/models` served from `apps/web/public` (doc 02).
- Site dev server on **5173** (Vite default). Vite proxies `/api` → `http://127.0.0.1:3001`, so the site always calls relative `/api/bodies`:

```ts
// apps/web/vite.config.ts (abridged)
export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) }, // from package.json, shown in the footer
  server: { host: "127.0.0.1", proxy: { "/api": "http://127.0.0.1:3001" } },
  test: { environment: "node" },
});
```

- The site and the API share one origin (Vite proxy in dev, the API Worker's assets in production), so the site needs no CORS. The MCP widget, in a sandboxed iframe, loads `/textures` and `/models` cross-origin from the MCP origin (the same host in production): those get `Access-Control-Allow-Origin: *` (doc 08).

## Deployment (Cloudflare Workers)

Two Workers share the hostname `solar.jynfra.com`, each described by its app's `wrangler.jsonc` (paths relative to that file):

- **API Worker** `solar-3d` (`apps/api/wrangler.jsonc`): `routes: [{ pattern: "solar.jynfra.com", custom_domain: true }]` — the public URL (the `jynfra.com` zone is on Cloudflare, which manages the DNS record and certificate); `main: "src/worker.ts"`; `assets.directory: "../web/dist"` with `not_found_handling: "single-page-application"` so path routes (`/earth`, doc 06) return `index.html` (as does any missing file, which is why `/assets/*` has no long cache, doc 08), and `run_worker_first: ["/api/*"]`; `API_RATE_LIMITER` (60 requests per 60 s per client IP on `/api/*`).
- **MCP Worker** `solar-3d-mcp` (`apps/mcp/wrangler.jsonc`): `routes: [{ pattern: "solar.jynfra.com/mcp*", zone_name: "jynfra.com" }]`; `main: "src/worker.ts"`, no assets; `MCP_RATE_LIMITER` (120 per 60 s on `/mcp`) and `MCP_CLAUDE_RATE_LIMITER` (600 per 60 s for Claude's outbound IPs, doc 02). A route takes precedence over a custom domain on the same hostname, so `/mcp` reaches this Worker and every other path stays with the API Worker — including the widget's textures and models, which therefore keep the same origin as `/mcp` (the widget's CSP declares that one origin).
- Both: `workers_dev: false` and `preview_urls: false` (no `*.workers.dev` URL); `vars` `ISS_TLE_OFFLINE: "0"` (production fetches the TLE) and `LOG_LEVEL: "info"`; the same `TLE_CACHE` KV namespace (one ISS TLE cache, doc 02 step E); `observability` enabled (Workers Logs) with `head_sampling_rate: 0.1` (1 request in 10 logged, so an abuse burst cannot inflate the log volume). Rate limits are bindings (doc 02); on top of them, two dashboard settings outside the repo: a WAF rate limiting rule on `/api/*` and `/mcp` (blocks before the Worker runs, so before billing) and a Workers usage/billing alert.

Deployment is manual, from a workstation (no CI/CD), and goes through two gates before anything is sent to Cloudflare; each stops with a non-zero exit, and neither has a bypass flag:

1. `scripts/check-deploy.mjs`, first: the git tree is clean (untracked files count), the branch is `master`, and `format:check`, `lint`, `typecheck` and `test` pass. It does not fetch: a `master` that differs from the last known `origin/master` only gets a warning.
2. `scripts/check-dist.mjs`, after the build: every file of `apps/web/dist` is expected, because all of them are published and Vite copies the whole `public/` folder, git-ignored files included. A file coming from `public/` must be tracked by git (or be one of the two generated ISS models); any other one must be `index.html` or `assets/*.js|css`. Source maps are refused. A new kind of build output has to be added to the script. It also checks the git state again.

`pnpm run deploy` then builds the site and the MCP widget, embeds the widget HTML into the MCP Worker source (`embed-widget --require` fails if the widget is missing, doc 02 — MCP server), then deploys the MCP Worker first (its route is in place before the API Worker stops serving `/mcp` on an older version) and the API Worker. Bundle sizes: the API Worker about 182 KiB gzip; the MCP Worker about 647 KiB gzip, most of it the two embedded widgets (body viewer about 265 KiB, ISS map about 118 KiB; within the Workers size limits). The static assets include the widget's ISS model `iss-widget.glb` (about 0.9 MB, simplified and generated by `build:widget`, doc 08).

Local development does not need workerd: `pnpm dev` runs both Hono apps on Node (`apps/api/src/dev.ts` and `apps/mcp/src/dev.ts`, `@hono/node-server`) with one file-backed `TLE_CACHE` in `.cache/` at the repo root, as both Workers share one KV namespace. `pnpm dev:worker` runs both under `wrangler dev` instead (:3001 and :3002), on hosts where workerd works (not on 39-bit-VA kernels such as Raspberry Pi OS); there the MCP Worker has no assets, so the widget's textures do not load.

## Runtime data flow

```mermaid
sequenceDiagram
    participant F as site (apps/web)
    participant B as API Worker (apps/api)

    F->>B: 1. GET /api/bodies?lang= (once, at app boot)
    Note over B: computes angles (Kepler / circular / TLE, doc 02)
    B-->>F: 2. BodiesResponse JSON
    Note over F: response carries:<br/>• static data (radius, color, period…)<br/>• orbitalAngleDeg + rotationAngleDeg at epoch t0 (= server "now")<br/>• epochIso = t0
    Note over F: 3. stores the response in SolarSystemModel (domain layer)
    loop 4. every animation frame — the API is called once per page load
        Note over F: extrapolates locally (real-time clock, doc 05):<br/>Δdays = simulated days since t0<br/>orbitalAngle(t) = angle0 + 360 · Δdays / orbitalPeriodDays<br/>rotationAngle(t) = rot0 + 360 · (Δdays·24) / rotationPeriodHours
    end
```

The API gives a snapshot; all motion is computed client-side in the domain layer from periods. The Kepler/TLE math lives in `@solar/ephemeris`.

**ISS.** The ISS's elements come from a live TLE: a Worker fetches it (`@solar/worker-kit`) when its cached copy is over 24 h old (CelesTrak, then wheretheiss.at as fallback; while both fail, each isolate retries every 30 min), with an in-memory + KV cache and a committed snapshot as offline fallback (doc 02 step E). This is the system's only external request; the site calls only `/api`, once per page load. The ISS snapshot is extrapolated client-side like any moon; a page refresh re-anchors it.

## Access paths: web and agent (MCP)

Two kinds of clients reach `solar.jynfra.com`: browsers load the site and call `/api` (API Worker); AI agents (Claude web, Desktop, Code) call the MCP server on `/mcp` (MCP Worker, doc 02), whose `show_body` tool comes with an MCP Apps widget — a 3D view of the body next to its info panel, rendered by the host in a sandboxed iframe.

![Who calls what: web access and agent access over MCP](diagrams/access-flows.svg)

The MCP tools call the lib functions directly (`computeBodyStates`, `localizeBodies`, `issGroundPoint`, `getIssTle`); they do not go through `/api/bodies`. Both paths share the hostname, the static assets (the widget loads textures and the ISS model cross-origin, with CORS) and the TLE cache (one KV namespace), so there is a single external call (flow 7). Each path has its own per-IP rate limit (doc 02).

Principle: the site and the MCP side (tool text and widget) show the same texts and the same visual components, produced by one code base in the libs. The points where the two paths could have duplicated code, marked D1–D5 on the diagram, are all shared:

| | Where | Used by | Shared code |
|---|---|---|---|
| D1 | Localization of names and texts | `/api/bodies`, `show_body` | `localizeBodies()` (`@solar/body-card`) |
| D2 | Texts of the info panel (UI strings, formatted facts) | Site panel, widget panel, `show_body` text fallback | `@solar/body-card`: `t()`, formatters, `buildPanelContent()`, `panelContextFor()` (parent and moon names) |
| D3 | 3D rendering | `SceneManager` (whole system), the widget's `BodyView` (one body) | `@solar/scene3d`: body mesh, rings, clouds, night lights, sky, ISS model, loaders, body frame (orbit plane, tilt, spin); camera, picking, hitboxes and orbit lines stay site-specific, the widget has its own camera and render loop |
| D4 | Info panel component | Site, widget | `InfoPanel` + `infoPanel.css` (`@solar/body-card/react`); the site adds placement and card sizing, the widget makes moons clickable (`onMoonSelect`) |
| D5 | ISS position | `computeBodyStates` (scene angles for `/api/bodies` and `show_body`), `where_is_iss` (ground point) | `propagateIss()` (`@solar/ephemeris`): one TLE propagation with the J2 drift; `issGroundPoint()` adds GMST for latitude/longitude |

## Runtime configuration and state

- Configuration comes from Worker bindings (`ISS_TLE_OFFLINE`, `LOG_LEVEL`, `TLE_CACHE`, `API_RATE_LIMITER`, `MCP_RATE_LIMITER`, `MCP_CLAUDE_RATE_LIMITER` — `SharedBindings` in `@solar/worker-kit` plus each app's `src/types/env.ts`); each `dev.ts` maps the same names from `process.env`. Ports are fixed (3001 / 3002 / 5173).
- State: the only cache is the ISS TLE (module-level in-memory variable + `TLE_CACHE` KV / `.cache/` file at the repo root). No database.
- No Docker image or CI pipeline today; deployment is `pnpm run deploy` from a workstation.
