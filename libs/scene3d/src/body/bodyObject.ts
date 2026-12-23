import * as THREE from "three";
import { createBodyMesh, type SceneBody } from "./bodyMesh";
import { prepareSatelliteGltf } from "./satellite";
import { createSaturnRings } from "./saturnRings";
import { createEarthClouds } from "#src/earth/clouds";
import { applyEarthNightLights } from "#src/earth/nightLights";
import type { EffectClock } from "#src/effects/animationTime";

// The object of a body and its own layers (doc 05), shared by the site's SceneManager and
// the MCP widget so both draw and light a body the same way.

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
 * - Saturn: the rings when their map is present, in the tilt group (they tilt with the planet
 *   but do not spin).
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
  if (body.id === "saturn") {
    const ringTex = textures.get("saturn-ring");
    if (ringTex !== undefined) tiltGroup.add(createSaturnRings(body.displayRadius, ringTex));
  }
  return nightUpdate;
}
