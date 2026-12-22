// Where the Sun's light shafts are drawn and how strong they are (doc 05, "Light shafts").
// Pure screen-space math: uv in [0, 1] from the bottom left, lengths in viewport heights.

/**
 * Length of the shafts, in apparent Sun radii: nothing is drawn further. The radial blurs cover
 * 82 % then 4 % of the way to the Sun, so no light gets past 1 / (0.18 × 0.96) = 5.8 radii.
 */
export const REACH_RADII = 6;
/** Widest the square around the Sun gets: the tangent of half its angle (68°). */
const MAX_MASK_TAN = 2.5;
/** Widest angle off the camera's axis the reach is projected at, just short of 90° (rad). */
const MAX_REACH_ANGLE = 1.55;

/** Distance outside the screen over which the shafts of a small Sun fade out. */
const EDGE_FADE = 0.15;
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
 * Half the field of view (its tangent) of the square around the Sun that the occlusion render
 * and the blurs cover, from the camera: the shafts' length, so that the Sun fills the same share
 * of it at any distance. Capped for a camera next to the Sun, where that nears a right angle.
 */
export function maskHalfTan(distance: number, radius: number): number {
  if (distance <= radius) return MAX_MASK_TAN;
  const limb = radius / Math.sqrt(distance * distance - radius * radius);
  return Math.min(REACH_RADII * limb, MAX_MASK_TAN);
}

/**
 * Strength of the shafts in [0, 1], continuous in every argument so they never pop: 0 with
 * the Sun behind the camera, once its disc has left the margin around it, too small or too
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

/**
 * How far from the Sun's center on screen the shafts get, in viewport heights. Perspective
 * stretches what is away from the camera's axis, so an off-axis Sun reaches further than its
 * `discRadius` (the on-axis one) says. `offAxisTan` is the tangent of the Sun's angle off the
 * axis, `focalY` the projection matrix's vertical scale.
 */
export function shaftReach(discRadius: number, offAxisTan: number, focalY: number): number {
  const scale = 2 / focalY; // viewport heights to tangent
  const angle = Math.atan(offAxisTan) + Math.atan(REACH_RADII * discRadius * scale);
  return (Math.tan(Math.min(angle, MAX_REACH_ANGLE)) - offAxisTan) / scale;
}

/** A pixel rectangle from the bottom left, as WebGL scissors it. */
export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Screen uv to a pixel, kept inside the buffer. */
function toPixel(uv: number, size: number, round: (value: number) => number): number {
  return Math.min(Math.max(round(uv * size), 0), size);
}

/**
 * The part of a `width` × `height` screen buffer that the shafts can reach (`reach`, from
 * `shaftReach()`), written into `target`.
 */
export function shaftRect(
  target: PixelRect,
  u: number,
  v: number,
  reach: number,
  width: number,
  height: number,
): PixelRect {
  const reachX = (reach * height) / width;
  const left = toPixel(u - reachX, width, Math.floor);
  const bottom = toPixel(v - reach, height, Math.floor);
  target.x = left;
  target.y = bottom;
  target.width = toPixel(u + reachX, width, Math.ceil) - left;
  target.height = toPixel(v + reach, height, Math.ceil) - bottom;
  return target;
}
