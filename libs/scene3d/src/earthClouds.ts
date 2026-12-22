import * as THREE from "three";
import { timeUniform, type EffectClock } from "./sun";

// Earth's cloud layer (doc 05, "Earth cloud layer"): the satellite map, animated in the alpha
// sampling of a lit material. Three motions add up, all on the animation time:
// - a rigid eastward drift (a rotation about the axis, so it never deforms anything);
// - a swirling flow that stretches and folds the clouds, applied by flow mapping: two samples,
//   half a cycle apart, each displaced for one cycle only, cross-faded so that the one that
//   restarts is invisible. The deformation therefore never accumulates;
// - a slow swing of the density, so banks thicken and thin out.

// Look of the layer (angles are on the globe, times in animation seconds).
const CLOUD_RADIUS_FACTOR = 1.01; // cloud sphere radius = earth displayRadius × this
const CLOUD_OPACITY = 0.8; // global opacity, multiplied by the map; higher may bloom
const CLOUD_DRIFT = 0.006; // rad/s, eastward drift of the whole layer
const CLOUD_FLOW_SPEED = 0.005; // rad/s, typical speed of the swirls (rms)
const CLOUD_FLOW_CYCLE = 14; // s, life of one flow sample: longer deforms more but ghosts
const CLOUD_DENSITY_SWING = 0.35; // 0 = the density never changes, 1 = from none to double

// A GLSL float literal: it needs a decimal point, even for a whole number.
const float = (value: number): string => value.toFixed(5);

const CLOUD_PARS = /* glsl */ `
uniform float uTime;
varying vec3 vCloudDir;

// Gradient of one sine wave of the flow's stream function; k sets the size of the swirls.
vec3 cloudWave(vec3 p, vec3 k, float shift) {
  return normalize(k) * cos(dot(k, p) + shift);
}

// Swirling wind on the sphere: tangent, without sources or sinks, smooth at the poles.
// The waves shift slowly, so the swirls themselves change. About 1 in rms.
vec3 cloudFlow(vec3 p, float t) {
  vec3 g = cloudWave(p, vec3(4.1, 2.3, -3.2), t * 0.031)
    + cloudWave(p, vec3(-2.7, 5.2, 1.9), 1.7 - t * 0.023)
    + cloudWave(p, vec3(1.8, -3.9, 5.6), 4.1 + t * 0.027)
    + cloudWave(p, vec3(-5.9, -1.4, -4.3), 2.9 - t * 0.019)
    + 0.6 * cloudWave(p, vec3(11.3, -6.1, 4.7), 0.6 + t * 0.043)
    + 0.6 * cloudWave(p, vec3(-4.9, 9.8, -8.2), 5.3 - t * 0.037)
    + 0.6 * cloudWave(p, vec3(6.4, 7.7, 10.1), 3.5 + t * 0.047);
  return cross(p, g) / 1.3;
}

// The map in the direction dir, with the mip level given by dx and dy: the longitude jumps
// at ±180°, so screen derivatives of the UV would draw a seam there.
float cloudSample(vec3 dir, vec2 dx, vec2 dy) {
  float u = (atan(dir.z, -dir.x) - ${float(CLOUD_DRIFT)} * uTime) * RECIPROCAL_PI2;
  float v = 1.0 - acos(clamp(dir.y, -1.0, 1.0)) * RECIPROCAL_PI;
  return textureGrad(alphaMap, vec2(u, v), dx, dy).g;
}

float cloudCover() {
  vec3 p = normalize(vCloudDir);
  // UV derivatives worked out from the direction: continuous all around the globe.
  vec3 px = dFdx(p);
  vec3 py = dFdy(p);
  float r2 = max(dot(p.xz, p.xz), 1e-4);
  vec2 scale = vec2(RECIPROCAL_PI2 / r2, RECIPROCAL_PI / sqrt(r2));
  vec2 dx = vec2(p.z * px.x - p.x * px.z, px.y) * scale;
  vec2 dy = vec2(p.z * py.x - p.x * py.z, py.y) * scale;

  vec3 flow = cloudFlow(p, uTime) * ${float(CLOUD_FLOW_SPEED * CLOUD_FLOW_CYCLE)};
  // The cycle starts at a different time from place to place: no global pulse.
  float cycle = uTime * ${float(1 / CLOUD_FLOW_CYCLE)}
    + 0.5 * sin(dot(p, vec3(3.1, -4.7, 2.3))) + 0.5 * sin(dot(p, vec3(-5.3, 1.9, 4.1)));
  float phaseA = fract(cycle);
  float phaseB = fract(cycle + 0.5);
  float a = cloudSample(normalize(p - flow * (phaseA - 0.5)), dx, dy);
  float b = cloudSample(normalize(p - flow * (phaseB - 0.5)), dx, dy);
  float cover = mix(b, a, smoothstep(0.0, 1.0, 1.0 - abs(2.0 * phaseA - 1.0)));

  float swing = 0.5 * sin(dot(p, vec3(7.3, 2.1, -4.4)) + uTime * 0.13)
    + 0.5 * sin(dot(p, vec3(-3.2, 6.8, 5.1)) - uTime * 0.17);
  return clamp(cover * (1.0 + ${float(CLOUD_DENSITY_SWING)} * swing), 0.0, 1.0);
}
`;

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
