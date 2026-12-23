import type { BodyDto } from "@solar/types";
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
 * The API's bodies with their scene sizes (doc 05): display radius, and display orbit
 * radius — log-scaled around the Sun for planets and Pluto, ranked among the parent's
 * moons for a moon (satellites excluded from the rank: the ISS must not take the Moon's
 * place), fixed above the parent for a satellite; null for the Sun.
 */
export function toSceneBodies(dtos: readonly BodyDto[]): DisplayBody[] {
  const displayRadiusById = new Map(
    dtos.map((dto) => [dto.id, displayRadius(dto.radiusKm, dto.type, dto.id)]),
  );
  const moonRankById = new Map<string, number>();
  for (const parent of dtos) {
    moonsOf(parent.id, dtos).forEach((moon, rank) => moonRankById.set(moon.id, rank));
  }

  return dtos.map((dto): DisplayBody => {
    const parentRadius = dto.parentId !== null ? (displayRadiusById.get(dto.parentId) ?? 1) : 1;
    let orbitRadius: number | null = null;
    if (isPlanetLike(dto.type) && dto.semiMajorAxisKm !== null) {
      orbitRadius = orbitDisplayRadius(dto.semiMajorAxisKm / AU_KM);
    } else if (dto.type === "moon" && dto.parentId !== null) {
      orbitRadius = moonOrbitDisplayRadius(parentRadius, moonRankById.get(dto.id) ?? 0);
    } else if (dto.type === "satellite" && dto.parentId !== null) {
      orbitRadius = satelliteOrbitDisplayRadius(parentRadius);
    }
    return {
      ...dto,
      displayRadius: displayRadiusById.get(dto.id) ?? 0,
      orbitDisplayRadius: orbitRadius,
    };
  });
}
