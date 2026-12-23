import * as THREE from "three";

/** The Sun's light at the world origin plus a faint ambient, so night sides are not pitch black. */
export function createSunLights(): { sunLight: THREE.PointLight; ambient: THREE.AmbientLight } {
  // decay: 0 disables distance attenuation so all planets receive light
  const sunLight = new THREE.PointLight(0xffffff, 3, 0, 0);
  const ambient = new THREE.AmbientLight(0xffffff, 0.07);
  return { sunLight, ambient };
}
