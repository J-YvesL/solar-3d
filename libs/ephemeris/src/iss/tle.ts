// The two-line element set of the ISS: parsing, validation and the committed snapshot.
import { SNAPSHOT_LINE1, SNAPSHOT_LINE2 } from "#src/data/issTle";

export interface ParsedTle {
  epochDate: Date;
  inclination: number; // deg
  raan: number; // deg (right ascension of ascending node)
  eccentricity: number;
  argPerigee: number; // deg
  meanAnomaly: number; // deg
  meanMotion: number; // rev/day
}

/** Length of a TLE line, checksum digit included. */
const TLE_LINE_LENGTH = 69;

/**
 * How far before and after its fetch time the epoch of a TLE may be. The orbit drifts from an
 * old one; a source publishes several a day, and an epoch may only be slightly ahead.
 */
const MAX_EPOCH_AGE_DAYS = 30;
const MAX_EPOCH_LEAD_DAYS = 2;

/** TLE line checksum: digits summed, each minus sign counts 1, modulo 10 (column 69). */
function tleChecksum(line: string): number {
  let sum = 0;
  for (const ch of line.slice(0, TLE_LINE_LENGTH - 1)) {
    if (ch >= "0" && ch <= "9") sum += Number(ch);
    else if (ch === "-") sum += 1;
  }
  return sum % 10;
}

/**
 * Why a fetched ISS TLE must be rejected, or null when it is usable (doc 02 step E):
 * ISS line prefixes (`1 25544`, `2 25544`), 69 columns, valid checksums, parsed values that
 * are finite and plausible for a low Earth orbit, and an epoch close to `fetchedAt`. The
 * reference is the fetch time, not the clock: a TLE kept as a fallback stays usable.
 */
export function issTleProblem(line1: string, line2: string, fetchedAt: Date): string | null {
  if (!line1.startsWith("1 25544") || !line2.startsWith("2 25544")) return "not the ISS (25544)";
  if (line1.length !== TLE_LINE_LENGTH || line2.length !== TLE_LINE_LENGTH)
    return "bad line length";
  for (const line of [line1, line2]) {
    if (tleChecksum(line) !== Number(line.slice(TLE_LINE_LENGTH - 1))) return "bad checksum";
  }
  const tle = parseTle(line1, line2);
  const plausible =
    Number.isFinite(tle.epochDate.getTime()) &&
    tle.inclination > 0 &&
    tle.inclination < 180 &&
    tle.eccentricity >= 0 &&
    tle.eccentricity < 0.1 &&
    [tle.raan, tle.argPerigee, tle.meanAnomaly].every((deg) => deg >= 0 && deg <= 360) &&
    tle.meanMotion > 14 &&
    tle.meanMotion < 17; // low Earth orbit, rev/day
  if (!plausible) return "implausible orbital elements";
  const ageDays = (fetchedAt.getTime() - tle.epochDate.getTime()) / 86_400_000;
  if (ageDays > MAX_EPOCH_AGE_DAYS) return "epoch too old";
  if (ageDays < -MAX_EPOCH_LEAD_DAYS) return "epoch in the future";
  return null;
}

/**
 * Parse a 2-line TLE using fixed-column extraction (doc 02 step E). No validation:
 * a fetched TLE goes through `issTleProblem()` first.
 */
export function parseTle(line1: string, line2: string): ParsedTle {
  // Line 1: epoch at columns 19–32 (1-indexed) → slice(18, 32)
  const epochStr = line1.slice(18, 32).trim();
  const epochYY = parseInt(epochStr.slice(0, 2), 10);
  const epochYear = epochYY <= 56 ? 2000 + epochYY : 1900 + epochYY;
  const dayOfYear = parseFloat(epochStr.slice(2)); // 1-based fractional
  const epochDate = new Date(Date.UTC(epochYear, 0, 1) + (dayOfYear - 1) * 86_400_000);

  // Line 2 fields
  const inclination = parseFloat(line2.slice(8, 16));
  const raan = parseFloat(line2.slice(17, 25));
  const eccentricity = parseFloat("0." + line2.slice(26, 33));
  const argPerigee = parseFloat(line2.slice(34, 42));
  const meanAnomaly = parseFloat(line2.slice(43, 51));
  const meanMotion = parseFloat(line2.slice(52, 63));

  return { epochDate, inclination, raan, eccentricity, argPerigee, meanAnomaly, meanMotion };
}

/** The committed ISS TLE snapshot (doc 03), the offline fallback. */
export function snapshotTle(): ParsedTle {
  return parseTle(SNAPSHOT_LINE1, SNAPSHOT_LINE2);
}
