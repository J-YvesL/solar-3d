# CLAUDE.md — solar-3d

Interactive 3D solar system: a Three.js site in a React shell, an API computing real body positions from Keplerian elements and the ISS TLE, and an MCP server on `/mcp` for AI agents, with an MCP Apps 3D widget. pnpm monorepo, two Cloudflare Workers on `solar.jynfra.com`.

The `docs/` folder describes the project as it is: architecture, API contract, data with sources, scene, UI, i18n, assets and conventions. It is the quickest way to find a value, a formula or the reason behind a design choice. The docs follow the code: when a change alters behavior, data or architecture, update the relevant doc in the same change.

## Workspace

**An app is deployed; a lib is only a dependency.** Apps depend on libs, never on another app.

- `apps/` — the site, the API Worker, the MCP Worker: see `apps/CLAUDE.md`.
- `libs/` — code shared by the apps: see `libs/CLAUDE.md`.

Each app and lib has its own `CLAUDE.md` (role, entry points, commands, local rules, pitfalls) and its own `README.md` (overview for a newcomer, often with a diagram, `architecture.svg`). Read the `CLAUDE.md` on the path of the files you touch; read the README and the docs only when needed. A change of a module's role, exports, folders or main flow updates its `README.md` and its diagram in the same change.

## Commands

```bash
pnpm install
pnpm dev                 # API :3001, MCP :3002 (+ /mcp/preview), site :5173 (proxy /api → 3001)
pnpm dev:worker          # both Workers under wrangler dev instead of Node (hosts where workerd runs)
pnpm test                # vitest, every package
pnpm lint                # eslint, every package
pnpm typecheck           # tsc --noEmit, every package
pnpm format              # prettier --write (pnpm format:check in the definition of done)
pnpm build               # site + MCP widget
pnpm download-textures   # one-shot asset download
pnpm clean               # remove node_modules, builds, generated files, caches (pnpm run clean --dry-run to list)
pnpm run deploy          # check (clean master, lint, types, tests, format), build, check dist, deploy MCP then API
```

## Where to look

| Topic | Doc |
|---|---|
| What the app does, current scope, glossary | `docs/00-overview.md` |
| Monorepo layout, libs and their entries, scripts, ports, versions, deployment, data flow, web vs agent access paths | `docs/01-architecture.md` |
| API contract, DTO fields, MCP server (tools, widget resource, CSP, preview), rate limits, Kepler/TLE algorithms, Worker tests | `docs/02-backend-spec.md` |
| Numbers (orbital elements, radii, periods, colors) with sources, info texts | `docs/03-astronomical-data.md` |
| Site folders, layers, SceneManager API, React ↔ Three bridge, MCP widget | `docs/04-frontend-architecture.md` |
| Scaling, lighting, materials, rings, clouds, sky, camera, animation | `docs/05-threejs-scene-spec.md` |
| Picking, focus/zoom, info panel, nav bar, URL routing, CSS, responsive, edge cases | `docs/06-interactions-ui-spec.md` |
| TS/ESLint/Prettier/test/logging/git conventions, definition of done | `docs/07-coding-standards.md` |
| Texture & model sources, licenses, download script, loading | `docs/08-assets-textures.md` |
| Locales, detection, UI strings (5 languages), localized names, `?lang=` | `docs/09-i18n.md` |
| Project history and upcoming stories (S30+) | `docs/BACKLOG.md` |

## Global rules

- **TypeScript**: `strict` everywhere, no `any`, no `@ts-ignore` (doc 07). Every package extends `tsconfig.base.json` and builds its ESLint config on `eslint.base.mjs`.
- **Import boundaries** are lint rules: a forbidden import fails `pnpm lint`. Changing a boundary means updating the rule and its doc together.
- **External requests**: the only one is the ISS TLE, owned by `@solar/worker-kit` (see its CLAUDE.md). Dev and tests stay offline.

## Workflow

- **Commit only when the user explicitly asks.** By default, when a unit of work is done, give a one-line commit message and let the user commit. Format: `feat: s<n> <summary>` for a backlog story, otherwise `feat:` / `fix:` / `docs:` / `chore:` + summary — all lowercase, no dashes, no `Co-Authored-By` line.
- When a value, formula or text comes from a doc, take it from there; if the doc lacks it and it matters (astronomical data, UI copy), ask rather than guess.
- Definition of done: `pnpm lint` + `pnpm typecheck` + `pnpm test` + `pnpm format:check` green, behavior checked in a real browser when the UI/scene changes, no leftover TODOs or `console.log`.
