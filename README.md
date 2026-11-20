# solar-3d

An interactive 3D model of the solar system, rendered in the browser with Three.js.
Body positions are **real**: a small Hono API (a Cloudflare Worker) computes where each planet and moon
actually is on its orbit (from Keplerian elements) for the current date, and the
frontend animates everything forward from there.

- Full-window starfield, a glowing Sun, and the 8 planets on their real current orbital positions.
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
| `where_is_iss` | Returns the ISS ground point (latitude, longitude, altitude, speed) from its latest TLE; the agent names the country or ocean below it. |

Try: *"Where is the ISS right now?"*, *"Show me Saturn"*.

## Screenshot

![solar-3d screenshot](docs/screenshot.png)
<!-- Placeholder: capture the system view and save it as docs/screenshot.png -->

## Quick start

```bash
pnpm install
pnpm download-textures   # one-shot: downloads the 11 texture files into packages/frontend/public/textures
pnpm dev                 # backend on :3001 (API + /mcp), frontend on :5173 (proxies /api → 3001)
```

Open http://localhost:5173.

## Deploy (Cloudflare Workers)

```bash
pnpm exec wrangler login   # once
pnpm run deploy          # builds the MCP widget and the frontend, embeds the widget, then wrangler deploy
```

One Worker serves the built frontend as static assets, the API on `/api/*` and the MCP server on `/mcp`, at
https://solar.jynfra.com (the only public URL — `workers.dev` is disabled).
The descriptor is [wrangler.jsonc](wrangler.jsonc) at the repo root; the
`TLE_CACHE` KV namespace is provisioned automatically on the first deploy.

## Scripts

```bash
pnpm test        # vitest, all packages
pnpm lint        # eslint, all packages
pnpm typecheck   # tsc --noEmit, all packages
```

## Project layout

| Path | Package | Contents |
|---|---|---|
| `packages/shared` | `@solar/shared` | Code shared by the site and the MCP side: DTO types, texts, scene building blocks, info panel |
| `packages/backend` | `@solar/backend` | Hono API (Cloudflare Worker), `/api/bodies`, MCP server `/mcp`, Kepler/TLE ephemeris |
| `packages/frontend` | `@solar/frontend` | Vite + React + Three.js (layers: domain / three / api / react), and the MCP widget |

The full written specification lives in [docs/](docs/).

## Attribution

Textures: Solar System Scope (CC BY 4.0) — https://www.solarsystemscope.com/textures/

Pluto & Charon maps (S28): New-Horizons-based community texture maps —
*Pluto Texture Map (Fixed Blur Unmaped Areas)* by 4stron4omi4 and
*Charon Texture Map Mixed* by bob3studios (DeviantArt). Underlying imagery: NASA/JHUAPL/SwRI.
