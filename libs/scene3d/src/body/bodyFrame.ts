import * as THREE from "three";
import type { Body } from "@solar/types";
// Orientation of a body in the scene (doc 05), shared by the site's SceneManager and the
// MCP widget so both place the axis and the spin of a body the same way. Hierarchy: orbit plane (inclination, node) → anchor (orbit
// position) → tilt group (axial tilt, pole azimuth) → body object (spin).

const DEG = Math.PI / 180;

/** What orienting a body needs from its DTO. */
export type OrientedBody = Pick<
  Body,
  "type" | "axialTiltDeg" | "poleEclipticLonDeg" | "inclinationDeg" | "nodeLonDeg"
>;

/** Position on a circular orbit of the given radius, in the XZ plane of its orbit group. */
export function setOrbitPosition(target: THREE.Vector3, radius: number, angleDeg: number): void {
  const rad = angleDeg * DEG;
  target.set(radius * Math.cos(rad), 0, -radius * Math.sin(rad));
}

/**
 * Orbit plane of a body: tilted about X by its inclination. A satellite with a node
 * longitude (S23) first yaws by its ascending node; moons ignore the node (doc 05).
 * Add `outer` to the parent frame; `plane` holds the orbit line and the anchor.
 */
export function createOrbitFrame(body: OrientedBody): { outer: THREE.Group; plane: THREE.Group } {
  const plane = new THREE.Group();
  plane.rotation.x = (body.inclinationDeg ?? 0) * DEG;
  if (body.type === "satellite" && body.nodeLonDeg !== null) {
    const outer = new THREE.Group();
    outer.rotation.y = body.nodeLonDeg * DEG;
    outer.add(plane);
    return { outer, plane };
  }
  return { outer: plane, plane };
}

/**
 * Tilt group of a body: the default 'XYZ' Euler order applies the Z tilt before the Y
 * yaw — lean the pole, then aim the lean at its real ecliptic azimuth (doc 05).
 */
export function createTiltGroup(body: OrientedBody): THREE.Group {
  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.z = body.axialTiltDeg * DEG;
  tiltGroup.rotation.y = (body.poleEclipticLonDeg - 180) * DEG;
  return tiltGroup;
}

/**
 * Spin of the body object about its tilt group's Y axis for a rotation angle (doc 05).
 * The 180° − pole azimuth offset cancels the tilt group's yaw; the sun has no tilt group.
 */
export function spinRadians(body: OrientedBody, rotationAngleDeg: number): number {
  const spinOffsetDeg = body.type === "star" ? 0 : 180 - body.poleEclipticLonDeg;
  return (rotationAngleDeg + spinOffsetDeg) * DEG;
}
