# @solar/web

[![Site: online](https://img.shields.io/badge/site-online-brightgreen)](https://solar.jynfra.com)
[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React 18](https://img.shields.io/badge/React-18-087EA4?logo=react&logoColor=white)](https://react.dev)
[![Three.js 0.160](https://img.shields.io/badge/Three.js-0.160-black?logo=threedotjs&logoColor=white)](https://threejs.org)
[![Vite 6](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Vitest 4](https://img.shields.io/badge/tested_with-Vitest_4-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](../../LICENSE)

The site of [solar.jynfra.com](https://solar.jynfra.com): the solar system in 3D, with each body where it really is now. A single-page app (Vite, React, Three.js), built into static files that the API Worker serves.

## What it does

| Feature | How |
|---|---|
| System view | The Sun, the planets and Pluto on their orbits; drag to turn, scroll or pinch to zoom |
| Focus on a body | Click it, or its name in the top bar: the camera flies to it and its info card opens |
| Moons and the ISS | Shown, and clickable, once their planet is focused |
| Going back | `Back`, `Escape` or a click on empty space go up one level: moon, planet, system |
| Links | Each body has its URL (`/saturn`, `/iss`) |
| Languages | English, French, Spanish, Italian and German, from the browser's language |

For example, `http://localhost:5173/saturn` opens straight on Saturn:

![Saturn, its rings and some of its moons next to its info card, with Neptune and the Milky Way behind](../../docs/screenshot-saturn.png)

## How it works

![At load, api/ reads the bodies from the API Worker, and react/ builds a model with domain/ for three/ to draw. On a click, three/ sends the body id to react/, which stores the selection, asks three/ to focus it, writes the URL in the address bar and shows the InfoPanel card of the body-card lib. three/ builds its scene with the scene3d lib.](architecture.svg)

- **React holds the selection.** The scene only reports what was clicked; `react/` decides, then tells the camera, the URL and the card. A click in the 3D view, the top bar and the browser's Back button all end up there.
- **One API call per page load.** The site reads `/api/bodies` once, then moves and spins the bodies itself, in real time.
- **The first frame waits for no image.** The scene starts with flat colors; textures and the ISS model arrive afterwards.
- **Layers are enforced by lint.** `domain/` imports no Three.js, React or `api/`; `three/` imports no React; `api/` imports neither.

## How it is organised

```
src/
├── main.tsx                 # entry: mounts <App />
├── api/                     # fetches /api/bodies, turns DTOs into bodies
├── domain/                  # pure logic, unit-tested
│   ├── bodies/              # body model, display sizes and orbit radii
│   ├── time/                # simulated clock, Earth facing the visitor
│   └── routes.ts            # URL <-> body id
├── three/
│   ├── SceneManager.ts      # what React talks to: renderer, loop, events
│   ├── scene/               # scene graph, progressive asset loading
│   ├── camera/              # animated focus and return
│   ├── picking/             # pointer -> body
│   └── effects/             # sun rays and bloom
└── react/
    ├── App.tsx              # assembles hooks and views
    ├── components/          # one folder per component, with its CSS
    ├── hooks/               # data, routing, layout, bridge to the scene
    └── styles/              # shared CSS
public/                      # textures and models, served as they are
assets-src/                  # original textures and ISS model
```

The card, its texts and the meshes come from [`@solar/body-card`](../../libs/body-card) and [`@solar/scene3d`](../../libs/scene3d), shared with the MCP widget: change them there.

To add a component:

1. Create `react/components/<Name>/<Name>.tsx` and `<name>.css`, and import the CSS from the component.
2. Render it in `react/App.tsx`.
3. Put its texts in the UI dictionaries of `@solar/body-card`, in all five languages.

## Run it

From the repo root, after `pnpm install`:

```bash
pnpm dev                               # API, MCP and site: http://localhost:5173
pnpm --filter @solar/web dev           # site only; it needs the API on port 3001
pnpm --filter @solar/web test
pnpm --filter @solar/web build         # writes dist/
pnpm --filter @solar/web build:models  # rebuilds the two ISS models (dev and build do it)
```

Deployment is done from the root: `pnpm run deploy`.

## Learn more

- [Front-end architecture](../../docs/04-frontend-architecture.md)
- [3D scene](../../docs/05-threejs-scene-spec.md)
- [Interactions and UI](../../docs/06-interactions-ui-spec.md)
- [Assets and textures](../../docs/08-assets-textures.md)
- [Rules for changing this code](CLAUDE.md)
