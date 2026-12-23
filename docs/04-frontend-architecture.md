# 04 — Frontend Architecture

This doc covers the two browser front ends: the site (`apps/web`) and the MCP widget (`apps/mcp/widget`, see **MCP widget** below). The site is organized in **four layers** with a one-way dependency direction. This structure keeps the business logic testable without a browser and isolates WebGL from React.

```mermaid
flowchart LR
    react["react/"] --> three["three/"]
    react --> api["api/"]
    three --> domain["domain/"]
    api -- "maps DTOs into domain types" --> domain
```

- `domain/` is pure TypeScript + `@solar/types` types and `@solar/body-card`; it imports nothing from `three/`, `react/`, `api/`, or the `three` npm package.
- `three/` imports `domain/`, `@solar/scene3d` and the `three` npm package, and no React.
- `api/` imports `@solar/types`, `@solar/body-card` and `domain/`; its `mappers.ts` turns the DTOs into the `Body` model, so no other layer handles a DTO.
- `react/` imports everything else, including `@solar/body-card/react`; it is the only site layer that uses `react` / `react-dom`.
- The widget is not part of the site: it lives in the MCP app (`apps/mcp/widget/`), so it can only share code with the site through the libs (`@solar/types`, `@solar/body-card`, `@solar/body-card/react`, `@solar/scene3d`), plus the `three` npm package and `@modelcontextprotocol/ext-apps`. Inside it, `scene/` holds the WebGL code and no React, like the site's `three/`.
- ESLint `no-restricted-imports` overrides encode these boundaries (doc 07), at any folder depth, by relative path or through the `#src/*` alias (doc 07), so a cross-layer import shows up as a lint error. Changing the layering means updating those rules and this doc together.

**What lives in the libs (doc 01).** Everything the site shares with the MCP side (the `show_body` text and the widget) sits in libs that follow the same layering: `@solar/body-card` (UI strings, locale, fact formatting, info-panel content — pure TS, the shared counterpart of `domain/`) with its React entry `@solar/body-card/react` (the `InfoPanel` component and its card styles), and `@solar/scene3d` (scene building blocks and asset loaders — no React). The site keeps what is specific to the site: the domain model and scaling, `SceneManager` with its scene graph, camera, picking, hitboxes and orbit lines, and the React shell (App, nav bar, HUD, routing, layout).

## File layout

