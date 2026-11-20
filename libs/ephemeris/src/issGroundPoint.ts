import { BODIES } from "./data/bodies";
import { daysSinceJ2000 } from "./julian";
import { mod360 } from "./kepler";
import { propagateIss, type IssOrbitState } from "./issOrbit";
import { EARTH_EQUATORIAL_RADIUS_KM, type ParsedTle } from "./tle";

const DEG = Math.PI / 180;

/** Geographic point under the ISS and its orbital figures at one instant. */
export interface IssGroundPoint {
  /** Geocentric latitude, −90..90 (deg, north positive). */
  latitudeDeg: number;
  /** Longitude, −180..180 (deg, east positive). */
  longitudeDeg: number;
  /** Height above Earth's equatorial radius (km) — spherical Earth, so ± ~20 km vs the real altitude. */
  altitudeKm: number;
  /** Orbital speed (km/s). */
  speedKmS: number;
  orbitalPeriodMin: number;
}

/** Normalise an angle to −180..180 degrees. */
export function normalize180(deg: number): number {
  const m = mod360(deg);
  return m > 180 ? m - 360 : m;
}

const earth = BODIES.find((b) => b.id === "earth");
if (earth === undefined) throw new Error("Earth missing from BODIES");
const EARTH_ROTATION_AT_J2000_DEG = earth.rotationAtJ2000Deg;
const EARTH_SIDEREAL_DAY_HOURS = earth.rotationPeriodHours;

/**
 * Greenwich sidereal angle (deg): Earth's rotation phase, anchored on GMST at J2000
 * with the sidereal day (doc 03 Tables 2 and 5) — the same formula as Earth's
 * `rotationAngleDeg` in the scene (doc 02 step D).
 */
export function greenwichSiderealDeg(date: Date): number {
  return mod360(
    EARTH_ROTATION_AT_J2000_DEG + (360 * daysSinceJ2000(date) * 24) / EARTH_SIDEREAL_DAY_HOURS,
  );
}

/**
 * Latitude/longitude of the point under a circular orbit, from its equatorial
 * elements and the Greenwich sidereal angle:
 * φ = asin(sin i · sin u); α = Ω + atan2(cos i · sin u, cos u); λ = α − θ.
 */
export function subpoint(
  orbit: Pick<IssOrbitState, "inclinationDeg" | "raanDeg" | "argLatDeg">,
  siderealDeg: number,
): { latitudeDeg: number; longitudeDeg: number } {
  const i = orbit.inclinationDeg * DEG;
  const u = orbit.argLatDeg * DEG;
  const latitudeDeg = Math.asin(Math.sin(i) * Math.sin(u)) / DEG;
  const rightAscensionDeg =
    orbit.raanDeg + Math.atan2(Math.cos(i) * Math.sin(u), Math.cos(u)) / DEG;
  return { latitudeDeg, longitudeDeg: normalize180(rightAscensionDeg - siderealDeg) };
}

/** Where the ISS is above Earth at `date`, from a TLE (circular model + J2, no drag). */
export function issGroundPoint(tle: ParsedTle, date: Date): IssGroundPoint {
  const orbit = propagateIss(tle, date);
  const periodS = orbit.orbitalPeriodDays * 86_400;
  return {
    ...subpoint(orbit, greenwichSiderealDeg(date)),
    altitudeKm: orbit.semiMajorAxisKm - EARTH_EQUATORIAL_RADIUS_KM,
    speedKmS: (2 * Math.PI * orbit.semiMajorAxisKm) / periodS,
    orbitalPeriodMin: orbit.orbitalPeriodDays * 1440,
  };
}

/** One point of the ISS ground track. */
export interface GroundTrackPoint {
  /** Milliseconds since the Unix epoch. */
  timeMs: number;
  latitudeDeg: number;
  longitudeDeg: number;
}

/**
 * The ISS ground track from `fromMs` to `toMs` (inclusive), one point every `stepMs`: the
 * line the MCP map widget draws. Longitudes stay in −180..180, so the line jumps at the
 * antimeridian; the caller splits it there.
 */
export function issGroundTrack(
  tle: ParsedTle,
  fromMs: number,
  toMs: number,
  stepMs: number,
): GroundTrackPoint[] {
  if (!(stepMs > 0) || toMs < fromMs) return [];
  const points: GroundTrackPoint[] = [];
  for (let t = fromMs; t <= toMs; t += stepMs) {
    const date = new Date(t);
    points.push({ timeMs: t, ...subpoint(propagateIss(tle, date), greenwichSiderealDeg(date)) });
  }
  return points;
}
