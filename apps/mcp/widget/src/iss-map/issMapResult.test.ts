import { describe, expect, it } from "vitest";
import { parseWhereIsIssResult, tleOf, issMapState, trackSegments } from "./issMapResult";

const RESULT = {
  timestampIso: "2026-06-12T00:00:00.000Z",
  live: true,
  latitudeDeg: 10,
  longitudeDeg: 20,
  altitudeKm: 418,
  speedKmS: 7.66,
  orbitalPeriodMin: 92.9,
  tle: {
    epochIso: "2026-06-11T20:03:08.873Z",
    ageHours: 4,
    source: "snapshot",
    fetchedAtIso: null,
  },
  elements: {
    epochIso: "2026-06-11T20:03:08.873Z",
    inclinationDeg: 51.63,
    raanDeg: 120,
    eccentricity: 0.0007,
    argPerigeeDeg: 40,
    meanAnomalyDeg: 320,
    meanMotionRevPerDay: 15.49,
  },
  accuracyNote: "Approximate",
  assetBaseUrl: "https://solar.jynfra.com",
};

describe("parseWhereIsIssResult", () => {
  it("accepts a where_is_iss result", () => {
    expect(parseWhereIsIssResult(RESULT)?.live).toBe(true);
  });

  it("rejects a result without the map fields or another tool's result", () => {
    const { elements: _elements, ...older } = RESULT;
    expect(parseWhereIsIssResult(older)).toBeNull();
    expect(parseWhereIsIssResult({ ...RESULT, live: "yes" })).toBeNull();
    expect(parseWhereIsIssResult({ bodyId: "mars" })).toBeNull();
    expect(parseWhereIsIssResult(null)).toBeNull();
  });
});

describe("issMapState", () => {
  it("rebuilds the TLE and gives a track of one orbit on each side", () => {
    const tle = tleOf(parseWhereIsIssResult(RESULT)!);
    expect(tle.epochDate.toISOString()).toBe("2026-06-11T20:03:08.873Z");
    const now = Date.parse(RESULT.timestampIso);
    const { point, track } = issMapState(tle, now);
    expect(Math.abs(point.latitudeDeg)).toBeLessThanOrEqual(51.7);
    expect(track[0]!.timeMs).toBeLessThan(now - 90 * 60_000);
    expect(track.at(-1)!.timeMs).toBeGreaterThan(now + 90 * 60_000);
  });
});

describe("trackSegments", () => {
  it("cuts the line at the antimeridian", () => {
    const at = (lon: number) => ({ timeMs: 0, latitudeDeg: 0, longitudeDeg: lon });
    expect(trackSegments([at(170), at(175), at(-178), at(-172)])).toEqual([
      "350.00,90.00 355.00,90.00",
      "2.00,90.00 8.00,90.00",
    ]);
  });
});