```
apps/web/src/
├── main.tsx                          # ReactDOM.createRoot(...).render(<App />)
├── api/
│   ├── mappers.ts                    # toBody(dto): BodyDto → Body; the other layers never see a DTO
│   └── client.ts                     # fetchBodies(lang): Promise<BodiesSnapshot> (epochIso, Body[]) ; throws ApiError on !ok (lang: doc 09)
├── domain/                           # pure business logic — unit-testable without a browser
│   ├── bodies/                       # the body model and its sizes
│   │   ├── types.ts                  # DisplayBody (domain model), Layout = "horizontal" | "vertical"; re-exports the body-kind rules of @solar/body-card
│   │   ├── sceneBodies.ts            # toSceneBodies(bodies): Body[] → DisplayBody[] with display and orbit radii (doc 05)
│   │   ├── solarSystemModel.ts       # SolarSystemModel class (see below)
│   │   └── scaling.ts                # displayRadius(), orbitDisplayRadius(), moonOrbitDisplayRadius(), satelliteOrbitDisplayRadius() (S23), ORBIT_SPREAD — formulas in doc 05
│   ├── time/                         # simulated time
│   │   ├── simulationClock.ts        # SimulationClock class (see below)
│   │   ├── visitorLongitude.ts       # S15 — visitorLongitudeDeg(): visitor timezone meridian (doc 05)
│   │   └── earthFocus.ts             # S15 — subSolarLongitudeDeg(), earthFocusDeltaDeg(): angles of the focus on Earth (doc 05)
│   ├── routes.ts                     # S21 — pathForBody(), bodyIdFromPath() (pure URL ↔ body mapping, doc 06)
│   └── sunRays.ts                    # light-shaft quantities: how much of the Sun shows, strength of the shafts (doc 05)
├── three/                            # everything that touches WebGL
│   ├── SceneManager.ts               # façade — the class React talks to: renderer, camera, loop, subscriptions
│   ├── scene/                        # what the scene holds
│   │   ├── SolarSystemScene.ts       # the scene graph: sky, lights, bodies, moon groups, animation, pickable meshes (doc 05)
│   │   ├── AssetStreamer.ts          # progressive textures + ISS model after the first frame (doc 05, boot sequence)
│   │   └── buildScene.ts             # site-only helpers: createHitbox(), createOrbitLine()
│   ├── camera/                       # camera moves
│   │   └── CameraDirector.ts         # OrbitControls wrapper + animated focus/reset transitions
│   ├── picking/                      # pointer → body
│   │   ├── Picker.ts                 # raycasting: pointer → body id (or null)
│   │   └── pickData.ts               # typed access to the userData used by picking (bodyId, hitbox, highlight target)
│   └── effects/                      # post-processing
│       ├── SunRaysPass.ts            # the Sun's light shafts, a post-processing pass (doc 05)
│       ├── sunRays.shaders.ts        # GLSL of the light shafts and the settings only the shaders read
│       └── postprocessing.ts         # EffectComposer: scene, light shafts, bloom
└── react/
    ├── App.tsx                       # assembly: the hooks, then the loading screen, the error screen or the views
    ├── components/                   # one folder per component, each .tsx importing its own CSS
    │   ├── BodyPanel/                # BodyPanel.tsx: InfoPanel (@solar/body-card/react) for a body; bodyPanel.css: its placement and card sizing
    │   ├── CanvasHost/               # CanvasHost.tsx: owns the SceneManager lifecycle (see below); canvasHost.css
    │   ├── ErrorScreen/              # ErrorScreen.tsx: load failure with the retry button; errorScreen.css
    │   ├── Hud/                      # Hud.tsx: back button, footer (version + credit + attribution), hints; hud.css
    │   ├── LoadingScreen/            # LoadingScreen.tsx: pulsing loading line; loadingScreen.css
    │   └── NavMenu/                  # NavMenu.tsx: S21 — top navigation bar: Sun + 8 planets (doc 06); navMenu.css
    ├── hooks/
    │   ├── useBodies.ts              # loads the bodies into the SolarSystemModel: loading | error | ready, retry
    │   ├── useRoute.ts               # S21 — History API ↔ selectedBodyId sync (doc 06; uses domain/routes)
    │   ├── useSolarSystemScene.ts    # the React ↔ Three bridge hook (see below)
    │   └── useLayout.ts              # "horizontal" | "vertical" from matchMedia (doc 06)
    └── styles/                       # plain CSS, no framework (doc 06 has the layout rules)
        ├── base.css                  # reset, html and body; imported first by App.tsx
        └── screenCenter.css          # centered column shared by the loading and error screens
apps/web/assets-src/         # committed originals, not deployed: textures/ (JPG/PNG) and models/iss.glb (doc 08)
apps/web/scripts/
└── build-models.mjs         # assets-src iss.glb → public/models/iss.glb (site) + iss-widget.glb (widget), doc 08; run by dev, build and the widget build

apps/mcp/widget/             # the MCP App views — one Vite build per widget (vite.config.ts → dist/), tsconfig with the DOM lib
├── widgets.json             # the widget list (name, constant): read by vite.config.ts, scripts/build-widgets.mjs, scripts/embed-widget.mjs
└── src/
    ├── body-viewer.html     # entry page of the body viewer build
    ├── iss-map.html         # entry page of the ISS map build
    ├── shared/              # both widgets
    │   ├── startWidget.tsx  # host bridge: React root, ext-apps App, host context, tool input/result/cancel, connect
    │   ├── WidgetChrome.tsx # StatusLine (loading / error line), WidgetFooter (site link + texture credit)
    │   ├── HostLink.tsx     # a link opened by the host (the sandboxed page cannot open windows)
    │   ├── guards.ts        # isRecord(), hasFields(): runtime checks of the host's JSON (no casts)
    │   ├── zodJitless.ts    # imported first (by startWidget): zod without JIT (no `new Function` under the host CSP)
    │   └── widget.css       # transparent page, status line, footer
    ├── body-viewer/         # MCP App view of show_body
    │   ├── main.tsx         # startWidget + the moon and parent clicks (callServerTool, updateModelContext)
    │   ├── BodyViewer.tsx   # 3D view + InfoPanel (@solar/body-card/react, clickable moons) + footer, loading/error states
    │   ├── BodyCanvas.tsx   # React host of the 3D view: one BodyView, fed each new result
    │   ├── scene/
    │   │   └── BodyView.ts  # single-body Three.js view: shared building blocks, own camera and render loop (no react, lint)
    │   ├── showBodyResult.ts # parseShowBodyResult(): structuredContent → ShowBodyResult | null, every field checked
    │   └── bodyViewer.css   # view and card placement, theme, fullscreen (the card look is shared)
    └── iss-map/             # MCP App view of where_is_iss
        ├── main.tsx         # startWidget + model context once a minute while live
        ├── IssMap.tsx       # SVG world map: Earth texture, ground track, ISS marker, facts line, footer
        ├── issMapResult.ts  # parseWhereIsIssResult(), tleOf(), issMapState() (position + track), mapPoint(), trackSegments()
        └── issMap.css       # 2:1 map, track and marker styles, fullscreen
```

