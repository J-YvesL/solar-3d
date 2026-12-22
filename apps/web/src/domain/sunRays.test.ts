import { describe, expect, it } from "vitest";
import { MASK_OVERSCAN, REACH_RADII, apparentRadius, shaftRect, shaftStrength } from "./sunRays";

/** 1 / tan(55° / 2): the site's camera. */
const FOCAL_Y = 1 / Math.tan((55 * Math.PI) / 360);
const ASPECT = 1.6;
const RADIUS = 0.1;

const strength = (u: number, v: number, discRadius = RADIUS) =>
  shaftStrength(u, v, true, discRadius, ASPECT);

describe("apparentRadius", () => {
  it("shrinks with the distance", () => {
    expect(apparentRadius(96, 12, FOCAL_Y)).toBeCloseTo(0.121, 3);
    expect(apparentRadius(480, 12, FOCAL_Y)).toBeCloseTo(0.024, 3);
  });

  it("is infinite with the camera inside the sphere", () => {
    expect(apparentRadius(12, 12, FOCAL_Y)).toBe(Infinity);
  });
});

describe("shaftStrength", () => {
  it("is full with the Sun on screen", () => {
    expect(strength(0.5, 0.5)).toBe(1);
    expect(strength(0, 1)).toBe(1);
  });

  it("is zero behind the camera", () => {
    expect(shaftStrength(0.5, 0.5, false, RADIUS, ASPECT)).toBe(0);
  });

  it("fades out without a jump as the Sun leaves the screen", () => {
    let previous = 1;
    for (let u = 1; u <= 1.3; u += 0.002) {
      const value = strength(u, 0.5);
      expect(value).toBeLessThanOrEqual(previous);
      expect(previous - value).toBeLessThan(0.05);
      previous = value;
    }
    expect(previous).toBe(0);
  });

  it("fades the same on every side", () => {
    expect(strength(-0.05, 0.5)).toBeCloseTo(strength(1.05, 0.5));
    expect(strength(0.5, -0.08)).toBeCloseTo(strength(1.05, 0.5));
  });

  it("is zero for a dot and for a Sun filling the view", () => {
    expect(strength(0.5, 0.5, 0.001)).toBe(0);
    expect(strength(0.5, 0.5, 1)).toBe(0);
    expect(strength(0.5, 0.5, Infinity)).toBe(0);
  });
});

describe("shaftRect", () => {
  const rect = { x: 0, y: 0, width: 0, height: 0 };

  it("surrounds the Sun by the shafts' length", () => {
    const { x, y, width, height } = shaftRect(rect, 0.5, 0.5, 0.02, 1600, 1000, 1);
    const reach = 0.02 * REACH_RADII * 1000;
    expect([x, y, width, height]).toEqual([800 - reach, 500 - reach, 2 * reach, 2 * reach]);
  });

  it("stays inside the buffer", () => {
    expect(shaftRect(rect, 0, 1, 0.5, 800, 500, 1)).toEqual({
      x: 0,
      y: 0,
      width: 800,
      height: 500,
    });
    expect(shaftRect(rect, 3, 0.5, 0.02, 800, 500, 1).width).toBe(0);
  });

  it("shrinks toward the center in an overscanned buffer", () => {
    const { x, width } = shaftRect(rect, 0, 0.5, 0.001, 1300, 1000, MASK_OVERSCAN);
    expect(x + width / 2).toBeCloseTo((0.5 - 0.5 / MASK_OVERSCAN) * 1300, -1);
  });
});
