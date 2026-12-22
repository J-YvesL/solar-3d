import { describe, expect, it } from "vitest";
import {
  displayRadius,
  orbitDisplayRadius,
  moonOrbitDisplayRadius,
  satelliteOrbitDisplayRadius,
  hitboxRadius,
  DISPLAY_SIZE_FACTOR,
  HITBOX_FACTOR,
  HITBOX_MIN_RADIUS,
  ORBIT_SPREAD,
} from "./scaling";

describe("displayRadius", () => {
  it("sun → 12", () => expect(displayRadius(695700, "star")).toBe(12));
  it("mercury → 1.70", () => expect(displayRadius(2439.7, "planet")).toBeCloseTo(1.7, 2));
  it("venus → 2.45", () => expect(displayRadius(6051.8, "planet")).toBeCloseTo(2.45, 2));
  it("earth → 2.50", () => expect(displayRadius(6371.0, "planet")).toBeCloseTo(2.5, 2));
  it("mars → 1.94", () => expect(displayRadius(3389.5, "planet")).toBeCloseTo(1.94, 2));
  it("jupiter → 6.52", () => expect(displayRadius(69911, "planet")).toBeCloseTo(6.52, 2));
  it("saturn → 6.06", () => expect(displayRadius(58232, "planet")).toBeCloseTo(6.06, 2));
  it("uranus → 4.34", () => expect(displayRadius(25362, "planet")).toBeCloseTo(4.34, 2));
  it("neptune → 4.29", () => expect(displayRadius(24622, "planet")).toBeCloseTo(4.29, 2));
  it("moon without id → 1.49 (no factor)", () =>
    expect(displayRadius(1737.4, "moon")).toBeCloseTo(1.49, 2));
  it("moon with id → 0.74 (DISPLAY_SIZE_FACTOR 0.5)", () =>
    expect(displayRadius(1737.4, "moon", "moon")).toBeCloseTo(0.74, 2));
  it("DISPLAY_SIZE_FACTOR moon = 0.5", () => expect(DISPLAY_SIZE_FACTOR["moon"]).toBe(0.5));
  it("ganymede → 1.76", () => expect(displayRadius(2634.1, "moon")).toBeCloseTo(1.76, 2));
  it("titan → 1.74", () => expect(displayRadius(2574.7, "moon")).toBeCloseTo(1.74, 2));
  it("triton → 1.35", () => expect(displayRadius(1353.4, "moon")).toBeCloseTo(1.35, 2));
  it("mimas → 0.62", () => expect(displayRadius(198.2, "moon")).toBeCloseTo(0.62, 2));
  it("phobos clamped to 0.45", () => expect(displayRadius(11.1, "moon")).toBe(0.45));
  it("deimos clamped to 0.45", () => expect(displayRadius(6.2, "moon")).toBe(0.45));
  it("iss clamped to 0.45 (satellite type, radius 0.055 km)", () =>
    expect(displayRadius(0.055, "satellite")).toBe(0.45));
  it("pluto → 1.28 (dwarfPlanet, plain power law, S28)", () =>
    expect(displayRadius(1188.3, "dwarfPlanet")).toBeCloseTo(1.28, 2));
  it("charon → 0.98 (moon, no factor, S28)", () =>
    expect(displayRadius(606, "moon")).toBeCloseTo(0.98, 2));
});

describe("ORBIT_SPREAD", () => {
  it("= 1.5", () => expect(ORBIT_SPREAD).toBe(1.5));
});

// orbitDisplayRadius is a unit test of the math; inputs are Table 1 au values (doc 03).
// Expected values are written as base radius × ORBIT_SPREAD, as in doc 05.
describe("orbitDisplayRadius", () => {
  const cases: [string, number, number][] = [
    ["mercury", 0.38709927, 35.0],
    ["venus", 0.72333566, 81.16],
    ["earth", 1.00000261, 105.07],
    ["mars", 1.52371034, 136.16],
    ["jupiter", 5.202887, 226.83],
    ["saturn", 9.53667594, 271.57],
    ["uranus", 19.18916464, 323.19],
    ["neptune", 30.06992276, 356.35],
    // 39.48 au, just beyond Neptune (S28)
    ["pluto", 5906380000 / 149597870.7, 376.46],
  ];
  it.each(cases)("%s", (_name, au, base) => {
    expect(orbitDisplayRadius(au)).toBeCloseTo(base * ORBIT_SPREAD, 1);
  });
});

describe("moonOrbitDisplayRadius — Jupiter moons (parent displayRadius ≈ 6.52)", () => {
  const parent = 6.52;
  const cases: [string, number, number][] = [
    ["io", 0, 14.34],
    ["europa", 1, 21.52],
    ["ganymede", 2, 28.69],
    ["callisto", 3, 35.86],
  ];
  it.each(cases)("%s (index %i)", (_name, index, expected) => {
    expect(moonOrbitDisplayRadius(parent, index)).toBeCloseTo(expected, 1);
  });
});

describe("satelliteOrbitDisplayRadius — ISS (S23)", () => {
  it("iss around Earth (parent 2.50) → 3.5", () =>
    expect(satelliteOrbitDisplayRadius(2.5)).toBeCloseTo(3.5, 2));
  it("Moon at index 0 → 5.5 (satellite excluded from moon ranking)", () =>
    expect(moonOrbitDisplayRadius(2.5, 0)).toBeCloseTo(5.5, 2));
  it("charon around Pluto (parent 1.28, index 0) → 2.82 (S28)", () =>
    expect(moonOrbitDisplayRadius(1.28, 0)).toBeCloseTo(2.816, 2));
});

describe("hitboxRadius (S26)", () => {
  it("HITBOX_FACTOR = 1.5", () => expect(HITBOX_FACTOR).toBe(1.5));
  it("HITBOX_MIN_RADIUS = 1.2", () => expect(HITBOX_MIN_RADIUS).toBe(1.2));
  it("earth (2.50) → 3.75", () => expect(hitboxRadius(2.5)).toBeCloseTo(3.75, 2));
  it("sun (12) → 18", () => expect(hitboxRadius(12)).toBeCloseTo(18, 2));
  it("iss (0.45) → 1.2 (floor)", () => expect(hitboxRadius(0.45)).toBe(1.2));
  it("moon (0.74) → 1.2 (floor)", () => expect(hitboxRadius(0.74)).toBe(1.2));
});