From the libs (doc 01), shared with the MCP side:

```
libs/types/src/
├── models/                  # Body, Locale, PanelContent / Fact
└── dto/                     # BodiesResponse (API → site), ShowBodyResult and WhereIsIssResult (MCP tools → widget); the zod
                             # schemas the DTOs are inferred from are a separate entry, @solar/types/dto, not imported by the site
libs/body-card/src/          # pure TS (domain-like)
├── credits.ts               # TEXTURES_CREDIT (doc 08)
├── i18n/                    # S20 (doc 09)
│   ├── locale.ts            # SUPPORTED_LOCALES, isLocale(), resolveLocale()
│   ├── strings.ts           # t(locale, key, params?)
│   └── dictionaries/        # UI strings, one file per language; their keys (UiKey) in types.ts
├── bodies/
│   └── bodyKind.ts          # isPlanetLike() (re-exported by domain/bodies/types.ts), orbitsPlanet(), planetSystemId(), childrenOf(), moonsOf()
├── card/                    # doc 06
│   ├── format.ts            # formatInteger(), humanizeOrbitalPeriod(), humanizeRotation(), typeLabel()
│   └── panelContent.ts      # buildPanelContent(body, { parentName, moonNames }, locale) → name, badge, description, facts, fun fact
├── texts/                   # the bodies' texts and translations (doc 02, doc 09)
└── react/
    ├── InfoPanel.tsx        # focused-view info card (doc 06); props: body, parentName, moonNames, locale, onMoonSelect?
    ├── FactRow.tsx, MoonButtons.tsx, LocalTimeRow.tsx   # its rows: a fact, the clickable moon names, Earth's live clock
    └── infoPanel.css        # the card look, self-contained (zero-specificity reset)
libs/scene3d/src/            # scene building blocks (no React)
├── dispose.ts               # disposeObject(root): frees geometries, materials and their textures (site and widget)
├── body/                    # doc 05
│   ├── bodyFrame.ts         # orbit plane, orbit position, tilt group, spin
│   ├── bodyObject.ts        # createBodyObject() (sphere or GLB), decorateBody() (Earth and Saturn layers)
│   ├── bodyMesh.ts          # createBodyMesh()
│   ├── satellite.ts         # S24 — prepareSatelliteGltf()
│   └── saturnRings.ts       # createSaturnRings()
├── earth/
│   ├── clouds.ts            # createEarthClouds(): drifting, deforming cloud layer (doc 05); GLSL in clouds.shaders.ts
│   └── nightLights.ts       # applyEarthNightLights(): Earth night-side city lights (doc 05, S14)
├── sun/
│   ├── sun.ts               # createSunMesh(), createSunHalo() (doc 05); GLSL and the Sun's size in sun.shaders.ts
│   └── sunLights.ts         # createSunLights()
├── sky/                     # doc 05
│   ├── sky.ts               # createSky(): Milky Way and stars, at infinity; GLSL of the stars in stars.shaders.ts
│   ├── milkyWay.ts          # procedural Milky Way baked into a cube map; GLSL in milkyWay.shaders.ts
│   ├── starCatalog.ts       # seeded stars
│   └── skyOrientation.ts    # galactic → scene rotation (doc 03 Table 8)
├── effects/
│   ├── animationTime.ts     # AnimationTime: seconds of visual effects, frozen under reduced motion (doc 05); timeUniform()
│   └── shaderChunks.ts      # GLSL shared by the effects: simplex noise, dither, sphere vertex shader
└── assets/                  # doc 08
    ├── textureNames.ts      # TEXTURE_NAMES, textureNamesFor(bodyId), URL and color space of a texture
    ├── textures.ts          # preloadTextures({ baseUrl?, only?, size? }); site: loadTextureImage() (ImageBitmap)
    ├── textureSlots.ts      # site: createTextureSlots(), setTextureImage()
    └── models.ts            # S24 — preloadModels({ baseUrl? }): ISS GLB + MeshoptDecoder (both imported on first use); preloadSandboxedModels() for the widget
```

