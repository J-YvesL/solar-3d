import * as THREE from "three";
import {
  HALO_FRAGMENT,
  HALO_VERTEX,
  SUN_DISPLAY_RADIUS,
  SUN_HALO_EXTENT,
  SURFACE_FRAGMENT,
} from "./sun.shaders";
import { timeUniform, type EffectClock } from "#src/effects/animationTime";
import { SPHERE_VERTEX_GLSL } from "#src/effects/shaderChunks";

/**
 * The Sun's sphere: an animated procedural surface, unlit, no texture. `userData.bodyId`
 * makes it pickable.
 */
export function createSunMesh(clock: EffectClock): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform(clock) },
    vertexShader: SPHERE_VERTEX_GLSL,
    fragmentShader: SURFACE_FRAGMENT,
  });
  // Fine enough for the outline to match the exact circle the light shafts are cut to.
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(SUN_DISPLAY_RADIUS, 128, 128), material);
  sunMesh.userData["bodyId"] = "sun";
  return sunMesh;
}

/**
 * Straight-ray halo drawn in the scene, for a view without post-processing (the widget).
 * Add it where the Sun is; it is never picked, and `userData.isEffect` marks it as not being
 * part of the body's size.
 */
export function createSunHalo(clock: EffectClock): THREE.Mesh {
  const side = 2 * SUN_DISPLAY_RADIUS * SUN_HALO_EXTENT;
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(side, side),
    new THREE.ShaderMaterial({
      uniforms: { uTime: timeUniform(clock) },
      vertexShader: HALO_VERTEX,
      fragmentShader: HALO_FRAGMENT,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  halo.raycast = () => {};
  halo.userData["isEffect"] = true;
  return halo;
}
