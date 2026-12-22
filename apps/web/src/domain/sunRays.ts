// Where the Sun's light shafts are drawn and how strong they are (doc 05, "Light shafts").
// Pure screen-space math: uv in [0, 1] from the bottom left, lengths in viewport heights.

/** The occlusion render covers this many times the viewport, so a Sun just outside still shines. */
export const MASK_OVERSCAN = 1.3;
/**
 * Length of the shafts, in apparent Sun radii: nothing is drawn further. The radial blurs cover
 * 82 % then 4 % of the way to the Sun, so no light gets past 1 / (0.18 × 0.96) = 5.8 radii.
 */
export const REACH_RADII = 6;
/** Widest angle off the camera's axis the reach is projected at, just short of 90° (rad). */
const MAX_REACH_ANGLE = 1.55;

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
 * The part of a `width` × `height` buffer that the shafts can reach (`reach`, from
 * `shaftReach()`), written into `target`. The buffer covers `coverage` times the screen,
 * centered (1 for the screen itself). `inset` pixels are taken off the sides that lie inside
 * the buffer, not off those on its edges.
 */
export function shaftRect(
  target: PixelRect,
  u: number,
  v: number,
  reach: number,
  width: number,
  height: number,
  coverage: number,
  inset = 0,
): PixelRect {
  const reachX = (reach * height) / width;
  let left = toPixel(u - reachX, width, coverage, Math.floor);
  let bottom = toPixel(v - reach, height, coverage, Math.floor);
  let right = toPixel(u + reachX, width, coverage, Math.ceil);
  let top = toPixel(v + reach, height, coverage, Math.ceil);
  if (left > 0) left += inset;
  if (bottom > 0) bottom += inset;
  if (right < width) right -= inset;
  if (top < height) top -= inset;
  target.x = left;
  target.y = bottom;
  target.width = Math.max(right - left, 0);
  target.height = Math.max(top - bottom, 0);
  return target;
}
