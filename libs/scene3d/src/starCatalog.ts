import * as THREE from "three";
import { galacticToSceneMatrix } from "./skyOrientation";

// The procedural stars (doc 05, "Sky"): the same ones at every visit, from a fixed seed.

/** Number of stars over the whole sphere (a 55° view shows about a ninth of them). */
export const STAR_COUNT = 11000;
/** Share of the stars gathered along the galactic plane; the others are uniform. */
const BAND_SHARE = 0.6;
/** Spread of the gathered stars about the galactic plane (standard deviation, deg). */
const BAND_SPREAD_DEG = 8;
const SEED = 0x5ca1ab1e;
/** Linear brightness of the faintest and brightest stars: low, so none passes for a planet. */
const MIN_BRIGHTNESS = 0.035;
const MAX_BRIGHTNESS = 0.4;
/** Exponent of the brightness draw: the higher, the rarer the bright stars. */
const BRIGHTNESS_SKEW = 9;
/** Diameter (CSS px) of the faintest star and what the brightest adds to it. */
const MIN_SIZE = 1.6;
const SIZE_RANGE = 1.2;
/** Tints from blue to orange, with their relative frequency. */
const TINTS: ReadonlyArray<readonly [color: number, weight: number]> = [
  [0xaac4ff, 1],
  [0xcfdcff, 2],
  [0xf8f9ff, 3],
  [0xfff3e6, 2],
  [0xffdcb4, 1.4],
  [0xffc58f, 0.6],
];

export interface StarCatalog {
  /** Unit scene directions, three per star. */
  directions: Float32Array;
  /** Linear RGB, brightness included, three per star. */
  colors: Float32Array;
  /** Diameters in CSS px, one per star. */
  sizes: Float32Array;
}

/** Mulberry32: a small seeded generator in [0, 1). */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createStarCatalog(): StarCatalog {
  const random = seededRandom(SEED);
  const toScene = galacticToSceneMatrix();
  const tintTotal = TINTS.reduce((sum, [, weight]) => sum + weight, 0);
  const tints = TINTS.map(([hex, weight]) => ({ color: new THREE.Color(hex), weight }));
  const directions = new Float32Array(STAR_COUNT * 3);
  const colors = new Float32Array(STAR_COUNT * 3);
  const sizes = new Float32Array(STAR_COUNT);
  const direction = new THREE.Vector3();
  const color = new THREE.Color();

  for (let i = 0; i < STAR_COUNT; i++) {
    const lon = 2 * Math.PI * random();
    let sinLat = 2 * random() - 1;
    if (random() < BAND_SHARE) {
      // Box-Muller: a normal spread about the plane.
      const normal = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
      sinLat = Math.sin((normal * BAND_SPREAD_DEG * Math.PI) / 180);
    }
    const cosLat = Math.sqrt(1 - sinLat * sinLat);
    direction.set(cosLat * Math.cos(lon), cosLat * Math.sin(lon), sinLat).applyMatrix3(toScene);
    directions.set([direction.x, direction.y, direction.z], i * 3);

    const rank = Math.pow(random(), BRIGHTNESS_SKEW);
    let pick = random() * tintTotal;
    const tint = tints.find((t) => (pick -= t.weight) <= 0) ?? tints[0]!;
    // Faint stars show little color, as to the eye.
    color.setScalar(1).lerp(tint.color, 0.4 + 0.6 * Math.sqrt(rank));
    color.multiplyScalar(MIN_BRIGHTNESS + (MAX_BRIGHTNESS - MIN_BRIGHTNESS) * rank);
    colors.set([color.r, color.g, color.b], i * 3);
    sizes[i] = MIN_SIZE + SIZE_RANGE * Math.sqrt(rank);
  }
  return { directions, colors, sizes };
}
