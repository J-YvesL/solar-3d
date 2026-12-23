import { describe, expect, it } from "vitest";
import { propagateIss } from "./issOrbit";
import { argLatJ2RateDegPerDay, deriveCircularElements } from "./circularOrbit";
import { parseTle } from "./tle";

// Reference TLE from doc 02 step E.
const REF = parseTle(
  "1 25544U 98067A   24001.50000000  .00016717  00000-0  30571-3 0  9991",
  "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49512571429723",
);
const A_KM = deriveCircularElements(REF).semiMajorAxisKm;

describe("propagateIss", () => {
  it("at the TLE epoch: u = ω + M, Ω = Ω₀", () => {
    const s = propagateIss(REF, REF.epochDate);
    expect(s.argLatDeg).toBeCloseTo(95.565, 2);
    expect(s.raanDeg).toBeCloseTo(247.4627, 4);
  });

  it("one day later: u advances by 360·n plus the J2 drift", () => {
    const oneDay = new Date(REF.epochDate.getTime() + 86_400_000);
    const s = propagateIss(REF, oneDay);
    const expected = 95.565 + 360 * REF.meanMotion + argLatJ2RateDegPerDay(REF, A_KM);
    expect(s.argLatDeg).toBeCloseTo(expected, 2);
  });
});
