import { describe, expect, it } from "vitest";
import {
  MASK_OVERSCAN,
  REACH_RADII,
  apparentRadius,
  shaftReach,
  shaftRect,
  shaftStrength,
} from "./sunRays";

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

describe("shaftReach", () => {
  const disc = 0.05;

  it("is the shafts' length for a Sun on the axis", () => {
    expect(shaftReach(disc, 0, FOCAL_Y)).toBeCloseTo(disc * REACH_RADII, 10);
  });

  it("grows as the Sun leaves the axis, up to the projection of its angle", () => {
    let previous = shaftReach(disc, 0, FOCAL_Y);
    for (let tan = 0.1; tan <= 1.2; tan += 0.1) {
      const reach = shaftReach(disc, tan, FOCAL_Y);
      expect(reach).toBeGreaterThan(previous);
      previous = reach;
    }
    // The point of the screen at that reach is REACH_RADII apparent radii (an angle) away.
    const tan = 0.7;
    const edge = tan + (shaftReach(disc, tan, FOCAL_Y) * 2) / FOCAL_Y;
    expect(Math.atan(edge) - Math.atan(tan)).toBeCloseTo(
      Math.atan((REACH_RADII * disc * 2) / FOCAL_Y),
      10,
    );
  });

  it("stays finite when the shafts reach past a right angle", () => {
    const reach = shaftReach(0.5, 1, FOCAL_Y);
    expect(reach).toBeGreaterThan(0);
    expect(Number.isFinite(reach)).toBe(true);
  });
});

describe("shaftRect", () => {
  const rect = { x: 0, y: 0, width: 0, height: 0 };

  it("surrounds the Sun by the shafts' length", () => {
    const { x, y, width, height } = shaftRect(rect, 0.5, 0.5, 0.12, 1600, 1000, 1);
    const reach = 0.12 * 1000;
    expect([x, y, width, height]).toEqual([800 - reach, 500 - reach, 2 * reach, 2 * reach]);
  });

  it("stays inside the buffer", () => {
    expect(shaftRect(rect, 0, 1, 3, 800, 500, 1)).toEqual({
      x: 0,
      y: 0,
      width: 800,
      height: 500,
    });
    expect(shaftRect(rect, 3, 0.5, 0.12, 800, 500, 1).width).toBe(0);
  });

  it("is inset on the sides inside the buffer only", () => {
    const { x, y, width, height } = shaftRect(rect, 0, 0.5, 0.1, 800, 500, 1, 2);
    expect([x, y, width, height]).toEqual([0, 202, 48, 96]);
    expect(shaftRect(rect, 3, 0.5, 0.1, 800, 500, 1, 2).width).toBe(0);
  });

  it("shrinks toward the center in an overscanned buffer", () => {
    const { x, width } = shaftRect(rect, 0, 0.5, 0.006, 1300, 1000, MASK_OVERSCAN);
    expect(x + width / 2).toBeCloseTo((0.5 - 0.5 / MASK_OVERSCAN) * 1300, -1);
  });
});
