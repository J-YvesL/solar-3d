# solar-3d

[![Site: online](https://img.shields.io/badge/site-online-brightgreen)](https://solar.jynfra.com)
[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React 18](https://img.shields.io/badge/React-18-087EA4?logo=react&logoColor=white)](https://react.dev)
[![Three.js 0.160](https://img.shields.io/badge/Three.js-0.160-black?logo=threedotjs&logoColor=white)](https://threejs.org)
[![Hono 4](https://img.shields.io/badge/Hono-4-E36002?logo=hono&logoColor=white)](https://hono.dev)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com)
[![Model Context Protocol](https://img.shields.io/badge/MCP-server-black?logo=modelcontextprotocol&logoColor=white)](https://modelcontextprotocol.io)
[![Node 24](https://img.shields.io/badge/Node-24-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![pnpm 12](https://img.shields.io/badge/pnpm-12-F69220?logo=pnpm&logoColor=white)](https://pnpm.io)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

An interactive 3D model of the solar system, rendered in the browser with Three.js.
Body positions are **real**: a small Hono API (a Cloudflare Worker) computes where each planet and moon
actually is on its orbit (from Keplerian elements) for the current date, and the
frontend animates everything forward from there.

- Full-window sky with the Milky Way at its real orientation, a glowing Sun, and the 8 planets on their real current orbital positions.
- Click a planet to fly the camera to it: its major moons appear and an info panel shows facts about the body.
- Responsive focused view (3D on one half, info card on the other), continuous animation, real textures.
- Fully standalone — all textures are committed to the repo; the site only calls its own origin.
- Usable from AI agents: an MCP server shows any body in a 3D widget inside Claude, and tells where the ISS is.

## Use it from Claude (MCP)

The Worker serves an MCP server at `https://solar.jynfra.com/mcp` (public, read-only, no authentication).

- **Claude web / Desktop**: Settings → Connectors → *Add custom connector*, URL `https://solar.jynfra.com/mcp`, then enable it in the conversation's tools menu.
- **Claude Code**: `claude mcp add --transport http solar https://solar.jynfra.com/mcp`

Tools:

| Tool | What it does |
|---|---|
| `show_body` | Shows a body (Sun, planets, Pluto, moons, ISS) in 5 languages: a widget with the body in 3D next to its info card, the same as on the site. Clicking a moon switches the widget to it. Hosts without MCP Apps (e.g. Claude Code) get the card as text. |
| `where_is_iss` | Returns the ISS ground point (latitude, longitude, altitude, speed) from its latest TLE; the agent names the country or ocean below it. Hosts with MCP Apps show a world map with the ISS and its ground track, followed live. |

Try: *"Where is the ISS right now?"*, *"Show me Saturn"*.

## Screenshots

![The Sun and the inner planets on their orbits, Jupiter on the right, in front of the Milky Way](docs/screenshot.png)

![Saturn, its rings and some of its moons next to its info card, with Neptune and the Milky Way behind](docs/screenshot-saturn.png)

## Quick start

Node 24 and the pnpm version pinned in [package.json](package.json) (`./setup.sh` installs both).

```bash
pnpm install
pnpm download-textures   # one-shot: downloads the missing originals and writes apps/web/public/textures
pnpm dev                 # API on :3001, MCP on :3002 (/mcp, /mcp/preview), site on :5173 (proxies /api → 3001)
```

Open http://localhost:5173.

## Deploy (Cloudflare Workers)

```bash
pnpm exec wrangler login   # once
pnpm run deploy          # checks, builds the site and the MCP widget, deploys both Workers
```

The deploy is manual and refuses to send anything unless the git tree is clean, the branch is `master`,
format, lint, types and tests pass, and the built site holds only expected files
([doc 01](docs/01-architecture.md#deployment-cloudflare-workers)).

Two Workers share https://solar.jynfra.com (the only public URL — `workers.dev` is disabled): the API
Worker serves the built site as static assets and the API on `/api/*`
([apps/api/wrangler.jsonc](apps/api/wrangler.jsonc)); the MCP Worker is routed on `/mcp*`
([apps/mcp/wrangler.jsonc](apps/mcp/wrangler.jsonc)). Both use the same `TLE_CACHE` KV namespace.

## Scripts

```bash
pnpm test        # vitest, all packages
pnpm lint        # eslint, all packages
pnpm typecheck   # tsc --noEmit, all packages
pnpm clean       # remove node_modules, builds, generated files and caches, then pnpm install
```

## Project layout

An app is deployed, a lib is only a dependency. Each module has its own README: what it does, how it works, how it is organised.

| Path | Package | Contents |
|---|---|---|
| [`apps/web`](apps/web/README.md) | `@solar/web` | The site: Vite + React + Three.js (layers: domain / three / api / react) |
| [`apps/api`](apps/api/README.md) | `@solar/api` | API Worker (Hono): `/api/bodies`, `/api/health`, `/api/openapi.json`, serves the site |
| [`apps/mcp`](apps/mcp/README.md) | `@solar/mcp` | MCP Worker (Hono): MCP server `/mcp` and its 3D widget |
| [`libs/types`](libs/types/README.md) | `@solar/types` | Shared types: models and DTOs, with the zod schemas of the DTOs |
| [`libs/body-card`](libs/body-card/README.md) | `@solar/body-card` | Everything a body's card says (texts, translations, card content) + the React card |
| [`libs/scene3d`](libs/scene3d/README.md) | `@solar/scene3d` | Three.js building blocks of the site and the widget |
| [`libs/ephemeris`](libs/ephemeris/README.md) | `@solar/ephemeris` | Where the bodies are: Kepler, rotation, ISS TLE propagation, body tables |
| [`libs/worker-kit`](libs/worker-kit/README.md) | `@solar/worker-kit` | Runtime pieces of both Workers: logger, rate limit, ISS TLE source |

The full written specification lives in [docs/](docs/).

## Attribution

Textures: Solar System Scope (CC BY 4.0) — https://www.solarsystemscope.com/textures/
(Earth's cloud map is reworked from theirs: `docs/08-assets-textures.md`)

Pluto & Charon maps (S28): New-Horizons-based community texture maps —
*Pluto Texture Map (Fixed Blur Unmaped Areas)* by 4stron4omi4 and
*Charon Texture Map Mixed* by bob3studios (DeviantArt). Underlying imagery: NASA/JHUAPL/SwRI.
