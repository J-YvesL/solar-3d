import { describe, expect, it } from "vitest";
import type { BodyDto } from "@solar/contracts";
import {
  displayRadius,
  moonOrbitDisplayRadius,
  orbitDisplayRadius,
  satelliteOrbitDisplayRadius,
} from "./scaling";
import { toSceneBodies } from "./sceneBodies";

function dto(id: string, overrides: Partial<BodyDto> = {}): BodyDto {
  return {
    id,
    name: id,
    type: "planet",
    parentId: null,
    radiusKm: 6371,
    rotationPeriodHours: 24,
    axialTiltDeg: 0,
    poleEclipticLonDeg: 0,
    color: "#FFFFFF",
    semiMajorAxisKm: 149_597_870.7,
    eccentricity: 0,
    inclinationDeg: 0,
    nodeLonDeg: null,
    orbitalPeriodDays: 365,
    orbitalAngleDeg: 0,
    rotationAngleDeg: 0,
    info: { description: "", composition: "", funFact: "" },
    ...overrides,
  };
}

const moon = (id: string, parentId: string, semiMajorAxisKm: number) =>
  dto(id, { type: "moon", parentId, semiMajorAxisKm, radiusKm: 1000 });

describe("toSceneBodies", () => {
  const bodies = toSceneBodies([
    dto("sun", { type: "star", radiusKm: 695_700, semiMajorAxisKm: null }),
    dto("earth"),
    moon("moon", "earth", 384_400),
    dto("iss", { type: "satellite", parentId: "earth", semiMajorAxisKm: 6_796, radiusKm: 0.055 }),
    dto("mars", { semiMajorAxisKm: 227_939_200, radiusKm: 3390 }),
    moon("deimos", "mars", 23_460),
    moon("phobos", "mars", 9_376),
  ]);
  const byId = (id: string) => bodies.find((b) => b.id === id)!;

  it("keeps the DTO fields and adds the display radius of each body", () => {
    expect(byId("mars").name).toBe("mars");
    expect(byId("earth").displayRadius).toBe(displayRadius(6371, "planet", "earth"));
  });

  it("planets orbit the Sun on the log scale (1 AU for Earth); the Sun has no orbit", () => {
    expect(byId("earth").orbitDisplayRadius).toBeCloseTo(orbitDisplayRadius(1), 9);
    expect(byId("sun").orbitDisplayRadius).toBeNull();
  });

  it("moons are ranked nearest first among their parent's moons, the ISS excluded", () => {
    const earthR = byId("earth").displayRadius;
    const marsR = byId("mars").displayRadius;
    expect(byId("moon").orbitDisplayRadius).toBe(moonOrbitDisplayRadius(earthR, 0));
    expect(byId("phobos").orbitDisplayRadius).toBe(moonOrbitDisplayRadius(marsR, 0));
    expect(byId("deimos").orbitDisplayRadius).toBe(moonOrbitDisplayRadius(marsR, 1));
    expect(byId("iss").orbitDisplayRadius).toBe(satelliteOrbitDisplayRadius(earthR));
  });
});