## Domain layer contracts

### `DisplayBody` (domain/bodies/types.ts)

Same shape as the `Body` model of `@solar/types` (import field semantics from doc 02) **plus** precomputed display values filled in by the API mapper:

```ts
export interface DisplayBody extends Body {
  displayRadius: number;       // scaling.displayRadius(radiusKm, type)
  orbitDisplayRadius: number | null; // planets: orbitDisplayRadius(a); moons: moonOrbitDisplayRadius(parent, index)
}
```

### `SolarSystemModel` (domain/bodies/solarSystemModel.ts)

```ts
class SolarSystemModel {
  constructor(bodies: DisplayBody[], epochIso: string)
  get bodies(): readonly DisplayBody[]
  byId(id: string): DisplayBody | undefined
  childrenOf(id: string): DisplayBody[]       // moons of a planet, ordered by semiMajorAxisKm
  /** Angular state extrapolated to `simDaysSinceEpoch` after the API epoch. */
  stateAt(id: string, simDaysSinceEpoch: number): { orbitalAngleDeg: number; rotationAngleDeg: number }
}
```

`stateAt` computes (positive-mod as in doc 02):

```
orbitalAngleDeg  = (angle0 + 360 · simDays / orbitalPeriodDays) mod 360     // null-orbit bodies: null/0
rotationAngleDeg = (rot0   + 360 · simDays·24 / rotationPeriodHours) mod 360
```

### `SimulationClock` (domain/time/simulationClock.ts)

```ts
class SimulationClock {
  constructor(daysPerRealSecond: number)   // SceneManager uses SIM_DAYS_PER_REAL_SECOND = 1/86 400 (real time, doc 05)
  tick(realDeltaSeconds: number): void     // advances internal simDays
  get simDaysSinceEpoch(): number
}
```

`domain/` is covered by unit tests: `scaling.ts`, `sceneBodies.ts`, `SolarSystemModel.stateAt`, `SimulationClock`, `visitorLongitude.ts`, `earthFocus.ts` and `routes.ts` (happy paths + mod-360 wraparound). The texts (`resolveLocale`, `t`, formatters, `buildPanelContent`) are tested in `@solar/body-card`.

## Routing & i18n placement (v2 — stories S20/S21)

Same layering, applied to these modules:

