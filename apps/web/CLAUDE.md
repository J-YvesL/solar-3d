# @solar/web — the site

Vite + React + Three.js single-page app: the whole solar system in 3D, a focused view per body with its info card, URL per body (`/saturn`). Built into `dist/`, which the API Worker serves as static assets.
Overview and source layout: `README.md`.

- Entry: `src/main.tsx` → `src/react/App.tsx`. Data: one `GET /api/bodies?lang=` per page load (`src/api/client.ts`).
- Commands: `pnpm --filter @solar/web dev` (:5173, proxies `/api` to :3001 — run the API too, or `pnpm dev` at the root), `build`, `test`, `lint`, `typecheck`. `build:models` regenerates `public/models/iss.glb` (site) and `iss-widget.glb` (MCP widget) from `assets-src/models/iss.glb` (run by `dev`, `build` and the widget build).
- Layers `domain/` → `three/` / `api/` → `react/`, enforced by `eslint.config.mjs`: rules and contracts in doc 04 (also the `SceneManager` API and the React ↔ Three bridge). Scene parameters: doc 05. Interactions, CSS, routing: doc 06.
- CSS: one folder per component under `src/react/components/`, its `.tsx` importing its own file, named after it in camelCase (`hud.css`); media queries follow the rules they modify. Shared rules are in `src/react/styles/`. `bodyPanel.css` must stay after the lib's `infoPanel.css` in the bundle: `BodyPanel.tsx` imports the lib first.
- `#src/*` is the alias of `src/*`, used to import a `.ts` file of another folder (`./` within a folder); `.tsx` and CSS imports stay relative (doc 07).
- Shared with the MCP widget through libs only: card texts and `InfoPanel` from `@solar/body-card`, meshes and loaders from `@solar/scene3d`. Change those in the lib, not here, so the site and the widget never diverge.

## Pitfalls

- `public/` is also served to the MCP widget: textures and models need the CORS header of `public/_headers` (doc 08). Keep file names stable — the widget asks for them by name.
- Originals live in `assets-src/` (committed, not deployed). The WebP textures in `public/textures/` are committed and re-encoded by `pnpm download-textures`; both ISS models in `public/models/` are generated and gitignored (doc 08).
- Textures and the ISS model load after the first frame (`three/scene/AssetStreamer.ts`, doc 05 "Boot sequence"): a scene change must keep working on the flat-color placeholders.
- Tests run in the `node` environment: only `domain/` is unit-tested; check `three/` and `react/` changes in a real browser (doc 07).
