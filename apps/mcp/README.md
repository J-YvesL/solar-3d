# @solar/mcp

[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Model Context Protocol](https://img.shields.io/badge/MCP-server-black?logo=modelcontextprotocol&logoColor=white)](https://modelcontextprotocol.io)
[![Hono 4](https://img.shields.io/badge/Hono-4-E36002?logo=hono&logoColor=white)](https://hono.dev)
[![React 18](https://img.shields.io/badge/React-18-087EA4?logo=react&logoColor=white)](https://react.dev)
[![Three.js 0.160](https://img.shields.io/badge/Three.js-0.160-black?logo=threedotjs&logoColor=white)](https://threejs.org)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com)
[![Vitest 4](https://img.shields.io/badge/tested_with-Vitest_4-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](../../LICENSE)

Lets an AI agent show a body of the solar system, or find where the ISS is, through the [Model Context Protocol](https://modelcontextprotocol.io). It is a small [Hono](https://hono.dev) app deployed as a Cloudflare Worker on `solar.jynfra.com/mcp`, with the widgets that compatible hosts display (MCP Apps).

## What it does

| Tool | Input | Answer | Widget |
|---|---|---|---|
| `show_body` | `bodyId`, `lang?`, `date?` | The info card of the Sun, a planet, Pluto, a main moon or the ISS | The body in 3D next to its card |
| `where_is_iss` | `date?` | The point on Earth below the ISS, its altitude and speed | A world map with the ISS and its ground track |

`date` is an ISO 8601 instant (default: now). `lang` is `en`, `fr`, `es`, `it` or `de` (default: `en`). Each answer is both plain text and structured data.

```bash
curl http://localhost:3002/mcp \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"show_body","arguments":{"bodyId":"europa","date":"2026-01-01T00:00:00Z"}}}'
```

The first text block of the result:

```text
Europa — moon
An icy moon hiding a global liquid-water ocean beneath its frozen shell — a prime target in the search for life.
Composition: Water-ice crust over a salty ocean; silicate mantle, iron core
Radius: 1 561 km
Orbital period: 4 days
Day length (rotation): 3.6 days
Distance from Jupiter: 671 100 km
Europa's hidden ocean may hold twice as much water as all of Earth's oceans.
```

## How it works

![The agent's tools/call goes through the Worker's checks, a new McpServer and the tool handler, which calls the libs worker-kit, ephemeris and body-card; the answer returns as text and data. A host with MCP Apps also reads the widget's HTML from a ui:// resource, shows it in a sandboxed iframe and passes it the tool input and result. That HTML is built beforehand from widget/src and embedded in the Worker](architecture.svg)

- **No session.** Each request gets its own `McpServer`. Clients speaking protocol 2026-07-28 or 2025-11-25 are both served.
- **Tools compute nothing themselves.** They call the same libs as [`apps/api`](../api), so the agent and the site give the same positions and texts.
- **A widget is one HTML file** with its script and styles, embedded in the Worker. It may only reach the server's own origin, where it loads textures and models (in production, the site's static files).
- **The widget is a bonus.** A host without MCP Apps uses the text.

## How it is organised

```
src/                        # the Worker
├── worker.ts               # entry in production (Cloudflare)
├── dev.ts                  # entry in development (Node, port 3002)
├── app.ts                  # builds the app: /mcp
├── server/                 # checks on the request, then one McpServer per request
├── tools/
│   ├── index.ts            # registers the tools
│   ├── showBody/           # show_body: description, schema, handler, mapper, text
│   └── whereIsIss/         # where_is_iss: same files
├── resources/              # the ui:// resources that serve the widgets
├── utils/                  # rate limit, body size and batches, JSON replies
└── test/                   # tests of /mcp through the app
widget/                     # the widgets (React), built apart from the Worker
├── widgets.json            # the list of widgets
└── src/
    ├── shared/             # link with the host, footer, status line
    ├── body-viewer/        # show_body; scene/ holds the Three.js code
    └── iss-map/            # where_is_iss (SVG map)
preview/                    # fake MCP Apps host, in development only
scripts/                    # build the widgets, then embed them in src/resources/
```

To add a tool:

1. Create `src/tools/<name>/` with its description (`<name>.tool.ts`), input schema and handler; the output schema goes in [`libs/types`](../../libs/types).
2. Register it in `src/tools/index.ts`.
3. Test it over the protocol in `src/test/`.

[`CLAUDE.md`](CLAUDE.md) gives the full file list, and the steps to add a widget.

## Run it

From the repo root, after `pnpm install`:

```bash
pnpm --filter @solar/mcp build:widget   # builds the widgets (and the site's ISS models)
pnpm --filter @solar/mcp dev            # http://127.0.0.1:3002/mcp, no external request
pnpm --filter @solar/mcp dev:online     # same, but fetches fresh ISS data
pnpm --filter @solar/mcp test
```

Without `build:widget`, the widgets are placeholder pages; the tools still work.

To try them:

- **In a browser**: <http://127.0.0.1:3002/mcp/preview> calls a tool and shows its widget as a host would. Add `?tool=where_is_iss` for the map.
- **In Claude Code**: `claude mcp add --transport http solar-local http://127.0.0.1:3002/mcp` (tools answer in text).

Claude web and Desktop connectors are called from Anthropic's servers, so they cannot reach your machine. The server also refuses any host name other than `localhost` and `solar.jynfra.com`, a tunnel's included.

Deployment is done from the root, for both Workers at once: `pnpm run deploy`.

## Learn more

- [MCP server: tools, resources, checks, rate limits, preview](../../docs/02-backend-spec.md#mcp-server-mcp)
- [Widgets: code and behavior](../../docs/04-frontend-architecture.md#mcp-widget)
- [Architecture and deployment](../../docs/01-architecture.md)
- [Rules for changing this code](CLAUDE.md)
