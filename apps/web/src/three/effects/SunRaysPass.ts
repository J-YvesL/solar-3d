import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import {
  DITHER_GLSL,
  SIMPLEX_NOISE_GLSL,
  SPHERE_VERTEX_GLSL,
  SUN_DISPLAY_RADIUS,
  timeUniform,
  type AnimationTime,
} from "@solar/scene3d";
import {
  apparentRadius,
  maskHalfTan,
  shaftReach,
  shaftRect,
  shaftStrength,
  type PixelRect,
} from "#src/domain/sunRays";

/** Brightness of the shafts (doc 05, "Light shafts"). */
const SHAFT_INTENSITY = 2;
/** Distances above the limb, in apparent radii, where the shafts start to fade and are gone. */
const FADE_START = 1.5;
const FADE_END = 4.4;
/** Share of the shafts' light kept on the Sun's rim, inside its disc. */
const RIM_LIGHT = 0.45;
/**
 * Side of the square occlusion render and blurs, in texels. Their camera looks straight at the
 * Sun and frames it at its apparent size, not the screen: its patches of light fall on the same
 * texels wherever it is, so the shafts do not flicker when it moves or changes size on screen.
 */
const MASK_SIZE = 384;
/** Samples of each radial blur. */
const BLUR_SAMPLES = 24;
/** Share of the way to the Sun that the first blur covers, and the weight lost at each sample. */
const BLUR_LENGTH = 0.82;
const BLUR_DECAY = 0.93;
/** The second, short blur only fills the gaps between the samples of the first. */
const GAP_LENGTH = BLUR_LENGTH / 20;

/**
 * How far in front of the Sun a body hides all the light, and behind it none: the light fills
 * the space around the Sun, so in between a body hides a part of it.
 */
const LIGHT_DEPTH = 4 * SUN_DISPLAY_RADIUS;

// Mask channels: R = light emitted by the Sun, G = the share of the light a body hides.
// The patches of light near the limb are what the radial blur stretches into shafts. Their noise
// is sampled in the frame of the Sun as seen from the camera, not on its turning surface: from
// wherever the camera looks, a shaft stays where it is around the disc, and only time moves it.
// The mask camera looks at the Sun's center, so that frame is its view space.
const EMITTER_FRAGMENT = /* glsl */ `
${SIMPLEX_NOISE_GLSL}
uniform float uTime;
uniform float uSunDistance;
varying vec3 vViewNormal;
varying vec3 vViewPosition;
void main() {
  // The pixel's place over the disc, in apparent radii, lifted onto a hemisphere facing the
  // camera: a direction, so there is no seam around the disc.
  vec2 disc = normalize(vViewPosition).xy * uSunDistance;
  vec3 dir = vec3(disc, sqrt(max(1.0 - dot(disc, disc), 0.0)));
  float n = 0.65 * snoise(dir * 4.5 + vec3(uTime * 0.07))
    + 0.45 * snoise(dir * 10.0 - vec3(uTime * 0.11));
  float patches = pow(clamp(0.5 + 0.75 * n, 0.0, 1.0), 2.5);
  float mu = clamp(dot(normalize(vViewNormal), normalize(-vViewPosition)), 0.0, 1.0);
  float rim = 1.0 - smoothstep(0.15, 0.85, mu);
  gl_FragColor = vec4(patches * (0.25 + 1.6 * rim) + 0.04, 0.0, 0.0, 1.0);
}
`;

