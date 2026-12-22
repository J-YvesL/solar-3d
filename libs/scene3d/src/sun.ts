import * as THREE from "three";
import type { AnimationTime } from "./animationTime";
import { DITHER_GLSL, SIMPLEX_NOISE_GLSL, SPHERE_VERTEX_GLSL } from "./shaderChunks";

/** Radius of the Sun in the scene (doc 05). */
export const SUN_DISPLAY_RADIUS = 12;
/** Outer edge of the in-scene halo, in Sun radii (doc 05): it fades to nothing there. */
export const SUN_HALO_EXTENT = 1.6;

/** What the effects read of the animation clock. */
export type EffectClock = Pick<AnimationTime, "seconds">;

/** A `uTime` uniform that follows the clock by itself: no per-frame update to wire. */
export function timeUniform(clock: EffectClock): THREE.IUniform<number> {
  return {
    get value() {
      return clock.seconds;
    },
  };
}

// Granulation: domain-warped noise for the large convection cells, an animated cellular noise
// for the granules, a few dark spots, then limb darkening and a thin hot rim.
const SURFACE_FRAGMENT = /* glsl */ `
${SIMPLEX_NOISE_GLSL}
${DITHER_GLSL}
uniform float uTime;
varying vec3 vObjectDir;
varying vec3 vViewNormal;
varying vec3 vViewPosition;

vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

// Distance to the nearest of the moving feature points around p.
float cells(vec3 p, float t) {
  vec3 base = floor(p - 0.5);
  float d = 1.0;
  for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) for (int z = 0; z < 2; z++) {
    vec3 cell = base + vec3(x, y, z);
    vec3 h = hash33(cell + 17.0);
    vec3 point = cell + 0.5 + 0.38 * sin(t * (0.6 + h) + 6.2831853 * h.zxy);
    d = min(d, length(p - point));
  }
  return d;
}

void main() {
  vec3 p = vObjectDir;
  float t = uTime;
  vec3 warp = vec3(
    snoise(p * 2.6 + vec3(0.0, t * 0.05, 0.0)),
    snoise(p * 2.6 + vec3(19.1, 0.0, t * 0.05)),
    snoise(p * 2.6 + vec3(t * -0.05, 37.3, 0.0)));
  float large = (snoise(p * 2.0 + warp * 0.55 + vec3(t * 0.018))
    + 0.55 * snoise(p * 4.5 + warp * 0.9 - vec3(t * 0.045))
    + 0.30 * snoise(p * 10.0 + warp * 1.2 + vec3(t * 0.08))) / 1.6;
  vec3 gp = p * 21.0 + warp * 0.9;
  // Granules fade out when they get close to the pixel size (system view): no sparkling.
  float detail = 1.0 - smoothstep(0.18, 0.55, length(fwidth(gp)));
  float granules = detail > 0.0 ? mix(0.5, 1.0 - smoothstep(0.15, 0.95, cells(gp, t)), detail) : 0.5;
  float spot = smoothstep(0.62, 0.88, snoise(p * 2.3 + warp * 0.25 + vec3(4.2, t * 0.006, 1.7)));

  float heat = clamp(0.5 + large * 0.55 + (granules - 0.5) * 0.6 - spot * 0.55, 0.0, 1.0);
  vec3 color = mix(vec3(0.45, 0.05, 0.002), vec3(0.95, 0.27, 0.008), smoothstep(0.0, 0.45, heat));
  color = mix(color, vec3(1.12, 0.48, 0.035), smoothstep(0.4, 0.75, heat));
  color = mix(color, vec3(1.45, 0.95, 0.3), smoothstep(0.72, 1.0, heat));

  float mu = clamp(dot(normalize(vViewNormal), normalize(-vViewPosition)), 0.0, 1.0);
  color *= mix(vec3(0.5, 0.26, 0.14), vec3(1.08), pow(mu, 0.55));
  color += vec3(0.95, 0.3, 0.02) * pow(1.0 - mu, 3.0);
  gl_FragColor = vec4(dither(color), 1.0);
  #include <colorspace_fragment>
}
`;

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

// A quad facing the camera through the Sun's center: the sphere hides its middle.
const HALO_VERTEX = /* glsl */ `
varying vec2 vOffset;
void main() {
  vOffset = position.xy / ${SUN_DISPLAY_RADIUS.toFixed(1)};
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy;
  gl_Position = projectionMatrix * mv;
}
`;

// Straight rays: the brightness depends on the direction from the center only.
const HALO_FRAGMENT = /* glsl */ `
${SIMPLEX_NOISE_GLSL}
${DITHER_GLSL}
uniform float uTime;
varying vec2 vOffset;
void main() {
  float d = length(vOffset);
  vec2 dir = vOffset / max(d, 1e-4);
  float n = 0.65 * snoise(vec3(dir * 6.0, uTime * 0.16))
    + 0.45 * snoise(vec3(dir * 15.0, 7.0 - uTime * 0.27));
  float rays = pow(clamp(0.5 + 0.7 * n, 0.0, 1.0), 2.0);
  float above = max(d - 1.0, 0.0);
  float edge = 1.0 - smoothstep(1.1, ${SUN_HALO_EXTENT.toFixed(2)}, d);
  float light = (0.55 * exp(-above * 9.0) + rays * 1.1 * exp(-above * 3.2)) * edge;
  // The orange to gold of the site's light shafts.
  vec3 color = mix(vec3(0.95, 0.24, 0.02), vec3(1.0, 0.62, 0.18), clamp(light, 0.0, 1.0));
  gl_FragColor = vec4(dither(color * light), 1.0);
  #include <colorspace_fragment>
}
`;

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
