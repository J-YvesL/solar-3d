import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { STAR_COUNT, createStarCatalog } from "./starCatalog";
import { galacticToSceneMatrix } from "./skyOrientation";

describe("star catalog", () => {
  const catalog = createStarCatalog();

  it("is the same sky at every visit", () => {
    expect(createStarCatalog().directions).toEqual(catalog.directions);
    expect(catalog.sizes).toHaveLength(STAR_COUNT);
  });

  it("is denser toward the galactic band", () => {
    const pole = new THREE.Vector3(0, 0, 1).applyMatrix3(galacticToSceneMatrix());
    const star = new THREE.Vector3();
    let near = 0;
    for (let i = 0; i < STAR_COUNT; i++) {
      star.fromArray(catalog.directions, i * 3);
      expect(star.length()).toBeCloseTo(1, 5);
      if (Math.abs(star.dot(pole)) < Math.sin(Math.PI / 12)) near++;
    }
    // A uniform sky would have 26 % of its stars within 15° of the plane.
    expect(near / STAR_COUNT).toBeGreaterThan(0.45);
  });

  it("stays under the bloom threshold", () => {
    expect(Math.max(...catalog.colors)).toBeLessThan(0.85);
  });
});
