# @solar/types — the shared types

Overview for a newcomer: `README.md`.

| Folder | What | Who uses it |
|---|---|---|
| `src/models/` | the internal model, plain TypeScript: `Body`, `BodyInfo`, `BodyType`, `Locale`, the info-card content (`PanelContent`, `Fact`) | the libs compute and render it |
| `src/dto/` | what crosses the network: `BodyDto`, `BodiesResponse`, `ErrorResponse`, `ShowBodyResult`, `WhereIsIssResult`, each inferred from the zod schema beside it (the last two are also the output schemas of the `apps/mcp` tools) | the Workers produce it, the site and the widget read it |

Entries: `.` (`src/index.ts`) exports the types, by name, and no runtime code (a new type must be added there; `FactKey` is not, use `Fact["key"]`); `./dto` (`src/dto/index.ts`) exports the zod schemas.

- Fields and their meaning: doc 02 "DTO types" and "MCP server".
- A DTO change is an API change: edit the schema, then update the producer, the consumers (`apps/web/src/api/`, the hand-written parsers `apps/mcp/widget/src/body-viewer/showBodyResult.ts` and `iss-map/issMapResult.ts`) and doc 02 together.
- Commands: `pnpm --filter @solar/types typecheck`, `lint` (no tests: the schemas are exercised by the `apps/api` and `apps/mcp` tests).

## Pitfalls

- Never export a schema from the main entry: the site and the widget would bundle it. Type exports only there (`export type`).
- `Body` and `BodyDto` have the same fields for now, so TypeScript accepts one for the other: always go through the mapper of the boundary (`apps/api/src/routes/bodies/bodies.mappers.ts`, `apps/mcp/src/tools/showBody/showBody.mappers.ts`, `apps/web/src/api/mappers.ts`).
- The result schemas are published in `tools/list`: a `describe` or `meta` added or changed there changes what MCP clients receive. Field notes meant for developers go in comments.
