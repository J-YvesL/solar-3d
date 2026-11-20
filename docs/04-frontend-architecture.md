# 04 — Frontend Architecture

The frontend is organized in **four layers** with a one-way dependency direction. This structure keeps the business logic testable without a browser and isolates WebGL from React.

```mermaid
flowchart LR
    react["react/"] --> three["three/"]
    react --> api["api/"]
    three --> domain["domain/"]
    api -- "maps DTOs into domain types" --> domain
```

- `domain/` is pure TypeScript + `@solar/shared` types and `@solar/shared/text`; it imports nothing from `three/`, `react/`, `api/`, or the `three` npm package.
- `three/` imports `domain/`, `@solar/shared/three` and the `three` npm package, and no React.
- `api/` imports `@solar/shared`, `@solar/shared/text` and `domain/` (to build domain objects from DTOs).
- `react/` imports everything else, including `@solar/shared/react`; it is the only frontend layer that uses `react` / `react-dom`.
- `widget/` is not a layer of the site: it is the MCP App view of the `show_body` tool, built separately (see **MCP widget** below). It imports `@solar/shared` (types, `text`, `react`) and `@modelcontextprotocol/ext-apps`, never `domain/`, `three/`, `api/` or `react/`; the site does not import it.
- ESLint `no-restricted-imports` overrides encode these boundaries (doc 07), so a cross-layer import shows up as a lint error. Changing the layering means updating those rules and this doc together.

**What lives in `@solar/shared` (doc 01).** Everything the site shares with the MCP side (the `show_body` text and the widget) sits in `@solar/shared`, split into sub-modules that follow the same layering: `text` (UI strings, locale, fact formatting, info-panel content — pure TS, the shared counterpart of `domain/`), `three` (scene building blocks and asset loaders — no React), `react` (the `InfoPanel` component and its card styles). The frontend keeps what is specific to the site: the domain model and scaling, `SceneManager` with its camera, picking, hitboxes and orbit lines, and the React shell (App, nav bar, HUD, routing, layout).

## File layout

```
packages/frontend/src/
├── main.tsx                 # ReactDOM.createRoot(...).render(<App />)
├── api/
│   └── client.ts            # fetchBodies(lang): Promise<BodiesResponse> ; throws ApiError on !ok (lang: doc 09)
├── domain/                  # pure business logic — unit-testable without a browser
│   ├── types.ts             # Body (domain model), ViewMode = "system" | "focused"
│   ├── solarSystemModel.ts  # SolarSystemModel class (see below)
│   ├── scaling.ts           # displayRadius(), orbitDisplayRadius(), moonOrbitDisplayRadius(), satelliteOrbitDisplayRadius() (S23) — formulas in doc 05
│   ├── simulationClock.ts   # SimulationClock class (see below)
│   ├── visitorLongitude.ts  # S15 — visitorLongitudeDeg(): visitor timezone meridian (doc 05)
│   └── routes.ts            # S21 — pathForBody(), bodyIdFromPath() (pure URL ↔ body mapping, doc 06)
├── three/                   # everything that touches WebGL
│   ├── SceneManager.ts      # façade — the class React talks to
│   ├── buildScene.ts        # site-only helpers: createHitbox(), createOrbitLine()
│   ├── CameraDirector.ts    # OrbitControls wrapper + animated focus/reset transitions
│   ├── Picker.ts            # raycasting: pointer → body id (or null)
│   └── postprocessing.ts    # EffectComposer + UnrealBloomPass setup
└── react/
    ├── App.tsx              # state machine: loading | error | ready
    ├── CanvasHost.tsx       # owns the SceneManager lifecycle (see below)
    ├── Hud.tsx              # back button, footer (version + credit + attribution), hints
    ├── NavMenu.tsx          # S21 — top navigation bar: Sun + 8 planets (doc 06)
    ├── useRoute.ts          # S21 — History API ↔ selectedBodyId sync (doc 06; uses domain/routes)
    ├── useSolarSystemScene.ts # the React ↔ Three bridge hook (see below)
    ├── useLayout.ts         # "horizontal" | "vertical" from matchMedia (doc 06)
    └── styles.css           # plain CSS, no framework (doc 06 has the layout rules); info-panel placement + card sizing
└── widget/                  # MCP App view of show_body — separate build, not part of the site bundle
    ├── body-viewer.html     # entry page of the widget build
    ├── main.tsx             # ext-apps App: connect to the host, render on each tool result
    ├── zodJitless.ts        # imported first: zod without JIT (no `new Function` under the host CSP)
    ├── Widget.tsx           # InfoPanel (@solar/shared/react) + texture credit footer
    ├── showBodyResult.ts    # parseShowBodyResult(): structuredContent → ShowBodyResult | null
    └── widget.css           # page background, card placement and sizing (the card look is shared)
```

