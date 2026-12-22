import * as THREE from "three";
import type { BodyDto } from "@solar/contracts";

/** What a body mesh needs: the DTO identity/look plus its scaled display radius (doc 05). */
export type SceneBody = Pick<BodyDto, "id" | "type" | "color"> & { displayRadius: number };

// S29 — Earth cloud layer
const CLOUD_RADIUS_FACTOR = 1.01; // cloud sphere radius = earth displayRadius × this
const CLOUD_OPACITY = 0.8; // global opacity, multiplied by the alphaMap; tunable in [0.6, 0.9]

/** Default radius of the starfield sphere (doc 05). */
export const STARFIELD_RADIUS = 1800;

/** 3000 uniformly distributed points on a sphere of `radius`. */
export function createStarfield(radius = STARFIELD_RADIUS): THREE.Points {
  const positions = new Float32Array(3000 * 3);
  for (let i = 0; i < 3000; i++) {
    const u = Math.random();
    const vv = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * vv - 1);
    positions.set(
      [
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(theta),
      ],
      i * 3,
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 1.2,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
}

/** Radius of the Sun in the scene (doc 05). */
const SUN_DISPLAY_RADIUS = 12;
/** The Sun's flat color when its texture is missing (doc 03). */
const SUN_COLOR = "#FDB813";

/** The Sun's sphere, unlit (basic material): its texture, or its flat color if missing. */
export function createSunMesh(textures: Map<string, THREE.Texture>): THREE.Mesh {
  const sunTex = textures.get("sun");
  const material = sunTex
    ? new THREE.MeshBasicMaterial({ map: sunTex })
    : new THREE.MeshBasicMaterial({ color: SUN_COLOR });
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(SUN_DISPLAY_RADIUS, 64, 64), material);
  sunMesh.userData["bodyId"] = "sun";
  return sunMesh;
}

/** The Sun's light at the world origin plus a faint ambient, so night sides are not pitch black. */
export function createSunLights(): { sunLight: THREE.PointLight; ambient: THREE.AmbientLight } {
  // decay: 0 disables distance attenuation so all planets receive light
  const sunLight = new THREE.PointLight(0xffffff, 3, 0, 0);
  const ambient = new THREE.AmbientLight(0xffffff, 0.07);
  return { sunLight, ambient };
}

/**
 * Planet or moon mesh with texture or flat-color fallback.
 * Sets userData.bodyId for raycasting (Picker, S10).
 */
export function createBodyMesh(body: SceneBody, textures: Map<string, THREE.Texture>): THREE.Mesh {
  const segments = body.type === "moon" ? 32 : 48;
  const geo = new THREE.SphereGeometry(body.displayRadius, segments, segments);
  const tex = textures.get(body.id);
  const mat = tex
    ? new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 })
    : new THREE.MeshStandardMaterial({ color: body.color, roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData["bodyId"] = body.id;
  return mesh;
}

/**
 * Prepare a GLTF scene for use as a satellite mesh (S24, doc 05).
 * Normalizes the bounding box to ~0.9 units and sets userData.bodyId
 * on every descendant mesh so the Picker can identify it.
 */
export function prepareSatelliteGltf(scene: THREE.Group, bodyId: string): THREE.Group {
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  if (maxDim > 0) scene.scale.setScalar(0.9 / maxDim);

  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.userData["bodyId"] = bodyId;
    }
  });

  return scene;
}

/**
 * Saturn's rings with radial UV remap so the ring texture renders correctly.
 * Must be added inside tiltGroup (tilts with planet, does not spin with bodyMesh).
 */
export function createSaturnRings(
  saturnDisplayRadius: number,
  textures: Map<string, THREE.Texture>,
): THREE.Mesh {
  const inner = saturnDisplayRadius * 1.25;
  const outer = saturnDisplayRadius * 2.35;
  const geo = new THREE.RingGeometry(inner, outer, 128);

  // Remap UVs radially — without this, the ring texture renders as a mess (known Three.js gotcha)
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const mid = (inner + outer) / 2;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    uv.setXY(i, v.length() < mid ? 0 : 1, 1);
  }

  const ringTex = textures.get("saturn-ring");
  const mat = new THREE.MeshBasicMaterial({
    map: ringTex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const rings = new THREE.Mesh(geo, mat);
  rings.rotation.x = Math.PI / 2;
  return rings;
}

/**
 * Earth cloud layer (S29). A slightly larger lit sphere whose alpha comes from the clouds
 * texture (white = opaque cloud, black = clear sky). Must be added as a CHILD of Earth's
 * bodyMesh so it inherits the exact spin + tilt → geostationary, clouds stay aligned with
 * the continents (doc 05). Excluded from picking via a no-op raycast.
 */
export function createEarthClouds(earthDisplayRadius: number, texture: THREE.Texture): THREE.Mesh {
  const geo = new THREE.SphereGeometry(earthDisplayRadius * CLOUD_RADIUS_FACTOR, 48, 48);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    alphaMap: texture,
    transparent: true,
    opacity: CLOUD_OPACITY,
    depthWrite: false,
    roughness: 1,
    metalness: 0,
  });
  const clouds = new THREE.Mesh(geo, mat);
  clouds.raycast = () => {}; // keep Earth picking clean (the larger sphere would occlude the surface)
  return clouds;
}
