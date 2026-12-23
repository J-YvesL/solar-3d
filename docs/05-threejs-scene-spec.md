# 05 — Three.js Scene Specification

The scene's visual and numeric parameters as currently implemented in `apps/web/src/three/` and `domain/bodies/scaling.ts`. The "expected values" tables mirror `scaling.test.ts` and are handy sanity checks when a formula is tuned.

## Renderer & global setup

```ts
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));   // MAX_PIXEL_RATIO
renderer.outputColorSpace = THREE.SRGBColorSpace;
scene.background = new THREE.Color(0x000000);
const camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 5000 * ORBIT_SPREAD);              // 7500
camera.position.set(0, 160, 320).multiplyScalar(ORBIT_SPREAD);   // (0, 240, 480): initial system view, looking at origin
```

- **No canvas MSAA, 4× MSAA on the composer.** The scene is drawn by the `EffectComposer` (light shafts and bloom, see "The Sun") into its own render targets; the canvas only receives the final full-screen pass, so a multisampled canvas would smooth nothing. `createComposer()` sets `samples = MSAA_SAMPLES` (4) on **both** composer targets before the first render (the passes draw into `renderTarget2`): without it orbit lines are staircases and small bodies crawl. Only the target drawn into is allocated, at a cost of about 48 extra bytes per pixel (4 half-float color samples and 4 depth samples): about 100 MB at 1800 × 1135. The light shafts' occlusion render and blurs are not multisampled.
- **Pixel ratio capped at 1.5**: on a 2× or 3× screen it renders 1.5² / 2² = 56 % of the pixels of a 2× ratio (fill rate, bloom passes, render targets), with no visible loss at the scene's scale. Estimate for a 1200 × 757 CSS-px window on a 2× screen: about 190 MB of frame buffers before (4× MSAA canvas, two half-float composer targets at 2400 × 1514) against about 45 MB (plain canvas, two targets at 1800 × 1135), to which the composer's MSAA adds about 100 MB.
- **Disposal**: `disposeObject(root)` (`@solar/scene3d`) frees every geometry, material and material texture under a root; `SceneManager.dispose()` and the widget's `BodyView` both use it, and the texture slots are disposed by `SceneManager` (the night map is a shader uniform, not a material property).
- The widget's `BodyView` keeps `antialias: true`: it renders straight to its canvas, without composer.

`OrbitControls` (from `three/examples/jsm/controls/OrbitControls`): `enableDamping: true`, `dampingFactor: 0.08`, `minDistance: 15`, `maxDistance: 900 * ORBIT_SPREAD` (1350). Call `controls.update()` every frame. The near bound keeps the camera out of the Sun (radius 12, not spread), so it does not follow `ORBIT_SPREAD`; the camera position, far bound and far plane do, which keeps the framing of the orbits whatever its value.

## Coordinate conventions

- The ecliptic is the **XZ plane** (`y = 0`). "Above" = +Y.
- A body with `orbitalAngleDeg = θ` on an orbit of display radius `R` sits at (within its orbit group):
  ```
  x = R · cos(θ·π/180)
  z = −R · sin(θ·π/180)        // minus ⇒ increasing θ is counter-clockwise seen from +Y
  y = 0
  ```
