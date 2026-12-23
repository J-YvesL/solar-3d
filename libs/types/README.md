# @solar/types

[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Zod 4](https://img.shields.io/badge/Zod-4-3E67B1?logo=zod&logoColor=white)](https://zod.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](../../LICENSE)

The types shared across solar-3d: what a body is, and what goes over the network. The three apps and the `body-card`, `ephemeris` and `scene3d` libs use it.

## What it does

| Import | What you get | Runtime code |
|---|---|---|
| `@solar/types` | The models (`Body`, `BodyInfo`, `BodyType`, `Locale`, `PanelContent`, `Fact`) and the DTO types (`BodyDto`, `BodiesResponse`, `ErrorResponse`, `ShowBodyResult`, `WhereIsIssResult`…) | none |
| `@solar/types/dto` | The [zod](https://zod.dev) schemas of the DTOs | zod |

```ts
import type { BodyDto } from "@solar/types";
import { bodiesResponseSchema } from "@solar/types/dto";

const response = await fetch("http://localhost:3001/api/bodies?date=2026-01-01T00:00:00Z&lang=fr");
const { bodies } = bodiesResponseSchema.parse(await response.json()); // throws on a wrong shape

const earth: BodyDto | undefined = bodies.find((body) => body.id === "earth");
console.log(earth?.name, earth?.radiusKm); // Terre 6371
```

## How it works

- **A model is used inside the code, a DTO crosses the network.** The libs compute and render `Body`; the API and the MCP server send `BodyDto`. A mapper converts one into the other at each boundary:

  ```
  Body  → toBodyDto() (apps/api, apps/mcp) →  JSON  → toBody() (apps/web) →  Body
  ```

- **The two have the same fields today, and stay separate.** The internal model can then change without changing the public contract. TypeScript does not tell them apart for now, so only the mappers keep the boundary.
- **A DTO is written once, as a schema.** Its type is inferred from it (`z.infer`). The same schema describes the API in OpenAPI and the results of the MCP tools. `ShowBodyResult` is the exception: its type is stricter than the published schema for `body` and `panel`.
- **The schemas have their own entry.** The main entry exports types only, which the compiler erases, so the site and the widget can use a DTO type without bundling zod.

## How it is organised

```
src/
├── index.ts           # entry ".": type exports only
├── models/
│   ├── body.ts        # Body, BodyInfo, BodyType
│   ├── locale.ts      # the five languages
│   └── panel.ts       # content of a body's info card
└── dto/
    ├── index.ts       # entry "./dto": the schemas
    ├── bodies.ts      # GET /api/bodies
    ├── error.ts       # every API error
    ├── showBody.ts    # result of the MCP tool show_body
    └── whereIsIss.ts  # result of the MCP tool where_is_iss
```

To add a field to a DTO (it changes the API or a tool result):

1. Add it to the schema in `dto/`, and to the model in `models/` if the libs compute it.
2. Fill it where the DTO is produced (`apps/api`, `apps/mcp`).
3. Read it where the DTO is consumed: the site's mapper, the widget's parsers.
4. Update [doc 02](../../docs/02-backend-spec.md).

## Commands

From the repo root, after `pnpm install`:

```bash
pnpm --filter @solar/types typecheck
pnpm --filter @solar/types lint
```

The lib has no tests of its own: the tests of `apps/api` and `apps/mcp` exercise the schemas.

## Learn more

- [DTO fields and MCP tool results](../../docs/02-backend-spec.md)
- [The libs and their entries](../../docs/01-architecture.md)
- [Rules for changing this code](CLAUDE.md)
