import * as THREE from "three";
import type { BodyDto } from "@solar/contracts";
import { applyEarthNightLights } from "./earthNightLights";
import {
  createBodyMesh,
  createSaturnRings,
  prepareSatelliteGltf,
  type SceneBody,
} from "./bodyMeshes";
import { createEarthClouds } from "./earthClouds";
import type { EffectClock } from "./sun";

// Orientation and decoration of a body in the scene (doc 05), shared by the site's
// SceneManager and the MCP widget so both place the axis, the spin and the lighting
// of a body the same way. Hierarchy: orbit plane (inclination, node) → anchor (orbit
// position) → tilt group (axial tilt, pole azimuth) → body object (spin).

const DEG = Math.PI / 180;

/** What orienting a body needs from its DTO. */
export type OrientedBody = Pick<
  BodyDto,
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

/**
 * The visual object of a body: the committed GLB for a satellite (S24), with a sphere
 * fallback on any failure; a textured or flat-color sphere otherwise.
 */
export function createBodyObject(
  body: SceneBody,
  textures: Map<string, THREE.Texture>,
  gltfs: Map<string, THREE.Group>,
): THREE.Object3D {
  if (body.type === "satellite") {
    const gltfScene = gltfs.get(body.id);
    if (gltfScene !== undefined) return prepareSatelliteGltf(gltfScene.clone(), body.id);
  }
  return createBodyMesh(body, textures);
}

/**
 * Body-specific layers, added after the body object sits in its tilt group:
 * - Earth (S14, S29): city lights on the night hemisphere when the day and night maps are
 *   both present, and the animated cloud layer as a child of the spinning mesh;
 * - Saturn: the rings, in the tilt group (they tilt with the planet but do not spin).
 * Returns the per-frame updater of Earth's night lights (it reads the sun direction from
 * the mesh's world position, the sun being at the world origin), or null.
 */
export function decorateBody(
  body: SceneBody,
  object: THREE.Object3D,
  tiltGroup: THREE.Group,
  textures: Map<string, THREE.Texture>,
  clock: EffectClock,
): (() => void) | null {
  let nightUpdate: (() => void) | null = null;
  if (body.id === "earth" && object instanceof THREE.Mesh) {
    const nightTex = textures.get("earth-night");
    if (
      nightTex !== undefined &&
      object.material instanceof THREE.MeshStandardMaterial &&
      object.material.map !== null
    ) {
      const update = applyEarthNightLights(object.material, nightTex);
      nightUpdate = () => update(object);
    }
    const cloudsTex = textures.get("earth-clouds");
    if (cloudsTex !== undefined)
      object.add(createEarthClouds(body.displayRadius, cloudsTex, clock));
  }
  if (body.id === "saturn") tiltGroup.add(createSaturnRings(body.displayRadius, textures));
  return nightUpdate;
}
