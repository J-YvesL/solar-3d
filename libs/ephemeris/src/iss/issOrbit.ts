import { argLatJ2RateDegPerDay, deriveCircularElements, raanRateDegPerDay } from "./circularOrbit";
import type { ParsedTle } from "./tle";

/** The ISS orbit at a given instant, in Earth's equatorial frame (doc 02 step E). */
export interface IssOrbitState {
  /** Orbit inclination to the equator (deg). */
  inclinationDeg: number;
  /** Right ascension of the ascending node, J2-propagated from the TLE epoch (deg, unwrapped). */
  raanDeg: number;
  /** Argument of latitude u: angle from the ascending node along the orbit (deg, unwrapped). */
  argLatDeg: number;
  semiMajorAxisKm: number;
  orbitalPeriodDays: number;
}

/**
 * Propagate the ISS from its TLE epoch to `date` with the circular-orbit model:
 * mean motion plus the J2 secular drift of the argument of latitude, and J2 nodal
 * regression of the RAAN.
 * Shared by the scene state (`computeBodyStates`) and the ground-point computation.
 */
export function propagateIss(tle: ParsedTle, date: Date): IssOrbitState {
  const { orbitalPeriodDays, semiMajorAxisKm, u0 } = deriveCircularElements(tle);
  const daysFromEpoch = (date.getTime() - tle.epochDate.getTime()) / 86_400_000;
  return {
    inclinationDeg: tle.inclination,
    raanDeg: tle.raan + raanRateDegPerDay(tle, semiMajorAxisKm) * daysFromEpoch,
    argLatDeg:
      u0 + (360 * tle.meanMotion + argLatJ2RateDegPerDay(tle, semiMajorAxisKm)) * daysFromEpoch,
    semiMajorAxisKm,
    orbitalPeriodDays,
  };
}
