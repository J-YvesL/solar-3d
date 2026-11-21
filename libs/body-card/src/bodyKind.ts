import type { BodyDto, BodyType } from "@solar/contracts";

// Rules about the kinds of bodies, shared by the site, the MCP tools and the widget so they
// group and order the bodies the same way (doc 03 for the body types).

/**
 * Planet-like bodies orbit the Sun, get a sun-anchored log orbit, can own moons,
 * appear in the nav bar and use planet-style camera framing. Pluto (a dwarf planet,
 * S28) behaves exactly like a planet everywhere except its info-panel type badge.
 */
export function isPlanetLike(type: BodyType): boolean {
  return type === "planet" || type === "dwarfPlanet";
}

/** Moons and satellites orbit a planet (their `parentId`) rather than the Sun. */
export function orbitsPlanet(type: BodyType): boolean {
  return type === "moon" || type === "satellite";
}

/**
 * The planet whose system a body belongs to: the body itself for a planet or a dwarf planet,
 * its parent for a moon or a satellite, null for the Sun.
 */
export function planetSystemId(body: Pick<BodyDto, "id" | "type" | "parentId">): string | null {
  if (isPlanetLike(body.type)) return body.id;
  return orbitsPlanet(body.type) ? body.parentId : null;
}

type Orbiting = Pick<BodyDto, "type" | "parentId" | "semiMajorAxisKm">;

/** The bodies orbiting `parentId` (moons and satellites), nearest first. */
export function childrenOf<T extends Orbiting>(parentId: string, bodies: readonly T[]): T[] {
  return bodies
    .filter((b) => b.parentId === parentId)
    .sort((a, b) => (a.semiMajorAxisKm ?? 0) - (b.semiMajorAxisKm ?? 0));
}

/**
 * The moons of `parentId` (type "moon" only: the ISS is not a moon), nearest first — the
 * card's moon list and the rank of each moon's display orbit (doc 05).
 */
export function moonsOf<T extends Orbiting>(parentId: string, bodies: readonly T[]): T[] {
  return childrenOf(parentId, bodies).filter((b) => b.type === "moon");
}
