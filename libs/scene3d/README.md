# @solar/scene3d

[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Three.js 0.160](https://img.shields.io/badge/Three.js-0.160-black?logo=threedotjs&logoColor=white)](https://threejs.org)
[![Vitest 4](https://img.shields.io/badge/tested_with-Vitest_4-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](../../LICENSE)

The [Three.js](https://threejs.org) building blocks of solar-3d: bodies, Sun, sky and asset loaders. The site and the MCP widget both use them, so a body looks the same in both.

## What it does

| To draw or load | Exports |
|---|---|
| A body and how it is oriented | `createOrbitFrame`, `setOrbitPosition`, `createTiltGroup`, `spinRadians`, `createBodyObject`, `decorateBody` |
| The Sun and its light | `createSunMesh`, `createSunHalo`, `createSunLights` |
| The Milky Way and the stars | `createSky` |
| Textures and the ISS model | `preloadTextures`, `textureNamesFor`, `preloadModels`, `preloadSandboxedModels`, `prepareSatelliteGltf` |
| Textures that arrive after the scene | `createTextureSlots`, `loadTextureImage`, `setTextureImage` |
| Effects and cleanup | `AnimationTime`, `timeUniform`, `disposeObject` |

Saturn, tilted and turned as it is, with its rings:

```ts
import * as THREE from "three";
import {
  AnimationTime,
  createBodyObject,
  createTiltGroup,
  decorateBody,
  preloadTextures,
  spinRadians,
  textureNamesFor,
} from "@solar/scene3d";

const saturn = {
  id: "saturn",
  type: "planet" as const,
  color: "#E3D1A8",
  displayRadius: 1, // size in the scene, chosen by the app
  axialTiltDeg: 26.73,
  poleEclipticLonDeg: 79.53,
  inclinationDeg: 2.49,
  nodeLonDeg: null,
};

// Served by the app under /textures/. A missing file only logs a warning.
const textures = await preloadTextures({ only: textureNamesFor(saturn.id) });

const tiltGroup = createTiltGroup(saturn);
const sphere = createBodyObject(saturn, textures, new Map()); // no GLB model here
sphere.rotation.y = spinRadians(saturn, 120); // rotation angle in degrees
tiltGroup.add(sphere);
decorateBody(saturn, sphere, tiltGroup, textures, new AnimationTime()); // adds the rings
```

Add `tiltGroup` to a scene with `createSunLights()` and `createSky()` to see it.

## How it works

![The orbit plane holds the app's anchor, which holds the tilt group; the tilt group holds the body object, itself holding Earth's clouds, and Saturn's rings](architecture.svg)

- **The lib builds objects, the apps run them.** Camera, picking, orbit lines and render loop stay in each app. The site builds the whole system; the widget builds one body.
- **Effects have their own clock.** `AnimationTime` moves the clouds and the Sun's surface, apart from the simulated time. The app calls `tick()` every frame; it stands still when the user asks for reduced motion.
- **A missing asset is not an error.** The loaders log a warning; the body keeps its flat color, and the ISS stays a sphere. They take a `baseUrl` when the files are on another origin.
- **The sky needs no image.** Stars come from a fixed seed and the Milky Way is computed on the GPU, a tile per frame.

## How it is organised

```
src/
├── index.ts           # everything the lib exports
├── dispose.ts         # frees geometries, materials and their textures
├── body/              # body mesh, orientation, Saturn's rings, ISS model preparation
├── earth/             # clouds and night lights
├── sun/               # surface, halo, light
├── sky/               # Milky Way, stars, where the galaxy lies
├── effects/           # animation clock, shared GLSL
└── assets/            # texture names, texture and model loaders, placeholders
```

GLSL lives in `<name>.shaders.ts` files, next to the code that uses it.

To add a layer to a body:

1. Write its factory in the body's folder (`body/`, `earth/`, …).
2. Attach it in `decorateBody()` (`body/bodyObject.ts`): under the body object to spin with it, under the tilt group to only tilt. Both apps then show it.
3. If it needs a texture, declare it in `assets/textureNames.ts` (`TEXTURE_NAMES` and `textureNamesFor`).

## Commands

From the repo root, after `pnpm install`:

```bash
pnpm --filter @solar/scene3d test
pnpm --filter @solar/scene3d typecheck
pnpm --filter @solar/scene3d lint
```

There is no build step: the apps import the TypeScript source, and provide `three`.

## Learn more

- [What each block draws, and its numbers](../../docs/05-threejs-scene-spec.md)
- [Textures and models](../../docs/08-assets-textures.md)
- [How the site and the widget use it](../../docs/04-frontend-architecture.md)
- [Rules for changing this code](CLAUDE.md)
