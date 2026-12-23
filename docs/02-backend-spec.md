# 02 — Backend Specification

The backend is two small Hono apps, each deployed as a Cloudflare Worker on the same hostname (doc 01), over the same computation in the libs: the **API Worker** (`apps/api`) answers `GET /api/bodies` for the site, which returns all 32 bodies with their static data and their **angular state** (position on orbit + spin orientation) at a given instant, computed from Keplerian elements (planets), a circular model (moons, Pluto) or a TLE (ISS); the **MCP Worker** (`apps/mcp`) serves the MCP server on `/mcp` for AI agents, with the tools `show_body` (one body, with an MCP Apps widget) and `where_is_iss` (the ISS ground point).

## File layout

```
apps/api/src/
├── worker.ts            # Worker entry: export default createApp()
├── dev.ts               # local Node entry: @hono/node-server on :3001, file-backed TLE_CACHE (.cache/ at the repo root)
├── app.ts               # createApp(): request logger + rate limit on /api/*, registers the routes, error handler, OpenAPI document
├── routes/
│   ├── index.ts         # registerRoutes(router): binds each description to its handler
│   ├── bodies/          # GET /api/bodies: bodies.routes.ts (createRoute() description), bodies.handlers.ts,
│   │                    # bodies.schemas.ts (bodiesQuerySchema: ?date= → Date, ?lang= → Locale, with their 400 messages),
│   │                    # bodies.mappers.ts (toBodyDto(): Body model → BodyDto, field by field)
│   ├── health/          # GET /api/health: health.routes.ts, health.handlers.ts
│   └── shared/          # responses.ts: the 400 and 429 responses the routes declare
├── types/
│   └── env.ts           # Bindings = SharedBindings + API_RATE_LIMITER
└── utils/
    ├── handleError.ts   # app.onError and app.notFound: every error as { error } (HTTPException → its status, anything else → 500)
    └── router.ts        # createRouter(): OpenAPIHono whose invalid requests throw a 400 HTTPException

apps/mcp/src/
├── worker.ts            # Worker entry: export default createApp()
├── dev.ts               # local Node entry: :3002, file-backed TLE_CACHE, widget preview, /textures + /models
├── app.ts               # createApp(): new Hono(), request logger, /mcp
├── server/              # serveMcp.ts (Host/Origin checks, per-bindings SDK handler, order of the steps), createServer.ts (createSolarMcpServer(): one McpServer per request)
├── tools/               # index.ts (registerTools(): description bound to handler), one folder per tool, shared/
│   ├── showBody/        # showBody.tool.ts (description), .handler.ts, .schemas.ts (input), .mappers.ts (pure result; showBody: also toBodyDto()), .text.ts
│   ├── whereIsIss/      # the same five files
│   └── shared/          # types.ts (ToolContext, ToolHandler), timedCall.ts (duration of a successful call)
├── resources/           # index.ts (registerResources()), widget.ts, bodyViewer.ts, issMap.ts (ui:// resources) + widgets.generated.ts (gitignored)
├── test/                # integration tests of /mcp by subject (*.test.ts), helpers.ts shared by them only
├── types/
│   └── env.ts           # Bindings = SharedBindings + MCP_RATE_LIMITER, MCP_CLAUDE_RATE_LIMITER; PUBLIC_HOSTNAME
└── utils/
    ├── claudeClients.ts # isClaudeOutboundIp(): Claude's published outbound ranges
    ├── rateLimit.ts     # rateLimitResponse(): picks the limiter, 429 once the budget is spent
    ├── requestBody.ts   # refuseBatch(): bounded POST body read (413), batches refused (400)
    ├── rpcError.ts      # rpcError(): JSON-RPC error response without request id
    └── sseToJson.ts     # sseToJson(): a single-message SSE reply re-sent as JSON

libs/ephemeris/src/      # @solar/ephemeris — pure, no runtime API
├── state.ts             # computeBodyStates(date, issTle = snapshot): assembles Body[]
├── math/
│   ├── angles.ts            # DEG, RAD, mod360(), normalize180()
│   └── julian.ts            # date → Julian Date / centuries since J2000
├── planets/
│   └── kepler.ts            # solveKepler(), trueAnomaly(), planetOrbitalAngle()
├── iss/                     # S23, step E
│   ├── tle.ts               # parseTle(), issTleProblem(), snapshotTle()
│   ├── circularOrbit.ts     # deriveCircularElements(), raanRateDegPerDay(), argLatJ2RateDegPerDay()
│   ├── issOrbit.ts          # propagateIss() — ISS propagation shared by the scene and the ground point
│   ├── issGroundPoint.ts    # issGroundPoint(), issGroundTrack() — latitude/longitude under the ISS (where_is_iss and its map widget)
│   └── frames.ts            # equatorialToEcliptic() — TLE frame conversion
└── data/
    ├── keplerianElements.ts   # Table 1 of doc 03
    ├── bodies.ts              # Tables 2+2b+3+7 of doc 03 (32 records), staticBody(id)
    └── issTle.ts              # S23 — committed TLE snapshot (offline fallback, step E)

libs/body-card/src/texts/      # @solar/body-card — the bodies' texts
├── bodyInfo.ts                # Table 4 of doc 03 (canonical English)
├── localize.ts                # localizeBodies(bodies, locale) — used by /api/bodies and show_body; localizedTexts()
└── localized/                 # S19 — one file per non-English language (doc 09)
    ├── fr.ts                  # localizedBodies: Record<id, { name; info }> (32 ids)
    ├── es.ts
    ├── it.ts
    └── de.ts

libs/worker-kit/src/     # @solar/worker-kit — runtime pieces of both Workers
├── logger.ts            # createLogger(component), setLogLevel() (doc 07)
├── bindings.ts          # SharedBindings (ISS_TLE_OFFLINE, LOG_LEVEL, TLE_CACHE), RateLimiter, isTleOffline(), tleSourceFor()
├── http/
│   ├── requestLogger.ts     # Hono middleware: one log line per request and response (path only, no query string)
│   └── rateLimit.ts         # withinRateLimit(): per-client budget check of /api and /mcp
└── issTle/                  # step E
    ├── issTle.ts            # getIssTle() / getIssTleWithMeta(): in-memory cache, order of the sources, cooldown, fallbacks
    ├── tleSources.ts        # CelesTrak and wheretheiss.at: fetch and line checks
    ├── tleStore.ts          # persistent cache: stored key and format
    └── types.ts             # TleSource, TleStore, TleOrigin, TleWithMeta
```

