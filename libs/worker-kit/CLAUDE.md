# @solar/worker-kit — runtime pieces of both Workers

What `apps/api` and `apps/mcp` both need at run time: `createLogger` (the only place Worker code touches `console`), the Hono `requestLogger`, `withinRateLimit`, `SharedBindings` with `tleSourceFor`, and the ISS TLE source `getIssTle` / `getIssTleWithMeta`. Entry `src/index.ts`. Overview: `README.md`.

Folders of `src/` (imports across folders go through `#src/`):

- root: `index.ts`, `bindings.ts`, `logger.ts`.
- `http/`: `requestLogger.ts`, `rateLimit.ts`.
- `issTle/`: `issTle.ts` (memory cache and rules), `tleSources.ts` (network fetch, line checks), `tleStore.ts` (persistent store, stored format and key), `types.ts`.

Rules:

- TLE source (doc 02 step E): CelesTrak, then wheretheiss.at; cached 24 h in memory and in a `TleStore` (Workers KV `TLE_CACHE` in production, a `.cache/` file in dev); the committed snapshot as last resort; a failure never throws. No redirect, 4 KiB at most; a fetched or stored TLE is refused when its epoch is too far from its fetch time. A failure is not stored: when both sources fail, each isolate retries every 30 min. Timings (`TTL_MS`, retry cooldown) are constants at the top of `src/issTle/issTle.ts`; the 24 h also appears in docs 01–02. This is the project's only external request.
- Offline by default: the network is used only when `ISS_TLE_OFFLINE` is `"0"`/`"false"` (production `vars`). Tests stub `fetchFn` or the global `fetch` and never touch the network.
- Logging and rate limits: doc 07 "Logging", doc 02 "Rate limits".
- Commands: `pnpm --filter @solar/worker-kit test`, `lint`, `typecheck`.

## Pitfalls

- The TLE cache is module state, held by `issTle/issTle.ts` only (`tleSources.ts` and `tleStore.ts` are stateless): tests call `resetTleCache()` after each case.
- Both Workers bind the same KV namespace: a change to the stored format must stay readable by the other Worker's running version.
