import * as THREE from "three";
import type { Body } from "@solar/types";

/** What a body mesh needs: the DTO identity/look plus its scaled display radius (doc 05). */
export type SceneBody = Pick<Body, "id" | "type" | "color"> & { displayRadius: number };

/**
 * Planet or moon mesh with texture or flat-color fallback.
 * Sets userData.bodyId for raycasting (Picker, S10).
 */
export function createBodyMesh(body: SceneBody, textures: Map<string, THREE.Texture>): THREE.Mesh {
  const segments = body.type === "moon" ? 32 : 48;
  const geo = new THREE.SphereGeometry(body.displayRadius, segments, segments);
  const tex = textures.get(body.id);
  const mat = tex
    ? new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 })
    : new THREE.MeshStandardMaterial({ color: body.color, roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData["bodyId"] = body.id;
  return mesh;
}
