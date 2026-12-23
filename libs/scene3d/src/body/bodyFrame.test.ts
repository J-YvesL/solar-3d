import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  createOrbitFrame,
  createTiltGroup,
  setOrbitPosition,
  spinRadians,
  type OrientedBody,
} from "./bodyFrame";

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
});
