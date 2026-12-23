# 07 — Coding Conventions

The conventions the codebase follows today. They exist to keep the code consistent and the tooling green; when one gets in the way of a new need, change the convention (and this doc) deliberately rather than working around it.

## TypeScript

`tsconfig.base.json` at the repo root; every package's `tsconfig.json` extends it.

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "forceConsistentCasingInFileNames": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler"
  }
}
```

- TypeScript is pinned to `~6.0.3`: `typescript-eslint` 8 supports versions below 6.1 only.
- TypeScript 6 no longer loads installed `@types/*` packages by itself: a package that needs global types lists them in `types` (`node` for `apps/api` and `apps/mcp`, `vite/client` for the site and the widget, which also covers CSS imports). `libs/body-card` has no Vite and declares its CSS imports in `src/css.d.ts`.
- Apart from `types`, the backend uses the base settings unchanged (wrangler/esbuild bundle the Worker, tsx runs `src/dev.ts`). Backend code runs on Cloudflare Workers, so `node:*` imports are confined to `src/dev.ts` (the Node-only local entry).
- In the apps and in the libs sorted into folders (all but `types`), a file of another folder is imported through the `#src/*` alias (`#src/utils/router`), a file of the same folder with `./`. The alias is the `imports` field of `package.json`, which TypeScript, tsx, Vite, Vitest and wrangler all resolve without further configuration; each package's alias points at its own `src/`, also when an app compiles a lib's sources. It only resolves `.ts` files: the site imports `.tsx` and CSS files by relative path. Imports go from the most general to the most specific: `node:*`, npm packages, `@solar/*`, then the package's own files.
- The code has no `any`, no `as unknown as`, no `@ts-ignore`/`@ts-expect-error`; types are modeled instead.
- Non-null assertions (`!`) are avoided; the one current use is `containerRef.current!` in `CanvasHost` right after mount.
- Public functions/classes of `domain/` and `ephemeris/` carry JSDoc with units in the description (`/** Orbital angle in degrees, [0, 360). */`).

## Naming

- Files: `camelCase.ts` for modules, `PascalCase.ts(x)` for a file exporting a single class/component; a component's CSS sits next to it in camelCase (`navMenu.css`).
- A module's GLSL may sit next to it in `<name>.shaders.ts`, exporting the shader sources (`sunRays.shaders.ts`).
- In the API's route folders (`apps/api/src/routes/<name>/`), files are `<name>.<role>.ts`: `bodies.routes.ts`, `bodies.handlers.ts`, `bodies.schemas.ts`, `bodies.mappers.ts`.
- Body ids: lowercase ASCII (`"earth"`, `"io"`) — the ids of doc 03; the UI displays `name`, not the id.
- Constants: `SCREAMING_SNAKE_CASE`, defined next to their domain (`SIM_DAYS_PER_REAL_SECOND` lives in `domain/time/simulationClock.ts`).
- Identifiers are spelled out, with the usual unit abbreviations (`deg`, `rad`, `km`, `au`, `pos`).

## ESLint

Each package has a flat config (`eslint.config.mjs`) built on the root `eslint.base.mjs`.

- Base for every package: `@eslint/js` recommended + `typescript-eslint` recommended + `eslint-config-prettier`; `restrict(files, patterns)` adds a `no-restricted-imports` override.
- Libs and the Workers encode their "may import" rules (doc 01): no `three`/`react` in the pure libs and the Worker sources, no `react` in `@solar/scene3d` and the widget's `scene/`, no file of `@solar/body-card` outside `react/` imports its `react/`. An app cannot import another app: no app lists one in its dependencies.
- The site and the widget add `eslint-plugin-react-hooks` (recommended rules) and `@typescript-eslint/no-unused-vars` with `_`-prefixed names ignored.
- The site's layer boundaries (doc 04) are encoded per directory, at any depth, for relative and `#src/` imports alike:

| Files | Restricted imports |
|---|---|
| `src/domain/**` | `three`, `react`, `react-dom`, the `three/`, `react/` and `api/` layers |
| `src/three/**` | `react`, `react-dom`, the `react/` layer |
| `src/api/**` | `three`, `react`, `react-dom`, the `three/` and `react/` layers |

