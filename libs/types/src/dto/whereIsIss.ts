import { z } from "zod";

const tleElementsSchema = z.object({
  epochIso: z.string(),
  inclinationDeg: z.number(),
  raanDeg: z.number(),
  eccentricity: z.number(),
  argPerigeeDeg: z.number(),
  meanAnomalyDeg: z.number(),
  meanMotionRevPerDay: z.number(),
});

export const whereIsIssResultSchema = z.object({
  timestampIso: z.string().describe("Instant of the position (UTC)."),
  // The widget then follows the ISS in real time.
  live: z.boolean().describe("True for the current position (no date asked)."),
  latitudeDeg: z.number().describe("Latitude of the point under the ISS, north positive."),
  longitudeDeg: z.number().describe("Longitude of the point under the ISS, east positive."),
  altitudeKm: z.number(),
  speedKmS: z.number(),
  orbitalPeriodMin: z.number(),
  tle: z.object({
    epochIso: z.string(),
    ageHours: z.number().describe("Time between the TLE epoch and the requested instant."),
    source: z.enum(["celestrak", "wheretheiss", "snapshot", "unknown"]),
    fetchedAtIso: z.string().nullable(),
  }),
  // Propagated by the widget with @solar/ephemeris.
  elements: tleElementsSchema.describe("Mean elements of the TLE, for the map widget."),
  accuracyNote: z.string(),
  // The MCP server's origin, serving /textures: the widget loads Earth's map from it.
  assetBaseUrl: z.string().describe("Origin of the map widget's assets."),
});

/** Mean elements of the TLE, enough for the map widget to propagate the ISS itself. */
export type TleElements = z.infer<typeof tleElementsSchema>;

/**
 * The `structuredContent` of the MCP tool `where_is_iss`: produced by the MCP tool
 * (apps/mcp), rendered by the ISS map widget.
 */
export type WhereIsIssResult = z.infer<typeof whereIsIssResultSchema>;
