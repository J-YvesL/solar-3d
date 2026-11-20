/** Mean elements of the TLE, enough for the map widget to propagate the ISS itself. */
export interface TleElements {
  epochIso: string;
  inclinationDeg: number;
  raanDeg: number;
  eccentricity: number;
  argPerigeeDeg: number;
  meanAnomalyDeg: number;
  meanMotionRevPerDay: number;
}

/**
 * The `structuredContent` of the MCP tool `where_is_iss`: produced by the MCP tool
 * (apps/mcp), rendered by the ISS map widget.
 */
export interface WhereIsIssResult {
  /** Instant of the position (UTC, ISO 8601). */
  timestampIso: string;
  /** True when no date was asked: the widget then follows the ISS in real time. */
  live: boolean;
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeKm: number;
  speedKmS: number;
  orbitalPeriodMin: number;
  tle: {
    epochIso: string;
    ageHours: number;
    source: "celestrak" | "wheretheiss" | "snapshot" | "unknown";
    fetchedAtIso: string | null;
  };
  /** The TLE's elements, propagated by the widget with @solar/ephemeris. */
  elements: TleElements;
  accuracyNote: string;
  /** Origin serving /textures (the MCP server's origin); the widget loads Earth's map from it. */
  assetBaseUrl: string;
}