- Orbital inclination: rotate the **orbit group** `group.rotation.x = degToRad(inclinationDeg)`. (We ignore the node longitude Ω — documented simplification. Triton's 157° automatically yields a retrograde-looking orbit.)
- Axial tilt — magnitude **and** direction (S16). A bare `rotation.z` tilt leans the pole toward scene azimuth 180° (−X); the pole instead leans toward its real ecliptic azimuth `poleEclipticLonDeg` (doc 03 Table 6) — without it the seasons would be phase-shifted (a June Earth would render like a March equinox). With the default Euler order `'XYZ'` and `rotation.x = 0`, Three.js applies the Z tilt first, then the Y yaw:
  ```ts
  tiltGroup.rotation.z = degToRad(axialTiltDeg);              // lean the pole (toward −X so far)
  tiltGroup.rotation.y = degToRad(poleEclipticLonDeg - 180);  // yaw the lean to its real azimuth
  mesh.rotation.y = degToRad(rotationAngleDeg + 180 - poleEclipticLonDeg); // spin, yaw-compensated
  ```
  The spin compensation `+ 180 − poleEclipticLonDeg` cancels the yaw so the sub-solar-longitude invariant of doc 02 (step D, test 11b) is preserved (within the ~2–3° projection error of spinning around a tilted axis — accepted). For the tilt-0 moons (`poleEclipticLonDeg = 0`) the −180° yaw and the +180° spin compensation cancel exactly — nothing changes for them. The sun has **no** tilt group: its mesh keeps plain `rotation.y = degToRad(rotationAngleDeg)`. Sanity check: near a June solstice, Earth's north pole leans toward the Sun and the arctic is entirely on the lit side.

## Scaling formulas (`domain/bodies/scaling.ts`) — the "not to scale but proportional" core

```ts
export const EARTH_RADIUS_KM = 6371;
export const MERCURY_SMA_AU = 0.38709927;

// Spacing factor of the planets' orbits. Body and hitbox sizes do not follow it, nor do the
// orbits of moons and satellites: they would leave the frame of a focused view (a small
// planet's focus distance comes from its radius) or shrink the giant planets in it.
export const ORBIT_SPREAD = 1.5;

// Per-body display-size correction (S17). The power law alone renders the Moon
// at 0.60× Earth (real ratio 0.27) — visually too big next to Earth.
export const DISPLAY_SIZE_FACTOR: Record<string, number> = { moon: 0.5 };

// Body size: power law compresses the range, proportions stay visible.
// The factor applies to the final (clamped) result; unknown/omitted id → 1.
// S28: a "dwarfPlanet" (Pluto) takes the same power law as a planet/moon — only
// "star" is special-cased — so no branch is needed here for the new type.
export function displayRadius(radiusKm: number, type: BodyType, id?: string): number {
  if (type === "star") return 12;
  const base = Math.max(2.5 * Math.pow(radiusKm / EARTH_RADIUS_KM, 0.4), 0.45);
  return base * (id !== undefined ? (DISPLAY_SIZE_FACTOR[id] ?? 1) : 1);
}

// Planet orbit: log scale anchored on Mercury at 35 units, then spread.
export function orbitDisplayRadius(semiMajorAxisAu: number): number {
  return (35 + 170 * Math.log10(semiMajorAxisAu / MERCURY_SMA_AU)) * ORBIT_SPREAD;
}
// (the API gives semiMajorAxisKm — divide by 149_597_870.7 to get au)

// Moon orbit in focused view: linear spread around the parent.
// index = rank of the moon ordered by real semiMajorAxisKm (0 = innermost).
// S23: the ranking counts type === "moon" ONLY — satellites are excluded,
// otherwise the ISS (a = 6 791 km < the Moon's 384 400 km) would steal index 0
// and push the Moon's display orbit from 5.5 to 8.25 units.
export function moonOrbitDisplayRadius(parentDisplayRadius: number, index: number): number {
  return parentDisplayRadius * (2.2 + index * 1.1);
}

// Satellite orbit in focused view (S23): low orbit hugging the parent,
// below every moon. Earth → 2.5 × 1.4 = 3.5 units.
export function satelliteOrbitDisplayRadius(parentDisplayRadius: number): number {
  return parentDisplayRadius * 1.4;
}

// Hitbox radius (S26): invisible pick sphere around every body. The floor keeps
// tiny bodies (ISS 0.45, Moon 0.74) tappable on mobile.
export const HITBOX_FACTOR = 1.5;
export const HITBOX_MIN_RADIUS = 1.2;
export function hitboxRadius(displayRadius: number): number {
  return Math.max(displayRadius * HITBOX_FACTOR, HITBOX_MIN_RADIUS);
}
```

### Expected values (assert these in `scaling.test.ts`, tolerance ±0.05)

Body display radii: mercury 1.70, venus 2.45, earth 2.50, mars 1.94, **jupiter 6.52**, saturn 6.06, uranus 4.34, neptune 4.29, sun 12, **moon 0.74** (= 1.49 × the 0.5 `DISPLAY_SIZE_FACTOR`, S17; without the `id` argument: 1.49), ganymede 1.76, titan 1.74, triton 1.35, mimas 0.62, phobos/deimos clamped to 0.45 (the clamp applies before the factor; no factor for them), **pluto 1.28** and **charon 0.98** (S28 — plain power law, no factor).

Orbit display radii: mercury 52.5, venus 121.7, earth 157.6, mars 204.2, jupiter 340.2, saturn 407.4, uranus 484.8, neptune 534.5, **pluto 564.7** (= (35 + 170·log₁₀(39.48/0.387)) × 1.5, S28 — just beyond Neptune).

Moon orbits, e.g. Jupiter (parent 6.52): io 14.3, europa 21.5, ganymede 28.7, callisto 35.9. Charon (S28, Pluto's only moon, index 0, parent 1.28): **2.81** (= 1.28 × 2.2).

Satellite orbit (S23): iss 3.5 (= 2.5 × 1.4); the Moon stays at 5.5 (index 0 — satellites don't shift the moon ranking); iss display radius 0.45 (clamped, like phobos).

Hitbox radii (S26): earth 3.75, sun 18, iss 1.2 (floor), moon 1.2 (floor), pluto 1.92, charon 1.46 (S28).

**Pluto–Charon near-binary (S28).** Pluto (display radius 1.28) and Charon (0.98) are a real near-binary; Charon's display orbit (2.81) keeps a clear gap (1.28 + 0.98 = 2.26 < 2.81 between centers) so the two render visibly close but never overlap. This is a faithful consequence of the generic `moonOrbitDisplayRadius` formula — no special-casing.

## Scene graph

```mermaid
flowchart TD
    scene --> sky["sky — Group: Milky Way mesh + star Points"]
    scene --> sun
    scene --> ambient["ambient: AmbientLight(0xffffff, 0.07)"]
    scene --> ps["per planet: planetSystem (Group)"]
    sun --> sunMesh["mesh: SphereGeometry(12, 128, 128)<br/>+ procedural ShaderMaterial, unlit (see The Sun)"]
    sun --> sunLight["light: PointLight(0xffffff, intensity 3,<br/>distance 0, decay 0) at (0,0,0)"]
    ps --> og["orbitGroup (rotation.x = incl)"]
    og --> ol["orbitLine — LineLoop, see below"]
    og --> anchor["anchor (Object3D) — position set<br/>every frame from orbitalAngleDeg"]
    anchor --> tg["tiltGroup (rotation.z = tilt,<br/>rotation.y = pole azimuth − 180°)"]
    tg --> bm["bodyMesh (rotation.y = spin)<br/>+ ringsMesh for saturn<br/>+ cloudsMesh for earth (child of bodyMesh)"]
    anchor --> mg["moonsGroup (visible = false in system view)"]
    mg --> pm["per moon: same orbitGroup/orbitLine/anchor/<br/>tiltGroup/mesh pattern,<br/>radii from moonOrbitDisplayRadius()"]
```

`bodyMesh.userData.bodyId = body.id` on every body mesh — the Picker (doc 06) relies on it.

The graph's building steps live in `@solar/scene3d`, `body/bodyFrame.ts` and `body/bodyObject.ts`, so the site and the MCP widget orient a body the same way: `createOrbitFrame()` (orbitGroup with the inclination, plus the node wrapper of a satellite), `setOrbitPosition()` (anchor on the circle, also used every frame), `createTiltGroup()`, `spinRadians()` (spin angle with the pole-azimuth compensation, none for the sun), `createBodyObject()` (sphere, or the GLB for a satellite with a sphere fallback) and `decorateBody()` (Saturn's rings, Earth's clouds and night lights; it takes the animation time, which the clouds follow). The site's `SolarSystemScene` (`three/scene/SolarSystemScene.ts`) adds what only the site has: orbit lines, hitboxes, moons groups.

**Pluto in the scene graph (S28).** The dwarf planet is built as a `planetSystem` exactly like the 8 planets (it is planet-like — `isPlanetLike`, doc 04), with its real tilt/pole from doc 03 Tables 5–6 and Charon living in its `moonsGroup` under the standard moon pattern above. No new graph node — only the `planetSystem` filter in `SolarSystemScene` widens from `"planet"` to `isPlanetLike`.

### Satellites in the scene graph (S23/S24)

The ISS lives in **Earth's `moonsGroup`** — visible and pickable only in focused view, exactly like the Moon — with one extra wrapper for the ascending node, which satellites (unlike moons) cannot ignore: the ISS plane precesses ~5°/day (J2 nodal regression, applied in the backend), and the node longitude is what puts the orbit plane where it really is.

```
moonsGroup
└── nodeGroup (rotation.y = degToRad(nodeLonDeg))      ← S23, satellites only
    └── orbitGroup (rotation.x = degToRad(inclinationDeg))
        └── orbitLine + anchor → mesh                   ← same pattern as a moon
```

Two nested groups (yaw first, then inclination) rather than one Euler, which keeps the same unambiguous convention as the tilt group. With the project's angle convention (`x = R·cos θ, z = −R·sin θ`, CCW from +X), the ascending node sits at the local +X axis and `orbitalAngleDeg` is the argument of latitude — exactly what the backend serves (doc 02 step E). The backend serves `inclinationDeg`/`nodeLonDeg`/`orbitalAngleDeg` already converted from the equatorial TLE frame into this ecliptic frame, so the scene renders the ISS over its true sub-satellite point.

- **S23 mesh**: standard moon sphere (`SphereGeometry(0.45, 32, 32)`, flat `color` material — no texture).
- **S24 mesh**: `iss.glb` (doc 08) replaces the sphere once it has loaded (site: `SolarSystemScene.setSatelliteModel`, after the first frame — see "Boot sequence") (`prepareSatelliteGltf()` in `@solar/scene3d`, `body/satellite.ts`). The model is normalized so its **bounding box fits in ~0.9 units** (the S23 sphere's footprint): `Box3().setFromObject`, scale by `0.9 / maxDimension`. `userData.bodyId = "iss"` is set on **every descendant mesh** (the Picker raycasts children, doc 06). The spin `rotation.y = degToRad(rotationAngleDeg)` (no tilt group, `poleEclipticLonDeg = 0` ⇒ compensation cancels) gives the real LVLH attitude since `rotationAngleDeg = orbitalAngleDeg`. No corrective rotation is applied to the model root today.
- **Fallback**: `iss.glb` missing or not loaded yet → the S23 sphere is used (doc 08 graceful-fallback policy), `console.warn`, no crash.
- Satellite orbit lines: same as moon orbit lines (`opacity 0.25`, focused view only).
- CameraDirector: nothing changes — a satellite focuses like a moon (`dist = bodyDisplayRadius × 8`).

### Hitboxes — S26

Every body (sun, planets, moons, ISS) gets an **invisible spherical hitbox** so a near-miss still selects it — the ISS GLB is mostly thin trusses and small planets are hard to tap on mobile.

- `createHitbox(bodyId, displayRadius)` in `three/scene/buildScene.ts`: `SphereGeometry(hitboxRadius(displayRadius), 12, 12)` + `MeshBasicMaterial({ visible: false })` — an invisible material is **not rendered but still raycastable** (the Three.js raycaster ignores visibility), so there is zero render cost.
- `userData`, read and written only through `three/picking/pickData.ts`: `bodyId` (selection), `isHitbox = true` (hit-priority rule, doc 06), `pickTarget` = the body's visual `Object3D` (hover highlight, doc 06).
- Scene-graph placement: child of the body's **anchor** (planets/moons/ISS) or the scene root for the sun — outside the tilt group and the mesh, so GLB normalization scaling and spin don't distort it.
- Pickability follows the body: `SolarSystemScene.pickablesFor()` adds the hitbox exactly when the body's own meshes are pickable (moon/satellite hitboxes only in their parent's focused view).

### Materials & lighting

- Planets/moons: `MeshStandardMaterial({ map: texture, roughness: 1, metalness: 0 })`; a body without a texture file (doc 08) gets `MeshStandardMaterial({ color: body.color, roughness: 1, metalness: 0 })`.
- The single `PointLight` at the sun + low ambient (0.07) produce the day/night terminator. Shadow maps are not used (`renderer.shadowMap.enabled` is false).
- Visual check: looking at Earth, the Sun-facing side is clearly lit, the opposite side near-black. Tuning notes: raising ambient toward 0.12 brightens the dark side; above ~0.15 the terminator contrast fades.
- Sphere segments: planets `SphereGeometry(r, 48, 48)`, moons `(r, 32, 32)`.

### Earth night lights (city lights) — story S14

Earth — and **only** Earth — shows the `earth-night` city lights (doc 08) on its dark hemisphere, masked in the shader so they appear on the night side only and fade out across the terminator. Implemented with `onBeforeCompile` on the existing `MeshStandardMaterial` — no extra mesh.

**Why not `material.emissive` / `material.emissiveMap`.** The Picker (doc 06) drives `material.emissive` for hover/focus highlighting (`0x222222` on hover, `0x000000` when focused). If the night lights used `emissive` as their carrier, focusing Earth would set it to black and the lights would vanish. The night map is therefore its own `uNightMap` sampler, **added** to `totalEmissiveRadiance`, so it composes independently of whatever emissive highlight the Picker sets:

```ts
// @solar/scene3d — earth/nightLights.ts
const NIGHT_INTENSITY = 1.0;
// Returns the per-frame updater; call it once per frame from the animation loop.
export function applyEarthNightLights(
  material: THREE.MeshStandardMaterial,     // must already carry Earth's day `map` (for vMapUv)
  nightTexture: THREE.Texture,              // preload map key "earth-night" (doc 08)
): (earthMesh: THREE.Object3D) => void {
  const uSunDirection = { value: new THREE.Vector3(1, 0, 0) }; // body → sun, world space
  const uNightMap = { value: nightTexture };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDirection = uSunDirection;
    shader.uniforms.uNightMap = uNightMap;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWorldNormal;")
      .replace(
        "#include <defaultnormal_vertex>",
        "#include <defaultnormal_vertex>\nvWorldNormal = normalize(mat3(modelMatrix) * objectNormal);",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWorldNormal;\nuniform vec3 uSunDirection;\nuniform sampler2D uNightMap;",
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float cosSun = dot(normalize(vWorldNormal), uSunDirection);
        float nightMask = 1.0 - smoothstep(0.0, 0.20, cosSun);
        totalEmissiveRadiance += texture2D(uNightMap, vMapUv).rgb * nightMask * ${NIGHT_INTENSITY};`,
      );
  };

  const tmp = new THREE.Vector3();
  return (earthMesh) => {
    earthMesh.getWorldPosition(tmp);                            // sun is at the world origin,
    uSunDirection.value.copy(tmp).multiplyScalar(-1).normalize(); // so body → sun = −worldPos
  };
}
```

- The mask `1.0 − smoothstep(0.0, 0.20, cosSun)` is **1 over the entire night hemisphere** (`cosSun ≤ 0`) and fades out across a ~11.5° band on the **day side**, where direct sunlight takes over. GLSL `smoothstep` requires `edge0 < edge1`.
- **Why the fade sits on the day side (S18 bugfix):** the original S14 mask `1.0 − smoothstep(−0.10, 0.10, cosSun)` centered the fade *on* the terminator, so right where the Lambert term reaches zero the city lights were only at ~50 % — neither layer lit a thin band, which rendered as a dark stripe along Earth's terminator (the other planets, having no night layer, never showed it). With the lower edge at `0.0` there is no longer any point where both contributions are low. The upper edge can be tuned within `[0.15, 0.30]` if the hand-off looks abrupt; moving the lower edge below `0.0` brings the dark stripe back. Current value: `0.20`.
- `vMapUv` is the day map's UV varying; it exists because Earth's material carries the base `map`. It is only applied when that map is present (the day texture is committed).
- `tmp` is reused — the updater runs every frame without allocating (like the rest of the loop).
- The night map is color data: it keeps `SRGBColorSpace` (doc 08), so `texture2D(uNightMap, …)` returns linear values, same as any sampled color map.
- Bloom: the night map is mostly near-black and stays below the 0.85 bloom threshold. If the city lights visibly bloom, `NIGHT_INTENSITY` can go down to ~0.7; below ~0.5 they stop being clearly visible in the focused view.
- If `"earth-night"` is missing from the preload map, the function is not called: Earth renders without city lights (graceful-fallback policy of doc 08).

### Saturn's rings

```ts
const inner = saturnDisplayRadius * 1.25, outer = saturnDisplayRadius * 2.35;
const geo = new THREE.RingGeometry(inner, outer, 128);
// Remap UVs radially, otherwise the ring texture renders as a mess (known gotcha):
const pos = geo.attributes.position; const v = new THREE.Vector3();
for (let i = 0; i < pos.count; i++) {
  v.fromBufferAttribute(pos, i);
  geo.attributes.uv.setXY(i, v.length() < (inner + outer) / 2 ? 0 : 1, 1);
}
const mat = new THREE.MeshBasicMaterial({
  map: saturnRingTexture, side: THREE.DoubleSide, transparent: true, opacity: 0.9,
});
const rings = new THREE.Mesh(geo, mat);
rings.rotation.x = Math.PI / 2;      // ring plane = equator plane, inside tiltGroup
```

`rings` live inside Saturn's `tiltGroup` (so they tilt with the planet), not under `bodyMesh` (so they don't spin with it).

- **Graceful fallback.** Without `"saturn-ring"` in the preload map, the rings are not added.

### Earth cloud layer — `createEarthClouds()` (`@solar/scene3d`, `earth/clouds.ts`)

Earth — and **only** Earth — carries a translucent cloud layer above its surface: a sphere slightly larger than the body, whose alpha comes from the `earth-clouds` map, a mosaic of satellite clouds (doc 08). The clouds drift and deform on the animation time (see "Animation time"); the site and the widget share the code. The material is a lit `MeshStandardMaterial` (white, `transparent`, `depthWrite: false`, the map as `alphaMap`) whose alpha sampling is replaced with `onBeforeCompile`; the lighting is three's own.

| Constant | Value | Effect |
|---|---|---|
| `CLOUD_RADIUS_FACTOR` | 1.01 | sphere radius, in Earth display radii |
| `CLOUD_OPACITY` | 0.8 | global opacity, multiplied by the map |
| `CLOUD_DRIFT` | 0.006 rad/s | eastward drift of the whole layer (one turn in about 17 min) |
| `CLOUD_FLOW_SPEED` | 0.005 rad/s | typical speed of the swirls (rms) |
| `CLOUD_FLOW_CYCLE` | 14 s | life of one flow sample: longer deforms more but shows double images |
| `CLOUD_DENSITY_SWING` | 0.35 | how much banks thicken and thin out (0 = never) |

The shader works from the object-space direction of the fragment:

- **Drift.** A rotation about the polar axis, applied to the longitude of the lookup. It is rigid, so it can run forever without deforming anything.
- **Flow.** A swirling field tangent to the sphere: the cross product of the direction with the gradient of a sum of seven sine waves (swirls of roughly 15° to 45°), so it has no sources or sinks and is smooth at the poles. The waves shift slowly, so the swirls change.
- **Flow mapping.** Two samples of the map, half a cycle apart, each displaced along the flow from −½ to +½ cycle and then restarted; they are cross-faded so that a sample restarts while its weight is zero. The deformation is bounded by one cycle: nothing stretches or tears over time. The start of the cycle varies from place to place, so the layer never pulses as a whole.
- **Density.** A slow swing of the alpha, so clouds form and dissipate.
- **No seam.** The map wraps horizontally (`RepeatWrapping`) and is read with `textureGrad`, with UV derivatives worked out from the direction: the screen derivatives of the longitude jump at ±180° and would draw a mipmap seam.

The clouds are not tied to the ground: the map carries no continent shape (doc 08, "Earth cloud map"), so it can drift anywhere. Under `prefers-reduced-motion` the time stands still: the layer is a fixed image.

- **Child of Earth's `bodyMesh`**: it inherits the spin and the axial tilt; the drift and the flow are relative to the ground.
- **Why `alphaMap`, not `map` + low opacity.** `earth-clouds` is an opaque image (no alpha channel): white clouds on a black background. Its luminance drives the alpha (black = clear sky). As a plain `map` it would be a grey veil over the whole globe.
- **colorSpace.** `THREE.NoColorSpace` (doc 08): the map is data (alpha), read linearly.
- **Lit, so it follows the terminator.** Night-side clouds darken under the single `PointLight`, and the S14 city lights stay visible through them.
- **Picking (doc 06, S26).** `pickablesFor` collects every child mesh of the `bodyMesh`; the outermost sphere would intercept the ray before the surface, so `clouds.raycast` is a no-op.
- **Bloom.** The alpha is clamped to 1 before `CLOUD_OPACITY`, so clouds are no brighter than a still layer of the same opacity. If a halo appears, lower the opacity (≥ 0.6 still reads well).
- **Graceful fallback.** Without `"earth-clouds"` in the preload map, the layer is not added.

## The Sun

The Sun has no texture: its surface is procedural, so it is right from the first frame. All its effects run on the animation time (see "Animation time"): frozen under reduced motion, where time 0 is a complete image.

### Surface — `createSunMesh(animationTime)` (`@solar/scene3d`, `sun/sun.ts`)

`SphereGeometry(12, 128, 128)` (fine enough for the outline to match the exact circle the light shafts are cut to) with an unlit `ShaderMaterial`, the same on the site and in the widget. Everything is computed from the object-space direction, so there is no seam nor pole pinching, and the pattern turns with the Sun:

- large convection cells: 3D simplex noise, domain-warped, three octaves drifting at different speeds;
- granules: distance to moving feature points (cellular noise), faded out with `fwidth` when a cell gets close to the pixel size (system view), so they do not sparkle;
- a few dark spots, an orange-to-white heat ramp with values above 1 for the bloom, then limb darkening and a thin hot rim.

The noise and dither GLSL is shared (`effects/shaderChunks.ts`); `timeUniform()` (`effects/animationTime.ts`) makes a `uTime` uniform that reads the clock by itself. It is plain GLSL, fine under the widget's CSP. The Picker highlights `MeshStandardMaterial` only, so a hovered Sun shows the pointer cursor and no tint.

### Light shafts — site only (`three/effects/SunRaysPass.ts`, `three/effects/sunRays.shaders.ts`, `domain/sunRays.ts`)

Straight rays drawn in screen space, between the `RenderPass` and the bloom. Per frame:

1. **Occlusion render** (a square of `MASK_SIZE = 384` texels around the Sun): the scene again, with its materials swapped, seen by a second camera standing where the camera is and looking straight at the Sun's center, its up kept. It frames `REACH_RADII` apparent radii on each side (`maskHalfTan()`, capped for a camera next to the Sun), so the Sun covers the same texels wherever it is on screen and however far it is: the shafts do not flicker under a pan, a zoom or a camera flight, and a small Sun is rendered finer than it is shown. The Sun emits patches of light, brighter near its limb. Their noise is sampled in the frame of the Sun **as seen from the camera** (each pixel's place over the disc, lifted onto a hemisphere facing the camera), not on its turning surface: a shaft stays where it is around the disc wherever the camera looks from, and only the animation time moves it. Every other mesh is a black silhouette whose green channel holds the share of the light it hides, from its depth: all of it 4 Sun radii in front of the Sun (`LIGHT_DEPTH`), none 4 radii behind, continuous in between so that nothing pops along an orbit (Saturn's rings also weigh it by their texture's alpha); invisible hitboxes are skipped, orbit lines and sky hidden. The depth buffer sorts out what is in front of the Sun. The square does not stop at the screen's edges, so a Sun just outside still shines.
2. **Two radial blurs** toward the Sun, the center of the square (24 jittered samples each), at the same size. The first covers 82 % of the way to the Sun and stretches the patches into straight shafts, fine and irregular; the second covers 4 % and fills the gaps between the samples. No light gets past 5.8 times the emitting disc, hence `REACH_RADII = 6`.
3. **Composite** (full resolution, additive, deep orange to gold where the light is strong): intensity 2, falling off as `exp(-0.28 × distance above the limb, in apparent radii)` and faded to nothing from 1.5 to 4.4 radii above it (`FADE_START`, `FADE_END`), so the shafts end softly inside the rectangle; plus a thin halo that bodies do not shadow. Nothing over the bodies in front, all of it over those behind, a tenth over the Sun's disc, so the granulation stays, rising over the outer 15 % of the radius to `RIM_LIGHT = 0.45` for a soft golden rim. The disc and the distance above the limb are computed per pixel from the view ray (the angle to the Sun's center over the Sun's angular radius), so perspective stretches the shafts of an off-axis Sun as it stretches its disc; each pixel's view ray is turned into the second camera's frame to read the square; the disc is not read from it, which would outline the Sun with a line of dark and bright pixels.

The composite is scissored to the rectangle the shafts reach on screen (`shaftRect()`), whose half size is `shaftReach()`: `REACH_RADII` apparent radii on the camera's axis, more for an off-axis Sun (the same angle projects further). The Sun's place on screen comes from the camera's real projection matrix, view offset of the focus layouts included. `shaftStrength()` fades the effect continuously and the passes are **skipped altogether** when it is 0: Sun behind the camera, its disc more than 15 % of the screen height outside the screen, apparent radius under 0.2 % of the screen height, or over 50 to 90 % of it (camera next to the Sun). The size of the shafts follows the apparent size of the Sun: a focus on a far planet shows a small one.

### Halo — widget (`createSunHalo(animationTime)`, `sun/sun.ts`)

Without post-processing, the widget draws a camera-facing quad through the Sun's center: additive, depth-tested (the sphere hides its middle), straight rays from a noise of the direction only, in the deep orange to gold of the site's shafts, fading to nothing at `SUN_HALO_EXTENT = 1.6` radii. It is never picked (`raycast` no-op) and `userData.isEffect` keeps it out of the framing sphere. The site does not draw it: the shafts already surround the disc.

### Bloom

`UnrealBloomPass(resolution, strength 0.7, radius 0.45, threshold 0.85)`, last pass of the composer (`three/effects/postprocessing.ts`); render via `composer.render()`. The Sun's surface and the foot of the shafts exceed the threshold and glow; textured planets stay mostly below it. If planets visibly glow, raise the threshold to 0.9. `SceneManager.dispose()` disposes each pass, which the composer does not do itself.

## Boot sequence (site)

The site draws its first frame as soon as `/api/bodies` answers; no asset is waited for (doc 04, "App boot"). `SceneManager` builds the scene on **texture slots** (`createTextureSlots()`, doc 08): one texture per name, a 1×1 pixel of the body's flat `color` until its image arrives (transparent black for Saturn's ring, the night lights and the clouds, which therefore show nothing yet). The ISS starts as its S23 sphere. Its `AssetStreamer` (`three/scene/AssetStreamer.ts`) then:

1. loads the **1k** maps of every textured body (`<name>-1k.webp`) and the ring, in parallel — `moon`, `charon`, `earth-night` and `earth-clouds` are deferred (only seen up close);
2. in idle time (`requestIdleCallback`, `setTimeout` where it is missing): the ISS model (`GLTFLoader` and the meshopt decoder are separate chunks), swapped for the sphere (same tilt group, spin and hitbox), then every map at **2k**, two at a time;
3. on `focusBody(id)`: the 2k maps of the body and of its moons right away, and the ISS model when the ISS or Earth is focused.

Images are decoded off the main thread as `ImageBitmap`s, already flipped (`ImageBitmapLoader` with `imageOrientation: "flipY"`; a plain image in Safari and Firefox < 98, the same rule as three's `GLTFLoader`), then swapped into their slot **one per animation frame** and uploaded right away (`renderer.initTexture`), so no frame pays for several decodes or uploads; a late 1k never replaces a 2k. Once everything has loaded the scene is identical to one built with every texture. Measured headless (local server, no compression, cache off): 1.2 MB received before the first frame (the 0.75 MB of HTML, JS, CSS and `/api/bodies` the frame needs, plus the 1k maps that arrive meanwhile), 4.5 MB in all, against 10.1 MB before the first frame previously. With the renderer changes above (headless, 2× screen): first frame at 1.0 s instead of 4.5 s, long tasks 1.4 s in all instead of 4.9 s (longest 0.5 s, the bundle's evaluation, instead of 2.5 s).

The sky needs no download: its stars are built with the scene and the Milky Way is computed over the frames after the first one (see "Sky").

## Orbit lines

```ts
// circle of radius R in the XZ plane, 128 segments
const pts = [...Array(128)].map((_, i) => {
  const a = (i / 128) * Math.PI * 2;
  return new THREE.Vector3(R * Math.cos(a), 0, -R * Math.sin(a));
});
new THREE.LineLoop(
  new THREE.BufferGeometry().setFromPoints(pts),
  new THREE.LineBasicMaterial({ color: 0x445566, transparent: true, opacity: 0.45 })
);
```

Moon orbit lines: same, `opacity 0.25`, only visible in focused view.

## Sky

`createSky()` (`@solar/scene3d`, `sky/sky.ts`) is the whole background of the site and the widget, over a black `scene.background`: a procedural Milky Way and stars, with no image to download. Both are **at infinity**: their vertex shader applies the camera's rotation only and puts them on the far plane, so they have no radius, no parallax, and follow the view offset of the focus layouts. Neither is picked. The look aimed for is a much darkened long exposure: discovered when the camera turns, never competing with planets, orbit lines or labels; no colored nebulae, no twinkling.

**Orientation** (`sky/skyOrientation.ts`): the real one, from doc 03 Table 8, ecliptic directions mapped to the scene like orbit positions (`x = cos β cos λ, y = sin β, z = −cos β sin λ`). The galactic-to-scene matrix is a proper rotation (the sky is not mirrored). The bulge is close to scene +Z, the band crosses the ecliptic at about 60°.

**Stars** (`sky/starCatalog.ts`): 11 000 over the sphere, from a fixed seed (the same sky at every visit). 60 % gather around the galactic plane (normal spread, 8°), the others are uniform. Linear brightness `0.035 + 0.365 · u⁹` (mostly faint, a few brighter), kept low so that no star passes for a planet; diameter `1.6 + 1.2 · √u⁹` CSS px; tints from blue to orange, weaker on faint stars. Each is a soft disc drawn in the point's shader, **never narrower than 2.5 device px** (`MIN_STAR_PIXELS`): a faint star is dimmer, not smaller, so it glides instead of jumping from pixel to pixel. Alpha is applied to the linear color before the sRGB conversion, so both renderers draw the same edge; blending is additive.

**Milky Way** (`sky/milkyWay.ts`): computed once on the GPU from the 3D direction in galactic axes, into a cube map (6 × 1024², RGBA8, 24 MB; no seam, no pole pinching), then only sampled.

- Disk: gaussian across the plane, wider and brighter toward the center, with broad star clouds (Scutum, Cygnus, Carina), fractal noise and a fine grain of unresolved stars.
- Bulge: a warmer round glow toward Sagittarius, slightly south of the plane.
- Dust: the Great Rift from Cygnus to Centaurus, plus filaments along the plane; it reddens what it lets through.
- `BAND_BRIGHTNESS = 0.015`, `BULGE_BRIGHTNESS = 0.036` (linear), `DUST_OPACITY = 0.85`: the overall level. Raising the first two makes the orbit lines harder to read over the bulge.
- The texels hold `sqrt(color / 0.25)`, finer in the darks, and the display dithers by one step of the 8-bit sRGB screen (black stays black): no banding, whether the sRGB conversion happens in this shader (widget) or after the composer's half float targets (site).

**Bake**: the first frame is drawn without it; then one tile per frame (24 quarter faces), from the mesh's `onBeforeRender`, which restores the renderer's target and flags; the band appears once all are done. It is computed again after a restored WebGL context. Disposing the material (`disposeObject`) frees the cube map. The light shafts' occlusion render hides the mesh (`userData.isEffect`), as it hides the stars.

## Time & animation loop

```ts
// Real time, in the system view as in a focus: 1 simulated day = 86 400 real seconds
export const SIM_DAYS_PER_REAL_SECOND = 1 / 86_400;
```

The simulation runs at real-time speed: Earth takes ~365 real days to complete one orbit, the Moon ~27 real days, etc. The `SimulationClock` (doc 04) integrates `simDays += rate · realDelta` at this one rate.

Per frame (`renderer.setAnimationLoop`):

```
delta = threeClock.getDelta()
simClock.tick(delta)
animationTime.tick(delta)                          // visual effects, see "Animation time"
for each planet & visible moon/satellite:
  { orbitalAngleDeg, rotationAngleDeg } = model.stateAt(id, simClock.simDaysSinceEpoch)
  anchor.position.set(R·cos, 0, −R·sin)
  bodyMesh.rotation.y = degToRad(rotationAngleDeg + 180 − poleEclipticLonDeg)  // yaw-compensated spin
