import * as THREE from "three";
import type { BodyDto } from "@solar/contracts";

/** What a body mesh needs: the DTO identity/look plus its scaled display radius (doc 05). */
export type SceneBody = Pick<BodyDto, "id" | "type" | "color"> & { displayRadius: number };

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
