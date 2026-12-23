import { describe, expect, it } from "vitest";
import { earthFocusDeltaDeg, subSolarLongitudeDeg } from "./earthFocus";

describe("subSolarLongitudeDeg", () => {
  it("is the orbital angle plus 180°, minus the rotation angle", () => {
    expect(subSolarLongitudeDeg(0, 0)).toBe(180);
    expect(subSolarLongitudeDeg(30, 90)).toBe(120);
  });

  it("wraps into [0, 360)", () => {
    expect(subSolarLongitudeDeg(200, 0)).toBe(20);
    expect(subSolarLongitudeDeg(10, 300)).toBe(250);
    expect(subSolarLongitudeDeg(180, 0)).toBe(0);
  });
});

describe("earthFocusDeltaDeg", () => {
  it("is the visitor's longitude minus the sub-solar one", () => {
    expect(earthFocusDeltaDeg(200, 0, 30)).toBe(10);
    expect(earthFocusDeltaDeg(0, 0, -75)).toBe(-255);
  });

  it("is not wrapped", () => {
    expect(earthFocusDeltaDeg(10, 300, -180)).toBe(-430);
  });
});
