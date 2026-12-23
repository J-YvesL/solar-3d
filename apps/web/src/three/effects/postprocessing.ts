import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { AnimationTime } from "@solar/scene3d";
import { SunRaysPass } from "./SunRaysPass";

/** Bloom (doc 05, "Sun glow"): only what is brighter than the threshold glows. */
const BLOOM_STRENGTH = 0.7;
const BLOOM_RADIUS = 0.45;
const BLOOM_THRESHOLD = 0.85;
/** Multisampling of the composer's render targets (doc 05, "Renderer & global setup"). */
const MSAA_SAMPLES = 4;

/** EffectComposer: the scene, the Sun's light shafts, then bloom (doc 05). */
export function createComposer(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  sun: THREE.Mesh,
  animationTime: AnimationTime,
): EffectComposer {
  const composer = new EffectComposer(renderer);
  // Before the first render, and on both: the passes draw into renderTarget2.
  composer.renderTarget1.samples = MSAA_SAMPLES;
  composer.renderTarget2.samples = MSAA_SAMPLES;
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new SunRaysPass(scene, camera, sun, animationTime));
  const size = renderer.getSize(new THREE.Vector2());
  composer.addPass(new UnrealBloomPass(size, BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD));
  return composer;
}
