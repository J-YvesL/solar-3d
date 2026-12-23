import * as THREE from "three";
import { createMilkyWay } from "./milkyWay";
import { createStarCatalog } from "./starCatalog";
import { STAR_FRAGMENT, STAR_VERTEX } from "./stars.shaders";

// The sky of the site and the widget (doc 05, "Sky"): the Milky Way and the stars, both at
// infinity, so it has no radius and follows no camera.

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
