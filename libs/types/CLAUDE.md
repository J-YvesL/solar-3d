# @solar/types — the shared types

| Folder | What | Who uses it |
|---|---|---|
| `src/models/` | the internal model, plain TypeScript: `Body`, `BodyInfo`, `BodyType`, `Locale`, the info-card content (`PanelContent`, `Fact`) | the libs compute and render it |
| `src/dto/` | what crosses the network: `BodyDto`, `BodiesResponse`, `ErrorResponse`, each inferred from the zod schema beside it; `ShowBodyResult`, `WhereIsIssResult`, still written by hand (their zod schemas live in the `apps/mcp` tools) | the Workers produce it, the site and the widget read it |

Entries: `.` (`src/index.ts`) exports every type and no runtime code; `./dto` (`src/dto/index.ts`) exports the zod schemas.

- Fields and their meaning: doc 02 "DTO types" and "MCP server".
- A DTO change is an API change: edit the schema, then update the producer, the consumers (`apps/web/src/api/`, the widget's `showBodyResult.ts` parser) and doc 02 together.
- Commands: `pnpm --filter @solar/types typecheck`, `lint` (no tests: the schemas are exercised by the `apps/api` tests).

## Pitfalls

- Never export a schema from the main entry: the site and the widget would bundle it. Type exports only there (`export type`).
- `Body` and `BodyDto` have the same fields for now, so TypeScript accepts one for the other: always go through the mapper of the boundary (`apps/api/src/routes/bodies/bodies.mappers.ts`, `apps/web/src/api/mappers.ts`). The MCP tools do not have one yet.
