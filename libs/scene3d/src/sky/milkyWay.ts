import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import {
  BAKE_FRAGMENT,
  BAKE_VERTEX,
  FACE_SIZE,
  SKY_FRAGMENT,
  SKY_VERTEX,
} from "./milkyWay.shaders";
import { galacticToSceneMatrix } from "./skyOrientation";

// The procedural Milky Way (doc 05, "Sky"): computed on the GPU into a cube map in galactic
// axes, one tile per frame after the first one, then only sampled. A cube map has no seam
// nor pole pinching.

const TILES_PER_SIDE = 2;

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
    vertexShader: BAKE_VERTEX,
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
