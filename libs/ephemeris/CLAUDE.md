# @solar/ephemeris — where the bodies are

Pure functions, no runtime API: the body tables (`src/data/`), planet positions from Keplerian elements, circular moons and Pluto, rotation, and the ISS from a TLE (parsing, J2 propagation, ecliptic frame, ground point). `computeBodyStates(date, issTle)` assembles the `Body[]` (English texts from `@solar/body-card`). Entry `src/index.ts`.

Overview for a newcomer: `README.md`.

- Formulas, conventions and test reference values: doc 02 "Algorithms" and "Unit tests". Every number and its source: doc 03 — a data change updates doc 03 in the same change.
- No fetch, no cache, no clock: the caller passes the date and the TLE (`snapshotTle()` is the committed fallback). Fetching the live TLE is `@solar/worker-kit`'s job.
- Commands: `pnpm --filter @solar/ephemeris test`, `lint`, `typecheck`.

## Folders (`src/`)

- `data/`: the body tables (`bodies.ts`, with `staticBody(id)`, the one lookup by id), the Keplerian elements, the TLE snapshot.
- `math/`: `angles.ts` (`DEG`, `RAD`, `mod360`, `normalize180`), `julian.ts`.
- `planets/`: `kepler.ts`.
- `iss/`: `tle.ts` (parsing, validation, snapshot), `circularOrbit.ts` (circular elements, J2 rates, Earth constants), `issOrbit.ts` (propagation), `issGroundPoint.ts`, `frames.ts`.
- `state.ts` (`computeBodyStates`) sits at the root with `index.ts`. Imports across folders go through `#src/...`; internal modules never import `index.ts`.

## Pitfalls

- The ISS orbit is equatorial in the TLE and ecliptic in the scene: go through `iss/frames.ts` (doc 02 step E).
- `data/issTle.ts` is a snapshot dated by its own epoch (line 1 of the TLE): refresh both lines together.
