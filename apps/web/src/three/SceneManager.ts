import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { SimulationClock, SIM_DAYS_PER_REAL_SECOND } from "#src/domain/time/simulationClock";
import type { SolarSystemModel } from "#src/domain/bodies/solarSystemModel";
import type { Layout } from "#src/domain/bodies/types";
import { AnimationTime, createTextureSlots, disposeObject } from "@solar/scene3d";
import { ORBIT_SPREAD } from "#src/domain/bodies/scaling";
import { AssetStreamer } from "#src/three/scene/AssetStreamer";
import { SolarSystemScene } from "#src/three/scene/SolarSystemScene";
import {
  CameraDirector,
  SYSTEM_CAMERA_POSITION,
  SYSTEM_MAX_DISTANCE,
  SYSTEM_MIN_DISTANCE,
} from "#src/three/camera/CameraDirector";
import { createComposer } from "#src/three/effects/postprocessing";
import { Picker } from "#src/three/picking/Picker";

/** Device pixel ratio cap: 1.5 keeps the scene sharp at 44 % of the fill rate of a 2× ratio. */
const MAX_PIXEL_RATIO = 1.5;
/** Perspective camera: vertical field of view (deg) and clip planes (doc 05). */
const CAMERA_FOV_DEG = 55;
const CAMERA_NEAR = 0.1;
const CAMERA_FAR = 5000 * ORBIT_SPREAD;
/** OrbitControls inertia (doc 05). */
const CONTROLS_DAMPING = 0.08;

export class SceneManager {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly solarScene: SolarSystemScene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly composer: EffectComposer;
  private readonly model: SolarSystemModel;
  /** Texture slots: placeholders in flat colors until the streamer swaps the images in. */
  private readonly textures: Map<string, THREE.Texture>;
  private readonly assets: AssetStreamer;
  private readonly picker: Picker;
  private readonly cameraDirector: CameraDirector;

  private readonly threeClock = new THREE.Clock();
  private readonly simClock = new SimulationClock(SIM_DAYS_PER_REAL_SECOND);
  /** Seconds of visual effects, apart from the simulated (real) time. */
  private readonly animationTime = new AnimationTime();

  private readonly _bodySelectedCbs = new Set<(id: string) => void>();
  private readonly _selectionClearedCbs = new Set<() => void>();
  private readonly onWindowResize = () => this.resize();

  constructor(container: HTMLElement, model: SolarSystemModel) {
    this.model = model;
    this.textures = createTextureSlots((name) => model.byId(name)?.color ?? null);
    this.assets = new AssetStreamer(
      this.textures,
      (texture) => this.renderer.initTexture(texture),
      (iss) => this.setSatelliteModel("iss", iss),
      (bodyId) => model.childrenOf(bodyId).map((child) => child.id),
    );

    const w = window.innerWidth;
    const h = window.innerHeight;

    // No canvas MSAA: the canvas only receives the final full-screen pass. The multisampling is
    // on the composer's render targets, where the scene is drawn (doc 05).
    this.renderer = new THREE.WebGLRenderer({ antialias: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, w / h, CAMERA_NEAR, CAMERA_FAR);
    this.camera.position.copy(SYSTEM_CAMERA_POSITION);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = CONTROLS_DAMPING;
    this.controls.minDistance = SYSTEM_MIN_DISTANCE;
    this.controls.maxDistance = SYSTEM_MAX_DISTANCE;

    this.solarScene = new SolarSystemScene(model, this.textures, this.animationTime);

    this.composer = createComposer(
      this.renderer,
      this.solarScene.scene,
      this.camera,
      this.solarScene.sunMesh,
      this.animationTime,
    );

    this.picker = new Picker(
      this.camera,
      this.renderer.domElement,
      (bodyId) => this.handleBodyPick(bodyId),
      () => this.handleSelectionClear(),
    );
    this.updatePickables(null);

    this.cameraDirector = new CameraDirector(
      this.camera,
      this.controls,
      this.model,
      this.solarScene.bodies,
      this.renderer,
    );

    window.addEventListener("resize", this.onWindowResize);

    this.renderer.setAnimationLoop(() => {
      const delta = this.threeClock.getDelta();
      this.simClock.tick(delta);
      this.animationTime.tick(delta);
      this.solarScene.animate(this.simClock.simDaysSinceEpoch);
      this.picker.update();
      this.cameraDirector.update(delta);
      this.controls.update();
      this.composer.render();
    });

    this.assets.start();
  }

  /** Swaps a satellite's GLB in, then picks against its new meshes. */
  private setSatelliteModel(bodyId: string, gltfScene: THREE.Group): void {
    if (this.solarScene.setSatelliteModel(bodyId, gltfScene)) {
      this.updatePickables(this.cameraDirector.focusedBodyId);
    }
  }

  private handleBodyPick(bodyId: string): void {
    if (this.cameraDirector.isTransitioning) return;
    for (const cb of this._bodySelectedCbs) cb(bodyId);
  }

  private handleSelectionClear(): void {
    if (this.cameraDirector.isTransitioning) return;
    for (const cb of this._selectionClearedCbs) cb();
  }

  private updatePickables(focusedId: string | null): void {
    this.picker.setPickables(this.solarScene.pickablesFor(focusedId));
    this.picker.setFocus(focusedId);
  }

  onBodySelected(cb: (bodyId: string) => void): () => void {
    this._bodySelectedCbs.add(cb);
    return () => this._bodySelectedCbs.delete(cb);
  }

  onSelectionCleared(cb: () => void): () => void {
    this._selectionClearedCbs.add(cb);
    return () => this._selectionClearedCbs.delete(cb);
  }

  focusBody(bodyId: string, layout: Layout): void {
    if (this.cameraDirector.isTransitioning || this.cameraDirector.focusedBodyId === bodyId) return;
    this.solarScene.showMoonsOf(this.solarScene.planetSystemOf(bodyId));
    this.assets.prioritize(bodyId);
    this.updatePickables(bodyId);
    const simDays = this.simClock.simDaysSinceEpoch;
    const direction = this.solarScene.earthFocusDirection(bodyId, simDays);
    this.cameraDirector.focusBody(bodyId, layout, direction);
  }

  resetView(): void {
    this.solarScene.showMoonsOf(null);
    this.updatePickables(null);
    this.cameraDirector.resetView();
  }

  setFocusLayout(layout: Layout): void {
    this.cameraDirector.setFocusLayout(layout);
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.cameraDirector.onResize();
  }

  dispose(): void {
    this.assets.dispose();
    this.renderer.setAnimationLoop(null);
    window.removeEventListener("resize", this.onWindowResize);
    this.picker.dispose();
    disposeObject(this.solarScene.scene);
    for (const texture of this.textures.values()) texture.dispose();
    for (const pass of this.composer.passes) pass.dispose(); // not done by the composer
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
