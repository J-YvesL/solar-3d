// GLSL of the Milky Way (milkyWay.ts): the bake into the cube map and the sampling of it, with
// the settings that the shaders read.
import { DITHER_GLSL, SIMPLEX_NOISE_GLSL } from "#src/effects/shaderChunks";

/** Linear brightness of the band away from its center: the overall level of the Milky Way. */
const BAND_BRIGHTNESS = 0.015;
/** Linear brightness the central bulge adds toward Sagittarius. */
const BULGE_BRIGHTNESS = 0.036;
/** Share of the light the darkest dust lanes hide. */
const DUST_OPACITY = 0.85;
/** Side of a cube face in texels (6 × 1024² RGBA8 = 24 MB). */
export const FACE_SIZE = 1024;
/** Brightest storable value: the texels hold sqrt(color / MAX_STORED), fine in the darks. */
const MAX_STORED = 0.25;

export const BAKE_VERTEX = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";

export const BAKE_FRAGMENT = /* glsl */ `
${SIMPLEX_NOISE_GLSL}
${DITHER_GLSL}
uniform int uFace;

const float DEG = 0.017453292519943295;

float fbm(vec3 p) {
  float sum = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += amplitude * snoise(p);
    p = p * 2.03 + vec3(11.7, 5.3, 8.1);
    amplitude *= 0.5;
  }
  return sum;
}

// Direction of a texel of a cube face, as textureCube reads it (OpenGL convention).
vec3 faceDirection(vec2 st) {
  if (uFace == 0) return vec3(1.0, -st.y, -st.x);
  if (uFace == 1) return vec3(-1.0, -st.y, st.x);
  if (uFace == 2) return vec3(st.x, 1.0, st.y);
  if (uFace == 3) return vec3(st.x, -1.0, -st.y);
  if (uFace == 4) return vec3(st.x, -st.y, 1.0);
  return vec3(-st.x, -st.y, -1.0);
}

float gauss(float x, float width) { return exp(-(x * x) / (width * width)); }

// A brighter patch of the disk around galactic coordinates (l, b).
float patchAt(vec3 g, float lDeg, float bDeg, float radiusDeg) {
  vec3 c = vec3(cos(bDeg * DEG) * cos(lDeg * DEG), cos(bDeg * DEG) * sin(lDeg * DEG),
    sin(bDeg * DEG));
  float r = radiusDeg * DEG;
  return exp((dot(g, c) - 1.0) * 2.0 / (r * r));
}

void main() {
  vec3 g = normalize(faceDirection(gl_FragCoord.xy / ${FACE_SIZE.toFixed(1)} * 2.0 - 1.0));
  // Galactic longitude (0 at the center) and latitude, in degrees.
  float l = atan(g.y, g.x) / DEG;
  float b = asin(clamp(g.z, -1.0, 1.0)) / DEG;
  float toCenter = 0.5 + 0.5 * cos(l * DEG);

  vec3 warp = vec3(fbm(g * 3.0), fbm(g * 3.0 + 31.4), fbm(g * 3.0 + 67.2));
  vec3 q = g + warp * 0.09;
  float clouds = fbm(q * 7.0);
  float knots = fbm(q * 19.0 + 3.7);

  // The disk: wider and brighter toward the center, with ragged edges and star clouds.
  float width = mix(6.0, 8.5, pow(toCenter, 3.0));
  float lat = b + warp.x * 6.0;
  float disk = gauss(lat, width) + 0.16 * gauss(lat, width * 2.6);
  disk *= mix(0.65, 1.3, toCenter * toCenter);
  disk *= 1.0
    + 0.9 * patchAt(g, 27.0, -2.0, 7.0)   // Scutum
    + 0.6 * patchAt(g, 77.0, 1.0, 9.0)    // Cygnus
    + 0.6 * patchAt(g, -73.0, -1.0, 8.0); // Carina
  disk *= clamp(1.0 + 0.85 * clouds + 0.6 * knots, 0.2, 2.0);

  float bl = l + warp.y * 8.0;
  float bulge = gauss(bl, 16.0) * gauss(b + 2.0 + warp.z * 3.0, 11.5);
  bulge *= clamp(1.0 + 0.35 * clouds + 0.35 * knots, 0.5, 1.5);

  // Dust: the Great Rift from Cygnus to Centaurus, and filaments all along the plane.
  float riftSpan = smoothstep(-65.0, -30.0, l) * (1.0 - smoothstep(65.0, 95.0, l));
  float riftLat = b - 1.2 - 2.5 * smoothstep(10.0, 45.0, l) + warp.y * 7.0 + knots * 2.0;
  float rift = riftSpan * gauss(riftLat, 2.4 + 1.2 * clamp(clouds, -0.5, 1.0));
  rift *= smoothstep(-0.55, 0.15, fbm(q * 9.0 + 17.0));
  float filaments = 1.0 - abs(fbm(q * vec3(9.0, 9.0, 20.0) + 41.0) * 1.8);
  filaments = smoothstep(0.55, 1.0, filaments) * gauss(b + warp.z * 8.0, 6.0);
  float dust = clamp(rift * 1.15 + filaments * 0.45, 0.0, 1.0) * ${DUST_OPACITY.toFixed(2)};

  // Grain of the unresolved stars.
  float grain = 1.0 + 0.24 * snoise(g * 150.0) + 0.16 * snoise(g * 63.0);

  vec3 diskColor = mix(vec3(0.76, 0.84, 1.0), vec3(1.0, 0.9, 0.76), pow(toCenter, 4.0));
  vec3 color = diskColor * disk * ${BAND_BRIGHTNESS.toFixed(4)}
    + vec3(1.0, 0.73, 0.43) * bulge * ${BULGE_BRIGHTNESS.toFixed(4)};
  // Dust reddens what it lets through.
  color *= pow(vec3(1.0 - dust), vec3(0.85, 1.0, 1.2));
  color *= grain;

  vec3 stored = sqrt(clamp(color / ${MAX_STORED.toFixed(2)}, 0.0, 1.0));
  stored += (hash12(gl_FragCoord.xy + float(uFace) * 17.0) - 0.5) / 255.0 * step(1e-4, stored);
  gl_FragColor = vec4(stored, 1.0);
}
`;

// At infinity: only the camera's rotation applies, and the depth is the far plane.
export const SKY_VERTEX = /* glsl */ `
uniform mat3 uSceneToGalactic;
varying vec3 vGalacticDir;
void main() {
  vGalacticDir = uSceneToGalactic * position;
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position.z = gl_Position.w * 0.999999;
}
`;

// Dithered by one step of the 8-bit sRGB screen, whether the conversion to sRGB happens here
// (widget) or after the composer's half float targets (site). Black stays black.
export const SKY_FRAGMENT = /* glsl */ `
${DITHER_GLSL}
uniform samplerCube uMap;
uniform float uReady;
varying vec3 vGalacticDir;
void main() {
  vec3 stored = textureCube(uMap, vGalacticDir).rgb;
  vec3 color = stored * stored * ${MAX_STORED.toFixed(2)} * uReady;
  vec3 screen = sRGBTransferOETF(vec4(color, 1.0)).rgb;
  float noise = hash12(gl_FragCoord.xy) + hash12(gl_FragCoord.xy + 71.3) - 1.0;
  screen = max(screen + noise / 255.0 * min(screen * 255.0, 1.0), 0.0);
  color = mix(pow((screen + 0.055) / 1.055, vec3(2.4)), screen / 12.92,
    vec3(lessThanEqual(screen, vec3(0.04045))));
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
