import type { TleElements, WhereIsIssResult } from "@solar/contracts";
import {
  issGroundPoint,
  issGroundTrack,
  type GroundTrackPoint,
  type ParsedTle,
} from "@solar/ephemeris";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const ELEMENT_KEYS = [
  "inclinationDeg",
  "raanDeg",
  "eccentricity",
  "argPerigeeDeg",
  "meanAnomalyDeg",
  "meanMotionRevPerDay",
] as const;

function isElements(value: unknown): value is TleElements {
  return (
    isRecord(value) &&
    typeof value["epochIso"] === "string" &&
    !Number.isNaN(Date.parse(value["epochIso"])) &&
    ELEMENT_KEYS.every((key) => typeof value[key] === "number")
  );
}

/**
 * Reads the `where_is_iss` structuredContent, or returns null when it is missing or malformed
 * (an error result, an older server without the map fields). Only what the map relies on is
 * checked; the rest is trusted as shaped by the server's output schema.
 */
export function parseWhereIsIssResult(structuredContent: unknown): WhereIsIssResult | null {
  if (!isRecord(structuredContent)) return null;
  const { timestampIso, live, latitudeDeg, longitudeDeg, elements, assetBaseUrl } =
    structuredContent;
  if (typeof timestampIso !== "string" || Number.isNaN(Date.parse(timestampIso))) return null;
  if (typeof live !== "boolean" || typeof assetBaseUrl !== "string") return null;
  if (typeof latitudeDeg !== "number" || typeof longitudeDeg !== "number") return null;
  if (!isElements(elements)) return null;
  return structuredContent as unknown as WhereIsIssResult;
}

/** The TLE the widget propagates, rebuilt from the result's elements. */
export function tleOf(result: WhereIsIssResult): ParsedTle {
  const e = result.elements;
  return {
    epochDate: new Date(e.epochIso),
    inclination: e.inclinationDeg,
    raan: e.raanDeg,
    eccentricity: e.eccentricity,
    argPerigee: e.argPerigeeDeg,
    meanAnomaly: e.meanAnomalyDeg,
    meanMotion: e.meanMotionRevPerDay,
  };
}

/** Where the ISS is at `timeMs`, and its ground track one orbit before and after. */
export function issMapState(tle: ParsedTle, timeMs: number) {
  const point = issGroundPoint(tle, new Date(timeMs));
  const periodMs = point.orbitalPeriodMin * 60_000;
  const track = issGroundTrack(tle, timeMs - periodMs, timeMs + periodMs, 30_000);
  return { point, track };
}

/**
 * The track as SVG polylines in a 360 × 180 equirectangular frame (x = longitude + 180,
 * y = 90 − latitude), cut where it crosses the antimeridian so no line spans the map.
 */
export function trackSegments(track: readonly GroundTrackPoint[]): string[] {
  const segments: string[] = [];
  let current: string[] = [];
  let previousLon: number | null = null;
  for (const p of track) {
    if (previousLon !== null && Math.abs(p.longitudeDeg - previousLon) > 180) {
      if (current.length > 1) segments.push(current.join(" "));
      current = [];
    }
    current.push(`${(p.longitudeDeg + 180).toFixed(2)},${(90 - p.latitudeDeg).toFixed(2)}`);
    previousLon = p.longitudeDeg;
  }
  if (current.length > 1) segments.push(current.join(" "));
  return segments;
}