From `@solar/shared` (doc 01), shared with the MCP side:

```
packages/shared/src/
├── showBody.ts              # ShowBodyResult — the show_body structuredContent (backend tool → widget)
├── text/                    # pure TS (domain-like)
│   ├── locale.ts            # S20 — Locale, SUPPORTED_LOCALES, resolveLocale() (doc 09)
│   ├── strings.ts           # S20 — UI dictionaries + t(locale, key, params?) (doc 09)
│   ├── bodyKind.ts          # isPlanetLike() (re-exported by domain/types.ts)
│   ├── format.ts            # formatInteger(), humanizeOrbitalPeriod(), humanizeRotation(), typeLabel() (doc 06)
│   └── panelContent.ts      # buildPanelContent(body, { parentName, moonNames }, locale) → name, badge, description, facts, fun fact
├── three/                   # scene building blocks (no React)
│   ├── bodyMeshes.ts        # createStarfield(), createSun(), createBodyMesh(), prepareSatelliteGltf(), createSaturnRings(), createEarthClouds()
│   ├── earthNightLights.ts  # applyEarthNightLights(): Earth night-side city lights (doc 05, S14)
│   ├── textures.ts          # preloadTextures({ baseUrl? }): Promise<Map<string, Texture>> (doc 08)
│   └── models.ts            # S24 — preloadModels({ baseUrl? }): ISS GLB, GLTFLoader + MeshoptDecoder
└── react/
    ├── InfoPanel.tsx        # focused-view info card (doc 06); props: body, parentName, moonNames, locale
    └── infoPanel.css        # the card look, self-contained (zero-specificity reset)
```

## Domain layer contracts

### `Body` (domain/types.ts)

Same shape as `BodyDto` (import field semantics from doc 02) **plus** precomputed display values filled in by the API mapper:

```ts
export interface Body extends BodyDto {
  displayRadius: number;       // scaling.displayRadius(radiusKm, type)
  orbitDisplayRadius: number | null; // planets: orbitDisplayRadius(a); moons: moonOrbitDisplayRadius(parent, index)
}
```

### `SolarSystemModel` (domain/solarSystemModel.ts)

```ts
class SolarSystemModel {
  constructor(bodies: Body[], epochIso: string)
  get bodies(): readonly Body[]
  byId(id: string): Body | undefined
  childrenOf(id: string): Body[]              // moons of a planet, ordered by semiMajorAxisKm
  /** Angular state extrapolated to `simDaysSinceEpoch` after the API epoch. */
  stateAt(id: string, simDaysSinceEpoch: number): { orbitalAngleDeg: number; rotationAngleDeg: number }
}
```

`stateAt` computes (positive-mod as in doc 02):

```
orbitalAngleDeg  = (angle0 + 360 · simDays / orbitalPeriodDays) mod 360     // null-orbit bodies: null/0
rotationAngleDeg = (rot0   + 360 · simDays·24 / rotationPeriodHours) mod 360
```

### `SimulationClock` (domain/simulationClock.ts)

```ts
class SimulationClock {
  constructor(daysPerRealSecond: number)   // SceneManager uses SIM_DAYS_PER_REAL_SECOND_SYSTEM = 1/86 400 (real time, doc 05)
  tick(realDeltaSeconds: number): void     // advances internal simDays
  get simDaysSinceEpoch(): number
  setRate(daysPerRealSecond: number): void // switch rate without jumping simDays (system ↔ focused)
}
```

`domain/` is covered by unit tests: `scaling.ts`, `SolarSystemModel.stateAt`, `SimulationClock`, `visitorLongitude.ts` and `routes.ts` (happy paths + mod-360 wraparound). The texts (`resolveLocale`, `t`, formatters, `buildPanelContent`) are tested in `@solar/shared/text`.

## Routing & i18n placement (v2 — stories S20/S21)

