import * as THREE from "three";
import { hitboxRadius } from "../domain/scaling";

// Site-only scene helpers (picking hitboxes, orbit lines). The body meshes, rings,
// clouds, starfield and loaders shared with the MCP widget live in @solar/shared/three.

/**
 * Invisible spherical hitbox around a body (S26, doc 06).
 * An invisible material is not rendered but the mesh is still raycastable,
 * so near-misses select the body (tiny ISS, mobile taps).
 * The caller sets userData.pickTarget to the body's visual Object3D.
 */
export function createHitbox(bodyId: string, displayRadius: number): THREE.Mesh {
  const hitbox = new THREE.Mesh(
    new THREE.SphereGeometry(hitboxRadius(displayRadius), 12, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.userData["bodyId"] = bodyId;
  hitbox.userData["isHitbox"] = true;
  return hitbox;
}

/** Circular orbit line in the XZ plane (128 segments). */
export function createOrbitLine(radius: number, opacity = 0.35): THREE.LineLoop {
  const pts = Array.from({ length: 128 }, (_, i) => {
    const a = (i / 128) * Math.PI * 2;
    return new THREE.Vector3(radius * Math.cos(a), 0, -radius * Math.sin(a));
  });
  return new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x445566, transparent: true, opacity }),
  );
}
