import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { BodyDto, ShowBodyResult, SunOrbit } from "@solar/shared";
import {
  createBodyObject,
  createOrbitFrame,
  createStarfield,
  createSun,
  createTiltGroup,
  decorateBody,
  preloadSandboxedModels,
  preloadTextures,
  setOrbitPosition,
  spinRadians,
  textureNamesFor,
  type SceneBody,
} from "@solar/shared/three";

// Single-body 3D view of the MCP widget (doc 04). Everything the body is made of — mesh,
// tilt, spin, rings, clouds, night lights, ISS model, Sun light — comes from
// @solar/shared/three, as on the site; only the camera and the render loop are the
// widget's own. The body sits where the site puts it relative to the Sun (light from the
// world origin), so the terminator matches the site at the result's epoch.

const DEG = Math.PI / 180;
/** Spheres render at radius 1; the camera frames whatever size the body object has. */
const BODY_RADIUS = 1;
/** Distance of the body from the Sun (world origin). Light has no falloff, so any value works. */
const SUN_DISTANCE = 100;
/** Camera offset from the Sun direction: day and night sides both in view, split by the terminator. */
const VIEW_YAW_DEG = 75;
const VIEW_LIFT = 0.45;
/** Margin around the body's bounding sphere. */
const FRAME_MARGIN = 1.1;
const FOV_DEG = 35;
/** The widget sits inline in a conversation: cap the pixel ratio to keep it light. */
const MAX_PIXEL_RATIO = 1.5;

interface Shown {
  root: THREE.Object3D;
  object: THREE.Object3D;
  body: BodyDto;
  shownAt: number;
  nightUpdate: (() => void) | null;
  textures: THREE.Texture[];
}

