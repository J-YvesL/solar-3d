import { describe, expect, it } from "vitest";
import { parseTle, deriveCircularElements, raanRateDegPerDay } from "./tle";
import { SNAPSHOT_LINE1, SNAPSHOT_LINE2 } from "./data/issTle";

// Reference TLE from doc 02 step E (used for expected-value tests)
const REF_LINE1 =
  "1 25544U 98067A   24001.50000000  .00016717  00000-0  30571-3 0  9991";
const REF_LINE2 =
  "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49512571429723";

describe("parseTle — test 22", () => {
  it("parses all fields from the reference TLE", () => {
    const tle = parseTle(REF_LINE1, REF_LINE2);
    expect(tle.epochDate.toISOString()).toBe("2024-01-01T12:00:00.000Z");
    expect(tle.inclination).toBeCloseTo(51.6416, 4);
    expect(tle.raan).toBeCloseTo(247.4627, 4);
    expect(tle.eccentricity).toBeCloseTo(0.0006703, 7);
    expect(tle.argPerigee).toBeCloseTo(130.5360, 4);
    expect(tle.meanAnomaly).toBeCloseTo(325.0288, 4);
    expect(tle.meanMotion).toBeCloseTo(15.49512571, 5);
  });

  it("the committed snapshot parses to a plausible ISS orbit", () => {
    const tle = parseTle(SNAPSHOT_LINE1, SNAPSHOT_LINE2);
    expect(tle.inclination).toBeCloseTo(51.6, 1); // ISS inclination band
    expect(tle.meanMotion).toBeGreaterThan(15);
    expect(tle.meanMotion).toBeLessThan(16);
  });
});

describe("deriveCircularElements — test 23", () => {
  it("derives period, semi-major axis and u0 from the reference TLE", () => {
    const tle = parseTle(REF_LINE1, REF_LINE2);
    const { orbitalPeriodDays, semiMajorAxisKm, u0 } = deriveCircularElements(tle);
    expect(orbitalPeriodDays).toBeCloseTo(0.06454, 4);
    expect(semiMajorAxisKm).toBeCloseTo(6796, 0);
    expect(u0).toBeCloseTo(95.565, 2);
  });
});

describe("raanRateDegPerDay — J2 nodal regression", () => {
  it("reference TLE regresses ≈ −4.96 °/day", () => {
    const tle = parseTle(REF_LINE1, REF_LINE2);
    const { semiMajorAxisKm } = deriveCircularElements(tle);
    expect(raanRateDegPerDay(tle, semiMajorAxisKm)).toBeCloseTo(-4.96, 1);
  });
});

