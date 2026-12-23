import type { WhereIsIssResult } from "@solar/types";
import { issGroundPoint } from "@solar/ephemeris";
import type { TleWithMeta } from "@solar/worker-kit";

/**
 * TLE age up to which the model stays within about 100 km. Measured 2026-11-19
 * against wheretheiss.at with a 14.6 h-old CelesTrak TLE: 59 km (229 km before the
 * J2 drift of the argument of latitude was added to the propagation).
 */
const FRESH_TLE_HOURS = 48;

const round = (value: number, digits: number): number => Number(value.toFixed(digits));

/**
 * Position of the ISS at `date` from a TLE and its provenance — pure, for tests. `live`
 * says the position is the current one; `assetBaseUrl` is where the map widget loads from.
 */
export function whereIsIss(
  meta: TleWithMeta,
  date: Date,
  live: boolean,
  assetBaseUrl: string,
): WhereIsIssResult {
  const point = issGroundPoint(meta.tle, date);
  const ageHours = (date.getTime() - meta.tle.epochDate.getTime()) / 3_600_000;
  const fresh = Math.abs(ageHours) <= FRESH_TLE_HOURS;
  const { tle } = meta;
  return {
    timestampIso: date.toISOString(),
    live,
    latitudeDeg: round(point.latitudeDeg, 2),
    longitudeDeg: round(point.longitudeDeg, 2),
    altitudeKm: Math.round(point.altitudeKm),
    speedKmS: round(point.speedKmS, 2),
    orbitalPeriodMin: round(point.orbitalPeriodMin, 1),
    tle: {
      epochIso: meta.tle.epochDate.toISOString(),
      ageHours: round(ageHours, 1),
      source: meta.origin,
      fetchedAtIso: meta.fetchedAt?.toISOString() ?? null,
    },
    elements: {
      epochIso: tle.epochDate.toISOString(),
      inclinationDeg: tle.inclination,
      raanDeg: tle.raan,
      eccentricity: tle.eccentricity,
      argPerigeeDeg: tle.argPerigee,
      meanAnomalyDeg: tle.meanAnomaly,
      meanMotionRevPerDay: tle.meanMotion,
    },
    assetBaseUrl,
    accuracyNote: fresh
      ? "Approximate: simplified orbit model, typically within about 100 km."
      : `Approximate: the TLE is ${Math.round(Math.abs(ageHours) / 24)} days from the requested instant, so the position may be off by hundreds of km or more along the orbit.`,
  };
}