export class BodyView {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 0.01, 5000);
  private readonly controls: OrbitControls;
  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;
  private shown: Shown | null = null;
  /** Bumped by each show(); a load that finishes after a newer show() is dropped. */
  private generation = 0;
  private inView = true;
  private running = false;
  private readonly onVisibility = () => this.updateLoop();

  constructor(
    private readonly container: HTMLElement,
    private readonly onRendered: () => void = () => {},
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = "block";
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x000000);
    const { sunLight, ambient } = createSun(new Map());
    this.scene.add(createStarfield(), sunLight, ambient);

    // Drag to turn around the body; no zoom or pan, so the wheel still scrolls the conversation.
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enableZoom = false;
    this.controls.enablePan = false;
    this.setInline(true);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.intersectionObserver = new IntersectionObserver((entries) => {
      this.inView = entries.some((e) => e.isIntersecting);
      this.updateLoop();
    });
    this.intersectionObserver.observe(container);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.resize();
  }

  /**
   * Inline in a conversation, a vertical swipe on the view must scroll the page: touch
   * gestures keep `pan-y` for the browser, so one finger turns the body horizontally only.
   * Fullscreen (nothing to scroll) hands every gesture to the orbit controls.
   * OrbitControls sets `touch-action: none` on its element; this overrides it.
   */
  setInline(inline: boolean): void {
    this.renderer.domElement.style.touchAction = inline ? "pan-y" : "none";
  }

  /** Id of the body on screen, null before the first one is rendered. */
  get bodyId(): string | null {
    return this.shown?.body.id ?? null;
  }

  /** Shows the body of a show_body result, replacing the previous one once its assets load. */
  async show(result: ShowBodyResult): Promise<void> {
    const generation = ++this.generation;
    const { body, assetBaseUrl } = result;
    const [textures, gltfs] = await Promise.all([
      preloadTextures({ baseUrl: assetBaseUrl, only: textureNamesFor(body.id) }),
      body.type === "satellite"
        ? preloadSandboxedModels({ baseUrl: assetBaseUrl })
        : Promise.resolve(new Map<string, THREE.Group>()),
    ]);
    if (generation !== this.generation) {
      for (const t of textures.values()) t.dispose();
      return;
    }
    this.clear();
    this.shown = this.build(body, result.sunOrbit, textures, gltfs);
    this.frame();
    this.renderFrame();
    this.onRendered();
    this.updateLoop();
  }

  dispose(): void {
    this.generation++;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.clear();
    this.scene.traverse((obj) => disposeObject(obj));
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ── Scene ────────────────────────────────────────────────────────────────

  private build(
    body: BodyDto,
    sunOrbit: SunOrbit | null,
    textures: Map<string, THREE.Texture>,
    gltfs: Map<string, THREE.Group>,
  ): Shown {
    const sceneBody: SceneBody & BodyDto = { ...body, displayRadius: BODY_RADIUS };
    const textureList = [...textures.values()];

    if (body.type === "star" || sunOrbit === null) {
      // The Sun: its own mesh at the world origin, lit by nothing (basic material).
      const { sunMesh } = createSun(textures);
      this.scene.add(sunMesh);
      return {
        root: sunMesh,
        object: sunMesh,
        body,
        shownAt: performance.now(),
        nightUpdate: null,
        textures: textureList,
      };
    }

    // Orbit plane and position around the Sun: the body's own for a planet, its parent's
    // for a moon or the ISS (sitting on the parent's spot — the moon's own offset from its
    // planet does not change the Sun's direction noticeably).
    const sunPlane = new THREE.Group();
    sunPlane.rotation.x = sunOrbit.inclinationDeg * DEG;
    const anchor = new THREE.Object3D();
    setOrbitPosition(anchor.position, SUN_DISTANCE, sunOrbit.orbitalAngleDeg);
    sunPlane.add(anchor);

    let holder: THREE.Object3D = anchor;
    if (body.type === "moon" || body.type === "satellite") {
      // The moon's orbit plane inside its planet's frame, as on the site.
      const { outer, plane } = createOrbitFrame(body);
      anchor.add(outer);
      holder = plane;
    }

    const tiltGroup = createTiltGroup(body);
    holder.add(tiltGroup);
    const object = createBodyObject(sceneBody, textures, gltfs);
    object.rotation.y = spinRadians(body, body.rotationAngleDeg);
    tiltGroup.add(object);
    const nightUpdate = decorateBody(sceneBody, object, tiltGroup, textures);

    this.scene.add(sunPlane);
    return {
      root: sunPlane,
      object,
      body,
      shownAt: performance.now(),
      nightUpdate,
      textures: textureList,
    };
  }

  /**
   * Points the camera at the body from beside the Sun direction, so the day side, the
   * terminator and part of the night side show. Of the four candidate sides (left or right
   * of the Sun, above or below the ecliptic), it takes the one that sees the pole best,
   * which opens Saturn's rings and shows an axial tilt.
   */
  private frame(): void {
    if (this.shown === null) return;
    this.scene.updateMatrixWorld(true);
    const center = new THREE.Vector3();
    this.shown.object.getWorldPosition(center);

    const radius = Math.max(boundingRadius(this.shown.root, center), 0.1);
    // Fit the narrower of the two fields of view (the view is portrait when side by side).
    const halfV = (FOV_DEG * DEG) / 2;
    const halfH = Math.atan(Math.tan(halfV) * this.camera.aspect);
    const distance = (radius / Math.sin(Math.min(halfV, halfH))) * FRAME_MARGIN;

    const toSun =
      center.lengthSq() > 0
        ? center.clone().multiplyScalar(-1).normalize()
        : new THREE.Vector3(0, 0, 1);
    const pole = new THREE.Vector3(0, 1, 0).applyQuaternion(
      (this.shown.object.parent ?? this.shown.object).getWorldQuaternion(new THREE.Quaternion()),
    );
    const up = new THREE.Vector3(0, 1, 0);
    let direction = toSun;
    let best = -1;
    for (const yaw of [VIEW_YAW_DEG, -VIEW_YAW_DEG]) {
      for (const lift of [VIEW_LIFT, -VIEW_LIFT]) {
        const candidate = toSun
          .clone()
          .applyAxisAngle(up, yaw * DEG)
          .add(new THREE.Vector3(0, lift, 0))
          .normalize();
        const score = Math.abs(candidate.dot(pole));
        if (score > best + 1e-6) {
          best = score;
          direction = candidate;
        }
      }
    }

    this.camera.position.copy(center).addScaledVector(direction, distance);
    this.camera.near = distance / 100;
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(center);
    this.controls.minDistance = distance;
    this.controls.maxDistance = distance;
    this.controls.update();
  }

  private clear(): void {
    if (this.shown === null) return;
    this.shown.root.removeFromParent();
    this.shown.root.traverse((obj) => disposeObject(obj));
    for (const t of this.shown.textures) t.dispose();
    this.shown = null;
  }

  // ── Render loop ──────────────────────────────────────────────────────────

  /** Real-time spin from the result's rotation angle, then one frame. */
  private renderFrame(): void {
    const shown = this.shown;
    if (shown !== null) {
      const hours = (performance.now() - shown.shownAt) / 3_600_000;
      const angle = shown.body.rotationAngleDeg + (360 * hours) / shown.body.rotationPeriodHours;
      shown.object.rotation.y = spinRadians(shown.body, angle);
      shown.nightUpdate?.();
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /** Runs the loop only while a body is shown and the view is on screen. */
  private updateLoop(): void {
    const run = this.shown !== null && this.inView && document.visibilityState === "visible";
    if (run === this.running) return;
    this.running = run;
    this.renderer.setAnimationLoop(run ? () => this.renderFrame() : null);
  }

  private resize(): void {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.frame(); // the fit depends on the aspect ratio
    if (this.shown !== null && !this.running) this.renderFrame();
  }
}

/** Radius around `center` of the sphere holding every mesh under `root` (rings, clouds, GLB parts). */
function boundingRadius(root: THREE.Object3D, center: THREE.Vector3): number {
  let radius = 0;
  const sphere = new THREE.Sphere();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.geometry.boundingSphere === null) obj.geometry.computeBoundingSphere();
    const local = obj.geometry.boundingSphere;
    if (local === null) return;
    sphere.copy(local).applyMatrix4(obj.matrixWorld);
    radius = Math.max(radius, sphere.center.distanceTo(center) + sphere.radius);
  });
  return radius;
}

/** Frees the GPU resources of one object: geometry, materials and their textures (GLB maps). */
function disposeObject(obj: THREE.Object3D): void {
  if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
    obj.geometry.dispose();
    const materials: THREE.Material[] = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of materials) {
      for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
      m.dispose();
    }
  }
}
