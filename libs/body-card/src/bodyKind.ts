import type { BodyType } from "@solar/contracts";

/**
 * Planet-like bodies orbit the Sun, get a sun-anchored log orbit, can own moons,
 * appear in the nav bar and use planet-style camera framing. Pluto (a dwarf planet,
 * S28) behaves exactly like a planet everywhere except its info-panel type badge.
 */
export function isPlanetLike(type: BodyType): boolean {
  return type === "planet" || type === "dwarfPlanet";
}
