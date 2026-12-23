import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  GALACTIC_CENTER,
  NORTH_GALACTIC_POLE,
  eclipticToScene,
  galacticToSceneMatrix,
} from "./skyOrientation";

const DEG = Math.PI / 180;
/** Mean obliquity of the ecliptic at J2000 (IAU 1976). */
const OBLIQUITY = 23.4392911 * DEG;

/** Scene direction of J2000 equatorial coordinates, through the ecliptic frame. */
function equatorialToScene(raDeg: number, decDeg: number): THREE.Vector3 {
  const ra = raDeg * DEG;
  const dec = decDeg * DEG;
  const x = Math.cos(dec) * Math.cos(ra);
  const y = Math.cos(dec) * Math.sin(ra);
  const z = Math.sin(dec);
  const eclY = y * Math.cos(OBLIQUITY) + z * Math.sin(OBLIQUITY);
  const eclZ = -y * Math.sin(OBLIQUITY) + z * Math.cos(OBLIQUITY);
  return new THREE.Vector3(x, eclZ, -eclY);
}

function galactic(lDeg: number, bDeg: number): THREE.Vector3 {
  const l = lDeg * DEG;
  const b = bDeg * DEG;
  return new THREE.Vector3(
    Math.cos(b) * Math.cos(l),
    Math.cos(b) * Math.sin(l),
    Math.sin(b),
  ).applyMatrix3(galacticToSceneMatrix());
}

const angleDeg = (a: THREE.Vector3, b: THREE.Vector3) => a.angleTo(b) / DEG;

describe("galaxy orientation", () => {
  it("matches the J2000 equatorial definitions of the pole and center", () => {
    expect(angleDeg(galactic(0, 90), equatorialToScene(192.85948, 27.12825))).toBeLessThan(0.01);
    expect(angleDeg(galactic(0, 0), equatorialToScene(266.4051, -28.936175))).toBeLessThan(0.01);
  });

  it("puts the bulge toward Sagittarius, just south of the ecliptic", () => {
    const center = eclipticToScene(GALACTIC_CENTER.lonDeg, GALACTIC_CENTER.latDeg);
    // Longitude 267° is close to scene +Z (longitude 270°).
    expect(center.z).toBeGreaterThan(0.99);
    expect(center.y).toBeLessThan(0);
  });

  it("tilts the galactic plane about 60° to the ecliptic", () => {
    const pole = eclipticToScene(NORTH_GALACTIC_POLE.lonDeg, NORTH_GALACTIC_POLE.latDeg);
    expect(angleDeg(pole, new THREE.Vector3(0, 1, 0))).toBeCloseTo(60.2, 1);
  });

  it("is not mirrored: known stars fall at their galactic coordinates", () => {
    const stars = [
      { name: "Deneb", ra: 310.358, dec: 45.28, l: 84.28, b: 2.0 },
      { name: "Sirius", ra: 101.287, dec: -16.716, l: 227.23, b: -8.89 },
      { name: "Vega", ra: 279.235, dec: 38.784, l: 67.45, b: 19.24 },
    ];
    for (const s of stars) {
      expect(angleDeg(galactic(s.l, s.b), equatorialToScene(s.ra, s.dec)), s.name).toBeLessThan(
        0.05,
      );
    }
    expect(galacticToSceneMatrix().determinant()).toBeCloseTo(1, 10);
  });
});
