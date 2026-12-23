# @solar/scene3d — Three.js building blocks

Meshes, materials and loaders used by both the site (`SceneManager`) and the MCP widget (`BodyView`), so a body looks the same in both: sky (Milky Way and stars), Sun (procedural surface and halo, GLSL chunks), body meshes, Saturn's rings, Earth's clouds and night lights, the ISS model, the body frame (orbit plane, tilt, spin), the animation time of the visual effects, texture and model loaders. Entry `src/index.ts`; `three` is a peer dependency; no React (lint).

Folders of `src/` (`index.ts` and `dispose.ts` stay at its root):

| Folder | Content |
|---|---|
| `body/` | `bodyFrame.ts` (orbit plane and position, tilt group, spin), `bodyObject.ts` (body object and its own layers), `bodyMesh.ts`, `satellite.ts` (GLB preparation), `saturnRings.ts` |
| `earth/` | `clouds.ts` + `clouds.shaders.ts`, `nightLights.ts` |
| `sun/` | `sun.ts` (surface and halo) + `sun.shaders.ts` (also the Sun's scene size), `sunLights.ts` |
| `sky/` | `sky.ts` + `stars.shaders.ts`, `milkyWay.ts` + `milkyWay.shaders.ts`, `starCatalog.ts`, `skyOrientation.ts` |
| `effects/` | `animationTime.ts` (clock and `uTime` uniform), `shaderChunks.ts` (shared GLSL) |
| `assets/` | `textureNames.ts` (names, sizes, URL, color space), `textures.ts` (loading), `textureSlots.ts` (placeholders and swap), `models.ts` |

- A file of another folder is imported through `#src/...` (`imports` in `package.json`), one of the same folder with `./`; no module imports `index.ts`.
- `<name>.shaders.ts` holds GLSL strings and the settings the shaders read, nothing else; a setting also read by the TypeScript is exported from there.
- `assets/models.ts` imports `GLTFLoader` and the meshopt decoder with `await import()` only (type-only static imports): the site's first frame must not wait for them.

- Docs: what each block draws and its numbers in doc 05; loaders and asset names in doc 08; who uses what in doc 04.
- Camera, picking, hitboxes, orbit lines and render loops are not here: they stay in each app.
- Loaders take an optional `baseUrl` (the widget loads from the MCP origin); `preloadSandboxedModels()` is the CSP-safe variant for the widget (no WebAssembly, no `blob:` fetch).
- Commands: `pnpm --filter @solar/scene3d test` (body frame and layers, texture names, animation time, the cloud shader patch, sky orientation and stars; tests sit beside their module; node environment), `lint`, `typecheck`. Check visual changes in a real browser on the site and in `/mcp/preview`.

Overview for a newcomer: `README.md`.
