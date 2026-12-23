import { describe, expect, it } from "vitest";
import { argLatJ2RateDegPerDay, deriveCircularElements, raanRateDegPerDay } from "./circularOrbit";
import { parseTle } from "./tle";

// Reference TLE from doc 02 step E.
const REF = parseTle(
  "1 25544U 98067A   24001.50000000  .00016717  00000-0  30571-3 0  9991",
  "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49512571429723",
);
const A_KM = deriveCircularElements(REF).semiMajorAxisKm;

describe("deriveCircularElements — test 23", () => {
  it("derives period, semi-major axis and u0 from the reference TLE", () => {
    const { orbitalPeriodDays, semiMajorAxisKm, u0 } = deriveCircularElements(REF);
    expect(orbitalPeriodDays).toBeCloseTo(0.06454, 4);
    expect(semiMajorAxisKm).toBeCloseTo(6796, 0);
    expect(u0).toBeCloseTo(95.565, 2);
  });
});

describe("raanRateDegPerDay — J2 nodal regression", () => {
  it("reference TLE regresses ≈ −4.96 °/day", () => {
    expect(raanRateDegPerDay(REF, A_KM)).toBeCloseTo(-4.96, 1);
  });
});

describe("argLatJ2RateDegPerDay — J2 drift of the argument of latitude", () => {
  it("reference TLE (i = 51.64°) drifts ≈ +4.31 °/day", () => {
    expect(argLatJ2RateDegPerDay(REF, A_KM)).toBeCloseTo(4.31, 2);
  });

  it("vanishes at the inclination where 8 cos²i = 2 (i = 60°)", () => {
    expect(argLatJ2RateDegPerDay({ ...REF, inclination: 60 }, A_KM)).toBeCloseTo(0, 9);
  });

  it("equatorial orbit: (3/4)·J2·(Re/a)²·n·6, the analytic maximum", () => {
    const n = 360 * REF.meanMotion;
    const expected = 0.75 * 1.08263e-3 * (6378.137 / A_KM) ** 2 * n * 6;
    expect(argLatJ2RateDegPerDay({ ...REF, inclination: 0 }, A_KM)).toBeCloseTo(expected, 9);
  });
});