- `domain/routes.ts` and `@solar/body-card` are pure: no `window`, `navigator`, `history` or React. Strings in, strings out — unit-tested in the node environment.
- Browser-API access lives in `react/`: `hooks/useRoute.ts` is the file touching `history`/`popstate`/`location`; the locale is resolved once at boot via `resolveLocale(navigator.language)` in the react layer and passed down as a plain value.
- The nav bar and the router reuse the `focus(bodyId)` / `reset()` path of `useSolarSystemScene` — to the three layer, a menu click is indistinguishable from a canvas click.
- URL state is *derived from* `selectedBodyId` (the selection's single source of truth): `useRoute` pushes when the selection changes and sets the selection on `popstate`/initial load, with a loop guard (it does not push what popstate just applied).

## The React ↔ Three bridge

**How the bridge works today:**
1. React state holds serializable UI state (`selectedBodyId: string | null`, `loadState`); Three.js scene objects stay inside the three layer. React hands only the model to `CanvasHost`; the `SceneManager` loads its own textures and the ISS model after the first frame (`AssetStreamer`, doc 05).
2. Three → React goes through **callbacks registered on SceneManager**; React → Three through **method calls on SceneManager**.
3. The render loop lives in `SceneManager`, driven by `renderer.setAnimationLoop`, independent of React renders.

This keeps re-renders from touching the scene and lets the scene be recreated (StrictMode, model reload) without React holding stale WebGL objects.

### `SceneManager` public API (the surface React uses)

```ts
class SceneManager {
  constructor(container: HTMLElement, model: SolarSystemModel)   // starts its AssetStreamer (doc 05)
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

`SceneManager` is the façade over `three/`: it owns the renderer, camera, controls, composer, clocks, `AssetStreamer`, `Picker`, `CameraDirector` and the render loop. What the scene holds belongs to `SolarSystemScene` (`three/scene/`), which knows nothing of the renderer, the camera, the picker or React: it builds the graph (doc 05, "Scene graph"), animates the bodies and the Earth's night lights, shows the moons of one planet, swaps the ISS model in for its placeholder, lists the pickable meshes for a given focus and gives the world direction of the focus on Earth.

### `CanvasHost.tsx`

```tsx
function CanvasHost({ sceneRef, model, onSelect, onClear, onSceneReady }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scene = new SceneManager(containerRef.current!, model);
    sceneRef.current = scene;
    const off1 = scene.onBodySelected(onSelect);
    const off2 = scene.onSelectionCleared(onClear);
    onSceneReady();
    return () => { off1(); off2(); scene.dispose(); sceneRef.current = null; };
  }, [model]);
  return <div ref={containerRef} className="canvas-host" />;
}
```

`useSolarSystemScene.ts` owns `sceneRef` and the selection: it returns `{ sceneRef, selectedBodyId, focus(id), reset(), goBack(), onSelect, onClear, onSceneReady }` to `App.tsx` and internally calls `sceneRef.current?.focusBody(...)` / `resetView()`. It also installs the Escape-key listener (active only when focused) and calls `setFocusLayout` when the layout flips. `App.tsx` stays free of Three.js knowledge.

**Scene recreation re-applies the selection (S25).** A `SceneManager` can be created *while React already holds a non-null `selectedBodyId`*: StrictMode's dev-only mount/unmount/mount cycle recreates the scene right after the deep link focused the first instance, and a `model` change remounts it too. A fresh scene always starts un-focused, so `CanvasHost` calls `onSceneReady()` immediately after constructing it, and `useSolarSystemScene` re-applies the current selection there (`focusBody(selectedId, layout)`). The hook mirrors the selection in a ref updated **synchronously inside `focus`/`reset`** (not at render time) — the StrictMode remount fires before the next render, so a render-time mirror would still be stale.

## Sequence diagrams

### App boot

```mermaid
sequenceDiagram
    participant App as App.tsx + useBodies (react)
    participant api as api/client
    participant B as API Worker
    participant SM as SceneManager (three)
    participant AS as AssetStreamer (three)

    Note over App: main.tsx renders App<br/>locale = resolveLocale(navigator.language) — S20, doc 09<br/>loadState = "loading"
    App->>api: fetchBodies(locale)
    api->>B: GET /api/bodies?lang=
    B-->>api: BodiesResponse
    Note over api: toBody(): BodyDto → Body
    alt resolved
        Note over App,api: domain/bodies/sceneBodies: Body[] → DisplayBody[]<br/>(adds displayRadius, orbitDisplayRadius via domain/bodies/scaling)<br/>new SolarSystemModel(bodies, epochIso)
        App->>SM: loadState = "ready" → render CanvasHost → new SceneManager(...)
        Note over SM: builds scene on flat-color texture slots (doc 05) and starts setAnimationLoop
        SM->>AS: start(): 1k maps, then in idle time the ISS model and the 2k maps
        Note over AS: each image is swapped into its slot as it arrives; a focus loads the body's 2k maps first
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

## package.json scripts (site)

```jsonc
{
  "scripts": {
    "dev": "node scripts/build-models.mjs && vite",
    "build": "node scripts/build-models.mjs && vite build",
    "build:models": "node scripts/build-models.mjs",
    "test": "vitest run --passWithNoTests",
    "lint": "eslint src",
    "typecheck": "tsc --noEmit"
  }
}
```

