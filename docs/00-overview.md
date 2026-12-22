# 00 — Project Overview

## What the project is

**Solar System 3D** is an interactive 3D model of the solar system rendered in the browser with Three.js. Body positions are **real**: a small backend API computes where each planet and moon actually is on its orbit at the requested instant (default: now), and the frontend animates everything forward from there in real time.

One screen, with lightweight path routing:

- A full-window black canvas with a dim sky: stars and the Milky Way at its real orientation.
- The Sun glowing at the center, the 8 planets and Pluto on their visible orbit lines.
- Click a body → the camera flies to it, its moons appear orbiting around it, and an information panel shows facts about the body.
- A top navigation bar jumps straight to the Sun, any planet or Pluto; the URL mirrors the focused body (`/earth`, `/mars`, …) with working deep links and browser back/forward.

The same data is also reachable by AI agents: an **MCP server** on `/mcp` gives Claude (web, Desktop, Code) two tools — `show_body`, which shows a body's card in a widget with a 3D view of the body, and `where_is_iss`, which returns the ISS ground point so the agent can say which country or ocean it is flying over, with a world map widget that follows the ISS live (doc 02).

The project is a pnpm monorepo of three apps (the site, the API Worker, the MCP Worker with its widget) and five libs, deployed as two Cloudflare Workers on `solar.jynfra.com` (doc 01).

## Current features

| # | Feature |
|---|---------|
| F1 | Full-window Three.js canvas, black background, dim stars and Milky Way |
| F2 | Sun at center, emissive and glowing (bloom) |
| F3 | Planets placed at their **real current position** on their orbit (angle from the API) |
| F4 | Orbit lines drawn for every planet |
| F5 | Sizes and distances **not to scale**, but relative proportions remain visible (Jupiter clearly bigger than Earth, Neptune clearly farther than Mars) |
| F6 | Day/night shading: the Sun-facing side of each body is lit, the far side is dark (real-time point light, no shadow maps) |
| F7 | Real textures: Earth shows its continents, Jupiter its bands and Great Red Spot, Saturn its rings |
| F8 | Continuous animation in **real time**: bodies advance on their orbits and spin on their axes at their true rates (1 simulated day = 1 real day) |
| F9 | Click a body → animated camera zoom; the focused view shows the body and its moons on one half of the screen, an info panel (composition, orbital period, etc.) on the other half |
| F10 | Responsive: on desktop the focused view splits left (3D) / right (panel); on mobile/portrait it splits top (3D) / bottom (panel) |
| F11 | Exit focus with Escape, a Back button, or by clicking empty space |
| F12 | Standalone frontend: all assets (textures, models) are committed in the repo; the frontend calls only its own origin. The backend's single external call is the 24 h-cached ISS TLE with a committed fallback (doc 02) — the app stays fully functional offline |
| F13 | City lights: Earth's night hemisphere shows the lights of major cities, fading out across the day/night terminator |
| F14 | Clicking Earth aims the camera at the visitor's own timezone meridian, so their region faces the camera |
| F15 | Real seasons: each body's spin axis leans toward its true ecliptic direction, so solstices and equinoxes happen at the right dates |
| F16 | i18n: UI labels and body content follow the browser language in en/fr/es/it/de, falling back to English (doc 09) |
| F17 | Top navigation bar (Sun + 8 planets + Pluto, system order, badge colors) and per-body URLs for all 32 bodies, with deep links and browser back/forward |
| F18 | Footer: app version (from `package.json`), the credit "Made by Jynfra with ❤️" linking to jynfra.com, and the texture attribution |
| F19 | The ISS: real orbit computed from a live TLE (fetched by the backend, cached 24 h, committed fallback), clickable with info panel and `/iss` URL, rendered with a low-poly 3D model |
| F20 | Pluto as a **dwarf planet** with its moon Charon: orbits beyond Neptune, nav-bar entry, localized "dwarf planet" badge, `/pluto` URL, dedicated textures |
| F21 | Earth cloud layer: a translucent cloud sphere above Earth's surface, whose clouds slowly drift and change shape |
| F22 | MCP server on `/mcp` (spec 2026-07-28, 2025-11-25 fallback, stateless, no authentication, per-IP rate limit): tools `show_body` and `where_is_iss` (doc 02) |
| F23 | MCP Apps widget for `show_body`: the body in 3D (same rendering as the site) next to the same info panel, host theme and fullscreen, moons clickable to switch body in place; hosts without MCP Apps get the same card as text (docs 02, 04) |

