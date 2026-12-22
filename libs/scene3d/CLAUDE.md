# @solar/scene3d — Three.js building blocks

Meshes, materials and loaders used by both the site (`SceneManager`) and the MCP widget (`BodyView`), so a body looks the same in both: sky (Milky Way and stars), Sun (procedural surface and halo, GLSL chunks), body meshes, Saturn's rings, Earth's clouds and night lights, the ISS model, the body frame (orbit plane, tilt, spin), the animation time of the visual effects, texture and model loaders. Entry `src/index.ts`; `three` is a peer dependency; no React (lint).

- Docs: what each block draws and its numbers in doc 05; loaders and asset names in doc 08; who uses what in doc 04.
- Camera, picking, hitboxes, orbit lines and render loops are not here: they stay in each app.
- Loaders take an optional `baseUrl` (the widget loads from the MCP origin); `preloadSandboxedModels()` is the CSP-safe variant for the widget (no WebAssembly, no `blob:` fetch).
- Commands: `pnpm --filter @solar/scene3d test` (body frame, animation time, the cloud shader patch, sky orientation and stars; node environment), `lint`, `typecheck`. Check visual changes in a real browser on the site and in `/mcp/preview`.
