import * as THREE from "three";
import { hitboxRadius } from "#src/domain/bodies/scaling";
import { markHitbox } from "#src/three/picking/pickData";

// Site-only scene helpers (picking hitboxes, orbit lines). The body meshes, rings,
// clouds, sky and loaders shared with the MCP widget live in @solar/scene3d.

/** Sphere segments of a hitbox: it is never drawn, a coarse sphere is enough to pick. */
const HITBOX_SEGMENTS = 12;
/** Segments of an orbit line (doc 05). */
const ORBIT_SEGMENTS = 128;
/** Orbit line color (doc 05). */
const ORBIT_COLOR = 0x445566;
/** Orbit line opacity of the planets, and of the fainter moons and satellites (doc 05). */
export const PLANET_ORBIT_OPACITY = 0.45;
export const MOON_ORBIT_OPACITY = 0.25;

/**
 * Invisible spherical hitbox around a body (S26, doc 06).
 * An invisible material is not rendered but the mesh is still raycastable,
 * so near-misses select the body (tiny ISS, mobile taps).
 * The caller sets its pick target (`setPickTarget`) to the body's visual Object3D.
 */
export function createHitbox(bodyId: string, displayRadius: number): THREE.Mesh {
  const hitbox = new THREE.Mesh(
    new THREE.SphereGeometry(hitboxRadius(displayRadius), HITBOX_SEGMENTS, HITBOX_SEGMENTS),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  markHitbox(hitbox, bodyId);
  return hitbox;
}

/** Circular orbit line in the XZ plane. */
export function createOrbitLine(radius: number, opacity: number): THREE.LineLoop {
  const pts = Array.from({ length: ORBIT_SEGMENTS }, (_, i) => {
    const a = (i / ORBIT_SEGMENTS) * Math.PI * 2;
    return new THREE.Vector3(radius * Math.cos(a), 0, -radius * Math.sin(a));
  });
  return new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: ORBIT_COLOR, transparent: true, opacity }),
  );
}
