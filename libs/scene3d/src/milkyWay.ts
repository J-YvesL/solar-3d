import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { DITHER_GLSL, SIMPLEX_NOISE_GLSL } from "./shaderChunks";
import { galacticToSceneMatrix } from "./skyOrientation";

// The procedural Milky Way (doc 05, "Sky"): computed on the GPU into a cube map in galactic
// axes, one tile per frame after the first one, then only sampled. A cube map has no seam
// nor pole pinching.

/** Linear brightness of the band away from its center: the overall level of the Milky Way. */
const BAND_BRIGHTNESS = 0.015;
/** Linear brightness the central bulge adds toward Sagittarius. */
const BULGE_BRIGHTNESS = 0.036;
/** Share of the light the darkest dust lanes hide. */
const DUST_OPACITY = 0.85;
/** Side of a cube face in texels (6 × 1024² RGBA8 = 24 MB). */
const FACE_SIZE = 1024;
const TILES_PER_SIDE = 2;
/** Brightest storable value: the texels hold sqrt(color / MAX_STORED), fine in the darks. */
const MAX_STORED = 0.25;

const BAKE_FRAGMENT = /* glsl */ `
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
const SKY_VERTEX = /* glsl */ `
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
const SKY_FRAGMENT = /* glsl */ `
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

/**
 * The Milky Way behind everything. It draws nothing until its cube map is computed, which
 * starts after the first frame; disposing its material frees the map.
 */
export function createMilkyWay(): THREE.Mesh {
  const target = new THREE.WebGLCubeRenderTarget(FACE_SIZE, {
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
  });
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: target.texture },
      uReady: { value: 0 },
      uSceneToGalactic: { value: galacticToSceneMatrix().transpose() },
    },
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const bakeMaterial = new THREE.ShaderMaterial({
    uniforms: { uFace: { value: 0 } },
    vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: BAKE_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });

  const tiles = 6 * TILES_PER_SIDE * TILES_PER_SIDE;
  let tile = -1; // the first frame is drawn without waiting for the bake
  let canvas: HTMLCanvasElement | null = null;
  const restart = () => {
    tile = 0; // the context came back with an empty map
    material.uniforms["uReady"]!.value = 0;
  };

  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.raycast = () => {};
  mesh.userData["isEffect"] = true;
  mesh.onBeforeRender = (renderer) => {
    if (canvas === null) {
      canvas = renderer.domElement;
      canvas.addEventListener("webglcontextrestored", restart);
    }
    if (tile >= tiles) return;
    if (tile >= 0) bakeTile(renderer, target, bakeMaterial, tile);
    tile++;
    if (tile === tiles) material.uniforms["uReady"]!.value = 1;
  };
  material.addEventListener("dispose", () => {
    canvas?.removeEventListener("webglcontextrestored", restart);
    bakeMaterial.dispose();
    target.dispose();
  });
  return mesh;
}

/** Computes one tile of the cube map and leaves the renderer as it was. */
function bakeTile(
  renderer: THREE.WebGLRenderer,
  target: THREE.WebGLCubeRenderTarget,
  material: THREE.ShaderMaterial,
  tile: number,
): void {
  const perFace = TILES_PER_SIDE * TILES_PER_SIDE;
  const face = Math.floor(tile / perFace);
  const size = FACE_SIZE / TILES_PER_SIDE;
  const column = tile % TILES_PER_SIDE;
  const row = Math.floor((tile % perFace) / TILES_PER_SIDE);

  const previousTarget = renderer.getRenderTarget();
  const previousFace = renderer.getActiveCubeFace();
  const previousMipmap = renderer.getActiveMipmapLevel();
  const { autoClear } = renderer;
  const xr = renderer.xr.enabled;
  renderer.autoClear = false;
  renderer.xr.enabled = false;

  material.uniforms["uFace"]!.value = face;
  target.scissor.set(column * size, row * size, size, size);
  target.scissorTest = true;
  renderer.setRenderTarget(target, face);
  new FullScreenQuad(material).render(renderer);

  renderer.xr.enabled = xr;
  renderer.autoClear = autoClear;
  renderer.setRenderTarget(previousTarget, previousFace, previousMipmap);
}
