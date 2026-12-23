import type { Body } from "@solar/types";
import { moonsOf } from "@solar/body-card";
import {
  displayRadius,
  moonOrbitDisplayRadius,
  orbitDisplayRadius,
  satelliteOrbitDisplayRadius,
} from "./scaling";
import { isPlanetLike, type DisplayBody } from "./types";

/** One astronomical unit in km (IAU 2012). */
const AU_KM = 149_597_870.7;

/**
 * The bodies with their scene sizes (doc 05): display radius, and display orbit
 * radius — log-scaled around the Sun for planets and Pluto, ranked among the parent's
 * moons for a moon (satellites excluded from the rank: the ISS must not take the Moon's
 * place), fixed above the parent for a satellite; null for the Sun.
 */
export function toSceneBodies(bodies: readonly Body[]): DisplayBody[] {
  const displayRadiusById = new Map(
    bodies.map((body) => [body.id, displayRadius(body.radiusKm, body.type, body.id)]),
  );
  const moonRankById = new Map<string, number>();
  for (const parent of bodies) {
    moonsOf(parent.id, bodies).forEach((moon, rank) => moonRankById.set(moon.id, rank));
  }

  return bodies.map((body): DisplayBody => {
    const parentRadius = body.parentId !== null ? (displayRadiusById.get(body.parentId) ?? 1) : 1;
    let orbitRadius: number | null = null;
    if (isPlanetLike(body.type) && body.semiMajorAxisKm !== null) {
      orbitRadius = orbitDisplayRadius(body.semiMajorAxisKm / AU_KM);
    } else if (body.type === "moon" && body.parentId !== null) {
      orbitRadius = moonOrbitDisplayRadius(parentRadius, moonRankById.get(body.id) ?? 0);
    } else if (body.type === "satellite" && body.parentId !== null) {
      orbitRadius = satelliteOrbitDisplayRadius(parentRadius);
    }
    return {
      ...body,
      displayRadius: displayRadiusById.get(body.id) ?? 0,
      orbitDisplayRadius: orbitRadius,
    };
  });
}
