# @solar/ephemeris — where the bodies are

Pure functions, no runtime API: the body tables (`src/data/`), planet positions from Keplerian elements, circular moons and Pluto, rotation, and the ISS from a TLE (parsing, J2 propagation, ecliptic frame, ground point). `computeBodyStates(date, issTle)` assembles the `BodyDto[]` (English texts from `@solar/body-card`). Entry `src/index.ts`.

- Formulas, conventions and test reference values: doc 02 "Algorithms" and "Unit tests". Every number and its source: doc 03 — a data change updates doc 03 in the same change.
- No fetch, no cache, no clock: the caller passes the date and the TLE (`snapshotTle()` is the committed fallback). Fetching the live TLE is `@solar/worker-kit`'s job.
- Commands: `pnpm --filter @solar/ephemeris test`, `lint`, `typecheck`.

## Pitfalls

- The ISS orbit is equatorial in the TLE and ecliptic in the scene: go through `frames.ts` (doc 02 step E).
- `data/issTle.ts` is a dated snapshot: refresh it with its retrieval date in the comment.
