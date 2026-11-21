import * as THREE from "three";
import { bodyIdOf, highlightTargetOf, isHitbox } from "./pickData";

/** Emissive tint of a hovered body (doc 06), and none. */
const HOVER_EMISSIVE = 0x222222;
const NO_EMISSIVE = 0x000000;
/** A pointer that moved more than this between down and up was a drag, not a click (px). */
const CLICK_MAX_TRAVEL_PX = 5;

/** Sets the emissive color on every MeshStandardMaterial under target (S26 — GLTF groups too). */
function setEmissive(target: THREE.Object3D, hex: number): void {
  target.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
      obj.material.emissive.setHex(hex);
    }
  });
}

/**
 * Handles raycasting on pointerup (a drag is not a click) and hover highlights.
 * Call update() once per frame to process pending hover raycasts.
 */
export class Picker {
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private downX = 0;
  private downY = 0;
  private pendingHover = false;
  // Highlight target: the body's visual Object3D (sphere mesh or GLTF group), never a hitbox.
  private hovered: THREE.Object3D | null = null;
  private hoveredBodyId: string | null = null;
  private pickables: THREE.Mesh[] = [];
  // The focused body — its meshes never get the hover highlight. An id rather than a mesh
  // covers GLB models made of several meshes.
  private focusedBodyId: string | null = null;
  // Hover only on devices that support it
  private readonly hoverEnabled = !window.matchMedia("(hover: none)").matches;

  constructor(
    private readonly camera: THREE.Camera,
    private readonly domElement: HTMLElement,
    private readonly onBodySelected: (bodyId: string) => void,
    private readonly onSelectionCleared: () => void,
  ) {
    domElement.addEventListener("pointerdown", this.handleDown);
    domElement.addEventListener("pointerup", this.handleUp);
    if (this.hoverEnabled) {
      domElement.addEventListener("pointermove", this.handleMove);
    }
  }

  setPickables(meshes: THREE.Mesh[]): void {
    this.pickables = meshes;
  }

  /**
   * The focused body, or null in the system view: it is excluded from the hover highlight,
   * and a click on empty space clears the selection only while a body is focused (doc 06).
   */
  setFocus(bodyId: string | null): void {
    if (bodyId !== this.focusedBodyId) {
      // Clear any hover highlight that belonged to the previously focused body.
      if (this.hovered !== null && this.hoveredBodyId === this.focusedBodyId) {
        setEmissive(this.hovered, NO_EMISSIVE);
      }
      this.focusedBodyId = bodyId;
    }
  }

  /** Processes a pending hover raycast — call once per frame in the animation loop. */
  update(): void {
    if (!this.pendingHover || !this.hoverEnabled) return;
    this.pendingHover = false;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.resolveHit(this.raycaster.intersectObjects(this.pickables));
    const target = hit !== null ? highlightTargetOf(hit) : null;

    if (target === this.hovered) return;

    if (this.hovered !== null) {
      setEmissive(this.hovered, NO_EMISSIVE);
      this.domElement.style.cursor = "default";
    }
    this.hovered = target;
    this.hoveredBodyId = hit !== null ? bodyIdOf(hit) : null;
    if (this.hovered !== null) {
      if (this.hoveredBodyId !== this.focusedBodyId) setEmissive(this.hovered, HOVER_EMISSIVE);
      this.domElement.style.cursor = "pointer";
    }
  }

  dispose(): void {
    this.domElement.removeEventListener("pointerdown", this.handleDown);
    this.domElement.removeEventListener("pointerup", this.handleUp);
    if (this.hoverEnabled) {
      this.domElement.removeEventListener("pointermove", this.handleMove);
    }
    if (this.hovered !== null) setEmissive(this.hovered, NO_EMISSIVE);
    this.domElement.style.cursor = "default";
  }

  /**
   * S26 — the first hit on real geometry wins; only when every hit is a hitbox
   * does the nearest hitbox win. Hitboxes never occlude real bodies.
   */
  private resolveHit(hits: THREE.Intersection[]): THREE.Object3D | null {
    const visual = hits.find((h) => !isHitbox(h.object));
    return (visual ?? hits[0])?.object ?? null;
  }

  private readonly handleDown = (e: PointerEvent) => {
    this.downX = e.clientX;
    this.downY = e.clientY;
  };

  private readonly handleUp = (e: PointerEvent) => {
    const dx = e.clientX - this.downX;
    const dy = e.clientY - this.downY;
    if (Math.hypot(dx, dy) > CLICK_MAX_TRAVEL_PX) return;

    const rect = this.domElement.getBoundingClientRect();
    this.pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.resolveHit(this.raycaster.intersectObjects(this.pickables));

    const bodyId = hit !== null ? bodyIdOf(hit) : null;
    if (bodyId !== null) {
      this.onBodySelected(bodyId);
    } else if (hit === null && this.focusedBodyId !== null) {
      this.onSelectionCleared();
    }
  };

  private readonly handleMove = (e: PointerEvent) => {
    const rect = this.domElement.getBoundingClientRect();
    this.pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.pendingHover = true;
  };
}
