import * as THREE from "three";

// What the Picker reads on scene objects, kept in `userData` (doc 06): the body an object
// shows (`bodyId`, also set by @solar/scene3d on body meshes and GLB parts), whether it is a
// hitbox, and for a hitbox the visual object to highlight. Read and written only here.

/** The body an object shows, or null for anything else (orbit lines, stars). */
export function bodyIdOf(obj: THREE.Object3D): string | null {
  const id: unknown = obj.userData["bodyId"];
  return typeof id === "string" ? id : null;
}

/** Marks an invisible hitbox of a body (S26): picked like the body, never occluding it. */
export function markHitbox(hitbox: THREE.Object3D, bodyId: string): void {
  hitbox.userData["bodyId"] = bodyId;
  hitbox.userData["isHitbox"] = true;
}

export function isHitbox(obj: THREE.Object3D): boolean {
  return obj.userData["isHitbox"] === true;
}

/** The body's visual object that a hitbox highlights. */
export function setPickTarget(hitbox: THREE.Object3D, target: THREE.Object3D): void {
  hitbox.userData["pickTarget"] = target;
}

/** What a picked object highlights: a hitbox's target, or the object itself. */
export function highlightTargetOf(obj: THREE.Object3D): THREE.Object3D {
  const target: unknown = obj.userData["pickTarget"];
  return target instanceof THREE.Object3D ? target : obj;
}
