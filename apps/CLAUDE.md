# apps/

An app is deployed. It may depend on libs (`libs/CLAUDE.md`), never on another app. Code needed by two apps goes into a lib.

| App | Package | Deployed as | Uses |
|---|---|---|---|
| `web/` | `@solar/web` | static assets of the API Worker | contracts, body-card (+ `/react`), scene3d |
| `api/` | `@solar/api` | Worker `solar-3d`, custom domain `solar.jynfra.com` | contracts, body-card, ephemeris, worker-kit |
| `mcp/` | `@solar/mcp` | Worker `solar-3d-mcp`, route `solar.jynfra.com/mcp*` | contracts, body-card, ephemeris, worker-kit; its widget also scene3d and body-card `/react` |

How they fit together on one hostname (the `/mcp*` route wins over the custom domain, so the widget's assets share the MCP origin), deploy order and dev ports: doc 01, "Deployment" and "Ports & proxy".

Each app runs alone with `pnpm --filter @solar/<app> dev`; `pnpm dev` at the root runs all three.
