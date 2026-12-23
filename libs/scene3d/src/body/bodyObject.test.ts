import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { decorateBody } from "./bodyObject";

describe("body layers", () => {
  const body = { id: "saturn", type: "planet" as const, color: "#ccc", displayRadius: 1 };

  it("gives Saturn its rings in the tilt group and nothing extra to other bodies", () => {
    const textures = new Map([["saturn-ring", new THREE.Texture()]]);
    const tilt = new THREE.Group();
    const mesh = new THREE.Mesh();
    tilt.add(mesh);
    expect(decorateBody(body, mesh, tilt, textures, { seconds: 0 })).toBeNull();
    expect(tilt.children).toHaveLength(2);
    const mars = new THREE.Group();
    decorateBody({ ...body, id: "mars" }, new THREE.Mesh(), mars, textures, { seconds: 0 });
    expect(mars.children).toHaveLength(0);
  });

  it("gives Saturn no rings without their texture", () => {
    const tilt = new THREE.Group();
    decorateBody(body, new THREE.Mesh(), tilt, new Map(), { seconds: 0 });
    expect(tilt.children).toHaveLength(0);
  });
});