## Current scope and simplifications

What the project does **not** do today — documented so the behavior is unsurprising, not as a constraint on future work:

- No eclipses / cast shadows (no shadow maps); the point-light terminator provides day/night.
- Bodies: Sun, 8 planets, 1 dwarf planet (Pluto), 21 moons, 1 artificial satellite (ISS). No asteroid belt, comets, other dwarf planets or spacecraft.
- Orbits are **drawn** as circles (the *position* on the orbit is real for planets; moons use a circular approximation).
- No time-travel UI (date picker, speed slider); simulated time runs at real-time rate. The API accepts `?date=` (used in tests).
- No server-side rendering, no database, no authentication (the site, the API and the MCP server are public and read-only).
- The widget shows one body; it has no navigation bar — a body asked in the conversation opens a new widget, and only the moons of the shown body are clickable.
- No language picker UI and no language persistence; the locale follows the browser language (doc 09).

## The two view modes

*(A slim navigation bar overlays the top edge in both views — omitted from the diagrams below; see doc 06.)*

### System view (initial)

```
┌────────────────────────────────────────────────────────────┐
│ ·    ·       ·          ·        ·      ·          ·     · │
│   ·      ╭───────────────────────────────╮    ·           │
│      ╭───┤        (orbit circles)        ├───╮      ·     │
│  ·  ╱    ╰───────────────────────────────╯    ╲           │
│    │   ○ mercury  ◍ venus    ☀ SUN   ◍ earth   │  ·       │
│  · ╲          ◍ mars      (glowing)           ╱        ·  │
│     ╰───╮   ◯ jupiter   ◯ saturn(rings)  ╭───╯            │
│  ·      ╰────────────────────────────────╯   ·        ·   │
│ ·     ·        ·     ◌ uranus   ◌ neptune       ·         │
└────────────────────────────────────────────────────────────┘
  OrbitControls: drag to rotate, wheel/pinch to zoom
```

### Focused view — desktop (≥ 769 px wide, landscape)

```
┌──────────────────────────────┬─────────────────────────────┐
│ ·        ·         ·         │  ┌───────────────────────┐  │
│       io ○                   │  │  JUPITER               │  │
│   ╭────────╮    ○ europa     │  │  Gas giant             │  │
│   │        │                 │  │  ─────────────────     │  │
│   │ JUPITER│  ○ ganymede     │  │  Composition: H, He…   │  │
│   │  (lit  │                 │  │  Year: 4 333 days      │  │
│   │  side) │     ○ callisto  │  │  Day: 9.9 hours        │  │
│   ╰────────╯                 │  │  Moons: Io, Europa…    │  │
│ ·       ·          ·         │  │  Fun fact: …           │  │
│  [← Back]                    │  └───────────────────────┘  │
└──────────────────────────────┴─────────────────────────────┘
        left half: 3D                right half: React panel
```

### Focused view — mobile (≤ 768 px wide, or portrait)

```
┌─────────────────────────┐
│ ·     ○ io        ·     │
│   ╭────────╮            │
│   │JUPITER │ ○ europa   │   top half: 3D
│   ╰────────╯            │
│ · ○ ganymede  ·         │
│  [← Back]               │
├─────────────────────────┤
│ ┌─────────────────────┐ │
│ │ JUPITER             │ │
│ │ Gas giant           │ │   bottom half: React panel
│ │ Composition: H, He… │ │   (scrollable)
│ │ Year: 4 333 days    │ │
│ └─────────────────────┘ │
└─────────────────────────┘
```

## Glossary

