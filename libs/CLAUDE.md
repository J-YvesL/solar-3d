# libs/

A lib is only a dependency: never deployed, never importing an app. Libs are consumed as TypeScript source (no build step); `three` and `react` are peer dependencies, resolved from the app.

| Lib | Package | In one line |
|---|---|---|
| `types/` | `@solar/types` | Shared types: the models and the DTOs; the DTOs' zod schemas in `/dto` |
| `body-card/` | `@solar/body-card` | Everything a body's card says (texts, translations, card content); React card in `/react` |
| `scene3d/` | `@solar/scene3d` | Three.js building blocks shared by the site and the widget |
| `ephemeris/` | `@solar/ephemeris` | Where the bodies are at an instant: body tables, Kepler, rotation, ISS TLE math; pure |
| `worker-kit/` | `@solar/worker-kit` | Runtime pieces both Workers share: logger, request log, rate limit, bindings, ISS TLE source |

Dependency graph (arrow = "depends on"), acyclic — keep it so:

```
types ← body-card ← ephemeris ← worker-kit
types ← scene3d
```

What each lib exports and may import: doc 01, "Libs" (the table there is the reference; each lib's `eslint.config.mjs` enforces its column).

Inside a lib, `src/` holds `index.ts` and one folder per subject; imports across folders go through the lib's own `#src/*` alias (doc 07).

Adding a lib: `package.json` with `exports` pointing at `src/index.ts`, `tsconfig.json` extending `../../tsconfig.base.json`, `eslint.config.mjs` built on `../../eslint.base.mjs`, a `CLAUDE.md`, a `README.md`, a row here, in the root `README.md` and in doc 01.
