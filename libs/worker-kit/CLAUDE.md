# @solar/worker-kit — runtime pieces of both Workers

What `apps/api` and `apps/mcp` both need at run time: `createLogger` (the only place Worker code touches `console`), the Hono `requestLogger`, `withinRateLimit`, `SharedBindings` with `isTleOffline` / `tleSourceFor`, and the ISS TLE source `getIssTle` / `getIssTleWithMeta`. Entry `src/index.ts`.

- TLE source (doc 02 step E): CelesTrak, then wheretheiss.at; cached 24 h in memory and in a `TleStore` (Workers KV `TLE_CACHE` in production, a `.cache/` file in dev); the committed snapshot as last resort; a failure never throws. Timings (`TTL_MS`, retry cooldown) are constants at the top of `src/issTle.ts`; the 24 h also appears in docs 01–02. This is the project's only external request.
- Offline by default: the network is used only when `ISS_TLE_OFFLINE` is `"0"`/`"false"` (production `vars`). Tests stub `fetchFn` and never touch the network.
- Logging and rate limits: doc 07 "Logging", doc 02 "Rate limits".
- Commands: `pnpm --filter @solar/worker-kit test`, `lint`, `typecheck`.

## Pitfalls

- The TLE cache is module state: tests call `resetTleCache()` after each case.
- Both Workers bind the same KV namespace: a change to the stored format must stay readable by the other Worker's running version.
