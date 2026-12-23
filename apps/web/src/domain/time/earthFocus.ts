// S15 — the angles of the focus on Earth, which faces the visitor's meridian (doc 05).

/**
 * Longitude of the meridian facing the Sun, in degrees in [0, 360).
 *
 * @param orbitalAngleDeg Earth's angle on its orbit, in degrees
 * @param rotationAngleDeg Earth's rotation angle, in degrees
 */
export function subSolarLongitudeDeg(orbitalAngleDeg: number, rotationAngleDeg: number): number {
  return (((orbitalAngleDeg + 180 - rotationAngleDeg) % 360) + 360) % 360;
}

/**
 * Angle from the meridian facing the Sun to the visitor's, in degrees eastward. Not wrapped:
 * it is only used as a rotation.
 *
 * @param orbitalAngleDeg Earth's angle on its orbit, in degrees
 * @param rotationAngleDeg Earth's rotation angle, in degrees
 * @param longitudeDeg the visitor's longitude, in degrees east
 */
export function earthFocusDeltaDeg(
  orbitalAngleDeg: number,
  rotationAngleDeg: number,
  longitudeDeg: number,
): number {
  return longitudeDeg - subSolarLongitudeDeg(orbitalAngleDeg, rotationAngleDeg);
}