## MCP widget

Both MCP tools declare a UI resource (doc 02): `show_body` the body viewer described here, `where_is_iss` the ISS map (see **ISS map widget** below). Their HTML is built from `apps/mcp/widget/src/`, one Vite build per widget (`--mode body-viewer`, `--mode iss-map`): vite-plugin-singlefile inlines a single entry per build. `pnpm --filter @solar/mcp build:widget` first rebuilds the ISS models (`apps/web/scripts/build-models.mjs`, doc 08 — the model is a site asset, served from the same origin), then `scripts/build-widgets.mjs` runs the Vite build (`apps/mcp/widget/vite.config.ts`, root `src/`) once per widget of `widget/widgets.json`, with `vite-plugin-singlefile`, so the output is one self-contained file, `apps/mcp/widget/dist/body-viewer.html` (JS and CSS inline, three.js included: about 976 KB, 265 KB gzip). The MCP Worker embeds that file into its source (doc 02); the site build does not include it. The widget's own tests (`showBodyResult.test.ts`) run with the MCP app's tests.

- **Host protocol**: `shared/startWidget.tsx` creates the ext-apps `App` and connects to the host over `postMessage`; it keeps the widget state (`BaseWidgetState`: loading, error, locale, fullscreen, plus each widget's `result`) and re-renders the widget on each change. `body-viewer/main.tsx` passes it the result parser, the render function (`BodyViewer.tsx`) and the call arguments it keeps (`lang`, `date`). A `toolinput` notification shows the loading state (a "Loading…" line before the first result, a badge over the 3D view after); each `toolresult` whose `structuredContent` parses as a `ShowBodyResult` replaces the view, so successive results of the same widget reuse it; an error result shows the localized `widgetError` line followed by the tool's message (above the last body, if any). The page `lang` follows the result.
- **Moons**: the panel's moon names are buttons (`InfoPanel`'s optional `onMoonSelect`; the site does not pass it). A click calls `show_body` through the host (`app.callServerTool`, same `lang` and `date` as the model's call), shows the moon in the same widget, then tells the model what the user now sees (`app.updateModelContext`, the moon's card text; hosts pass it on with the next user message). The way back is the same call: on a body with a parent (a moon, the ISS), a `← <parent>` button over the top left of the 3D view shows the parent (the loading badge sits top right). These two are the widget's only navigation: a body asked in the conversation is a new tool call, hence a new widget.
- **Host context**: `theme` → `applyDocumentTheme` (`data-theme`, `color-scheme`), `styles.variables` → `applyHostStyleVariables` (CSS custom properties); `displayMode` → fullscreen layout; `locale` → language of the loading line before any result.
- **Layout**: `BodyViewer.tsx` puts the 3D view and the card side by side (view column flexible, card 280–380 px, view as tall as the card, at least 340 px); below 640 px the view (260 px high) sits above the full-width card. The page itself is transparent, so the host's background (light or dark) shows around the black 3D view and the card; the card gets the opaque color it has over black (`rgb(8, 11, 20)`), and the footer and status lines take the host's `--color-text-secondary` (fallback by `data-theme`). The size the host gives the frame follows the content (ext-apps auto-resize).
- **Fullscreen**: no button of our own — hosts that offer fullscreen (Claude does) draw their own control and switch `displayMode`; the widget then fills the viewport (`100vh`), view and card side by side (stacked below 640 px).
- **Same panel as the site**: `InfoPanel` from `@solar/body-card/react` with the result's body, parent name, moon names and locale, so texts and card look are those of the site (doc 06).
- **Same body as the site**: `body-viewer/scene/BodyView.ts` builds the body only from `@solar/scene3d` — mesh or ISS model, orbit plane, tilt group and spin (`bodyFrame.ts`), Saturn's rings, Earth's clouds and night lights, sky, the Sun's point light and ambient light, the effects' animation time — so the body looks as on the site (doc 05 has the single-body view). The camera, the render loop and the framing are the widget's own; `SceneManager` is not used.
- **Assets**: textures and the ISS model load from `result.assetBaseUrl` (the MCP server's origin), only those of the shown body (`textureNamesFor`, plus `iss-widget.glb` for the ISS through `preloadSandboxedModels`). A load that finishes after a newer result is dropped; the previous body's meshes, materials and textures are disposed when the next one replaces it.
- **Performance**: pixel ratio capped at 1.5, no post-processing (neither bloom nor light shafts, unlike the site: the Sun gets an in-scene halo), and the render loop stops while the view is off screen (`IntersectionObserver`) or the page is hidden (`visibilitychange`).
- **Interaction**: drag turns the camera around the body (`OrbitControls`, damping); zoom and pan are off so the mouse wheel keeps scrolling the conversation. On touch screens, inline, the canvas keeps `touch-action: pan-y` (`BodyView.setInline`): a vertical swipe scrolls the conversation and a horizontal one turns the body; fullscreen hands every gesture to the controls (`touch-action: none`).
- **Links**: the view runs in a sandboxed iframe and cannot open windows; the footer's "Open in solar-3d" link (`<assetBaseUrl>/<bodyId>`, the body's page on the site, doc 06 — the site picks its language from the browser, the URL carries none) and the texture credit (doc 08) go through the host (`app.openLink`).
- **CSP**: the resource declares one origin, the server's own (doc 02). Nothing else is allowed, so the widget avoids what a default MCP Apps CSP blocks: zod's JIT is turned off before ext-apps loads (`zodJitless.ts`, no `new Function`); the ISS model is the meshopt-free `iss-widget.glb` (no WebAssembly) with its textures as `data:` URIs decoded through `<img>` (no fetch of `blob:`/`data:`); ext-apps' per-message `console.debug` calls are dropped from the bundle (`esbuild.pure`). The iframe console stays clean.
- **Checking it**: `pnpm dev` serves a fake host at `/mcp/preview` (doc 02) that calls the tool through `/mcp` and loads the widget like a real host, under the CSP the resource declares; the widget sets `document.body.dataset.view` to the id of the body it has rendered, which headless Chromium captures wait for (doc 07).

