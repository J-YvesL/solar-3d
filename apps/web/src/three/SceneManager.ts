import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { SimulationClock, SIM_DAYS_PER_REAL_SECOND } from "../domain/simulationClock";
import type { SolarSystemModel } from "../domain/solarSystemModel";
import {
  isPlanetLike,
  orbitsPlanet,
  planetSystemId,
  type Body,
  type Layout,
} from "../domain/types";
import {
  AnimationTime,
  STARFIELD_RADIUS,
  createBodyObject,
  createOrbitFrame,
  createTextureSlots,
  createStarfield,
  createSunLights,
  createSunMesh,
  createTiltGroup,
  decorateBody,
  disposeObject,
  prepareSatelliteGltf,
  setOrbitPosition,
  spinRadians,
} from "@solar/scene3d";
import { ORBIT_SPREAD } from "../domain/scaling";
import { AssetStreamer } from "./AssetStreamer";
import {
  MOON_ORBIT_OPACITY,
  PLANET_ORBIT_OPACITY,
  createHitbox,
  createOrbitLine,
} from "./buildScene";
import {
  CameraDirector,
  SYSTEM_CAMERA_POSITION,
  SYSTEM_MAX_DISTANCE,
  SYSTEM_MIN_DISTANCE,
} from "./CameraDirector";
import { visitorLongitudeDeg } from "../domain/visitorLongitude";
import { createComposer } from "./postprocessing";
import { setPickTarget } from "./pickData";
import { Picker } from "./Picker";

/** Device pixel ratio cap: 1.5 keeps the scene sharp at 44 % of the fill rate of a 2× ratio. */
const MAX_PIXEL_RATIO = 1.5;
/** Perspective camera: vertical field of view (deg) and clip planes (doc 05). */
const CAMERA_FOV_DEG = 55;
const CAMERA_NEAR = 0.1;
const CAMERA_FAR = 5000 * ORBIT_SPREAD;
/** The starfield stays beyond the zoom-out bound of the system view (doc 05). */
const SITE_STARFIELD_RADIUS = STARFIELD_RADIUS * ORBIT_SPREAD;
/** OrbitControls inertia (doc 05). */
const CONTROLS_DAMPING = 0.08;

/** One body in the scene (doc 05, scene graph). */
interface SceneBodyEntry {
  /** Moves along the orbit; holds the tilt group and the hitbox. */
  anchor: THREE.Object3D;
  /** What is drawn and spun: a sphere, or the GLB group of a satellite (S24). */
  object: THREE.Object3D;
  /** S26 — invisible pick sphere on the anchor: GLB scaling and spin never affect it. */
  hitbox: THREE.Mesh;
  orbitRadius: number;
}

export class SceneManager {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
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

  private readonly bodies = new Map<string, SceneBodyEntry>();
  /** Per planet, the group of its moons and satellites, shown only around a focus on it. */
  private readonly moonGroups = new Map<string, THREE.Group>();

  private readonly _bodySelectedCbs = new Set<(id: string) => void>();
  private readonly _selectionClearedCbs = new Set<() => void>();
  private readonly onWindowResize = () => this.resize();

  // S14 — Earth city lights: per-frame updater, null when the night map is absent
  private earthNightUpdate: (() => void) | null = null;

  // S15 — pre-allocated vectors for Earth focus direction (click-time, not per-frame)
  private readonly _earthFocusWorldPos = new THREE.Vector3();
  private readonly _earthFocusDir = new THREE.Vector3();
  private readonly _earthFocusRotM = new THREE.Matrix4();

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

    // No canvas MSAA: the scene is drawn into the composer's render targets, never into the
    // multisampled canvas, which only received the final full-screen pass (doc 05).
    this.renderer = new THREE.WebGLRenderer({ antialias: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);

    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, w / h, CAMERA_NEAR, CAMERA_FAR);
    this.camera.position.copy(SYSTEM_CAMERA_POSITION);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = CONTROLS_DAMPING;
    this.controls.minDistance = SYSTEM_MIN_DISTANCE;
    this.controls.maxDistance = SYSTEM_MAX_DISTANCE;

