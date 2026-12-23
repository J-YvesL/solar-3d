// GLSL of the Sun's light shafts (SunRaysPass.ts), with the settings that only the shaders read.
import { DITHER_GLSL, SIMPLEX_NOISE_GLSL, SUN_DISPLAY_RADIUS } from "@solar/scene3d";

/** Brightness of the shafts (doc 05, "Light shafts"). */
const SHAFT_INTENSITY = 2;
/** Distances above the limb, in apparent radii, where the shafts start to fade and are gone. */
const FADE_START = 1.5;
const FADE_END = 4.4;
/** Share of the shafts' light kept on the Sun's rim, inside its disc. */
const RIM_LIGHT = 0.45;
/** Samples of each radial blur. */
const BLUR_SAMPLES = 24;
/**
 * How far in front of the Sun a body hides all the light, and behind it none: the light fills
 * the space around the Sun, so in between a body hides a part of it.
 */
const LIGHT_DEPTH = 4 * SUN_DISPLAY_RADIUS;

// Mask channels: R = light emitted by the Sun, G = the share of the light a body hides.
// The patches of light near the limb are what the radial blur stretches into shafts. Their noise
// is sampled in the frame of the Sun as seen from the camera, not on its turning surface: from
// wherever the camera looks, a shaft stays where it is around the disc, and only time moves it.
// The mask camera looks at the Sun's center, so that frame is its view space.
export const EMITTER_FRAGMENT = /* glsl */ `
${SIMPLEX_NOISE_GLSL}
uniform float uTime;
uniform float uSunDistance;
varying vec3 vViewNormal;
varying vec3 vViewPosition;
void main() {
  // The pixel's place over the disc, in apparent radii, lifted onto a hemisphere facing the
  // camera: a direction, so there is no seam around the disc.
  vec2 disc = normalize(vViewPosition).xy * uSunDistance;
  vec3 dir = vec3(disc, sqrt(max(1.0 - dot(disc, disc), 0.0)));
  float n = 0.65 * snoise(dir * 4.5 + vec3(uTime * 0.07))
    + 0.45 * snoise(dir * 10.0 - vec3(uTime * 0.11));
  float patches = pow(clamp(0.5 + 0.75 * n, 0.0, 1.0), 2.5);
  float mu = clamp(dot(normalize(vViewNormal), normalize(-vViewPosition)), 0.0, 1.0);
  float rim = 1.0 - smoothstep(0.15, 0.85, mu);
  gl_FragColor = vec4(patches * (0.25 + 1.6 * rim) + 0.04, 0.0, 0.0, 1.0);
}
`;

export const BODY_VERTEX = /* glsl */ `
varying vec2 vUv;
varying float vDepth;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

export const BODY_FRAGMENT = /* glsl */ `
uniform float uSunDepth;
uniform float uOpacity;
#ifdef HAS_MAP
uniform sampler2D uMap;
#endif
varying vec2 vUv;
varying float vDepth;
void main() {
  float hidden = smoothstep(-${LIGHT_DEPTH.toFixed(1)}, ${LIGHT_DEPTH.toFixed(1)}, uSunDepth - vDepth);
  float alpha = uOpacity;
#ifdef HAS_MAP
  alpha *= texture2D(uMap, vUv).a;
#endif
  gl_FragColor = vec4(0.0, hidden, 0.0, alpha);
}
`;

export const QUAD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/** Radial blur of the emitted light toward the Sun. */
export const BLUR_FRAGMENT = /* glsl */ `
${DITHER_GLSL}
uniform sampler2D tDiffuse;
uniform vec2 uCenter;
uniform float uLength;
uniform float uDecay;
varying vec2 vUv;
void main() {
  vec2 delta = (uCenter - vUv) * uLength / ${BLUR_SAMPLES.toFixed(1)};
  vec2 uv = vUv + delta * hash12(gl_FragCoord.xy);
  float sum = 0.0;
  float weight = 1.0;
  float total = 0.0;
  for (int i = 0; i < ${BLUR_SAMPLES}; i++) {
    sum += texture2D(tDiffuse, uv).r * weight;
    total += weight;
    weight *= uDecay;
    uv += delta;
  }
  gl_FragColor = vec4(sum / total, 0.0, 0.0, 1.0);
}
`;

// Added over the scene, at full resolution.
export const COMPOSITE_FRAGMENT = /* glsl */ `
${DITHER_GLSL}
uniform sampler2D tRays;
uniform sampler2D tMask;
uniform float uStrength;
uniform mat3 uToMask;
uniform float uMaskTan;
uniform vec3 uSunView;
uniform vec4 uUnproject;
varying vec2 vUv;
void main() {
  // The view ray of the pixel, and where it falls in the mask.
  vec3 ray = normalize(vec3((vUv * 2.0 - 1.0) * uUnproject.xy + uUnproject.zw, -1.0));
  vec3 toMask = uToMask * ray;
  vec2 maskUv = toMask.xy / max(-toMask.z, 1e-3) / (2.0 * uMaskTan) + 0.5;
  float hidden = texture2D(tMask, maskUv).g;
  float light = texture2D(tRays, maskUv).r;
  vec3 color = mix(vec3(0.95, 0.24, 0.02), vec3(1.15, 0.62, 0.18), smoothstep(0.05, 0.4, light));
  // How close the view ray passes to the Sun's center, in Sun radii.
  float limb = length(cross(uSunView, ray));
  // Distance above the Sun's limb, in apparent radii: from the angle between the view ray and
  // the Sun's center, so that perspective stretches the shafts of an off-axis Sun as its disc.
  float above = max(limb / max(dot(uSunView, ray), 1e-3) * sqrt(dot(uSunView, uSunView) - 1.0) - 1.0, 0.0);
  float shafts = light * ${SHAFT_INTENSITY.toFixed(2)} * exp(-above * 0.28)
    * (1.0 - smoothstep(${FADE_START.toFixed(2)}, ${FADE_END.toFixed(2)}, above));
  // A thin halo that bodies do not shadow, so a transit never cuts a pitch black wedge.
  float halo = 0.16 * exp(-above * 2.2);
  // Over the disc, little light (the granulation stays), rising to a soft golden rim. The disc
  // is where limb is under 1, known at full resolution (the mask, whose texels are not the
  // screen's pixels, would outline it). The threshold is a hair under 1 because the sphere's
  // facets lie just inside it.
  float overDisc = mix(0.1, ${RIM_LIGHT.toFixed(2)}, smoothstep(0.85, 1.0, limb));
  float keep = (1.0 - hidden) * mix(overDisc, 1.0, step(0.9997, limb));
  gl_FragColor = vec4(dither(color * (shafts + halo) * keep * uStrength), 1.0);
}
`;
