import * as THREE from "three";
import type { SolarSystemModel } from "#src/domain/bodies/solarSystemModel";
import {
  isPlanetLike,
  orbitsPlanet,
  planetSystemId,
  type DisplayBody,
} from "#src/domain/bodies/types";
import {
  createBodyObject,
  createOrbitFrame,
  createSky,
  createSunLights,
  createSunMesh,
  createTiltGroup,
  decorateBody,
  disposeObject,
  prepareSatelliteGltf,
  setOrbitPosition,
  spinRadians,
  type AnimationTime,
} from "@solar/scene3d";
import { earthFocusDeltaDeg } from "#src/domain/time/earthFocus";
import { visitorLongitudeDeg } from "#src/domain/time/visitorLongitude";
import { setPickTarget } from "#src/three/picking/pickData";
import {
  MOON_ORBIT_OPACITY,
  PLANET_ORBIT_OPACITY,
  createHitbox,
  createOrbitLine,
} from "./buildScene";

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

/**
 * The scene graph of the whole system (doc 05): sky, lights and bodies, their animation and
 * which of them are shown and pickable. It draws nothing: camera and rendering are
 * `SceneManager`'s.
 */
export class SolarSystemScene {
  readonly scene = new THREE.Scene();
  /** The Sun's mesh, the source of the light shafts. */
  readonly sunMesh: THREE.Mesh;

  private readonly _bodies = new Map<string, SceneBodyEntry>();
  /** Per planet, the group of its moons and satellites, shown only around a focus on it. */
  private readonly moonGroups = new Map<string, THREE.Group>();

  // S14 — Earth city lights: per-frame updater, null when the night map is absent
  private earthNightUpdate: (() => void) | null = null;

  // S15 — pre-allocated vectors for Earth focus direction (click-time, not per-frame)
  private readonly _earthFocusWorldPos = new THREE.Vector3();
  private readonly _earthFocusDir = new THREE.Vector3();
  private readonly _earthFocusRotM = new THREE.Matrix4();

  constructor(
    private readonly model: SolarSystemModel,
    private readonly textures: Map<string, THREE.Texture>,
    private readonly animationTime: AnimationTime,
  ) {
    this.scene.background = new THREE.Color(0x000000);

    const { sunLight, ambient } = createSunLights();
    this.scene.add(createSky(), sunLight, ambient);
    this.sunMesh = this.addSun();
    for (const planet of model.bodies.filter((b) => isPlanetLike(b.type))) {
      this.scene.add(this.buildPlanetSystem(planet));
    }
  }

  /** Every body in the scene, by id. */
  get bodies(): ReadonlyMap<string, SceneBodyEntry> {
    return this._bodies;
  }

  /** Moves and spins the shown bodies to `simDays`, then updates the Earth's night lights. */
  animate(simDays: number): void {
    this.animateBodies(simDays);
    this.earthNightUpdate?.();
  }

  /**
   * Replaces a satellite's placeholder sphere with its GLB (S24), once the model has
   * loaded: same tilt group, spin and hitbox; the sphere is released. False when nothing was
   * replaced: the pickable meshes are then unchanged.
   */
  setSatelliteModel(bodyId: string, gltfScene: THREE.Group): boolean {
    const entry = this._bodies.get(bodyId);
    const parent = entry?.object.parent;
    if (entry === undefined || parent == null) return false;
    const old = entry.object;
    const object = prepareSatelliteGltf(gltfScene.clone(), bodyId);
    object.rotation.y = old.rotation.y;
    parent.add(object);
    parent.remove(old);
    disposeObject(old);
    entry.object = object;
    setPickTarget(entry.hitbox, object);
    return true;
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
    this._bodies.set(sun.id, { anchor: object, object, hitbox, orbitRadius: 0 });
    return object;
  }

  /**
   * A planet (or Pluto, S28) on its orbit around the Sun, with its layers (Earth's night
   * lights and clouds, Saturn's rings) and the hidden group of its moons and satellites.
   */
  private buildPlanetSystem(planet: DisplayBody): THREE.Group {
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
    body: DisplayBody,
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

    this._bodies.set(body.id, { anchor, object, hitbox, orbitRadius });
    return { anchor, tiltGroup, object };
  }

  /** Shows the moons of `planetId` only (none for null). */
  showMoonsOf(planetId: string | null): void {
    for (const [id, group] of this.moonGroups) group.visible = id === planetId;
  }

  /** The planet system a body belongs to (doc 05): the planet itself, or a moon's parent. */
  planetSystemOf(bodyId: string): string | null {
    const body = this.model.byId(bodyId);
    return body !== undefined ? planetSystemId(body) : null;
  }

  /** The meshes a pointer can hit while `focusedId` is focused (null in the system view). */
  pickablesFor(focusedId: string | null): THREE.Mesh[] {
    // Every planet and the Sun; moons and satellites only around their focused planet.
    const shownSystem = focusedId !== null ? this.planetSystemOf(focusedId) : null;
    const meshes: THREE.Mesh[] = [];
    for (const [id, entry] of this._bodies) {
      const body = this.model.byId(id);
      if (body === undefined) continue;
      if (orbitsPlanet(body.type) && body.parentId !== shownSystem) continue;
      // Every mesh of the object (a sphere, or the parts of a GLB), then the hitbox.
      entry.object.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes.push(child);
      });
      meshes.push(entry.hitbox);
    }
    return meshes;
  }

  /** Returns the visitor-meridian world direction for Earth, null for all other bodies. */
  earthFocusDirection(bodyId: string, simDays: number): THREE.Vector3 | null {
    if (bodyId !== "earth") return null;
    const entry = this._bodies.get("earth");
    if (entry === undefined) return null;

    entry.object.getWorldPosition(this._earthFocusWorldPos);

    const { orbitalAngleDeg, rotationAngleDeg } = this.model.stateAt("earth", simDays);
    const delta = earthFocusDeltaDeg(orbitalAngleDeg, rotationAngleDeg, visitorLongitudeDeg());

    // dSun = direction from Earth toward the Sun (sun is at the world origin)
    this._earthFocusDir.copy(this._earthFocusWorldPos).multiplyScalar(-1).normalize();

    // Rotate dSun around +Y by Δ to get the visitor-meridian outward direction
    this._earthFocusRotM.makeRotationY((delta * Math.PI) / 180);
    this._earthFocusDir.applyMatrix4(this._earthFocusRotM);

    return this._earthFocusDir;
  }

  private animateBodies(simDays: number): void {
    for (const [id, entry] of this._bodies) {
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
}
