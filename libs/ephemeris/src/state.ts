import type { BodyDto, BodyInfo } from "@solar/contracts";
import { bodyInfo } from "@solar/body-card";
import { BODIES, type StaticBody } from "./data/bodies";
import { type PlanetId } from "./data/keplerianElements";
import { daysSinceJ2000 } from "./julian";
import { equatorialToEcliptic } from "./frames";
import { mod360, planetOrbitalAngle } from "./kepler";
import { snapshotTle, type ParsedTle } from "./tle";
import { propagateIss } from "./issOrbit";

// Earth's obliquity, which is its axial tilt (doc 03 table): the equatorial→ecliptic
// rotation angle used to place the ISS orbit plane in the scene's ecliptic frame.
const EARTH_OBLIQUITY_DEG = earthAxialTiltDeg();

function earthAxialTiltDeg(): number {
  const earth = BODIES.find((b) => b.id === "earth");
  if (earth === undefined) throw new Error("Earth is missing from BODIES");
  return earth.axialTiltDeg;
}

/**
 * Assemble the full BodyDto array for 32 bodies at the given date.
 * `issTle` places the ISS (the committed snapshot by default); the Workers fetch the live
 * one through @solar/worker-kit.
 */
export function computeBodyStates(date: Date, issTle: ParsedTle = snapshotTle()): BodyDto[] {
  const deltaDays = daysSinceJ2000(date);
  const regularBodies = BODIES.filter((b) => b.type !== "satellite").map((body) =>
    regularBodyState(body, date, deltaDays),
  );
  return [...regularBodies, issState(date, issTle)];
}

/** The English texts of a body; every body has them (doc 03). */
function infoOf(id: string): BodyInfo {
  const info = bodyInfo[id];
  if (info === undefined) throw new Error(`Missing info for body: ${id}`);
  return info;
}

/** A body of the static table (all but the ISS) at `date`, `deltaDays` after J2000. */
function regularBodyState(body: StaticBody, date: Date, deltaDays: number): BodyDto {
  let orbitalAngleDeg: number | null = null;
  if (body.type === "planet") {
    orbitalAngleDeg = planetOrbitalAngle(body.id as PlanetId, date);
  } else if (body.type === "moon" || body.type === "dwarfPlanet") {
    // Formula C: circular uniform motion from doc 02. Pluto (dwarfPlanet, S28)
    // uses it too — its eccentricity (0.244) exceeds the Kepler solver's validity.
    const L0 = body.meanLongitudeAtJ2000Deg ?? 0;
    const period = body.orbitalPeriodDays ?? 1;
    orbitalAngleDeg = mod360(L0 + (360 * deltaDays) / period);
  }

  // Formula D: rotation angle — anchored to the real J2000 orientation (doc 03 Table 5)
  const rotationAngleDeg = mod360(
    body.rotationAtJ2000Deg + (360 * deltaDays * 24) / body.rotationPeriodHours,
  );

  return {
    id: body.id,
    name: body.name,
    type: body.type,
    parentId: body.parentId,
    radiusKm: body.radiusKm,
    rotationPeriodHours: body.rotationPeriodHours,
    axialTiltDeg: body.axialTiltDeg,
    poleEclipticLonDeg: body.poleEclipticLonDeg,
    color: body.color,
    semiMajorAxisKm: body.semiMajorAxisKm,
    eccentricity: body.eccentricity,
    inclinationDeg: body.inclinationDeg,
    nodeLonDeg: null,
    orbitalPeriodDays: body.orbitalPeriodDays,
    orbitalAngleDeg,
    rotationAngleDeg,
    info: infoOf(body.id),
  };
}

/**
 * The ISS at `date` from a TLE (doc 02 step E): argument of latitude and J2-precessing node
 * propagated from the TLE epoch, then the equatorial elements turned into the scene's
 * ecliptic frame. It keeps the same face toward Earth (LVLH): it turns once per orbit.
 */
function issState(date: Date, tle: ParsedTle): BodyDto {
  const orbit = propagateIss(tle, date);
  const ecliptic = equatorialToEcliptic(
    orbit.inclinationDeg,
    orbit.raanDeg,
    orbit.argLatDeg,
    EARTH_OBLIQUITY_DEG,
  );
  const issStatic = BODIES.find((b) => b.id === "iss");
  if (issStatic === undefined) throw new Error("ISS static body missing from BODIES");

  return {
    id: "iss",
    name: issStatic.name,
    type: "satellite",
    parentId: issStatic.parentId,
    radiusKm: issStatic.radiusKm,
    rotationPeriodHours: orbit.orbitalPeriodDays * 24,
    axialTiltDeg: 0,
    poleEclipticLonDeg: 0,
    color: issStatic.color,
    semiMajorAxisKm: orbit.semiMajorAxisKm,
    eccentricity: 0,
    inclinationDeg: ecliptic.inclinationDeg,
    nodeLonDeg: ecliptic.nodeLonDeg,
    orbitalPeriodDays: orbit.orbitalPeriodDays,
    orbitalAngleDeg: ecliptic.argLatDeg,
    rotationAngleDeg: ecliptic.argLatDeg,
    info: infoOf("iss"),
  };
}
