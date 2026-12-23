# @solar/worker-kit

[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Hono 4](https://img.shields.io/badge/Hono-4-E36002?logo=hono&logoColor=white)](https://hono.dev)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com)
[![Vitest 4](https://img.shields.io/badge/tested_with-Vitest_4-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](../../LICENSE)

The runtime pieces that both Workers need: logging, per-client rate limiting, shared bindings and the orbit data of the ISS (a TLE, two-line element set). Used by [`apps/api`](../../apps/api) and [`apps/mcp`](../../apps/mcp).

## What it does

| Export | Purpose |
|---|---|
| `createLogger` | Leveled logger over `console` |
| `requestLogger` | Hono middleware: logs each request (path only, no query string) and its status, applies `LOG_LEVEL` |
| `withinRateLimit`, `RETRY_AFTER_SECONDS`, `RateLimiter` | Per-client-IP budget (per /64 network for IPv6) on a Workers rate limiting binding |
| `SharedBindings`, `tleSourceFor` | Bindings both Workers declare, and the TLE source they describe |
| `getIssTle`, `getIssTleWithMeta` | The current TLE, alone or with its origin and fetch time |
| `TleSource`, `TleStore`, `TleWithMeta` | Types of the above |
| `resetTleCache` | Empties the memory cache, for tests |

```ts
import { Hono } from "hono";
import {
  getIssTleWithMeta,
  requestLogger,
  tleSourceFor,
  type SharedBindings,
} from "@solar/worker-kit";

const app = new Hono<{ Bindings: SharedBindings }>();
app.use(requestLogger);
app.get("/iss", async (c) => {
  const { tle, origin, fetchedAt } = await getIssTleWithMeta(tleSourceFor(c.env));
  return c.json({ inclination: tle.inclination, origin, fetchedAt });
});

const res = await app.request("/iss", {}, {}); // no bindings: offline
console.log(await res.json());
// { inclination: 51.6334, origin: 'snapshot', fetchedAt: null }
```

The values come from the committed snapshot, so they change when the snapshot does.

## How it works

![How getIssTle answers. On the first call of an isolate it loads the stored copy. It returns the memory copy if younger than 24 hours. Otherwise, in offline mode, it returns the fallback. Online, it reads the store again if the last read is at least a minute old and returns a fresh copy from it. If a fetch failed less than 30 minutes ago it returns the fallback. Otherwise it asks CelesTrak, then wheretheiss.at: a valid answer is saved to memory and store and returned, two failures give the fallback. The fallback is the memory copy, even stale, or else the committed snapshot.](architecture.svg)

- **Offline is the default.** The network is used only when `ISS_TLE_OFFLINE` is `"0"` or `"false"`, which only production and `dev:online` set.
- **A TLE request never fails.** A source or a store that errors is logged and skipped. An invalid TLE (including one whose epoch is too far from its fetch time), a redirect or an answer over 4 KiB counts as a failed fetch.
- **Two cache levels.** Memory lasts as long as the Worker isolate. The store (Workers KV in production, a file in Node dev) outlives it and is shared by both Workers. Only successes are kept: when both sources fail, each isolate retries every 30 minutes.
- **Rate limiting fails open.** Without a limiter, or if it throws, the request passes.

## How it is organised

```
src/
├── index.ts              # the public exports
├── bindings.ts           # SharedBindings, RateLimiter, tleSourceFor
├── logger.ts             # createLogger
├── http/
│   ├── requestLogger.ts  # Hono middleware
│   └── rateLimit.ts      # withinRateLimit
└── issTle/
    ├── issTle.ts         # memory cache, order of the sources, cooldown, fallbacks
    ├── tleSources.ts     # CelesTrak and wheretheiss.at
    ├── tleStore.ts       # stored key and format
    └── types.ts
```

The TLE parsing, the validity checks and the snapshot are in [`@solar/ephemeris`](../ephemeris).

## Commands

From the repo root, after `pnpm install`:

```bash
pnpm --filter @solar/worker-kit test       # no network
pnpm --filter @solar/worker-kit lint
pnpm --filter @solar/worker-kit typecheck
```

## Learn more

- [TLE sources and caching (step E), rate limits](../../docs/02-backend-spec.md)
- [Logging](../../docs/07-coding-standards.md)
- [Lib boundaries and data flow](../../docs/01-architecture.md)
- [Rules for changing this code](CLAUDE.md)
