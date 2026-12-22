import * as THREE from "three";

// Where the galaxy lies in the scene, whose XZ plane is the J2000 ecliptic (doc 05,
// "Coordinate conventions"). Values and sources: doc 03, Table 8.

const DEG = Math.PI / 180;

/** J2000 ecliptic longitude and latitude (deg) of the north galactic pole and galactic center. */
export const NORTH_GALACTIC_POLE = { lonDeg: 180.023, latDeg: 29.811 };
export const GALACTIC_CENTER = { lonDeg: 266.84, latDeg: -5.536 };

/** Unit scene direction of J2000 ecliptic coordinates, as orbit positions are placed. */
export function eclipticToScene(lonDeg: number, latDeg: number): THREE.Vector3 {
  const lon = lonDeg * DEG;
  const lat = latDeg * DEG;
  return new THREE.Vector3(
    Math.cos(lat) * Math.cos(lon),
    Math.sin(lat),
    -Math.cos(lat) * Math.sin(lon),
  );
}

/**
 * Rotation from galactic axes (x to the center, y to longitude 90°, z to the north pole) to
 * scene axes. A proper rotation: the sky is not mirrored.
 */
export function galacticToSceneMatrix(): THREE.Matrix3 {
  const z = eclipticToScene(NORTH_GALACTIC_POLE.lonDeg, NORTH_GALACTIC_POLE.latDeg);
  const x = eclipticToScene(GALACTIC_CENTER.lonDeg, GALACTIC_CENTER.latDeg);
  x.addScaledVector(z, -x.dot(z)).normalize(); // square the rounded values up
  const y = new THREE.Vector3().crossVectors(z, x);
  return new THREE.Matrix3().set(x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z);
}