Same layering, applied to these modules:

- `domain/routes.ts` and `@solar/shared/text` are pure: no `window`, `navigator`, `history` or React. Strings in, strings out — unit-tested in the node environment.
- Browser-API access lives in `react/`: `useRoute.ts` is the file touching `history`/`popstate`/`location`; the locale is resolved once at boot via `resolveLocale(navigator.language)` in the react layer and passed down as a plain value.
- The nav bar and the router reuse the `focus(bodyId)` / `reset()` path of `useSolarSystemScene` — to the three layer, a menu click is indistinguishable from a canvas click.
- URL state is *derived from* `selectedBodyId` (the selection's single source of truth): `useRoute` pushes when the selection changes and sets the selection on `popstate`/initial load, with a loop guard (it does not push what popstate just applied).

## The React ↔ Three bridge

**How the bridge works today:**
1. React state holds serializable UI state (`selectedBodyId: string | null`, `loadState`); Three.js scene objects stay inside the three layer. The preloaded textures/GLBs are handed to `CanvasHost` as opaque maps and passed straight to the `SceneManager` constructor.
2. Three → React goes through **callbacks registered on SceneManager**; React → Three through **method calls on SceneManager**.
3. The render loop lives in `SceneManager`, driven by `renderer.setAnimationLoop`, independent of React renders.

This keeps re-renders from touching the scene and lets the scene be recreated (StrictMode, model reload) without React holding stale WebGL objects.

### `SceneManager` public API (the surface React uses)

```ts
class SceneManager {
  constructor(container: HTMLElement, model: SolarSystemModel, textures: Map<string, Texture>,
              gltfs: Map<string, Group> = new Map())   // gltfs: preloaded models (ISS, doc 08)
  /** callbacks (each returns an unsubscribe function) */
  onBodySelected(cb: (bodyId: string) => void): () => void
  onSelectionCleared(cb: () => void): () => void
  /** commands */
  focusBody(bodyId: string, layout: "horizontal" | "vertical"): void
  resetView(): void
  setFocusLayout(layout: "horizontal" | "vertical"): void  // re-offset camera on breakpoint change
  resize(): void
  dispose(): void   // stop loop, dispose geometries/materials/renderer, remove canvas
}
```

### `CanvasHost.tsx`

```tsx
function CanvasHost({ sceneRef, model, textures, gltfs, onSelect, onClear, onSceneReady }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scene = new SceneManager(containerRef.current!, model, textures, gltfs);
    sceneRef.current = scene;
    const off1 = scene.onBodySelected(onSelect);
    const off2 = scene.onSelectionCleared(onClear);
    onSceneReady();
    return () => { off1(); off2(); scene.dispose(); sceneRef.current = null; };
  }, [model, textures, gltfs]);
  return <div ref={containerRef} className="canvas-host" />;
}
```

`useSolarSystemScene.ts` owns `sceneRef` and the selection: it returns `{ sceneRef, selectedBodyId, focus(id), reset(), goBack(), onSelect, onClear, onSceneReady }` to `App.tsx` and internally calls `sceneRef.current?.focusBody(...)` / `resetView()`. It also installs the Escape-key listener (active only when focused) and calls `setFocusLayout` when the layout flips. `App.tsx` stays free of Three.js knowledge.

**Scene recreation re-applies the selection (S25).** A `SceneManager` can be created *while React already holds a non-null `selectedBodyId`*: StrictMode's dev-only mount/unmount/mount cycle recreates the scene right after the deep link focused the first instance, and a `model`/`textures` change remounts it too. A fresh scene always starts un-focused, so `CanvasHost` calls `onSceneReady()` immediately after constructing it, and `useSolarSystemScene` re-applies the current selection there (`focusBody(selectedId, layout)`). The hook mirrors the selection in a ref updated **synchronously inside `focus`/`reset`** (not at render time) — the StrictMode remount fires before the next render, so a render-time mirror would still be stale.

## Sequence diagrams

### App boot

```mermaid
sequenceDiagram
    participant App as App.tsx (react)
    participant api as api/client
    participant B as backend
    participant tex as shared/three textures + models
    participant SM as SceneManager (three)

    Note over App: main.tsx renders App<br/>locale = resolveLocale(navigator.language) — S20, doc 09<br/>loadState = "loading"
    par HTTP fetch
        App->>api: fetchBodies(locale)
        api->>B: GET /api/bodies?lang=
        B-->>api: BodiesResponse
    and parallel with fetch
        App->>tex: preloadTextures() + preloadModels()
    end
    alt all resolved
        Note over App,api: api mapper: BodyDto[] → Body[]<br/>(adds displayRadius, orbitDisplayRadius via domain/scaling)<br/>new SolarSystemModel(bodies, epochIso)
        App->>SM: loadState = "ready" → render CanvasHost → new SceneManager(...)
        Note over SM: builds scene (doc 05) and starts setAnimationLoop
        Note over App: useRoute: initial path → known body id? focus it (deep link) : replaceState("/") — S21, doc 06
    else fetch rejected
        Note over App: loadState = "error" → ErrorScreen with Retry
    end
```

### Click-to-focus

```mermaid
sequenceDiagram
    actor U as user
    participant SM as SceneManager (three)
    participant P as Picker
    participant R as React (hook + App)

    U->>SM: clicks canvas (pointerup)
    SM->>P: pick(event)
    P-->>SM: bodyId "jupiter"
    SM-->>R: emits onBodySelected("jupiter")
    Note over R: hook: setSelectedBodyId("jupiter")
    R->>SM: effect: scene.focusBody("jupiter", currentLayout())<br/>(layout from matchMedia, doc 06)
    Note over SM: CameraDirector animates camera (1.2 s)<br/>shows jupiter's moons + their orbit lines
    Note over R: renders InfoPanel with model.byId("jupiter")
```

### Back-to-system

```mermaid
sequenceDiagram
    actor U as user
    participant R as React
    participant SM as SceneManager (three)

    alt Escape / ← Back (handled in React)
        U->>R: presses Escape or clicks ← Back
    else click empty space (emitted by SceneManager)
        U->>SM: clicks empty space
        SM-->>R: emits onSelectionCleared()
    end
    Note over R: setSelectedBodyId(null)
    R->>SM: effect: scene.resetView()
    Note over SM: hides moons, CameraDirector animates back to system view
    Note over R: unmounts InfoPanel
```

## package.json scripts (frontend)

```jsonc
{
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "build:widget": "vite build --config vite.widget.config.ts",
    "test": "vitest run --passWithNoTests",
    "lint": "eslint src",
    "typecheck": "tsc --noEmit"
  }
}
```

## MCP widget

The `show_body` MCP tool (doc 02) declares a UI resource; its HTML is the widget built from `src/widget/`. `pnpm --filter @solar/frontend build:widget` runs a second Vite build (`vite.widget.config.ts`, root `src/widget/`) with `vite-plugin-singlefile`, so the output is one self-contained file, `packages/frontend/dist-widget/body-viewer.html` (JS and CSS inline, about 395 KB, 113 KB gzip). The backend embeds that file into the Worker source (doc 02); the site build (`vite.config.ts`) does not include it.

- **Host protocol**: `main.tsx` creates the ext-apps `App` and connects to the host over `postMessage`. Each `toolresult` notification whose `structuredContent` parses as a `ShowBodyResult` replaces the view, so successive results reuse the same widget; error results and other content are ignored. The page `lang` follows the result.
- **Same panel as the site**: `Widget.tsx` renders `InfoPanel` from `@solar/shared/react` with the result's body, parent name, moon names and locale, so texts and card look are those of the site (doc 06). `widget.css` only sets the black page background and the card size (full width up to 480 px); the size the host gives the frame follows the content (ext-apps auto-resize).
- **Links**: the view runs in a sandboxed iframe and cannot open windows; the texture credit link (doc 08) goes through the host (`app.openLink`).
- **CSP**: the widget needs nothing beyond inline script and style (no network, no external asset), so it runs under a host's default CSP. zod's JIT is turned off before ext-apps loads (`zodJitless.ts`), and ext-apps' per-message `console.debug` calls are dropped from the bundle (`esbuild.pure`), so the iframe console stays clean.
- **Checking it**: `pnpm dev` serves a fake host at `/mcp/preview` (doc 02) that calls the tool through `/mcp` and loads the widget like a real host; headless Chromium captures cover it (doc 07).

Vitest runs with `environment: "node"` (configured in `vite.config.ts`): domain and api code needs no DOM. The three and react layers (WebGL, DOM) are verified manually in a real browser (doc 07).