sun mesh rotation.y = degToRad(rotationAngleDeg)   // no tilt group on the sun → no compensation
updateEarthNightLights(earthMesh)               // S14 — see "Earth night lights"
if focused: cameraDirector.trackFocusedBody()   // see below
controls.update()
composer.render()
```

### Animation time

Shader effects cannot run on the simulated time, which is real time: far too slow to be seen. `AnimationTime` (`@solar/scene3d`, `effects/animationTime.ts`) is their clock, in `seconds`: the sum of the frame deltas, each clamped to 0.1 s so that a hidden tab or a stall causes no jump. It stands still while `prefers-reduced-motion: reduce` matches (read at every frame, so a change of the setting applies at once, with no listener). `SceneManager` and the widget's `BodyView` each hold one and tick it every frame; Earth's clouds (see "Earth cloud layer") and the Sun's surface, light shafts and halo (see "The Sun") read it.

## CameraDirector

### Focus transition (`focusBody(id, layout)`)

1. Compute every frame during the transition (the planet moves!):
   - `targetPos` = focused body's **world position** (`mesh.getWorldPosition`)
   - `dist = max(outermostMoonOrbitRadius * 1.6, bodyDisplayRadius * 8)`; for the sun or a moon: `bodyDisplayRadius * 8`
   - `endCamPos = targetPos + normalize(currentCamPos − targetPos, but y clamped ≥ 0.25·dist) · dist` — **for Earth this direction is overridden, see "Earth focus direction" below**.
2. Animate over **1.2 s** with ease-in-out-cubic (`t<0.5 ? 4t³ : 1−(−2t+2)³/2`): lerp `camera.position → endCamPos` and `controls.target → targetPos`. Controls disabled during the transition, re-enabled after with `minDistance = dist·0.3`, `maxDistance = dist·4`.
3. **Half-screen placement via view offset** (the target stays centered on the body; the projection is shifted):
   - horizontal layout (desktop): `camera.setViewOffset(w, h, 0.25·w, 0, w, h)` → body renders in the **left** half.
   - vertical layout (mobile): `camera.setViewOffset(w, h, 0, 0.25·h, w, h)` → body renders in the **top** half.
   - Offsets are rounded to integer pixels.
4. After the transition, every frame (`trackFocusedBody`): `controls.target.copy(bodyWorldPos)` and translate the camera by the body's frame-to-frame world displacement so the view follows the body on its orbit.
5. Show `moonsGroup` (and moon orbit lines) of the focused planet at transition start.

### Earth focus direction — face the visitor's meridian (S15)

For the **focused body = Earth only**, step 1's direction `normalize(currentCamPos − targetPos)` is replaced with the outward direction of the visitor's own timezone meridian, so clicking Earth lands the camera in front of *their* region (and, when it is night for them, in front of their S14 city lights). Everything else in the transition — `dist`, the 1.2 s ease, the half-screen view offset (step 3), the moving-target tracking (step 4) — is unchanged; only the direction differs, and only for Earth.

1. **Visitor longitude** (degrees east), from the same browser timezone the InfoPanel surfaces as local time (doc 06): `Lv = −(new Date().getTimezoneOffset()) / 60 × 15`. (`getTimezoneOffset()` is minutes *west* of UTC, hence the minus; Paris in summer → +30°.) Implemented as the pure `domain/time/visitorLongitude.ts` function `visitorLongitudeDeg()`, unit-tested.
2. **Sub-solar longitude** at focus time, from the API state (doc 02 step D, test 11b): `Lss = (orbitalAngleDeg + 180 − rotationAngleDeg) mod 360`, via `model.stateAt('earth', simDays)`. Its meridian faces the Sun — i.e. world direction `dSun = normalize(−P)`, where `P` is Earth's world position (the Sun sits at the origin).
3. **Rotate** `dSun` around world **+Y** by `Δ = Lv − Lss` to get the visitor meridian's outward direction: `dV = makeRotationY(Δ·π/180) · dSun`. Axial tilt is ignored here (simplification: it shifts the framed meridian by a few degrees at most).
4. `endCamPos = P + dV · dist` — the `y ≥ 0.25·dist` clamp is **skipped** when a `focusDirection` is provided. The clamp keeps the generic path from going below the ecliptic, whereas applied to a near-horizontal meridian direction it would push the camera toward the north pole instead of facing the equator.

The angles of steps 2 and 3 are pure (`domain/time/earthFocus.ts`, unit-tested); `SolarSystemScene.earthFocusDirection()` turns them into the world direction (it holds the model and Earth's position). `SceneManager` gives it the simulated time and passes the result into `CameraDirector.focusBody`; React just calls `focusBody(bodyId, layout)`; no Three.js object crosses the boundary (doc 04). For every other body the focus direction is unchanged.

### Reset (`resetView()`)

Animate 1.2 s back to `position (0,240,480)`, `target (0,0,0)`, `camera.clearViewOffset()`, hide all moonsGroups, restore minDistance 15 / maxDistance 1350.

### `setFocusLayout(layout)`

Re-applies step 3's `setViewOffset` with the new layout (called by React on breakpoint change, doc 06).

## Resize

On `window.resize`: update `camera.aspect` + `updateProjectionMatrix()`, `renderer.setSize`, `composer.setSize`, and re-apply the current view offset if focused.

## Disposal

`SceneManager.dispose()`: `renderer.setAnimationLoop(null)`, traverse scene disposing geometries/materials/textures, `renderer.dispose()`, remove the canvas element, remove window listeners.

## MCP widget: single-body view

The `show_body` widget (doc 04) renders one body with the building blocks above, in `apps/mcp/widget/src/body-viewer/scene/BodyView.ts`:

- **Same lighting as the site**: the Sun's `PointLight` (no falloff) and the 0.07 ambient light (`createSunLights()`), at the world origin. The body sits in its orbit plane at its `orbitalAngleDeg`, at an arbitrary distance (100 units) — only the direction to the Sun matters. A moon or the ISS sits on its planet's spot, inside its own orbit frame (`createOrbitFrame(moon)`): its offset from the planet does not change the Sun's direction noticeably. The result carries the angles as `sunOrbit` (doc 02). So at the result's epoch the terminator and Earth's night lights fall where the site has them.
- **Size**: spheres at radius 1 (`createBodyMesh` with `displayRadius: 1`), the ISS model normalized as on the site; the Sun is its own mesh at the origin, with its halo (see "The Sun").
- **Spin**: real time from the result's `rotationAngleDeg` (`360° × elapsed hours / rotationPeriodHours`, `spinRadians()`); no orbital motion.
- **Camera**: field of view 35°, distance fitting the body's bounding sphere (rings and clouds included) in the narrower of the two fields of view, with a 10 % margin (the Sun's is 1.6 times larger, to leave room for its halo, which the sphere does not count). Direction: the Sun direction turned 75° about the ecliptic pole and lifted (0.45) above or below the ecliptic, so the day side, the terminator and part of the night side show; of the four sides (±75°, above or below), the one that sees the pole best is kept, which opens Saturn's rings. Drag orbits around the body (no zoom, no pan).
- **No post-processing** (neither bloom nor light shafts), pixel ratio ≤ 1.5, loop stopped when off screen or hidden; every mesh, material and texture of a body is disposed when the next result replaces it.
