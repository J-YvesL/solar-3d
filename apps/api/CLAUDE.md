# @solar/api — API Worker

Hono app deployed as the Worker `solar-3d` (custom domain `solar.jynfra.com`): `GET /api/bodies`, `GET /api/health` and `GET /api/openapi.json`, plus the site's static assets (`../web/dist`, configured in `wrangler.jsonc`).

- Overview and diagram for a newcomer: `README.md`.
- Entries: `src/worker.ts` (Worker), `src/dev.ts` (Node dev server on :3001, file TLE cache in the repo-root `.cache/`), `src/app.ts` (`createApp()`, used by tests through `app.request()`).
- The root of `src/` holds only the entries above.
- DTO types come from `@solar/types`, their zod schemas from `@solar/types/dto`.
- Routes in `src/routes/`, one folder each: `<name>.routes.ts` holds the `createRoute()` description (`@hono/zod-openapi`), `<name>.handlers.ts` the handler, typed by it. `src/routes/index.ts` binds them on the app: a new route is added there. Beside them, when the route needs it: `<name>.schemas.ts` (its query) and `<name>.mappers.ts` (the libs' models into DTOs, field by field). `src/routes/shared/` holds only what several routes use. The descriptions feed the OpenAPI document `GET /api/openapi.json`.
- Errors: throw Hono's `HTTPException` (`src/utils/router.ts` does it for an invalid request), in the API only: the libs know nothing of HTTP statuses; `src/utils/handleError.ts` answers them all.
- Bindings in `src/types/env.ts` (`SharedBindings` from `@solar/worker-kit` + `API_RATE_LIMITER`).
- Commands: `pnpm --filter @solar/api dev`, `dev:online` (fetches a fresh TLE), `generate:openapi` (writes the OpenAPI document to `openapi.json`, gitignored), `test`, `lint`, `typecheck`.
- The computation is in libs: positions from `@solar/ephemeris`, texts and `?lang=` from `@solar/body-card`, TLE source and rate limit from `@solar/worker-kit`. A route only validates its query, calls them and maps the result to a DTO.
- API contract, DTOs, rate limits, tests: doc 02. Deployment and `wrangler.jsonc`: doc 01.

## Pitfalls

- `run_worker_first` lists `/api/*` only: any other path is served from the assets (SPA fallback to `index.html`). A new non-`/api` route needs an entry there.
- `/mcp*` is not here: it is the MCP Worker's route on the same hostname (`apps/mcp`).
- Never burst production to test the rate limit: unit tests with a stub limiter and `wrangler deploy --dry-run` only.
