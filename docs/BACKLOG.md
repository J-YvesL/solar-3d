# BACKLOG

## Status

Version **2.5.0**. Stories S1–S29 are done; no story is open in this file yet.

| Range | Version | Content |
|---|---|---|
| S1–S16 | v1 | Monorepo, Kepler API, scene, focus/zoom, info panel, textures, night lights, Earth meridian focus, real seasons |
| S17–S29 | v2–v2.2 | Moon size fix, terminator fix, i18n (S19–S20), nav bar + URL routing (S21), footer (S22), ISS from TLE + GLB model (S23–S24), StrictMode re-focus (S25), hitboxes (S26), ISS geolocation fix — ecliptic frame, J2 precession, TLE fallback source (S27), Pluto + Charon (S28), Earth clouds (S29) |

Since S29, outside the story numbering: Cloudflare Workers deployment (single Worker, custom domain `solar.jynfra.com`, KV TLE cache), the move of the apps under `packages/` (since split into `apps/` and `libs/`, doc 01), and the MCP server for AI agents — `/mcp` with the tools `show_body` (MCP Apps widget: 3D view + info panel) and `where_is_iss`, the `@solar/shared` text/three/react entries shared by the site and the widget (since replaced by `@solar/body-card` and `@solar/scene3d`), per-IP rate limits on `/api` and `/mcp` (docs 01, 02, 04).

Version 2.4.0 (doc 05): wider planet orbits, a procedural animated Sun with light shafts, drifting and deforming Earth clouds, a procedural Milky Way at its real orientation with soft stars, and antialiasing on the site. Version 2.4.1 only updates dependencies (security fixes in the development tools); 2.4.2 lets Cloudflare compress the widget for 2025 MCP clients; 2.4.3 keeps the Sun's light shafts still when the camera moves and upgrades the development tools.

Version 2.5.0 follows a security audit: rate limit of IPv6 clients by /64 network, MCP subscriptions refused, stricter checks of the ISS TLE, HSTS and a tighter CSP, no long cache on `/assets/*`, checks before a deploy, pinned pnpm and hashed texture downloads (docs 01, 02, 08). It also sorts the code of the apps and libs into folders, generates an OpenAPI document of the API and moves to TypeScript 6.

The original story texts and acceptance criteria of S1–S29 are in git history (tag `v1.0`, files `docs/BACKLOG.v1.archive.md` and `docs/BACKLOG.v2.archive.md`).

## Working with stories

- Stories are numbered from **S30** onward and listed below, in the order they are planned.
- Each story names the docs it touches and its acceptance criteria; the commit message is `feat: s<n> <summary>` (doc 07).
- Each story leaves the repo runnable (`pnpm dev`) and meets the definition of done (doc 07).
- The numbered docs are updated in the same change when a story alters behavior, data or architecture.

---

<!-- next story goes here (S30) -->
