# @solar/contracts — data shapes between the apps

Types only, no runtime code: a body as the libs compute and render it (`BodyDto`; the API describes its own response in `apps/api/src/schemas/`), what `show_body` returns and the widget renders (`ShowBodyResult`), the info-card content (`PanelContent`, `Fact`) and `Locale`. Entry `src/index.ts`; no dependencies.

- Fields and their meaning: doc 02 "DTO types" and "MCP server".
- A change here is a contract change: update the producer (`apps/api`, `apps/mcp` tools, `@solar/ephemeris`), the consumers (`apps/web/src/api/`, the widget's `showBodyResult.ts` parser) and doc 02 together.
- Commands: `pnpm --filter @solar/contracts typecheck`, `lint` (no tests: nothing to run).