| Term | Meaning in this project |
|------|------------------------|
| **Body** | Any rendered celestial object: the Sun, a planet, a dwarf planet, a moon, or a satellite. 32 in total (1 sun + 8 planets + 1 dwarf planet + 21 moons + 1 satellite, the ISS). |
| **Ecliptic** | The plane of Earth's orbit. The 3D world's XZ plane (`y = 0`) represents the ecliptic; orbital inclinations are tilts relative to it. |
| **Epoch / J2000** | The reference instant for orbital data: 2000-01-01 12:00 TT, Julian Date 2451545.0. Orbital elements are given at J2000 plus per-century drift rates. |
| **Keplerian elements** | The 6 numbers describing an orbit: semi-major axis `a`, eccentricity `e`, inclination `I`, mean longitude `L`, longitude of perihelion `ϖ`, longitude of ascending node `Ω`. |
| **Mean anomaly (M)** | A fictitious angle that grows uniformly with time: `M = L − ϖ`. Input to Kepler's equation. |
| **Eccentric anomaly (E)** | Intermediate angle, solution of Kepler's equation `E − e·sin(E) = M`. |
| **True anomaly (ν)** | The real angle between perihelion and the body, seen from the Sun. Derived from `E`. |
| **Orbital angle** | The API's output value: the body's angular position on its orbit, `0–360°`, measured counter-clockwise (seen from +Y) from the reference direction +X. For planets, `(ϖ + ν) mod 360`. |
| **Rotation angle** | The body's spin orientation around its own axis, `0–360°`. Anchored to the real orientation at J2000 (doc 03 Table 5) so the day/night terminator is physically correct; minor moons use phase 0 (deterministic). |
| **Axial tilt** | Angle between the body's spin axis and the perpendicular to the ecliptic. Earth ≈ 23.4°, Uranus ≈ 98°. The *direction* the axis leans toward is the spin-pole azimuth (doc 03 Table 6) — it sets when solstices and equinoxes happen. |
| **Display units** | Three.js world units after applying the scaling formulas of doc 05. Not kilometers. |
| **System view / Focused view** | The two UI modes described above. |
| **MCP** | Model Context Protocol: how an AI agent's host (Claude) discovers and calls the server's **tools** and reads its **resources**. Here over HTTP on `/mcp`. |
| **MCP Apps / widget** | MCP extension (`io.modelcontextprotocol/ui`) letting a tool declare an HTML page (`ui://` resource) that the host renders in a sandboxed iframe next to the tool result. The project's widget is `body-viewer.html`, built from `apps/mcp/widget/src/`. |
| **CSP** | Content Security Policy: the rules the host applies to the widget's iframe (which origins it may load from, no `eval`, no WebAssembly). The widget's resource declares the one origin it needs, the server's own, for textures and the ISS model. |

## Document map

| Doc | Contents |
|-----|----------|
| [01-architecture.md](01-architecture.md) | Monorepo layout, packages, tooling, ports, deployment, data flow, web and agent access paths |
| [02-backend-spec.md](02-backend-spec.md) | API contract, DTO schema, MCP server (tools, widget resource, preview), rate limits, ephemeris algorithms (Kepler, TLE), backend tests |
| [03-astronomical-data.md](03-astronomical-data.md) | Numeric data (orbital elements, radii, colors) with sources, and the info-panel texts |
| [04-frontend-architecture.md](04-frontend-architecture.md) | Frontend layers (react / three / domain / api), SceneManager API, React ↔ Three bridge, MCP widget |
| [05-threejs-scene-spec.md](05-threejs-scene-spec.md) | Scaling formulas, lighting, materials, rings, clouds, sky, camera, animation |
| [06-interactions-ui-spec.md](06-interactions-ui-spec.md) | Picking, focus transitions, info panel, nav bar, URL routing, layout, edge cases |
| [07-coding-standards.md](07-coding-standards.md) | TypeScript/ESLint/Prettier conventions, tests, logging, git, definition of done |
| [08-assets-textures.md](08-assets-textures.md) | Texture and model sources, licenses, download script, loading |
| [09-i18n.md](09-i18n.md) | Locales, detection, UI strings (5 languages), localized body names, translation policy |
| [BACKLOG.md](BACKLOG.md) | Project history (stories S1–S29) and the place for upcoming work |
