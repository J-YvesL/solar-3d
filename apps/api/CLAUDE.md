# @solar/api — API Worker

Hono app deployed as the Worker `solar-3d` (custom domain `solar.jynfra.com`): `GET /api/bodies` and `GET /api/health`, plus the site's static assets (`../web/dist`, configured in `wrangler.jsonc`).

- Entries: `src/worker.ts` (Worker), `src/dev.ts` (Node dev server on :3001, file TLE cache in the repo-root `.cache/`), `src/app.ts` (`createApp()`, used by tests through `app.request()`).
- The root of `src/` holds only the entries above.
- Response schemas (zod) and the DTO types inferred from them in `src/schemas/`.
- Routes in `src/routes/`; query parameter parsers in `src/utils/parsers.ts` (they throw `InvalidParamError` from `src/utils/errors.ts`, which the route turns into a 400); bindings in `src/types/env.ts` (`SharedBindings` from `@solar/worker-kit` + `API_RATE_LIMITER`).
- Commands: `pnpm --filter @solar/api dev`, `dev:online` (fetches a fresh TLE), `test`, `lint`, `typecheck`.
- The computation is in libs: positions from `@solar/ephemeris`, texts and `?lang=` from `@solar/body-card`, TLE source and rate limit from `@solar/worker-kit`. A route only parses, calls them and shapes the response.
- API contract, DTOs, rate limits, tests: doc 02. Deployment and `wrangler.jsonc`: doc 01.

## Pitfalls

- `run_worker_first` lists `/api/*` only: any other path is served from the assets (SPA fallback to `index.html`). A new non-`/api` route needs an entry there.
- `/mcp*` is not here: it is the MCP Worker's route on the same hostname (`apps/mcp`).
- Never burst production to test the rate limit: unit tests with a stub limiter and `wrangler deploy --dry-run` only.