The shared `THREE` and `REACT` presets match any path segment of that name, so they cover the `three/` and `react/` folders as well as the npm packages (`REACT` also refuses `@solar/body-card/react` in these three folders); only `api/` needs its own pattern, in `domain/`.

## Prettier

Root `.prettierrc`: `{ "printWidth": 100, "singleQuote": false, "trailingComma": "all" }`. `pnpm format` rewrites the repo, `pnpm format:check` checks it.

- `.prettierignore` leaves out the lockfile, build outputs, caches, generated files, `apps/web/public/` and **Markdown** (hand-formatted prose and tables).
- Aligned data tables keep their layout with a `// prettier-ignore` line: `BODIES` and `keplerianElements` in `@solar/ephemeris`.
- The repo-wide formatting commit is listed in `.git-blame-ignore-revs`: `git config blame.ignoreRevsFile .git-blame-ignore-revs` makes `git blame` skip it.

## Tests (Vitest)

- Test files: `*.test.ts` colocated next to the source file; `vitest run --passWithNoTests` in every package.
- Covered by unit tests: the libs (`ephemeris`, `body-card`, `scene3d`'s body frame and animation time, `worker-kit`'s TLE source), both Workers' routes (cases listed in doc 02) and `apps/web/src/domain` (scaling, model, clock, routes, i18n, visitor longitude). Tests run offline (the TLE fetch chain uses an injected `fetchFn`).
- The site's `three/` and `react/` layers and the widget's view have no automated tests today (WebGL/DOM; Vitest runs in the `node` environment without a DOM library). They are checked manually in a real browser — e.g. headless Chromium with `--enable-unsafe-swiftshader` renders the WebGL scene on the Raspberry Pi dev host.
- Numeric assertions use explicit tolerances: `expect(x).toBeCloseTo(100.380, 2)`.

## Logging (Workers)

`createLogger(component)` from `@solar/worker-kit` is a minimal leveled logger over `console`, which Workers Logs captures. One logger per module, created at module scope.

```ts
const logger = createLogger("my-component");
logger.info("something happened");
logger.warn("degraded path taken");
logger.debug("verbose detail");   // hidden at default level
```

Output format: `YYYY-MM-DD HH:mm:ss [component] level: message`.

Default level is `info`; the `LOG_LEVEL` binding (`wrangler.jsonc` `vars`, or the `LOG_LEVEL` env var with `pnpm dev`) set to `debug` shows `debug` lines. Usage: `debug` for per-request cache hits and other high-frequency events, `warn` for degraded-but-safe paths (fallbacks, retries), `error` when the request will fail. `requestLogger` logs every `/api/*` and `/mcp` request (method and path, never the query string) and its response status.

In the frontend, `console.warn` reports missing assets (textures, GLB) on the graceful-fallback path (doc 08).

## Git

- Commit messages use conventional prefixes, all lowercase, no dashes: `feat: s<n> <summary>` for a backlog story (e.g. `feat: s29 earth cloud layer`), otherwise `feat:` / `fix:` / `docs:` / `chore:` / `refactor:` + a short summary.
- Committed: source, docs, `apps/web/public/textures/` and `public/models/` (doc 08), the TLE snapshot. Ignored: `node_modules`, `dist` (including `apps/mcp/widget/dist`, the MCP widget build), the generated `iss-widget.glb` and widget module, `.env*` and `.dev.vars*` (but their `.example` files), `*.pem`, `*.key`, `*.local`, `.claude/settings.local.json`, `.cache/`, `.wrangler/`, `todo.md` (local planning notes).

## Definition of done

1. `pnpm lint` — zero errors/warnings.
2. `pnpm typecheck` — clean.
3. `pnpm test` — all green.
4. `pnpm format:check` — clean.
5. `pnpm audit --prod` — no advisory (a dependency bump fixes it, or the advisory is noted as not applicable).
6. The change is verified in a real browser when it affects the UI or the scene.
7. No leftover TODO/FIXME, dead code, or stray `console.*` (backend logs go through the logger).
