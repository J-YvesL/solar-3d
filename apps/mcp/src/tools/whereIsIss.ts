import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import type { WhereIsIssResult } from "@solar/contracts";
import { issGroundPoint } from "@solar/ephemeris";
import { getIssTleWithMeta, type TleSource, type TleWithMeta } from "@solar/worker-kit";
import { ISS_MAP_URI } from "../resource/issMap";

export const WHERE_IS_ISS = "where_is_iss";

/**
 * TLE age up to which the model stays within about 100 km. Measured 2026-11-19
 * against wheretheiss.at with a 14.6 h-old CelesTrak TLE: 59 km (229 km before the
 * J2 drift of the argument of latitude was added to the propagation).
 */
const FRESH_TLE_HOURS = 48;

export const whereIsIssInput = z.object({
  date: z.iso
    .datetime({ offset: true })
    .optional()
    .describe("ISO 8601 instant (e.g. 2026-11-19T21:00:00Z). Omit for the current position."),
});

export const whereIsIssOutput = z.object({
  timestampIso: z.string().describe("Instant of the position (UTC)."),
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
  elements: z
    .object({
      epochIso: z.string(),
      inclinationDeg: z.number(),
      raanDeg: z.number(),
      eccentricity: z.number(),
      argPerigeeDeg: z.number(),
      meanAnomalyDeg: z.number(),
      meanMotionRevPerDay: z.number(),
    })
    .describe("Mean elements of the TLE, for the map widget."),
  accuracyNote: z.string(),
  assetBaseUrl: z.string().describe("Origin of the map widget's assets."),
});

export type WhereIsIssOutput = z.infer<typeof whereIsIssOutput>;

const round = (value: number, digits: number): number => Number(value.toFixed(digits));

/**
 * Position of the ISS at `date` from a TLE and its provenance — pure, for tests. `live`
 * says the position is the current one; `assetBaseUrl` is where the map widget loads from.
 */
export function whereIsIss(
  meta: TleWithMeta,
  date: Date,
  live: boolean,
  assetBaseUrl: string,
): WhereIsIssResult {
  const point = issGroundPoint(meta.tle, date);
  const ageHours = (date.getTime() - meta.tle.epochDate.getTime()) / 3_600_000;
  const fresh = Math.abs(ageHours) <= FRESH_TLE_HOURS;
  const { tle } = meta;
  return {
    timestampIso: date.toISOString(),
    live,
    latitudeDeg: round(point.latitudeDeg, 2),
    longitudeDeg: round(point.longitudeDeg, 2),
    altitudeKm: Math.round(point.altitudeKm),
    speedKmS: round(point.speedKmS, 2),
    orbitalPeriodMin: round(point.orbitalPeriodMin, 1),
    tle: {
      epochIso: meta.tle.epochDate.toISOString(),
      ageHours: round(ageHours, 1),
      source: meta.origin,
      fetchedAtIso: meta.fetchedAt?.toISOString() ?? null,
    },
    elements: {
      epochIso: tle.epochDate.toISOString(),
      inclinationDeg: tle.inclination,
      raanDeg: tle.raan,
      eccentricity: tle.eccentricity,
      argPerigeeDeg: tle.argPerigee,
      meanAnomalyDeg: tle.meanAnomaly,
      meanMotionRevPerDay: tle.meanMotion,
    },
    assetBaseUrl,
    accuracyNote: fresh
      ? "Approximate: simplified orbit model, typically within about 100 km."
      : `Approximate: the TLE is ${Math.round(Math.abs(ageHours) / 24)} days from the requested instant, so the position may be off by hundreds of km or more along the orbit.`,
  };
}

const hemisphere = (value: number, positive: string, negative: string): string =>
  `${Math.abs(value).toFixed(2)}° ${value >= 0 ? positive : negative}`;

/** Plain-text rendering for the model and for hosts that ignore structured content. */
export function whereIsIssText(out: WhereIsIssResult): string {
  return [
    `ISS position at ${out.timestampIso}:`,
    `latitude ${hemisphere(out.latitudeDeg, "N", "S")}, longitude ${hemisphere(out.longitudeDeg, "E", "W")},`,
    `altitude ≈ ${out.altitudeKm} km, speed ${out.speedKmS} km/s (one orbit every ${out.orbitalPeriodMin} min).`,
    `TLE epoch ${out.tle.epochIso} (source: ${out.tle.source}, ${out.tle.ageHours} h before this instant).`,
    out.accuracyNote,
  ].join("\n");
}

/**
 * Registers `where_is_iss` on a server, linked to the ISS map widget; `tleSource` says where
 * the TLE may come from, `assetBaseUrl` where the widget loads Earth's map from.
 */
export function registerWhereIsIss(
  server: McpServer,
  tleSource: TleSource,
  assetBaseUrl: string,
  onCall: (tool: string, ms: number) => void,
): void {
  registerAppTool(
    server,
    WHERE_IS_ISS,
    {
      title: "Where is the ISS?",
      description:
        "Returns where the International Space Station is: the point on Earth directly below it " +
        "(latitude, longitude), its altitude and speed, now or at a given instant. The coordinates " +
        "are raw: after calling this tool, tell the user which country, region or ocean the ISS is " +
        "flying over (say explicitly when it is over the sea), based on the latitude and longitude. " +
        "The position is approximate (within about 100 km with a recent TLE): good enough to name the country or ocean, " +
        "but say so when the point is near a border or a coast. Hosts that support MCP Apps also " +
        "show the ISS on a world map that follows it live.",
      inputSchema: whereIsIssInput,
      outputSchema: whereIsIssOutput,
      annotations: { readOnlyHint: true, openWorldHint: false, idempotentHint: false },
      _meta: { ui: { resourceUri: ISS_MAP_URI } },
    },
    async ({ date }) => {
      const start = Date.now();
      const at = date === undefined ? new Date() : new Date(date);
      const out = whereIsIss(
        await getIssTleWithMeta(tleSource),
        at,
        date === undefined,
        assetBaseUrl,
      );
      onCall(WHERE_IS_ISS, Date.now() - start);
      // The shared result type must fit the output schema (checked here at compile time).
      const structuredContent: WhereIsIssOutput = out;
      return { content: [{ type: "text", text: whereIsIssText(out) }], structuredContent };
    },
  );
}
