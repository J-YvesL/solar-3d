import type { WhereIsIssResult } from "@solar/types";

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