const BODY_VERTEX = /* glsl */ `
varying vec2 vUv;
varying float vDepth;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const BODY_FRAGMENT = /* glsl */ `
uniform float uSunDepth;
uniform float uOpacity;
#ifdef HAS_MAP
uniform sampler2D uMap;
#endif
varying vec2 vUv;
varying float vDepth;
void main() {
  float hidden = smoothstep(-${LIGHT_DEPTH.toFixed(1)}, ${LIGHT_DEPTH.toFixed(1)}, uSunDepth - vDepth);
  float alpha = uOpacity;
#ifdef HAS_MAP
  alpha *= texture2D(uMap, vUv).a;
#endif
  gl_FragColor = vec4(0.0, hidden, 0.0, alpha);
}
`;

const QUAD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/** Radial blur of the emitted light toward the Sun. */
const BLUR_FRAGMENT = /* glsl */ `
${DITHER_GLSL}
uniform sampler2D tDiffuse;
uniform vec2 uCenter;
uniform float uLength;
uniform float uDecay;
varying vec2 vUv;
void main() {
  vec2 delta = (uCenter - vUv) * uLength / ${BLUR_SAMPLES.toFixed(1)};
  vec2 uv = vUv + delta * hash12(gl_FragCoord.xy);
  float sum = 0.0;
  float weight = 1.0;
  float total = 0.0;
  for (int i = 0; i < ${BLUR_SAMPLES}; i++) {
    sum += texture2D(tDiffuse, uv).r * weight;
    total += weight;
    weight *= uDecay;
    uv += delta;
  }
  gl_FragColor = vec4(sum / total, 0.0, 0.0, 1.0);
}
`;

// Added over the scene, at full resolution.
const COMPOSITE_FRAGMENT = /* glsl */ `
${DITHER_GLSL}
uniform sampler2D tRays;
uniform sampler2D tMask;
uniform float uStrength;
uniform mat3 uToMask;
uniform float uMaskTan;
uniform vec3 uSunView;
uniform vec4 uUnproject;
varying vec2 vUv;
void main() {
  // The view ray of the pixel, and where it falls in the mask.
  vec3 ray = normalize(vec3((vUv * 2.0 - 1.0) * uUnproject.xy + uUnproject.zw, -1.0));
  vec3 toMask = uToMask * ray;
  vec2 maskUv = toMask.xy / max(-toMask.z, 1e-3) / (2.0 * uMaskTan) + 0.5;
  float hidden = texture2D(tMask, maskUv).g;
  float light = texture2D(tRays, maskUv).r;
  vec3 color = mix(vec3(0.95, 0.24, 0.02), vec3(1.15, 0.62, 0.18), smoothstep(0.05, 0.4, light));
  // How close the view ray passes to the Sun's center, in Sun radii.
  float limb = length(cross(uSunView, ray));
  // Distance above the Sun's limb, in apparent radii: from the angle between the view ray and
  // the Sun's center, so that perspective stretches the shafts of an off-axis Sun as its disc.
  float above = max(limb / max(dot(uSunView, ray), 1e-3) * sqrt(dot(uSunView, uSunView) - 1.0) - 1.0, 0.0);
  float shafts = light * ${SHAFT_INTENSITY.toFixed(2)} * exp(-above * 0.28)
    * (1.0 - smoothstep(${FADE_START.toFixed(2)}, ${FADE_END.toFixed(2)}, above));
  // A thin halo that bodies do not shadow, so a transit never cuts a pitch black wedge.
  float halo = 0.16 * exp(-above * 2.2);
  // Over the disc, little light (the granulation stays), rising to a soft golden rim. The disc
  // is where limb is under 1, known at full resolution (the mask, whose texels are not the
  // screen's pixels, would outline it). The threshold is a hair under 1 because the sphere's
  // facets lie just inside it.
  float overDisc = mix(0.1, ${RIM_LIGHT.toFixed(2)}, smoothstep(0.85, 1.0, limb));
  float keep = (1.0 - hidden) * mix(overDisc, 1.0, step(0.9997, limb));
  gl_FragColor = vec4(dither(color * (shafts + halo) * keep * uStrength), 1.0);
}
`;

/**
 * Straight light shafts from the Sun (screen-space "god rays"): an occlusion render and
 * two radial blurs of a square around the Sun, then an additive composite limited to the
 * rectangle the shafts reach. Nothing is rendered when they would not show.
 */
export class SunRaysPass extends Pass {
  private readonly mask = new THREE.WebGLRenderTarget(MASK_SIZE, MASK_SIZE, {
    type: THREE.HalfFloatType,
  });
  private readonly blurA = new THREE.WebGLRenderTarget(MASK_SIZE, MASK_SIZE, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  private readonly blurB = this.blurA.clone();

  // Materials of the occlusion render: the Sun emits, every other body hides.
  private readonly emitter: THREE.ShaderMaterial;
  private readonly sunDepth: THREE.IUniform<number> = { value: 0 };
  private readonly solid = new THREE.ShaderMaterial({
    uniforms: { uSunDepth: this.sunDepth, uOpacity: { value: 1 } },
    vertexShader: BODY_VERTEX,
    fragmentShader: BODY_FRAGMENT,
    side: THREE.DoubleSide,
  });
  /** Stand-ins of the see-through textured materials (Saturn's rings), one per material. */
  private readonly translucent = new Map<THREE.Material, THREE.ShaderMaterial>();
  // What the occlusion render changed, to restore: reused from frame to frame.
  private readonly swapped: THREE.Mesh[] = [];
  private readonly originals: THREE.Material[] = [];
  private readonly hidden: THREE.Object3D[] = [];
  private swapCount = 0;
  private hiddenCount = 0;

  private readonly blur: THREE.ShaderMaterial;
  private readonly composite: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();
  /** Looks from the camera straight at the Sun, its up kept: what the mask is rendered with. */
  private readonly maskCamera: THREE.PerspectiveCamera;
  /** Directions from the camera's view space to the mask camera's. */
  private readonly toMask = new THREE.Matrix3();
  private readonly viewToMask = new THREE.Matrix4();
  private readonly sunWorld = new THREE.Vector3();
  private readonly sunPosition = new THREE.Vector3();
  /** The Sun's center in view space, in Sun radii. */
  private readonly sunView = new THREE.Vector3();
  /** From clip space xy to a view ray at z = -1: scale (xy), then offset (zw). */
  private readonly unproject = new THREE.Vector4();
  private readonly rect: PixelRect = { x: 0, y: 0, width: 0, height: 0 };

  constructor(
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly sun: THREE.Mesh,
    clock: Pick<AnimationTime, "seconds">,
  ) {
    super();
    this.needsSwap = false; // adds onto the scene in place
    this.maskCamera = new THREE.PerspectiveCamera(90, 1, camera.near, camera.far);
    this.emitter = new THREE.ShaderMaterial({
      uniforms: { uTime: timeUniform(clock), uSunDistance: { value: 0 } },
      vertexShader: SPHERE_VERTEX_GLSL,
      fragmentShader: EMITTER_FRAGMENT,
    });
    this.blur = quadMaterial(BLUR_FRAGMENT, {
      tDiffuse: { value: null },
      uCenter: { value: new THREE.Vector2(0.5, 0.5) }, // the Sun
      uLength: { value: 0 },
      uDecay: { value: 1 },
    });
    this.composite = quadMaterial(COMPOSITE_FRAGMENT, {
      tRays: { value: this.blurB.texture },
      tMask: { value: this.mask.texture },
      uStrength: { value: 0 },
      uToMask: { value: this.toMask },
      uMaskTan: { value: 1 },
      uSunView: { value: this.sunView },
      uUnproject: { value: this.unproject },
    });
    this.composite.blending = THREE.AdditiveBlending;
    this.composite.transparent = true;
  }

  override render(
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ): void {
    // Where the Sun is on screen, from the real projection matrix (view offset included).
    const position = this.sun.getWorldPosition(this.sunPosition);
    this.sunWorld.copy(position);
    const distance = this.camera.position.distanceTo(position);
    position.applyMatrix4(this.camera.matrixWorldInverse);
    const inFront = position.z < 0;
    this.sunDepth.value = distance;
    this.sunView.copy(position).divideScalar(SUN_DISPLAY_RADIUS);
    // Tangent of the Sun's angle off the camera's axis (a view offset does not move the axis).
    const offAxisTan = Math.hypot(position.x, position.y) / Math.max(-position.z, 1e-3);
    position.applyMatrix4(this.camera.projectionMatrix);
    const u = position.x * 0.5 + 0.5;
    const v = position.y * 0.5 + 0.5;
    const m = this.camera.projectionMatrix.elements;
    const focalX = m[0]!;
    const focalY = m[5]!;
    this.unproject.set(1 / focalX, 1 / focalY, m[8]! / focalX, m[9]! / focalY);
    const discRadius = apparentRadius(distance, SUN_DISPLAY_RADIUS, focalY);
    const strength = shaftStrength(u, v, inFront, discRadius, this.camera.aspect);
    if (strength <= 0) return;

    this.composite.uniforms["uStrength"]!.value = strength;

    const reach = shaftReach(discRadius, offAxisTan, focalY);
    this.aimMaskCamera(distance);
    this.renderMask(renderer);
    this.drawBlur(renderer, this.mask, this.blurA, BLUR_LENGTH, BLUR_DECAY);
    this.drawBlur(renderer, this.blurA, this.blurB, GAP_LENGTH, 1);

    const autoClear = renderer.autoClear;
    renderer.autoClear = false; // the scene is underneath
    const { x, y, width, height } = shaftRect(
      this.rect,
      u,
      v,
      reach,
      readBuffer.width,
      readBuffer.height,
    );
    readBuffer.scissor.set(x, y, width, height);
    readBuffer.scissorTest = true;
    this.draw(renderer, this.composite, readBuffer);
    readBuffer.scissorTest = false;
    renderer.autoClear = autoClear;
  }

  override dispose(): void {
    this.mask.dispose();
    this.blurA.dispose();
    this.blurB.dispose();
    this.emitter.dispose();
    this.solid.dispose();
    for (const material of this.translucent.values()) material.dispose();
    this.translucent.clear();
    this.blur.dispose();
    this.composite.dispose();
    this.quad.dispose();
  }

  /** Points the mask camera at the Sun and frames the shafts' length around it. */
  private aimMaskCamera(distance: number): void {
    const halfTan = maskHalfTan(distance, SUN_DISPLAY_RADIUS);
    this.maskCamera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfTan));
    this.maskCamera.updateProjectionMatrix();
    this.maskCamera.position.copy(this.camera.position);
    this.maskCamera.up.setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.maskCamera.lookAt(this.sunWorld);
    this.maskCamera.updateMatrixWorld();
    this.viewToMask.multiplyMatrices(this.maskCamera.matrixWorldInverse, this.camera.matrixWorld);
    this.toMask.setFromMatrix4(this.viewToMask);
    this.emitter.uniforms["uSunDistance"]!.value = distance / SUN_DISPLAY_RADIUS;
    this.composite.uniforms["uMaskTan"]!.value = halfTan;
  }

  /**
   * The scene with the Sun emitting and the bodies hiding it (the depth buffer sorts out
   * which is in front), around the Sun. Orbit lines and the sky hide nothing.
   */
  private renderMask(renderer: THREE.WebGLRenderer): void {
    this.swapCount = 0;
    this.hiddenCount = 0;
    this.scene.traverseVisible(this.prepare);

    renderer.setRenderTarget(this.mask);
    renderer.render(this.scene, this.maskCamera);

    for (let i = 0; i < this.swapCount; i++) this.swapped[i]!.material = this.originals[i]!;
    for (let i = 0; i < this.hiddenCount; i++) this.hidden[i]!.visible = true;
  }

  private readonly prepare = (object: THREE.Object3D): void => {
    if (
      object instanceof THREE.Line ||
      object instanceof THREE.Points ||
      object.userData["isEffect"] === true // the Milky Way
    ) {
      object.visible = false;
      this.hidden[this.hiddenCount++] = object;
      return;
    }
    if (!(object instanceof THREE.Mesh)) return;
    const material = object.material as THREE.Material;
    if (!material.visible) return; // hitboxes are not drawn
    this.swapped[this.swapCount] = object;
    this.originals[this.swapCount++] = material;
    object.material = object === this.sun ? this.emitter : this.maskOf(material);
  };

  private maskOf(material: THREE.Material): THREE.Material {
    if (!(material instanceof THREE.MeshBasicMaterial) || !material.transparent) return this.solid;
    let mask = this.translucent.get(material);
    if (mask === undefined) {
      mask = new THREE.ShaderMaterial({
        uniforms: {
          uSunDepth: this.sunDepth,
          uOpacity: { value: material.opacity },
          uMap: { value: material.map },
        },
        defines: material.map === null ? {} : { HAS_MAP: "" },
        vertexShader: BODY_VERTEX,
        fragmentShader: BODY_FRAGMENT,
        side: material.side,
        transparent: true,
        depthWrite: false,
      });
      this.translucent.set(material, mask);
    }
    return mask;
  }

  /** Blurs `input` toward the Sun over `length` of the way to it. */
  private drawBlur(
    renderer: THREE.WebGLRenderer,
    input: THREE.WebGLRenderTarget,
    output: THREE.WebGLRenderTarget,
    length: number,
    decay: number,
  ): void {
    this.blur.uniforms["tDiffuse"]!.value = input.texture;
    this.blur.uniforms["uLength"]!.value = length;
    this.blur.uniforms["uDecay"]!.value = decay;
    this.draw(renderer, this.blur, output);
  }

  private draw(
    renderer: THREE.WebGLRenderer,
    material: THREE.ShaderMaterial,
    target: THREE.WebGLRenderTarget,
  ): void {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }
}

/** A material of a full screen pass: no depth. */
function quadMaterial(
  fragmentShader: string,
  uniforms: Record<string, THREE.IUniform>,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: QUAD_VERTEX,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });
}
