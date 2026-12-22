import * as THREE from "three";
import { createMilkyWay } from "./milkyWay";
import { createStarCatalog } from "./starCatalog";

// The sky of the site and the widget (doc 05, "Sky"): the Milky Way and the stars, both at
// infinity, so it has no radius and follows no camera.

/** Narrowest star in device px: below it a star jumps from pixel to pixel as the view turns. */
const MIN_STAR_PIXELS = 2.5;

const STAR_VERTEX = /* glsl */ `
attribute float size;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vDiameter;
void main() {
  vColor = color;
  vDiameter = max(size * uPixelRatio, ${MIN_STAR_PIXELS.toFixed(2)});
  gl_PointSize = vDiameter + 1.0; // room for the soft edge
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position.z = gl_Position.w * 0.999999;
}
`;

// A soft disc. Its alpha is applied to the linear color, so that the site (blending before
// the sRGB conversion) and the widget (after it) draw the same edge on a black sky.
const STAR_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vDiameter;
void main() {
  float d = length(gl_PointCoord - 0.5) * (vDiameter + 1.0);
  float alpha = 1.0 - smoothstep(vDiameter * 0.5 - 0.9, vDiameter * 0.5 + 0.5, d);
  gl_FragColor = vec4(vColor * alpha, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function createStars(): THREE.Points {
  const { directions, colors, sizes } = createStarCatalog();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(directions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uPixelRatio: { value: 1 } },
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const stars = new THREE.Points(geometry, material);
  stars.frustumCulled = false;
  stars.raycast = () => {};
  stars.onBeforeRender = (renderer) => {
    material.uniforms["uPixelRatio"]!.value = renderer.getPixelRatio();
  };
  return stars;
}

/** The sky: add it to the scene; `disposeObject` frees all of it. */
export function createSky(): THREE.Group {
  const sky = new THREE.Group();
  sky.add(createMilkyWay(), createStars());
  return sky;
}
