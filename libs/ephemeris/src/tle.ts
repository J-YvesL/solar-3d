import { SNAPSHOT_LINE1, SNAPSHOT_LINE2 } from "./data/issTle";
export interface ParsedTle {
  epochDate: Date;
  inclination: number;  // deg
  raan: number;         // deg (right ascension of ascending node)
  eccentricity: number;
  argPerigee: number;   // deg
  meanAnomaly: number;  // deg
  meanMotion: number;   // rev/day
}

export interface CircularElements {
  orbitalPeriodDays: number;
  semiMajorAxisKm: number;
  u0: number;  // argument of latitude at TLE epoch (deg)
}

// Standard gravitational parameter for Earth (km³/s²)
const MU_KM3_S2 = 398_600.4418;
// Earth's second zonal harmonic and equatorial radius (doc 03) — for the J2
// nodal precession of the ISS orbit plane (≈ −5°/day).
const J2 = 1.08263e-3;
/** Earth's equatorial radius, WGS-84 (doc 03). */
export const EARTH_EQUATORIAL_RADIUS_KM = 6378.137;
const RE_KM = EARTH_EQUATORIAL_RADIUS_KM;
const DEG = Math.PI / 180;

/**
 * Parse a 2-line TLE using fixed-column extraction (doc 02 step E).
 * No checksum validation — out of scope.
 */
export function parseTle(line1: string, line2: string): ParsedTle {
  // Line 1: epoch at columns 19–32 (1-indexed) → slice(18, 32)
  const epochStr = line1.slice(18, 32).trim();
  const epochYY = parseInt(epochStr.slice(0, 2), 10);
  const epochYear = epochYY <= 56 ? 2000 + epochYY : 1900 + epochYY;
  const dayOfYear = parseFloat(epochStr.slice(2)); // 1-based fractional
  const epochDate = new Date(
    Date.UTC(epochYear, 0, 1) + (dayOfYear - 1) * 86_400_000,
  );

  // Line 2 fields
  const inclination = parseFloat(line2.slice(8, 16));
  const raan = parseFloat(line2.slice(17, 25));
  const eccentricity = parseFloat("0." + line2.slice(26, 33));
  const argPerigee = parseFloat(line2.slice(34, 42));
  const meanAnomaly = parseFloat(line2.slice(43, 51));
  const meanMotion = parseFloat(line2.slice(52, 63));

  return { epochDate, inclination, raan, eccentricity, argPerigee, meanAnomaly, meanMotion };
}

/**
 * Derive circular-orbit elements from a parsed TLE (doc 02 step E).
 * The ISS has e ≈ 0.0005, so the circular approximation used for moons applies.
 */
export function deriveCircularElements(tle: ParsedTle): CircularElements {
  const n = tle.meanMotion; // rev/day
  const orbitalPeriodDays = 1 / n;
  const T_s = 86_400 / n;  // seconds per revolution
  const semiMajorAxisKm = Math.cbrt(MU_KM3_S2 * (T_s / (2 * Math.PI)) ** 2);
  const u0 = ((tle.argPerigee + tle.meanAnomaly) % 360 + 360) % 360;
  return { orbitalPeriodDays, semiMajorAxisKm, u0 };
}

/**
 * J2 nodal regression rate of the orbit plane, in deg/day (doc 02 step E).
 * Ω̇ = −(3/2) · J2 · (Re/a)² · n · cos i, with n in deg/day (e ≈ 0 ⇒ p ≈ a).
 * For the ISS this is ≈ −4.96 °/day, so the RAAN must be propagated from the
 * TLE epoch or the orbit plane drifts up to ~5° between TLE refreshes.
 */
export function raanRateDegPerDay(tle: ParsedTle, semiMajorAxisKm: number): number {
  return (
    -1.5 *
    J2 *
    (RE_KM / semiMajorAxisKm) ** 2 *
    (360 * tle.meanMotion) *
    Math.cos(tle.inclination * DEG)
  );
}

/**
 * J2 secular drift of the argument of latitude, in deg/day, on top of the mean
 * motion (doc 02 step E). For a near-circular orbit it is the sum of the perigee
 * advance and the mean-anomaly correction:
 * u̇_J2 = (3/4) · J2 · (Re/a)² · n · [(5 cos²i − 1) + (3 cos²i − 1)], n in deg/day.
 * For the ISS this is ≈ +4.4 °/day (~500 km along-track per day if ignored).
 */
export function argLatJ2RateDegPerDay(tle: ParsedTle, semiMajorAxisKm: number): number {
  const cos2i = Math.cos(tle.inclination * DEG) ** 2;
  return (
    0.75 *
    J2 *
    (RE_KM / semiMajorAxisKm) ** 2 *
    (360 * tle.meanMotion) *
    (5 * cos2i - 1 + (3 * cos2i - 1))
  );
}

/** The committed ISS TLE snapshot (doc 03), the offline fallback. */
export function snapshotTle(): ParsedTle {
  return parseTle(SNAPSHOT_LINE1, SNAPSHOT_LINE2);
}
