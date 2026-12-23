# @solar/api

[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Hono 4](https://img.shields.io/badge/Hono-4-E36002?logo=hono&logoColor=white)](https://hono.dev)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1-6BA539?logo=openapiinitiative&logoColor=white)](https://solar.jynfra.com/api/openapi.json)
[![Zod 4](https://img.shields.io/badge/Zod-4-3E67B1?logo=zod&logoColor=white)](https://zod.dev)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com)
[![Vitest 4](https://img.shields.io/badge/tested_with-Vitest_4-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](../../LICENSE)

Tells where the Sun, the planets, Pluto, their main moons and the ISS really are at a given date, with a short text about each. It is a small [Hono](https://hono.dev) app deployed as a Cloudflare Worker on `solar.jynfra.com`; the same Worker also serves the built site.

## What it does

| Route | Answer |
|---|---|
| `GET /api/bodies?date=&lang=` | The 32 bodies: position, size, rotation, name and texts |
| `GET /api/health` | `{ "status": "ok" }` |
| `GET /api/openapi.json` | The OpenAPI 3.1 contract, generated from the code |

`date` is an ISO 8601 instant (default: now). `lang` is `en`, `fr`, `es`, `it` or `de` (default: `en`).

```bash
curl 'http://localhost:3001/api/bodies?date=2026-01-01T00:00:00Z&lang=en'
```

```jsonc
{
  "epochIso": "2026-01-01T00:00:00.000Z",
  "bodies": [
    // … one entry per body, shortened here
    {
      "id": "earth",
      "name": "Earth",
      "type": "planet",
      "parentId": "sun",
      "radiusKm": 6371,
      "orbitalAngleDeg": 100.20865255580975, // where it is on its orbit
      "rotationAngleDeg": 100.31590493395925, // how far it has turned on itself
      "info": { "description": "The only known world to harbor life, …" /* … */ }
    }
  ]
}
```

Every error is JSON, `{ "error": "Invalid date" }` for example. In production each client IP has 60 requests per minute; past that, the API answers 429 with `Retry-After`.

## How it works

![A request goes from Cloudflare to the API Worker, through middleware, route, handler and mapper; the handler calls worker-kit, ephemeris and body-card](architecture.svg)

- **The API computes nothing itself.** It validates the query, calls the libs and maps the result to the public format. The MCP server uses the same libs, so both give the same answers.
- **The ISS never breaks a response.** Its orbit data (a TLE) is cached for a day, then fetched again from the network. If every source fails, the last known copy is used, or the snapshot committed in the repo.
- **`/mcp` is not here.** It is served by a separate Worker, [`apps/mcp`](../mcp).

## How it is organised

```
src/
├── worker.ts          # entry in production (Cloudflare)
├── dev.ts             # entry in development (Node, port 3001)
├── app.ts             # builds the app: middleware, routes, errors, OpenAPI
├── routes/
│   ├── index.ts       # binds each route to its handler
│   ├── bodies/        # GET /api/bodies: route, schemas, handler, mapper
│   ├── health/        # GET /api/health
│   └── shared/        # error responses used by several routes
├── types/env.ts       # Worker bindings (KV, rate limiter, variables)
└── utils/             # router setup, error handling
```

To add a route:

1. Create `routes/<name>/<name>.routes.ts` with its description (`createRoute()`), which also feeds the OpenAPI document.
2. Write its handler in `<name>.handlers.ts`; it is typed by the description.
3. Bind the two in `routes/index.ts`.

## Run it

From the repo root, after `pnpm install`:

```bash
pnpm --filter @solar/api dev               # http://localhost:3001, no external request
pnpm --filter @solar/api dev:online        # same, but fetches fresh ISS data
pnpm --filter @solar/api test
pnpm --filter @solar/api generate:openapi  # writes openapi.json (gitignored)
```

Deployment is done from the root, for both Workers at once: `pnpm run deploy`.

## Learn more

- [API contract, algorithms and tests](../../docs/02-backend-spec.md)
- [Architecture and deployment](../../docs/01-architecture.md)
- [Rules for changing this code](CLAUDE.md)
