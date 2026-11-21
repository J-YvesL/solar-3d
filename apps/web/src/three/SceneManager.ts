import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { SimulationClock, SIM_DAYS_PER_REAL_SECOND } from "../domain/simulationClock";
import type { SolarSystemModel } from "../domain/solarSystemModel";
import { isPlanetLike, orbitsPlanet, planetSystemId, type Layout } from "../domain/types";
import {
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
import { AssetStreamer } from "./AssetStreamer";
import { createHitbox, createOrbitLine } from "./buildScene";
import {
  CameraDirector,
  SYSTEM_CAMERA_POSITION,
  SYSTEM_MAX_DISTANCE,
  SYSTEM_MIN_DISTANCE,
} from "./CameraDirector";
import { visitorLongitudeDeg } from "../domain/visitorLongitude";
import { createComposer } from "./postprocessing";
import { Picker } from "./Picker";

/** Device pixel ratio cap: 1.5 keeps the scene sharp at 44 % of the fill rate of a 2× ratio. */
const MAX_PIXEL_RATIO = 1.5;
/** Perspective camera: vertical field of view (deg) and clip planes (doc 05). */
const CAMERA_FOV_DEG = 55;
const CAMERA_NEAR = 0.1;
const CAMERA_FAR = 5000;
/** OrbitControls inertia (doc 05). */
const CONTROLS_DAMPING = 0.08;
/** Moon and satellite orbit lines are fainter than the planets' (doc 05). */
const MOON_ORBIT_OPACITY = 0.25;

export interface SceneBodyEntry {
  anchor: THREE.Object3D;
  mesh: THREE.Object3D; // THREE.Mesh for spheres, THREE.Group for GLTF models (S24)
  hitbox: THREE.Mesh; // S26 — invisible pick sphere, follows the anchor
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

  readonly sceneBodyMap = new Map<string, SceneBodyEntry>();
  readonly moonsGroupMap = new Map<string, THREE.Group>();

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

    // Sun + starfield
    const sunMesh = createSunMesh(this.textures);
    const { sunLight, ambient } = createSunLights();
    this.scene.add(createStarfield(), sunMesh, sunLight, ambient);

    const sunBody = model.bodies.find((b) => b.type === "star");
    if (sunBody !== undefined) {
      const sunHitbox = createHitbox(sunBody.id, sunBody.displayRadius);
      sunHitbox.userData["pickTarget"] = sunMesh;
      this.scene.add(sunHitbox);
      this.sceneBodyMap.set(sunBody.id, {
        anchor: sunMesh,
        mesh: sunMesh,
        hitbox: sunHitbox,
        orbitRadius: 0,
      });
    }

    this.buildSolarSystem();

    this.composer = createComposer(this.renderer, this.scene, this.camera);

    // Picker
    this.picker = new Picker(
      this.camera,
      this.renderer.domElement,
      (bodyId) => this.handleBodyPick(bodyId),
      () => this.handleSelectionClear(),
    );
    this.updatePickables(null);

    // CameraDirector
    this.cameraDirector = new CameraDirector(
      this.camera,
      this.controls,
      this.model,
      this.sceneBodyMap,
      this.renderer,
    );

    window.addEventListener("resize", this.onWindowResize);

    this.renderer.setAnimationLoop(() => {
      const delta = this.threeClock.getDelta();
      this.simClock.tick(delta);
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
    const entry = this.sceneBodyMap.get(bodyId);
    const parent = entry?.mesh.parent;
    if (entry === undefined || parent == null) return;
    const old = entry.mesh;
    const object = prepareSatelliteGltf(gltfScene.clone(), bodyId);
    object.rotation.y = old.rotation.y;
    parent.add(object);
    parent.remove(old);
    disposeObject(old);
    entry.mesh = object;
    entry.hitbox.userData["pickTarget"] = object;
    this.updatePickables(this.cameraDirector.focusedBodyId);
  }

  private buildSolarSystem(): void {
    // Planets + Pluto (dwarf planet, S28) are built as planet systems with their moons.
    const planets = this.model.bodies.filter((b) => isPlanetLike(b.type));

    for (const planet of planets) {
      const orbitRadius = planet.orbitDisplayRadius ?? 0;
      const moons = this.model.childrenOf(planet.id);

      const planetSystem = new THREE.Group();

      const { outer: orbitGroup, plane } = createOrbitFrame(planet);
      planetSystem.add(orbitGroup);
      plane.add(createOrbitLine(orbitRadius));

      const anchor = new THREE.Object3D();
      setOrbitPosition(anchor.position, orbitRadius, planet.orbitalAngleDeg ?? 0);
      plane.add(anchor);

      const tiltGroup = createTiltGroup(planet);
      anchor.add(tiltGroup);

      const mesh = createBodyObject(planet, this.textures, new Map());
      mesh.rotation.y = spinRadians(planet, planet.rotationAngleDeg);
      tiltGroup.add(mesh);

      // S14 / S29 / rings — Earth night lights and clouds, Saturn's rings (doc 05)
      const nightUpdate = decorateBody(planet, mesh, tiltGroup, this.textures);
      if (nightUpdate !== null) this.earthNightUpdate = nightUpdate;

      const moonsGroup = new THREE.Group();
      moonsGroup.visible = false;
      anchor.add(moonsGroup);
      this.moonsGroupMap.set(planet.id, moonsGroup);

      for (const moon of moons) {
        const moonOrbitRadius = moon.orbitDisplayRadius ?? 0;

        // S23: satellites get an ascending-node yaw around their orbit plane; moons
        // ignore the node longitude — documented simplification (doc 05).
        const { outer: moonOrbitGroup, plane: moonPlane } = createOrbitFrame(moon);
        moonsGroup.add(moonOrbitGroup);
        moonPlane.add(createOrbitLine(moonOrbitRadius, MOON_ORBIT_OPACITY));

        const moonAnchor = new THREE.Object3D();
        setOrbitPosition(moonAnchor.position, moonOrbitRadius, moon.orbitalAngleDeg ?? 0);
        moonPlane.add(moonAnchor);

        const moonTiltGroup = createTiltGroup(moon);
        moonAnchor.add(moonTiltGroup);

        // S24: a sphere for satellites until their GLB arrives (setSatelliteModel).
        const moonMesh = createBodyObject(moon, this.textures, new Map());
        moonMesh.rotation.y = spinRadians(moon, moon.rotationAngleDeg);
        moonTiltGroup.add(moonMesh);

        // S26 — hitbox on the anchor (not the tilt group): GLB scaling/spin never affects it
        const moonHitbox = createHitbox(moon.id, moon.displayRadius);
        moonHitbox.userData["pickTarget"] = moonMesh;
        moonAnchor.add(moonHitbox);

        this.sceneBodyMap.set(moon.id, {
          anchor: moonAnchor,
          mesh: moonMesh,
          hitbox: moonHitbox,
          orbitRadius: moonOrbitRadius,
        });
      }

      // S26 — hitbox on the anchor (not the tilt group), see moon hitbox note above
      const hitbox = createHitbox(planet.id, planet.displayRadius);
      hitbox.userData["pickTarget"] = mesh;
      anchor.add(hitbox);

      this.sceneBodyMap.set(planet.id, { anchor, mesh, hitbox, orbitRadius });
      this.scene.add(planetSystem);
    }
  }

  /** Returns the visitor-meridian world direction for Earth, null for all other bodies. */
  private earthFocusDirection(bodyId: string): THREE.Vector3 | null {
    if (bodyId !== "earth") return null;
    const entry = this.sceneBodyMap.get("earth");
    if (entry === undefined) return null;

    entry.mesh.getWorldPosition(this._earthFocusWorldPos);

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

    for (const [id, entry] of this.sceneBodyMap) {
      const body = this.model.byId(id);
      if (body === undefined) continue;

      if (orbitsPlanet(body.type) && body.parentId !== null) {
        const mg = this.moonsGroupMap.get(body.parentId);
        if (mg !== undefined && !mg.visible) continue;
      }

      const { orbitalAngleDeg, rotationAngleDeg } = this.model.stateAt(id, simDays);

      if (entry.orbitRadius > 0) {
        setOrbitPosition(entry.anchor.position, entry.orbitRadius, orbitalAngleDeg);
      }

      // The sun has no tilt group, so no yaw to compensate (doc 05).
      entry.mesh.rotation.y = spinRadians(body, rotationAngleDeg);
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
    const meshes: THREE.Mesh[] = [];
    // Resolve which planet's moons/satellites are pickable (handles moon/satellite-is-focused case)
    const focused = focusedId !== null ? this.model.byId(focusedId) : undefined;
    const moonParentId = focused !== undefined ? planetSystemId(focused) : null;

    // Collect Mesh instances from an Object3D (handles both plain Mesh and GLTF Group).
    const collectMeshes = (obj: THREE.Object3D): void => {
      if (obj instanceof THREE.Mesh) {
        meshes.push(obj);
      } else {
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) meshes.push(child);
        });
      }
    };

    for (const [id, entry] of this.sceneBodyMap) {
      const body = this.model.byId(id);
      if (body === undefined) continue;
      if (orbitsPlanet(body.type)) {
        if (body.parentId === moonParentId) {
          collectMeshes(entry.mesh);
          meshes.push(entry.hitbox);
        }
      } else {
        collectMeshes(entry.mesh);
        meshes.push(entry.hitbox);
      }
    }
    this.picker.setPickables(meshes);
    this.picker.setFocused(focusedId !== null);
    this.picker.setFocusedBodyId(focusedId);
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
    if (this.cameraDirector.isTransitioning) return;
    if (this.cameraDirector.focusedBodyId === bodyId) return;

    const prevId = this.cameraDirector.focusedBodyId;

    // The planet whose moons group is shown: the planet itself, or a moon's parent.
    const ownerPlanetId = (id: string | null): string | null => {
      const b = id !== null ? this.model.byId(id) : undefined;
      return b !== undefined ? planetSystemId(b) : null;
    };

    const prevPlanetId = ownerPlanetId(prevId);
    const newPlanetId = ownerPlanetId(bodyId);

    // Hide the previous planet's moonsGroup when moving to a different planet context
    if (prevPlanetId !== null && prevPlanetId !== newPlanetId) {
      const prev = this.moonsGroupMap.get(prevPlanetId);
      if (prev !== undefined) prev.visible = false;
    }

    // Show the new planet's moonsGroup (planet focus, or moon/satellite focus)
    if (newPlanetId !== null) {
      const mg = this.moonsGroupMap.get(newPlanetId);
      if (mg !== undefined) mg.visible = true;
    }

    this.assets.prioritize(bodyId);
    this.updatePickables(bodyId);
    this.cameraDirector.focusBody(bodyId, layout, this.earthFocusDirection(bodyId));
  }

  resetView(): void {
    const prevId = this.cameraDirector.focusedBodyId;
    if (prevId !== null) {
      // For moons/satellites, hide the parent planet's moonsGroup
      const prevBody = this.model.byId(prevId);
      const planetId = (prevBody !== undefined ? planetSystemId(prevBody) : null) ?? prevId;
      const mg = this.moonsGroupMap.get(planetId);
      if (mg !== undefined) mg.visible = false;
    }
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
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