    const { sunLight, ambient } = createSunLights();
    this.scene.add(createStarfield(SITE_STARFIELD_RADIUS), sunLight, ambient);
    const sunMesh = this.addSun();
    for (const planet of model.bodies.filter((b) => isPlanetLike(b.type))) {
      this.scene.add(this.buildPlanetSystem(planet));
    }

    this.composer = createComposer(
      this.renderer,
      this.scene,
      this.camera,
      sunMesh,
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
      this.bodies,
      this.renderer,
    );

    window.addEventListener("resize", this.onWindowResize);

    this.renderer.setAnimationLoop(() => {
      const delta = this.threeClock.getDelta();
      this.simClock.tick(delta);
      this.animationTime.tick(delta);
      this.animateBodies();
      this.earthNightUpdate?.();
      this.picker.update();
      this.cameraDirector.update(delta);
      this.controls.update();
      this.composer.render();
    });

    this.assets.start();
  }

  /**
   * Replaces a satellite's placeholder sphere with its GLB (S24), once the model has
   * loaded: same tilt group, spin and hitbox; the sphere is released.
   */
  private setSatelliteModel(bodyId: string, gltfScene: THREE.Group): void {
    const entry = this.bodies.get(bodyId);
    const parent = entry?.object.parent;
    if (entry === undefined || parent == null) return;
    const old = entry.object;
    const object = prepareSatelliteGltf(gltfScene.clone(), bodyId);
    object.rotation.y = old.rotation.y;
    parent.add(object);
    parent.remove(old);
    disposeObject(old);
    entry.object = object;
    setPickTarget(entry.hitbox, object);
    this.updatePickables(this.cameraDirector.focusedBodyId);
  }

  /** The Sun at the world origin: unlit sphere and hitbox, no orbit. */
  private addSun(): THREE.Mesh {
    const sun = this.model.bodies.find((b) => b.type === "star");
    const object = createSunMesh(this.animationTime);
    this.scene.add(object);
    if (sun === undefined) return object;
    const hitbox = createHitbox(sun.id, sun.displayRadius);
    setPickTarget(hitbox, object);
    this.scene.add(hitbox);
    this.bodies.set(sun.id, { anchor: object, object, hitbox, orbitRadius: 0 });
    return object;
  }

  /**
   * A planet (or Pluto, S28) on its orbit around the Sun, with its layers (Earth's night
   * lights and clouds, Saturn's rings) and the hidden group of its moons and satellites.
   */
  private buildPlanetSystem(planet: Body): THREE.Group {
    const system = new THREE.Group();
    const { anchor, tiltGroup, object } = this.addBodyNode(planet, system, PLANET_ORBIT_OPACITY);
    const nightUpdate = decorateBody(planet, object, tiltGroup, this.textures, this.animationTime);
    if (nightUpdate !== null) this.earthNightUpdate = nightUpdate;

    const moons = new THREE.Group();
    moons.visible = false;
    anchor.add(moons);
    this.moonGroups.set(planet.id, moons);
    // S23: a satellite's orbit plane also turns by its ascending node; moons ignore the node
    // longitude — documented simplification (doc 05).
    for (const moon of this.model.childrenOf(planet.id)) {
      this.addBodyNode(moon, moons, MOON_ORBIT_OPACITY);
    }
    return system;
  }

  /**
   * One body under `parent`: orbit plane and line, anchor at its orbit position, tilt group,
   * its object (a satellite starts as a sphere until its GLB arrives, `setSatelliteModel`)
   * spun to its rotation angle, and its hitbox on the anchor.
   */
  private addBodyNode(
    body: Body,
    parent: THREE.Object3D,
    orbitOpacity: number,
  ): { anchor: THREE.Object3D; tiltGroup: THREE.Group; object: THREE.Object3D } {
    const orbitRadius = body.orbitDisplayRadius ?? 0;
    const { outer, plane } = createOrbitFrame(body);
    parent.add(outer);
    plane.add(createOrbitLine(orbitRadius, orbitOpacity));

    const anchor = new THREE.Object3D();
    setOrbitPosition(anchor.position, orbitRadius, body.orbitalAngleDeg ?? 0);
    plane.add(anchor);

    const tiltGroup = createTiltGroup(body);
    anchor.add(tiltGroup);
    const object = createBodyObject(body, this.textures, new Map());
    object.rotation.y = spinRadians(body, body.rotationAngleDeg);
    tiltGroup.add(object);

    const hitbox = createHitbox(body.id, body.displayRadius);
    setPickTarget(hitbox, object);
    anchor.add(hitbox);

    this.bodies.set(body.id, { anchor, object, hitbox, orbitRadius });
    return { anchor, tiltGroup, object };
  }

  /** Shows the moons of `planetId` only (none for null). */
  private showMoonsOf(planetId: string | null): void {
    for (const [id, group] of this.moonGroups) group.visible = id === planetId;
  }

  /** The planet system a body belongs to (doc 05): the planet itself, or a moon's parent. */
  private planetSystemOf(bodyId: string): string | null {
    const body = this.model.byId(bodyId);
    return body !== undefined ? planetSystemId(body) : null;
  }

  /** Returns the visitor-meridian world direction for Earth, null for all other bodies. */
  private earthFocusDirection(bodyId: string): THREE.Vector3 | null {
    if (bodyId !== "earth") return null;
    const entry = this.bodies.get("earth");
    if (entry === undefined) return null;

    entry.object.getWorldPosition(this._earthFocusWorldPos);

    const { orbitalAngleDeg, rotationAngleDeg } = this.model.stateAt(
      "earth",
      this.simClock.simDaysSinceEpoch,
    );
    const lss = (((orbitalAngleDeg + 180 - rotationAngleDeg) % 360) + 360) % 360;
    const delta = visitorLongitudeDeg() - lss;

    // dSun = direction from Earth toward the Sun (sun is at the world origin)
    this._earthFocusDir.copy(this._earthFocusWorldPos).multiplyScalar(-1).normalize();

    // Rotate dSun around +Y by Δ to get the visitor-meridian outward direction
    this._earthFocusRotM.makeRotationY((delta * Math.PI) / 180);
    this._earthFocusDir.applyMatrix4(this._earthFocusRotM);

    return this._earthFocusDir;
  }

  private animateBodies(): void {
    const simDays = this.simClock.simDaysSinceEpoch;

    for (const [id, entry] of this.bodies) {
      const body = this.model.byId(id);
      if (body === undefined) continue;
      // Moons and satellites move only while their planet's group is shown.
      if (orbitsPlanet(body.type) && this.moonGroups.get(body.parentId ?? "")?.visible === false) {
        continue;
      }

      const { orbitalAngleDeg, rotationAngleDeg } = this.model.stateAt(id, simDays);

      if (entry.orbitRadius > 0) {
        setOrbitPosition(entry.anchor.position, entry.orbitRadius, orbitalAngleDeg);
      }

      // The sun has no tilt group, so no yaw to compensate (doc 05).
      entry.object.rotation.y = spinRadians(body, rotationAngleDeg);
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
    // Every planet and the Sun; moons and satellites only around their focused planet.
    const shownSystem = focusedId !== null ? this.planetSystemOf(focusedId) : null;
    const meshes: THREE.Mesh[] = [];
    for (const [id, entry] of this.bodies) {
      const body = this.model.byId(id);
      if (body === undefined) continue;
      if (orbitsPlanet(body.type) && body.parentId !== shownSystem) continue;
      // Every mesh of the object (a sphere, or the parts of a GLB), then the hitbox.
      entry.object.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes.push(child);
      });
      meshes.push(entry.hitbox);
    }
    this.picker.setPickables(meshes);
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
    this.showMoonsOf(this.planetSystemOf(bodyId));
    this.assets.prioritize(bodyId);
    this.updatePickables(bodyId);
    this.cameraDirector.focusBody(bodyId, layout, this.earthFocusDirection(bodyId));
  }

  resetView(): void {
    this.showMoonsOf(null);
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
    disposeObject(this.scene);
    for (const texture of this.textures.values()) texture.dispose();
    for (const pass of this.composer.passes) pass.dispose(); // not done by the composer
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
