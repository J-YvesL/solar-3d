import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { decorateBody } from "./bodyObject";

describe("body layers", () => {
  it("gives Saturn its rings in the tilt group and nothing extra to other bodies", () => {
    const body = { id: "saturn", type: "planet" as const, color: "#ccc", displayRadius: 1 };
    const tilt = new THREE.Group();
    const mesh = new THREE.Mesh();
    tilt.add(mesh);
    expect(decorateBody(body, mesh, tilt, new Map(), { seconds: 0 })).toBeNull();
    expect(tilt.children).toHaveLength(2);
    const mars = new THREE.Group();
    decorateBody({ ...body, id: "mars" }, new THREE.Mesh(), mars, new Map(), { seconds: 0 });
    expect(mars.children).toHaveLength(0);
  });
});
