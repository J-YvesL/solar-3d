# @solar/ephemeris

[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vitest 4](https://img.shields.io/badge/tested_with-Vitest_4-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](../../LICENSE)

Tells where the Sun, the planets, Pluto, their main moons and the ISS are at a given date. It is a lib of pure TypeScript functions, used by the API, the MCP server, its widget and [`@solar/worker-kit`](../worker-kit): a date and the orbit data of the ISS (a TLE) go in, the state of every body comes out.

## What it does

| Export                                     | What it gives                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------------- |
| `computeBodyStates(date, issTle)`          | The 32 bodies at that date: size, orbit, orbit angle, spin angle, English texts |
| `issGroundPoint`, `issGroundTrack`         | Where the ISS is above Earth, at one instant or along a time span               |
| `parseTle`, `issTleProblem`, `snapshotTle` | Read a TLE, check a fetched one, get the copy committed in the repo             |
| `BODIES`                                   | The static table of the 32 bodies                                               |

```ts
import { computeBodyStates, issGroundPoint, snapshotTle } from "@solar/ephemeris";

const date = new Date("2026-06-12T00:00:00Z");
const tle = snapshotTle(); // or parseTle(line1, line2) with a fresh TLE

const bodies = computeBodyStates(date, tle);
const mars = bodies.find((b) => b.id === "mars");
console.log(bodies.length, mars?.orbitalAngleDeg, mars?.rotationAngleDeg);
// 32 24.44326950532917 268.47711748443544

const { latitudeDeg, longitudeDeg, altitudeKm } = issGroundPoint(tle, date);
console.log(latitudeDeg, longitudeDeg, altitudeKm);
// -14.120697014372315 -102.73191271604628 419.12647528196976
```

## How it works

![computeBodyStates takes a date and an ISS TLE from the caller. Planets are placed with Kepler's equation, Pluto and the moons with uniform circular motion, the ISS with a circular orbit from the TLE and its J2 drift. A spin angle is added, the ISS orbit is turned to the ecliptic frame, and the result is assembled with the body tables and the texts of body-card into 32 bodies](architecture.svg)

- **Calculation only.** No clock, no network, no storage: the same inputs give the same result. Without a TLE, `computeBodyStates` uses the committed snapshot; [`@solar/worker-kit`](../worker-kit) fetches the live one.
- **Angles, not coordinates.** A body carries where it is on its orbit and how far it has turned, in degrees. Drawing it in space is the caller's job.
- **Simple models, with limits.** The planet elements are valid from 1800 to 2050. The ISS stays within about 1° of real trackers along its orbit with a TLE under two days old, and drifts as the TLE ages. The spin angles of Venus and Uranus are indicative only.
- **One ISS propagation.** The scene angles and the ground point start from the same computation, so they agree.

## How it is organised

```
src/
├── index.ts              # public exports
├── state.ts              # computeBodyStates: picks the model of each body
├── data/
│   ├── bodies.ts         # the table of the 32 bodies
│   ├── keplerianElements.ts  # JPL elements of the planets
│   └── issTle.ts         # the committed TLE snapshot
├── math/                 # angles, Julian dates
├── planets/kepler.ts     # Kepler's equation
└── iss/
    ├── tle.ts            # parsing and validation
    ├── circularOrbit.ts  # circular elements, J2 rates
    ├── issOrbit.ts       # propagation to a date
    ├── frames.ts         # equatorial → ecliptic
    └── issGroundPoint.ts # latitude, longitude, ground track
```

To add a moon:

1. Add its entry to `data/bodies.ts`; `computeBodyStates` then moves it on a circle.
2. Add its texts in [`@solar/body-card`](../body-card), in the five languages; without the English ones, `computeBodyStates` throws.
3. Record its numbers and their source in [doc 03](../../docs/03-astronomical-data.md), and update the tests that count the bodies.

## Commands

From the repo root, after `pnpm install`:

```bash
pnpm --filter @solar/ephemeris test
pnpm --filter @solar/ephemeris lint
pnpm --filter @solar/ephemeris typecheck
```

## Learn more

- [Algorithms and test reference values](../../docs/02-backend-spec.md)
- [Numbers, sources and accuracy notes](../../docs/03-astronomical-data.md)
- [Libs and their dependencies](../../docs/01-architecture.md)
- [Rules for changing this code](CLAUDE.md)