## ISS map widget

The view of `where_is_iss` (`apps/mcp/widget/src/iss-map/`, about 410 KB, 118 KB gzip: React and ext-apps, no three.js).

- **Map**: an SVG in a 360 × 180 frame (x = longitude + 180, y = 90 − latitude) over Earth's day texture (`earth-1k.webp`, equirectangular, loaded from `assetBaseUrl` as an SVG `<image>`), kept at 2:1. The ground track covers one orbit before (solid) and after (dashed) the shown instant, one point every 30 s, cut at the antimeridian (`trackSegments`); the ISS is a white dot ringed in red, with a pulse while live (none under `prefers-reduced-motion`).
- **Live**: when the call had no `date` (`live: true`), the widget propagates the ISS itself every second from the result's TLE elements (`issGroundPoint`, `issGroundTrack` from `@solar/ephemeris`): no call to the server, so the per-IP rate limit (shared by every Claude user behind the same egress IP) is not spent; the clock stops while the page is hidden. With a `date`, the map shows that instant and the facts line its local date and time.
- **Model context**: while live, once a minute, `app.updateModelContext` with the current latitude and longitude; the host keeps only the latest context and sends it with the next user message, so nothing is added to the conversation by itself.
- **Texts**: facts line "ISS · latitude · longitude · altitude · speed · Live" in the host locale (`where_is_iss` has no `lang`), numbers with `Intl.NumberFormat`, cardinal letters from `@solar/body-card` (`compassN`… — W is O in French, Spanish and Italian, E is O in German; doc 09); footer as in the body viewer ("Open in solar-3d" → `/iss`, texture credit).
- **Layout**: the page is transparent like the body viewer; the frame's height follows the map's width, so the page scrollbar is hidden (a scrollbar would narrow the map, change its height and leave a stray bar). Fullscreen: the map fills the height, letterboxed.
- **Checking it**: `/mcp/preview?tool=where_is_iss` (doc 02); the widget sets `document.body.dataset.view = "iss-map"` once Earth's texture is drawn.

Vitest runs with `environment: "node"` (configured in `vite.config.ts`): domain and api code needs no DOM. The three and react layers (WebGL, DOM) are verified manually in a real browser (doc 07).
