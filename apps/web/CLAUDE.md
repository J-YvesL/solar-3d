# @solar/web — the site

Vite + React + Three.js single-page app: the whole solar system in 3D, a focused view per body with its info card, URL per body (`/saturn`). Built into `dist/`, which the API Worker serves as static assets.

- Entry: `src/main.tsx` → `src/react/App.tsx`. Data: one `GET /api/bodies?lang=` per page load (`src/api/client.ts`).
- Commands: `pnpm --filter @solar/web dev` (:5173, proxies `/api` to :3001 — run the API too, or `pnpm dev` at the root), `build`, `test`, `lint`, `typecheck`. `build:widget-model` regenerates `public/models/iss-widget.glb` for the MCP widget (run by the widget build).
- Layers `domain/` → `three/` / `api/` → `react/`, enforced by `eslint.config.js`: rules and contracts in doc 04 (also the `SceneManager` API and the React ↔ Three bridge). Scene parameters: doc 05. Interactions, CSS, routing: doc 06.
- Shared with the MCP widget through libs only: card texts and `InfoPanel` from `@solar/body-card`, meshes and loaders from `@solar/scene3d`. Change those in the lib, not here, so the site and the widget never diverge.

## Pitfalls

- `public/` is also served to the MCP widget: textures and models need the CORS header of `public/_headers` (doc 08). Keep file names stable — the widget asks for them by name.
- `iss-widget.glb` is generated and gitignored; `iss.glb` and the textures are committed (doc 08).
- Tests run in the `node` environment: only `domain/` is unit-tested; check `three/` and `react/` changes in a real browser (doc 07).