Outside `apps/mcp/src/`: `scripts/embed-widget.mjs` (embeds the widget HTML, see MCP server below), `preview/` (dev only: `mount.ts` serves `GET /mcp/preview`, the fake MCP Apps host, mounted by `dev.ts` and not by the Worker; `host.ts` is its browser code) and `widget/` (the widget itself, doc 04), each with its own `tsconfig.json` where it needs the DOM lib.

In each app, `app.ts` / `worker.ts` / `dev.ts` are split so tests can import `createApp()` and call `app.request(path, init, bindings)` — no port, no extra test library. Both `app.ts` install the request logger from `@solar/worker-kit` (doc 07, Logging).

Routes today: the API Worker serves `GET /api/health` → `{ "status": "ok" }`, `GET /api/bodies` below and `GET /api/openapi.json`; the MCP Worker serves `/mcp` (next section). New routes are registered in `routes/index.ts` (API) or mounted in `createApp()` (MCP); `GET /mcp/preview` exists only under `pnpm dev`.

## MCP server (`/mcp`)

Streamable HTTP, stateless, SDK v2 (`@modelcontextprotocol/server`): protocol 2026-07-28 plus the 2025-11-25 fallback, one server instance per request (`serveMcp.ts`, `createServer.ts` in `apps/mcp/src/server/`). Host and Origin are checked before the SDK handler, then the per-client rate limit (`MCP_RATE_LIMITER`, see Rate limits below), answered with a JSON-RPC error body. Then the POST body is read (at most 64 KiB, 413 beyond) and a **JSON-RPC batch** (a JSON array) is refused with a 400 (`-32600`): a single request of 100 `resources/read` would otherwise return ~100 MB while counting once in the rate limit. The 2025-era fallback answers every POST over SSE, which Cloudflare does not compress (the body viewer's `resources/read`: 998 KB); a reply that is a single SSE message is therefore re-sent as `application/json` (`sseToJson` in `apps/mcp/src/utils/sseToJson.ts`; the client accepts both), without the `no-transform` of the SSE `cache-control`, so that Cloudflare compresses it like the 2026 responses (~270 KB). A stream with more or fewer messages passes through unchanged. `subscriptions/listen` is refused at once (`maxSubscriptions: 0`, JSON-RPC error `-32603`): the server never notifies, and the endless stream would never be answered. `tools/list`, `server/discover`, `resources/list` and `resources/read` carry a one-hour public cache hint. Each tool has its folder in `apps/mcp/src/tools/`: `<name>.tool.ts` describes it, `<name>.handler.ts` does the work (typed by its schemas, so a result that does not fit the output schema fails the typecheck). The input schema is beside it (`<name>.schemas.ts`); the output schema is in `@solar/types/dto` (`showBodyResultSchema`, `whereIsIssResultSchema`); `tools/index.ts` binds them and records the duration of each successful call, which `createServer.ts` logs (tool, ms, era, protocol).

| Tool | Input | Result |
|---|---|---|
| `where_is_iss` | `date?` (ISO 8601) | `structuredContent` = `WhereIsIssResult` (`@solar/types`): ISS ground point (latitude, longitude, altitude, speed, period) and TLE provenance, `live` (no date asked), the TLE `elements` (epoch, i, Ω, e, ω, M, n — the map widget propagates them itself) and `assetBaseUrl`; text = the position for the model, which names the country or ocean |
| `show_body` | `bodyId` (enum from the data), `lang` (5 locales, default `en`), `date?` | `structuredContent` = `ShowBodyResult` (`@solar/types`): the localized `BodyDto`, parent, moons, epoch, `panel` (`buildPanelContent()`), `sunOrbit` (`orbitalAngleDeg` and `inclinationDeg` of the body, or of its parent planet for a moon or the ISS; `null` for the Sun — the widget's light direction), `assetBaseUrl` (origin of the request, where the widget loads textures and the ISS model); text fallback = the same card as plain text, then a second text block (`WIDGET_NOTE`) telling the model that hosts with MCP Apps already show the card in the widget, so it should answer the question instead of repeating the card (the tool description says the same) |

**Widgets (MCP Apps, extension `io.modelcontextprotocol/ui`).** Both tools are registered with `registerAppTool` (`@modelcontextprotocol/ext-apps/server`) and declare `_meta.ui.resourceUri` (plus the legacy `_meta["ui/resourceUri"]`): `ui://solar-3d/body-viewer.html` for `show_body` (3D view + card), `ui://solar-3d/iss-map.html` for `where_is_iss` (world map with the ISS and its ground track, followed live; doc 04). Hosts that support MCP Apps read that resource and render it in a sandboxed iframe, then pass it the tool input and result; others use the text content.

- `resources/widget.ts` registers each widget (`bodyViewer.ts`, `issMap.ts`) with `registerAppResource`: MIME `text/html;profile=mcp-app`, `_meta.ui = { csp: { connectDomains: [origin], resourceDomains: [origin] }, prefersBorder: false }` on both the listing and the read result. Each widget is a single self-contained HTML file (inline script and styles, system font) whose only network origin is the server's: textures load as images (`resourceDomains` → `img-src`), the ISS model through fetch (`connectDomains` → `connect-src`). The info panel draws its own card, hence no host border.
- **Asset origin.** `createServer.ts` takes the origin of the `/mcp` request (`https://solar.jynfra.com` in production, `http://localhost:3002` in dev; the Host header is validated before) and passes it to the resources' CSP and to both tools (`assetBaseUrl`). Since the server is built per request, the CSP is right on every origin without configuration. The assets themselves are the API Worker's static assets — the same origin in production, since `/mcp*` is only a route on that hostname (doc 01) — with a CORS header from `apps/web/public/_headers` (doc 08); the MCP `dev.ts` serves `/textures/*` and `/models/*` from `apps/web/public/` with the same header.
- **Embedding.** `pnpm --filter @solar/mcp build:widget` builds the widgets into `apps/mcp/widget/dist/body-viewer.html` and `iss-map.html` (doc 04). `scripts/embed-widget.mjs` writes them as strings (`BODY_VIEWER_HTML`, `ISS_MAP_HTML`, with `*_BUILT` flags) into `src/resources/widgets.generated.ts` (gitignored, rewritten only when it changes), so wrangler/esbuild, tsx and vitest import it the same way, with no loader rule. If the widget is not built, a placeholder page is embedded (with a console notice); `--require` fails instead (used by `deploy`). The MCP app's `dev`, `test` and `typecheck` scripts run it first, `dev.ts` re-embeds whenever the built file changes (tsx watch then restarts), and the root `deploy` and `dev:worker` scripts run it too (doc 01).
- **Preview (dev only).** `GET /mcp/preview?tool=show_body|where_is_iss&body=<id>&lang=<locale>&width=wide|narrow&theme=dark|light&date=<ISO 8601>` (`date` optional, also a form field; an invalid date shows the widget's error state) serves a fake MCP Apps host. Its script (`preview/host.ts`, bundled by esbuild on each request) behaves like a real host: an MCP client (`@modelcontextprotocol/client`) on `/mcp` calls `show_body`, reads the tool's `ui://` resource, loads it in an `<iframe sandbox="allow-scripts">` (opaque origin) under a CSP derived from `_meta.ui.csp` (`default-src 'none'`, inline script and style plus the declared resource origins, `data:`/`blob:` images and fonts, `connect-src` limited to the declared connect origins — no WebAssembly, no `eval`), and drives it with the ext-apps `AppBridge`: tool input and result, size changes, open-link and display-mode requests, the widget's own `tools/call` (moon clicks, logged as `app-call-tool` and forwarded to the server) and `update-model-context`, successive calls from the form. The host context carries `theme` and a few style variables (switchable at runtime with the theme field) and offers `inline` and `fullscreen`; the **fullscreen** button plays the host's own control (display mode and a 960×640 frame). Events go to the console (`[host] …`) and the page log; `document.body.dataset.ready` turns `true` (or `error`) for headless checks; inside the iframe, the widget's `document.body.dataset.view` names the body once rendered in 3D (doc 04). It is mounted by `dev.ts` only, so neither the route nor esbuild is in the Worker bundle (and `/mcp/preview` is not in `run_worker_first`).

## Rate limits

Workers rate limiting bindings (`API_RATE_LIMITER` in `apps/api/wrangler.jsonc`, `MCP_RATE_LIMITER` and `MCP_CLAUDE_RATE_LIMITER` in `apps/mcp/wrangler.jsonc`), give each client IP (`CF-Connecting-IP`) a budget, counted per Cloudflare location (an IPv6 client is counted by its /64 network, since it can usually pick any address in it): `API_RATE_LIMITER` on `/api/*` (60 requests per 60 s; the site calls `/api/bodies` once per page load) and `MCP_RATE_LIMITER` on `/mcp` (120 per 60 s), except for Claude's published outbound IPv4 ranges (`160.79.104.0/21`, `153.61.208.0/20`, `src/utils/claudeClients.ts`, from Anthropic's IP addresses page), which go through `MCP_CLAUDE_RATE_LIMITER` (600 per 60 s): every Claude user reaches the server from these addresses. Past the budget the Worker answers 429 with `Retry-After: 60` — `{ "error": "Rate limit exceeded" }` on `/api`, a JSON-RPC error on `/mcp`. The shared check is `withinRateLimit()` (`@solar/worker-kit`): without the binding (Node dev, tests) or if the limiter throws, the request passes. Calls through Claude come from Anthropic's servers, so the Claude budget is shared by every Claude user reaching the server from the same egress IP; `CF-Connecting-IP` is set by Cloudflare, so a client cannot claim a Claude address.

## API contract

Every error of `/api/*` is JSON, `{ "error": string }`: 400 (invalid query), 404 `"Not found"` (unknown URL), 429 (rate limit, above), 500 `"Internal server error"` (the real error is logged, never sent).

Every `/api/*` response, errors included, carries `X-Content-Type-Options: nosniff` and `Strict-Transport-Security: max-age=31536000` (`securityHeaders` in `apps/api/src/app.ts`). The site's files get their headers from `_headers` (doc 08).

### `GET /api/bodies?date=<ISO8601>&lang=<code>`

- `date` optional. Default: server time at the moment of the request.
- Invalid `date` (NaN after `new Date(date).getTime()`) → `400 { "error": "Invalid date" }`.
- `lang` optional (S19). Allowed values: `en`, `fr`, `es`, `it`, `de` (doc 09), those of `SUPPORTED_LOCALES` from `@solar/body-card` (exact codes, no region suffix). Default: `en`. Any other value → `400 { "error": "Invalid lang" }`.
- A repeated `date` or `lang` is invalid: same 400 as above.
- A 200 carries `Cache-Control: max-age=30` (a reload within 30 s may reuse it); errors carry no cache header.
- `lang` localizes **only** `name` and the three `info` fields of each body (`en` = the canonical data files; other languages = `texts/localized/<lang>.ts`, doc 09), applied by `localizeBodies()` (`texts/localize.ts`), the same function the MCP tool `show_body` uses. The DTO shape and all numeric/angular fields are identical across languages.
- Success → `200`, `Content-Type: application/json`:

```jsonc
{
  "epochIso": "2026-06-11T08:00:00.000Z",  // the instant actually used
  "bodies": [ /* 32 × BodyDto, order: sun, planets by distance, Pluto (dwarf planet, S28), then moons grouped by parent, then the iss (S23) */ ]
}
```

### `GET /api/openapi.json`

The OpenAPI 3.1 document of the API, generated by `@hono/zod-openapi` from the `createRoute()` descriptions and the zod schemas (names and field descriptions come from their `meta()` and `describe()`). A handler is typed by its route's description, so a response that does not match fails `pnpm typecheck`. Its version is the package's. A 200 carries `Cache-Control: max-age=3600`.

`pnpm --filter @solar/api generate:openapi` (`apps/api/scripts/generate-openapi.ts`) writes the same document to `apps/api/openapi.json`, without starting a server. The file is gitignored and nothing in the project reads it: it is there for local use.

### DTO types (`libs/types/src/dto/`)

The zod schemas of `@solar/types/dto` are the source of the DTO types, inferred with `z.infer` and written out below. The API tests parse the responses with them; the route is typed with them but does not validate its output at run time. The libs compute and render the `Body` model (`libs/types/src/models/body.ts`), which has the same fields for now; each boundary has its own mapper: `toBodyDto()` in `apps/api/src/routes/bodies/bodies.mappers.ts` and in `apps/mcp/src/tools/showBody/showBody.mappers.ts` on the way out, `toBody()` in `apps/web/src/api/mappers.ts` on the way in.

The results of the MCP tools are described the same way: `ShowBodyResult` and `WhereIsIssResult` (with `NamedBody`, `SunOrbit` and `TleElements`) are inferred from the schemas in `showBody.ts` and `whereIsIss.ts`, which are also the tools' output schemas. In `ShowBodyResult` only, `body` and `panel` are stricter than the schema (`BodyDto` and `PanelContent`): the published JSON Schema asks of `body` only `id`, `name`, `type` and `parentId`, and of a fact key any string. The schema's `lang` values are checked against `Locale` by the compiler and against `SUPPORTED_LOCALES` by `showBody.test.ts`.

```ts
export type BodyType = "star" | "planet" | "dwarfPlanet" | "moon" | "satellite"; // "satellite" added in S23 (ISS); "dwarfPlanet" added in S28 (Pluto)

export interface BodyInfo {
  description: string;
  composition: string;
  funFact: string;
}

export interface BodyDto {
  id: string;                  // lowercase, e.g. "earth", "io" — see doc 03 tables
  name: string;                // display name, e.g. "Earth"
  type: BodyType;
  parentId: string | null;     // null for sun; "sun" for planets and Pluto (dwarf planet); planet/dwarf-planet id for moons
  // physical
  radiusKm: number;
  rotationPeriodHours: number; // always > 0 (see doc 03 conventions)
  axialTiltDeg: number;        // 0–180; > 90 means retrograde-looking spin
  poleEclipticLonDeg: number;  // ecliptic longitude the spin pole leans toward (doc 03 Table 6); 0 for moons
  color: string;               // "#RRGGBB"
  // orbit (null for the sun)
  semiMajorAxisKm: number | null;
  eccentricity: number | null; // 0 for moons (circular approximation)
  inclinationDeg: number | null; // vs ecliptic (planets) or parent orbit plane (moons); > 90 = retrograde orbit
  nodeLonDeg: number | null;   // S23 — ascending-node longitude, satellites only (from the TLE); null for every other body (their node is ignored, doc 05)
  orbitalPeriodDays: number | null; // always > 0
  // state at epochIso
  orbitalAngleDeg: number | null; // [0, 360): position on the orbit, CCW from +X reference
  rotationAngleDeg: number;       // [0, 360): spin phase, 0 at J2000 by convention
  // panel content
  info: BodyInfo;
}

export interface BodiesResponse {
  epochIso: string;
  bodies: BodyDto[];
}
```

The sun: `parentId: null`, all orbit fields `null`, but it **does** have `rotationAngleDeg` (it spins).

## Algorithms (as implemented)

### A. Time → Julian centuries since J2000 (`ephemeris/math/julian.ts`)

```
JD(date)  = date.getTime() / 86_400_000 + 2_440_587.5
T(date)   = (JD(date) − 2_451_545.0) / 36_525        // Julian centuries since J2000
ΔdaysJ2000(date) = JD(date) − 2_451_545.0            // days since J2000 (fractional)
```

(The ~69 s difference between UTC and Terrestrial Time is ignored — irrelevant at this precision; noted in a code comment.)

### B. Planet orbital angle (`ephemeris/planets/kepler.ts`)

Inputs: the planet's row of Table 1 (doc 03), and `T` from step A. All angle math in **radians** internally; convert at the boundaries.

```
1. Propagate elements:        e = e₀ + ė·T
                              L = L₀ + L̇·T          (degrees)
                              ϖ = ϖ₀ + ϖ̇·T          (degrees)

2. Mean anomaly (deg):        M = (L − ϖ) mod 360    (normalize to [0, 360))

3. Solve Kepler's equation E − e·sin(E) = M for the eccentric anomaly E.
   In radians: Mr = M·π/180. Newton–Raphson, 5 iterations:
       E ← Mr
       repeat 5×:  E ← E − (E − e·sin(E) − Mr) / (1 − e·cos(E))
   (5 iterations converge to machine precision for e < 0.21 — Mercury is the max among planets.
    Pluto's e ≈ 0.244 exceeds this, so Pluto is **not** positioned here — it uses Formula C below, doc 03 Table 2b.)

4. True anomaly:              ν = 2·atan2( √(1+e)·sin(E/2), √(1−e)·cos(E/2) )

5. Result:                    orbitalAngleDeg = (ϖ + ν·180/π) mod 360   (normalize to [0, 360))
```

**Approximation:** `ϖ + ν` is the heliocentric ecliptic longitude only for zero inclination; with planet inclinations ≤ 7° the error is small, and the site draws circular orbits anyway (doc 05). No node/inclination projection is applied to planets today.

### C. Moon orbital angle (circular, uniform) — and Pluto (dwarf planet, S28)

```
orbitalAngleDeg = ( L₀ + 360 · ΔdaysJ2000 / orbitalPeriodDays ) mod 360
```

with `L₀ = meanLongitudeAtJ2000Deg` from Table 3 (doc 03). The branch is taken for `type === "moon"` **and** `type === "dwarfPlanet"`: Pluto's eccentricity exceeds the Kepler solver's validity (step B), so it uses this same circular formula — heliocentric rather than around a planet — with `L₀ = 238.93` and `orbitalPeriodDays = 90560` from Table 2b. The scene draws a circular sun-anchored orbit regardless (doc 05), so the simplification is invisible.

### D. Rotation angle (every body, including the sun)

```
rotationAngleDeg = ( W₀ + 360 · (ΔdaysJ2000 · 24) / rotationPeriodHours ) mod 360
```

with `W₀ = rotationAtJ2000Deg` from Table 5 of doc 03 (0 for the 20 moons not listed there).

The anchor `W₀` ties the rotation phase to the **real orientation** of each body at J2000 (Earth: GMST; others: IAU/Horizons-derived — see doc 03 Table 5). The resulting invariant, used by the tests below:

```
subSolarLongitudeDeg = ( orbitalAngleDeg + 180 − rotationAngleDeg ) mod 360
```

matches the real sub-solar longitude at any date — i.e. the day/night terminator is correct (within a few degrees; for Earth, sub-solar longitude ≈ `(180 − 15 · UTC hours) mod 360`). This relies on the 6-decimal `rotationPeriodHours` of doc 03 Table 2 (rounded periods drift the terminator, see doc 03).

### E. ISS from a TLE (`ephemeris/iss/`) — S23

The ISS's orbit changes daily (atmospheric drag + monthly reboosts), so its elements come from a **TLE** (Two-Line Element set) instead of a static table. A TLE is fixed-width text, parsed by hand without a library. There is no SGP4 propagation: with `e ≈ 0.0005` the circular approximation used for the moons applies.

**Sources (tried in order, first success wins):**
1. CelesTrak — `https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE` (plain text).
2. wheretheiss.at — `https://api.wheretheiss.at/v1/satellites/25544/tles` (JSON `{ line1, line2 }`), fallback when CelesTrak is unreachable or blocks the host (it 403s some server IPs).

Both via the native `fetch` (injectable as `fetchFn` for tests). No redirect is followed (neither source redirects; `redirect: "manual"`, as Workers rejects `"error"`, so a 3xx is a failed fetch), and an answer over **4 KiB** is a failed fetch too: the body stream is read up to that size, then cancelled.

**Offline mode (default):** `getIssTle({ offline, store, fetchFn })` never touches the network unless `offline: false` is passed — it serves the stored cache (even if stale) or the committed snapshot. The route derives `offline` from the `ISS_TLE_OFFLINE` binding: only `"0"`/`"false"` mean online, and only production sets it (`wrangler.jsonc` `vars`). Local development and tests are therefore offline by construction (repeated dev-server restarts otherwise get the host IP blocked); `dev:online` (`ISS_TLE_OFFLINE=0`) is the opt-in for a deliberate local refresh. The J2 propagation keeps the snapshot-based position accurate for weeks, so offline dev still renders the ISS correctly.

**Caching (`getIssTle()`, `@solar/worker-kit`):** lazy in-memory cache (module-level variable, lives as long as the Worker isolate) **backed by a persistent `TleStore`** (`get`/`put` of a string under the key `iss-tle`, value `{ line1, line2, fetchedAt, origin }` as JSON): the `TLE_CACHE` Workers KV namespace in production, a gitignored `.cache/iss-tle.json` file at the repo root in local dev (both `dev.ts`, as both Workers share the KV namespace). Without it every cold isolate — and every Cloudflare location — would re-fetch, which is what gets the host IP throttled. The store is read lazily on the first call of an isolate, read again (at most once a minute) when the memory cache is stale — another isolate may already have refreshed it — before going to the network, and written after every successful fetch; tests pass no store (or an in-memory fake), and all store I/O is best-effort (a failing or corrupt store never throws). TTL **24 h** (the TLE is published 2–3×/day). That is one fetch per 24 h **only while a source answers**: a failure is not stored, so when both sources fail each isolate tries again 30 min after its own last failure. Each source fetch is cut after **5 s** (`AbortSignal.timeout`), and requests arriving during a refresh share it (one in-flight promise), waiting at most the two timeouts plus 1 s: Workers drops the I/O of a cancelled request, so the refresh it started may never end; it is then given up, the fallback below is served and the next request retries. Store reads are not shared, for the same reason: on a cold isolate each concurrent request reads the store itself, and none goes to the network (or, offline, to the snapshot) before the store has answered. A fetched TLE is **validated** before it is cached or stored (`issTleProblem()`, `@solar/ephemeris`: `1 25544`/`2 25544` prefixes, 69 columns, checksums, finite and plausible elements — mean motion 14–17 rev/day, e < 0.1 — and an **epoch** at most 30 days before and 2 days after the fetch time); an invalid one counts as a failed fetch. A stored entry is checked the same way against its own `fetchedAt`, so a stale TLE that was valid when fetched remains a fallback; it is also ignored when `fetchedAt` is missing, not a finite number or more than 5 min in the future (isolates' clocks differ). A stored `origin` other than `celestrak` / `wheretheiss` is reported as `unknown`. The committed snapshot is served whatever its age, and these checks do not concern the date a caller asks positions for. Cache hits are logged at `debug`. On any failure of **both** sources (network, timeout, non-200, redirect, oversized answer, malformed or invalid TLE) the previous cached TLE is served, or the committed snapshot (`snapshotTle()`, `@solar/ephemeris`) — a TLE fetch failure never produces a 500 nor blocks `/api/bodies`. After a failure, the next attempt waits at least 30 min. The committed snapshot keeps the app fully functional offline (orbit shape exact, phase stale — accepted).

**Parsing (`parseTle(line1, line2)`)** — 1-indexed fixed columns:

| Field | Line | Columns | Example value (TLE below) |
|---|---|---|---|
| epoch (YYDDD.DDDDDDDD) | 1 | 19–32 | `24001.50000000` → 2024-01-01T12:00:00Z |
| inclination (deg) | 2 | 9–16 | `51.6416` |
| RAAN Ω (deg) | 2 | 18–25 | `247.4627` |
| eccentricity (implied `0.`) | 2 | 27–33 | `0006703` → 0.0006703 |
| argument of perigee ω (deg) | 2 | 35–42 | `130.5360` |
| mean anomaly M (deg) | 2 | 44–51 | `325.0288` |
| mean motion n (rev/day) | 2 | 53–63 | `15.49512571` |

Epoch year: `YY ≤ 56 → 2000+YY`, else `1900+YY`; day-of-year is 1-based fractional UTC (`Date.UTC(year, 0, 1) + (ddd − 1) × 86 400 000`). `parseTle()` itself does not validate; fetched lines go through `issTleProblem()` first (checksum: digits summed, each `-` counts 1, modulo 10, in column 69). Reference TLE for the parser unit tests (its line-1 checksum is off by two, so `issTle.test.ts` uses it with the corrected digit `3`):

```
1 25544U 98067A   24001.50000000  .00016717  00000-0  30571-3 0  9991
2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49512571429723
```

**Derived circular elements (`deriveCircularElements(tle)`):**

```
orbitalPeriodDays = 1 / n                                   // ≈ 0.06454 (~92.9 min)
semiMajorAxisKm   = (μ · (86400/n)² / 4π²)^(1/3)            // μ = 398 600.4418 km³/s² → ≈ 6 796 km
u₀                = (ω + M) mod 360                         // argument of latitude at the TLE epoch — ≈ 95.565 for the TLE above
```

**State at the requested date** (same circular formula as the moons, anchored on the TLE epoch instead of J2000), in the **equatorial** TLE frame:

```
ΔdaysSinceTleEpoch = (date − tleEpoch) / 86 400 000
u̇J2               = (3/4) · J2 · (Re / a)² · (360 · n) · [(5 cos²i − 1) + (3 cos²i − 1)]   // J2 drift of u, deg/day, ≈ +4.31 for the ISS
uEq                = u₀ + (360 · n + u̇J2) · ΔdaysSinceTleEpoch   // argument of latitude (equatorial)
Ω̇                  = −(3/2) · J2 · (Re / a)² · (360 · n) · cos i   // J2 nodal regression, deg/day, ≈ −4.96 for the ISS (e ≈ 0 ⇒ p ≈ a)
ΩEq                = Ω₀ + Ω̇ · ΔdaysSinceTleEpoch             // precessed RAAN (equatorial)
```

with `J2 = 1.08263e-3` and `Re = 6378.137 km` (doc 03). The ISS orbit plane regresses ~5°/day; propagating the RAAN from the TLE epoch keeps the rendered position from drifting up to ~5° between TLE refreshes. `u̇J2` is the secular advance of the perigee plus the mean-anomaly correction (e ≈ 0): without it the position lags ~4.3°/day along the orbit, i.e. ~230 km with a 14.6 h-old TLE; with it the error measured against wheretheiss.at was 59 km (2026-11-19). `propagateIss()` (`issOrbit.ts`) computes `uEq` and `ΩEq` once for both the scene and the ground point below.

**Equatorial → ecliptic conversion (`ephemeris/iss/frames.ts`).** TLE inclination/RAAN are measured against Earth's **equator** and the vernal point, but the site renders every orbit in the **ecliptic** plane (doc 05). Using the raw equatorial elements tilts the orbit plane by the obliquity and shifts the rendered sub-satellite point by up to ~23° (mostly in longitude — the "missing Y rotation" symptom). Conversion: `equatorialToEcliptic(i, ΩEq, uEq, ε)`, ε = Earth's obliquity 23.44° (doc 03):

```
R    = Rx(−ε) · Rz(Ω) · Rx(i)         // orbit orientation, equatorial→ecliptic (z-up)
i′   = acos(R·ẑ · ẑ)                   // tilt from orbit normal (3rd column of R)
Ω′   = atan2(nₓ, −n_y)                 // ascending-node longitude, n = orbit normal
δ    = atan2(n · (N × c₁), N · c₁)     // shift of u: N = node dir, c₁ = R's 1st column (equatorial u = 0)
u′   = (uEq + δ) mod 360
```

```
orbitalAngleDeg  = u′                  // ecliptic argument of latitude
rotationAngleDeg = orbitalAngleDeg     // LVLH attitude: the ISS keeps the same face toward Earth
```

DTO mapping: `inclinationDeg = i′`, `nodeLonDeg = Ω′`, `orbitalAngleDeg = u′`, `eccentricity: 0`, `rotationPeriodHours = orbitalPeriodDays × 24`. Residual error vs real trackers is < ~1° along the orbit with a TLE under two days old (circular approximation, no drag); it grows with the TLE age.

**Ground point (`ephemeris/iss/issGroundPoint.ts`, used by the MCP tool `where_is_iss`).** From the same `uEq`, `ΩEq`, `i` and the Greenwich sidereal angle θ — Earth's `rotationAngleDeg` formula (step D: GMST anchor 280.4606° at J2000, sidereal day 23.934472 h, doc 03):

```
φ = asin(sin i · sin uEq)                                  // latitude
α = ΩEq + atan2(cos i · sin uEq, cos uEq)                  // right ascension
λ = ((α − θ + 180) mod 360) − 180                          // longitude, east positive
altitudeKm = a − Re ;  speedKmS = 2π a / (orbitalPeriodDays · 86 400)
```

`getIssTleWithMeta()` returns the TLE with its origin (`celestrak` / `wheretheiss` / `snapshot`, stored in the KV entry) and fetch time, so the tool can report the TLE age; `getIssTle()` is unchanged. This replaces the earlier POC simplification that fed raw equatorial elements into the ecliptic scene.

All `mod 360` operations return values in `[0, 360)` **including for negative inputs**: `((x % 360) + 360) % 360` (`mod360()` in `ephemeris/math/angles.ts`).

## Unit tests (Vitest)

The current test suite and its reference values (produced by a reference implementation of the algorithms above; tolerances are generous on purpose). Paths are relative to the package's `src/`: `ephemeris/…` and `data/…` tests live in `libs/ephemeris`, the TLE source tests in `libs/worker-kit`, `routes/…` in `apps/api`, the MCP tests in `apps/mcp` (`test/…`, `tools/…`, `utils/…`).

`ephemeris/math/julian.test.ts`
1. `JD(2000-01-01T12:00:00Z)` = 2451545.0 exactly; `T` = 0.
2. `JD(2026-01-03T18:00:00Z)` = 2461044.25.

`ephemeris/planets/kepler.test.ts` (call the full pipeline with Table 1 data)
3. Earth @ `2000-01-01T12:00:00Z` → `orbitalAngleDeg` = **100.380 ± 0.01**.
4. Earth @ `2026-01-03T18:00:00Z` (perihelion) → mean anomaly ≈ 0 (±0.05°) and `orbitalAngleDeg` = **103.012 ± 0.01** (≈ ϖ, as expected at perihelion — this validates the whole chain).
5. Mercury @ `2000-01-01T12:00:00Z` → **253.951 ± 0.01**.
6. Jupiter @ `2030-01-01T00:00:00Z` → **222.187 ± 0.01**.
7. Kepler solver edge: `M = 0` → `E = 0`, `ν = 0` for any `e`.
8. Output always in `[0, 360)` (test a date far in the past, e.g. 1900-01-01).

`ephemeris/state.test.ts`
9. Moon @ J2000 → `orbitalAngleDeg` = 218.32; @ J2000 + exactly one period (27.3217 d) → 218.32 ± 0.001.
10. Moon @ J2000 + 7 d → **310.554 ± 0.01**.
11. Earth rotation @ J2000 → **280.461 ± 0.01** (= GMST anchor); @ J2000 + 48 h → **282.432 ± 0.01**.
11b. Sub-solar longitude (terminator anchoring): for Earth, compute `(orbitalAngleDeg + 180 − rotationAngleDeg) mod 360` → @ `2026-06-11T12:00:00Z` = **0.74 ± 0.5** (sun over ~Greenwich at noon UTC); @ `2026-06-11T00:00:00Z` = **180.75 ± 0.5** (sun over the antimeridian at midnight UTC).

`data/bodies.test.ts`
12. Exactly 32 bodies; ids unique; 1 star, 8 planets, 1 dwarf planet, 21 moons, 1 satellite (S28).
13. Every non-null `parentId` refers to an existing body; moon counts per parent: earth 1, mars 2, jupiter 4, saturn 7, uranus 5, neptune 1, pluto 1 (Charon, S28); pluto has `parentId === "sun"` and `type === "dwarfPlanet"`; the iss has `parentId === "earth"` and `type === "satellite"` (S23).
14. Every body id has an entry in `bodyInfo`; every color matches `/^#[0-9A-F]{6}$/i`.
14b. Every body has `rotationAtJ2000Deg` in `[0, 360)` (added by S13).
14c. Every body has `poleEclipticLonDeg` in `[0, 360)`; spot checks vs doc 03 Table 6: earth exactly 90, venus 210.19, uranus 77.65, pluto 317.35, every moon 0 (S28: pluto, a dwarf planet, has a real non-zero pole).

`routes/bodies/bodies.test.ts` (`createApp().request(...)`, no bindings → offline)
15. `GET /api/bodies` → 200, `bodies.length === 32`, `epochIso` parses to a valid date, every planet/dwarf-planet/moon has `orbitalAngleDeg` in `[0, 360)`.
16. `GET /api/bodies?date=2000-01-01T12:00:00Z` → Earth's `orbitalAngleDeg` ≈ 100.380.
17. `GET /api/bodies?date=banana` → 400.
18. `GET /api/bodies?lang=fr` → 200; Earth's `name` = `"Terre"` (doc 09 names table) and its `info.description` differs from the English one; `orbitalAngleDeg` identical to the no-`lang` call at the same `date`. (S19)
19. `GET /api/bodies?lang=pt` → `400 { "error": "Invalid lang" }`; `?lang=` handling combines with `?date=` (invalid date still wins its own 400). (S19)
20. `GET /api/bodies` and `GET /api/bodies?lang=en` → byte-identical `bodies` for the same `date` (default is `en`). (S19)
21. Data completeness (unit test on `texts/localized/*`): each of fr/es/it/de covers exactly the 32 ids with non-empty `name`, `info.description`, `info.composition`, `info.funFact`; every `name` matches the doc 09 names table. (S19; 29 → 30 in S23; 30 → 32 in S28)

`ephemeris/iss/tle.test.ts` (S23 — all offline, no network in tests; 22 here, 23 in `ephemeris/iss/circularOrbit.test.ts`, 25 and the TLE source cases in `libs/worker-kit/src/issTle/issTle.test.ts`)
22. `parseTle` on the reference TLE of step E → epoch `2024-01-01T12:00:00.000Z`, inclination 51.6416, RAAN 247.4627, e 0.0006703, ω 130.5360, M 325.0288, n 15.49512571 (exact field values).
23. `deriveCircularElements` on the same TLE → `orbitalPeriodDays` = **0.06454 ± 0.0001**, `semiMajorAxisKm` = **6 796 ± 5**, `u₀` = **95.565 ± 0.01**.
24. `GET /api/bodies` → contains the `iss`: `type === "satellite"`, `parentId === "earth"`, `orbitalAngleDeg` ∈ [0, 360), `inclinationDeg` ∈ [51, 52.5], `nodeLonDeg` ∈ [0, 360), `semiMajorAxisKm` ∈ [6 600, 6 900], `rotationAngleDeg === orbitalAngleDeg`; every **non-satellite** body has `nodeLonDeg === null`. (S23)
25. Offline fallback: with the CelesTrak fetch failing (injected `fetchFn`), `getIssTle()` returns the committed snapshot and `/api/bodies` still answers 200 with a valid iss entry. (S23)

`circularOrbit.test.ts` also covers the J2 nodal regression (`raanRateDegPerDay` ≈ −4.96 °/day for the reference TLE) and the drift of the argument of latitude (`argLatJ2RateDegPerDay` ≈ +4.31 °/day for the reference TLE, 0 at i = 60°, the analytic value for i = 0); `issTle.test.ts` covers the TLE provenance of `getIssTleWithMeta()`, the wheretheiss.at fallback, offline mode never calling `fetch`, the 24 h in-memory cache, persistence in / reuse from the `TleStore`, and a corrupt store entry being ignored, a malformed TLE answered with 200 rejected, a hanging source cut by the timeout, concurrent requests sharing one refresh, concurrent cold requests all waiting for the store (online and offline), a store read or a refresh that never ends not blocking the next requests, and a stale memory cache re-reading the store before the network; `tle.test.ts` covers `issTleProblem()`.

`ephemeris/iss/issOrbit.test.ts` — `propagateIss` gives u = u₀ at the TLE epoch and u₀ + 360·n + u̇J2 one day later.

`ephemeris/iss/issGroundPoint.test.ts` — latitude 0 at u = 0, latitude = ±i at u = 90°/270°, longitude normalised to −180..180, GMST anchor at J2000, plausible altitude/speed/period with the snapshot, ground track shifting ~−22.5° per orbit.

`ephemeris/iss/frames.test.ts`
26. `equatorialToEcliptic`: Ω = 0 tilts the plane by exactly the obliquity with node and u unchanged; an equatorial orbit (i = 0) becomes the ecliptic-vs-equator plane with node at 180°; the reference TLE (i = 51.6416, Ω = 247.4627) gives an ecliptic inclination ≈ 63.26°; every output angle is in `[0, 360)`.

`test/` (MCP app, integration tests: `createApp().request("/mcp", …)` with a `host` header; `test/helpers.ts` holds what they share):

- `test/protocol.test.ts` (2026-07-28) — `server/discover`, `tools/list` (annotations, output schemas, cache hints), `tools/call` of both tools (structured content valid against the output schema, text fallback, `where_is_iss` returning `live`, the TLE elements and the asset origin), tool errors for an unknown id or an invalid date, `subscriptions/listen` refused at once.
- `test/widgets.test.ts` — `resources/list` and `resources/read` of both `ui://` resources (MIME `text/html;profile=mcp-app`, CSP metadata), each tool linked to its widget, the widget note of `show_body`, the real builds embedded when present.
- `test/legacy.test.ts` (2025-11-25) — `initialize`, tools and the widget resource without a session, a single-message reply answered as JSON.
- `test/validation.test.ts` — Host and Origin rejection, a JSON-RPC batch refused with a 400, a body over 64 KiB with a 413.
- `test/rateLimit.test.ts` — 429, `Retry-After` and key with a stub limiter, the Claude budget for a Claude IP, pass-through when allowed or when the limiter fails.

`utils/rpcError.test.ts`, `utils/rateLimit.test.ts`, `utils/requestBody.test.ts` and `utils/sseToJson.test.ts` cover the steps of `/mcp` on their own: the JSON-RPC error body and extra headers, a Claude IP never counted against the other clients' budget, the exact body size limit and the bounded read of a stream, the request handed to the SDK, multi-message and CRLF SSE streams. `utils/claudeClients.test.ts` covers the published ranges. `tools/showBody/showBody.test.ts` checks the input schema, the result and that the text fallback has the same facts as the site panel; `tools/whereIsIss/whereIsIss.test.ts` the pure `whereIsIss()` result (accuracy note, hemispheres). The widget parsers are tested in `apps/mcp/widget/src/` (doc 04).

`libs/worker-kit/src/http/` tests the client key of the rate limit (IPv4, IPv6 /64) and the request log without its query string.

`routes/bodies/bodies.test.ts` covers `/api` (its query errors and rate limit), plus the repeated parameters and the OpenAPI document with its cache header; `utils/handleError.test.ts` (API) the JSON 404 and 500. The tests parse responses with small zod schemas instead of casting them.

## package.json scripts

```jsonc
// apps/api
{
  "dev": "tsx watch src/dev.ts",
  "dev:online": "ISS_TLE_OFFLINE=0 tsx watch src/dev.ts",
  "test": "vitest run --passWithNoTests",
  "lint": "eslint src",
  "typecheck": "tsc --noEmit"
}
// apps/mcp
{
  "dev": "node scripts/embed-widget.mjs && tsx watch src/dev.ts",
  "dev:online": "node scripts/embed-widget.mjs && ISS_TLE_OFFLINE=0 tsx watch src/dev.ts",
  "build:widget": "pnpm --filter @solar/web build:models && node scripts/build-widgets.mjs",
  "embed-widget": "node scripts/embed-widget.mjs",
  "test": "node scripts/embed-widget.mjs && vitest run --passWithNoTests",
  "lint": "eslint src scripts preview widget/src",
  "typecheck": "node scripts/embed-widget.mjs && tsc --noEmit && tsc --noEmit -p preview && tsc --noEmit -p widget"
}
```

Each lib has `typecheck` and `lint` (and `test` except `@solar/types`, which has no tests of its own).
