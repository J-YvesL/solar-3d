import * as THREE from "three";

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
