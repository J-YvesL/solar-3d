import type { TleElements, WhereIsIssResult } from "@solar/contracts";
import {
  issGroundPoint,
  issGroundTrack,
  type GroundTrackPoint,
  type ParsedTle,
} from "@solar/ephemeris";
import { hasFields, isRecord } from "../shared/guards";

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

const TLE_SOURCES: readonly string[] = ["celestrak", "wheretheiss", "snapshot", "unknown"];

function isTleMeta(value: unknown): value is WhereIsIssResult["tle"] {
  return (
    isRecord(value) &&
    hasFields(value, { epochIso: "string", ageHours: "number", fetchedAtIso: "string?null" }) &&
    typeof value["source"] === "string" &&
    TLE_SOURCES.includes(value["source"])
  );
}

function isWhereIsIssResult(
  value: Record<string, unknown>,
): value is Record<string, unknown> & WhereIsIssResult {
  return (
    hasFields(value, {
      timestampIso: "string",
      live: "boolean",
      latitudeDeg: "number",
      longitudeDeg: "number",
      altitudeKm: "number",
      speedKmS: "number",
      orbitalPeriodMin: "number",
      accuracyNote: "string",
      assetBaseUrl: "string",
    }) &&
    !Number.isNaN(Date.parse(String(value["timestampIso"]))) &&
    isTleMeta(value["tle"]) &&
    isElements(value["elements"])
  );
}

/**
 * Reads the `where_is_iss` structuredContent, or returns null when it is missing or malformed
 * (an error result, an older server without the map fields).
 */
export function parseWhereIsIssResult(structuredContent: unknown): WhereIsIssResult | null {
  return isRecord(structuredContent) && isWhereIsIssResult(structuredContent)
    ? structuredContent
    : null;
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

/** Size of the map frame: one unit per degree, equirectangular (doc 04). */
export const MAP_WIDTH = 360;
export const MAP_HEIGHT = 180;
/** Time between two points of the ground track. */
const TRACK_STEP_MS = 30_000;

/** Position on the map of a longitude and a latitude (x = longitude + 180, y = 90 − latitude). */
export function mapPoint(longitudeDeg: number, latitudeDeg: number): { x: number; y: number } {
  return { x: longitudeDeg + MAP_WIDTH / 2, y: MAP_HEIGHT / 2 - latitudeDeg };
}

/** Where the ISS is at `timeMs`, and its ground track one orbit before and after. */
export function issMapState(tle: ParsedTle, timeMs: number) {
  const point = issGroundPoint(tle, new Date(timeMs));
  const periodMs = point.orbitalPeriodMin * 60_000;
  const track = issGroundTrack(tle, timeMs - periodMs, timeMs + periodMs, TRACK_STEP_MS);
  return { point, track };
}

/**
 * The track as SVG polylines in the map frame (`mapPoint`), cut where it crosses the
 * antimeridian so no line spans the map.
 */
export function trackSegments(track: readonly GroundTrackPoint[]): string[] {
  const segments: string[] = [];
  let current: string[] = [];
  let previousLon: number | null = null;
  for (const p of track) {
    if (previousLon !== null && Math.abs(p.longitudeDeg - previousLon) > MAP_WIDTH / 2) {
      if (current.length > 1) segments.push(current.join(" "));
      current = [];
    }
    const { x, y } = mapPoint(p.longitudeDeg, p.latitudeDeg);
    current.push(`${x.toFixed(2)},${y.toFixed(2)}`);
    previousLon = p.longitudeDeg;
  }
  if (current.length > 1) segments.push(current.join(" "));
  return segments;
}
