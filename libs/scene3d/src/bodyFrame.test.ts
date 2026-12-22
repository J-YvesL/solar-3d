import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  createOrbitFrame,
  createTiltGroup,
  decorateBody,
  setOrbitPosition,
  spinRadians,
  type OrientedBody,
} from "./bodyFrame";
import { textureNamesFor } from "./textures";

const DEG = Math.PI / 180;

const planet: OrientedBody = {
  type: "planet",
  axialTiltDeg: 23.44,
  poleEclipticLonDeg: 90,
  inclinationDeg: 1.5,
  nodeLonDeg: null,
};

describe("body frame", () => {
  it("places a body on its circular orbit, counterclockwise seen from +Y", () => {
    const v = new THREE.Vector3();
    setOrbitPosition(v, 10, 90);
    expect(v.x).toBeCloseTo(0);
    expect(v.z).toBeCloseTo(-10);
  });

  it("tilts the orbit plane; only a satellite with a node gets the node yaw group", () => {
    const own = createOrbitFrame(planet);
    expect(own.outer).toBe(own.plane);
    expect(own.plane.rotation.x).toBeCloseTo(1.5 * DEG);
    const iss = createOrbitFrame({ ...planet, type: "satellite", nodeLonDeg: 40 });
    expect(iss.outer).not.toBe(iss.plane);
    expect(iss.outer.rotation.y).toBeCloseTo(40 * DEG);
    expect(iss.plane.parent).toBe(iss.outer);
  });

  it("leans the pole by the axial tilt toward its azimuth, and cancels that yaw in the spin", () => {
    const tilt = createTiltGroup(planet);
    expect(tilt.rotation.z).toBeCloseTo(23.44 * DEG);
    expect(tilt.rotation.y).toBeCloseTo(-90 * DEG);
    expect(spinRadians(planet, 30)).toBeCloseTo((30 + 90) * DEG);
    expect(spinRadians({ ...planet, type: "star" }, 30)).toBeCloseTo(30 * DEG);
  });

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

describe("textureNamesFor", () => {
  it("lists the maps one body needs: surface, plus rings or night lights and clouds", () => {
    expect(textureNamesFor("mars")).toEqual(["mars"]);
    expect(textureNamesFor("saturn")).toEqual(["saturn", "saturn-ring"]);
    expect(textureNamesFor("earth")).toEqual(["earth", "earth-night", "earth-clouds"]);
    expect(textureNamesFor("titan")).toEqual([]);
    expect(textureNamesFor("iss")).toEqual([]);
  });
});
