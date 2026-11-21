import { describe, expect, it } from "vitest";
import type { BodyType } from "@solar/contracts";
import { childrenOf, isPlanetLike, moonsOf, orbitsPlanet, planetSystemId } from "./bodyKind";

const body = (
  id: string,
  type: BodyType,
  parentId: string | null,
  semiMajorAxisKm: number | null,
) => ({
  id,
  type,
  parentId,
  semiMajorAxisKm,
});

const BODIES = [
  body("sun", "star", null, null),
  body("earth", "planet", null, 149_598_023),
  body("moon", "moon", "earth", 384_400),
  body("iss", "satellite", "earth", 6_796),
  body("pluto", "dwarfPlanet", null, 5_906_380_000),
  body("nix", "moon", "pluto", 48_694),
  body("charon", "moon", "pluto", 19_591),
];

describe("bodyKind", () => {
  it("planet-like bodies are planets and dwarf planets; moons and satellites orbit a planet", () => {
    expect(["planet", "dwarfPlanet"].every((t) => isPlanetLike(t as BodyType))).toBe(true);
    expect(isPlanetLike("moon")).toBe(false);
    expect(orbitsPlanet("moon")).toBe(true);
    expect(orbitsPlanet("satellite")).toBe(true);
    expect(orbitsPlanet("planet")).toBe(false);
    expect(orbitsPlanet("star")).toBe(false);
  });

  it("planetSystemId: itself for a planet, its parent for a moon or satellite, null for the Sun", () => {
    expect(planetSystemId(BODIES[1]!)).toBe("earth");
    expect(planetSystemId(BODIES[2]!)).toBe("earth");
    expect(planetSystemId(BODIES[3]!)).toBe("earth");
    expect(planetSystemId(BODIES[4]!)).toBe("pluto");
    expect(planetSystemId(BODIES[0]!)).toBeNull();
  });

  it("childrenOf keeps the satellites, moonsOf does not; both nearest first", () => {
    expect(childrenOf("earth", BODIES).map((b) => b.id)).toEqual(["iss", "moon"]);
    expect(moonsOf("earth", BODIES).map((b) => b.id)).toEqual(["moon"]);
    expect(moonsOf("pluto", BODIES).map((b) => b.id)).toEqual(["charon", "nix"]);
    expect(moonsOf("sun", BODIES)).toEqual([]);
  });
});
