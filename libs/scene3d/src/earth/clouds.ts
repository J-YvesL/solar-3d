import * as THREE from "three";
import { CLOUD_PARS } from "./clouds.shaders";
import { timeUniform, type EffectClock } from "#src/effects/animationTime";

// Earth's cloud layer (doc 05, "Earth cloud layer"): the satellite map, animated in the alpha
// sampling of a lit material. Three motions add up, all on the animation time:
// - a rigid eastward drift (a rotation about the axis, so it never deforms anything);
// - a swirling flow that stretches and folds the clouds, applied by flow mapping: two samples,
//   half a cycle apart, each displaced for one cycle only, cross-faded so that the one that
//   restarts is invisible. The deformation therefore never accumulates;
// - a slow swing of the density, so banks thicken and thin out.

// Look of the layer.
const CLOUD_RADIUS_FACTOR = 1.01; // cloud sphere radius = earth displayRadius × this
const CLOUD_OPACITY = 0.8; // global opacity, multiplied by the map; higher may bloom

/**
 * Earth cloud layer: a slightly larger lit sphere whose alpha comes from the clouds map
 * (white = opaque cloud, black = clear sky), drifting and swirling with the clock. Add it as
 * a CHILD of Earth's body mesh, so it shares its spin and tilt. It is never picked.
 */
export function createEarthClouds(
  earthDisplayRadius: number,
  texture: THREE.Texture,
  clock: EffectClock,
): THREE.Mesh {
  texture.wrapS = THREE.RepeatWrapping; // the drift and the flow cross the ±180° meridian
  const geometry = new THREE.SphereGeometry(earthDisplayRadius * CLOUD_RADIUS_FACTOR, 48, 48);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    alphaMap: texture,
    transparent: true,
    opacity: CLOUD_OPACITY,
    depthWrite: false,
    roughness: 1,
    metalness: 0,
  });
  const uTime = timeUniform(clock);
  material.onBeforeCompile = (shader) => {
    shader.uniforms["uTime"] = uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCloudDir;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCloudDir = position;");
    shader.fragmentShader = shader.fragmentShader
      // After alphaMap's declaration, which the functions read.
      .replace(
        "#include <alphamap_pars_fragment>",
        `#include <alphamap_pars_fragment>${CLOUD_PARS}`,
      )
      .replace("#include <alphamap_fragment>", "diffuseColor.a *= cloudCover();");
  };
  const clouds = new THREE.Mesh(geometry, material);
  clouds.raycast = () => {}; // keep Earth picking clean (the larger sphere would occlude the surface)
  return clouds;
}
