# 04 — Frontend Architecture

The frontend is organized in **four layers** with a one-way dependency direction. This structure keeps the business logic testable without a browser and isolates WebGL from React.

```mermaid
flowchart LR
    react["react/"] --> three["three/"]
    react --> api["api/"]
    three --> domain["domain/"]
    api -- "maps DTOs into domain types" --> domain
```

- `domain/` is pure TypeScript + `@solar/shared` types; it imports nothing from `three/`, `react/`, `api/`, or the `three` npm package.
- `three/` imports `domain/` and the `three` npm package, and no React.
- `api/` imports `@solar/shared` and `domain/` (to build domain objects from DTOs).
- `react/` imports everything else; it is the only layer that uses `react` / `react-dom`.
- ESLint `no-restricted-imports` overrides encode these boundaries (doc 07), so a cross-layer import shows up as a lint error. Changing the layering means updating those rules and this doc together.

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
│   ├── routes.ts            # S21 — pathForBody(), bodyIdFromPath() (pure URL ↔ body mapping, doc 06)
│   └── i18n/
│       ├── locale.ts        # S20 — Locale, SUPPORTED_LOCALES, resolveLocale() (doc 09)
│       └── strings.ts       # S20 — UI dictionaries + t(locale, key, params?) (doc 09)
├── three/                   # everything that touches WebGL
│   ├── SceneManager.ts      # façade — the class React talks to
│   ├── buildScene.ts        # createStarfield(), createSun(), createBodyMesh(), createOrbitLine(), createSaturnRings()
│   ├── CameraDirector.ts    # OrbitControls wrapper + animated focus/reset transitions
│   ├── Picker.ts            # raycasting: pointer → body id (or null)
│   ├── textures.ts          # preloadTextures(): Promise<Map<string, Texture>> (doc 08)
│   ├── models.ts            # S24 — preloadModels(): Promise<Map<string, Group>> (ISS GLB, GLTFLoader + MeshoptDecoder)
│   ├── earthNightLights.ts  # applyEarthNightLights(): Earth night-side city lights (doc 05, S14)
│   └── postprocessing.ts    # EffectComposer + UnrealBloomPass setup
└── react/
    ├── App.tsx              # state machine: loading | error | ready
    ├── CanvasHost.tsx       # owns the SceneManager lifecycle (see below)
    ├── InfoPanel.tsx        # focused-view info card (doc 06)
    ├── Hud.tsx              # back button, footer (version + credit + attribution), hints
    ├── NavMenu.tsx          # S21 — top navigation bar: Sun + 8 planets (doc 06)
    ├── useRoute.ts          # S21 — History API ↔ selectedBodyId sync (doc 06; uses domain/routes)
    ├── useSolarSystemScene.ts # the React ↔ Three bridge hook (see below)
    ├── useLayout.ts         # "horizontal" | "vertical" from matchMedia (doc 06)
    └── styles.css           # plain CSS, no framework (doc 06 has the layout rules)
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

`domain/` is covered by unit tests: `scaling.ts`, `SolarSystemModel.stateAt`, `SimulationClock`, `visitorLongitude.ts`, `routes.ts` and `i18n/` (happy paths + mod-360 wraparound).

## Routing & i18n placement (v2 — stories S20/S21)

Same layering, applied to these modules:

- `domain/routes.ts` and `domain/i18n/` are pure: no `window`, `navigator`, `history` or React. Strings in, strings out — unit-tested in the node environment.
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
    participant tex as three/textures + models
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
    "test": "vitest run --passWithNoTests",
    "lint": "eslint src",
    "typecheck": "tsc --noEmit"
  }
}
```

Vitest runs with `environment: "node"` (configured in `vite.config.ts`): domain and api code needs no DOM. The three and react layers (WebGL, DOM) are verified manually in a real browser (doc 07).
