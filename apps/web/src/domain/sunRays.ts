// Where the Sun's light shafts are drawn and how strong they are (doc 05, "Light shafts").
// Pure screen-space math: uv in [0, 1] from the bottom left, lengths in viewport heights.

/** The occlusion render covers this many times the viewport, so a Sun just outside still shines. */
export const MASK_OVERSCAN = 1.3;
/**
 * Length of the shafts, in apparent Sun radii: nothing is drawn further. The radial blurs cover
 * 82 % then 4 % of the way to the Sun, so no light gets past 1 / (0.18 × 0.96) = 5.8 radii.
 */
export const REACH_RADII = 6;

/** Distance outside the screen over which the shafts of a small Sun fade out: the overscan. */
const EDGE_FADE = (MASK_OVERSCAN - 1) / 2;
/** Apparent radius below which the Sun is a dot with no shafts, and from which they are full. */
const DOT_RADIUS = 0.002;
const FULL_RADIUS = 0.006;
/** Apparent radius from which the shafts fade, and are gone, so they never flood the view. */
const CLOSE_RADIUS = 0.5;
const FLOODING_RADIUS = 0.9;

function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * Apparent radius of the Sun, in viewport heights. `focalY` is the projection matrix's
 * vertical scale (1 / tan(fov / 2)). Infinity with the camera inside the Sun.
 */
export function apparentRadius(distance: number, radius: number, focalY: number): number {
  if (distance <= radius) return Infinity;
  return (radius / Math.sqrt(distance * distance - radius * radius)) * (focalY / 2);
}

/**
 * Strength of the shafts in [0, 1], continuous in every argument so they never pop: 0 with
 * the Sun behind the camera, once its disc has left the overscan margin, too small or too
 * close. `aspect` is the viewport's width / height.
 */
export function shaftStrength(
  u: number,
  v: number,
  inFront: boolean,
  discRadius: number,
  aspect: number,
): number {
  if (!inFront) return 0;
  // Distance of the Sun's center outside the screen, in viewport heights.
  const outside = Math.hypot(Math.max(-u, u - 1, 0) * aspect, Math.max(-v, v - 1, 0));
  return (
    (1 - smoothstep(0, EDGE_FADE + discRadius, outside)) *
    smoothstep(DOT_RADIUS, FULL_RADIUS, discRadius) *
    (1 - smoothstep(CLOSE_RADIUS, FLOODING_RADIUS, discRadius))
  );
}

/** A pixel rectangle from the bottom left, as WebGL scissors it. */
export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Screen uv to a pixel of a buffer covering `coverage` screens, kept inside the buffer. */
function toPixel(
  uv: number,
  size: number,
  coverage: number,
  round: (value: number) => number,
): number {
  return Math.min(Math.max(round(((uv - 0.5) / coverage + 0.5) * size), 0), size);
}

/**
 * The part of a `width` × `height` buffer that the shafts can reach, written into `target`.
 * The buffer covers `coverage` times the screen, centered (1 for the screen itself).
 */
export function shaftRect(
  target: PixelRect,
  u: number,
  v: number,
  discRadius: number,
  width: number,
  height: number,
  coverage: number,
): PixelRect {
  const reachY = discRadius * REACH_RADII;
  const reachX = (reachY * height) / width;
  target.x = toPixel(u - reachX, width, coverage, Math.floor);
  target.y = toPixel(v - reachY, height, coverage, Math.floor);
  target.width = toPixel(u + reachX, width, coverage, Math.ceil) - target.x;
  target.height = toPixel(v + reachY, height, coverage, Math.ceil) - target.y;
  return target;
}
