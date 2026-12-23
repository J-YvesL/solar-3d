import type { BodiesResponse, Body, Locale } from "@solar/types";
import { toBody } from "./mappers";

/** The bodies at an instant. */
export interface BodiesSnapshot {
  epochIso: string;
  bodies: Body[];
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Fetches the current bodies snapshot from the API. Throws ApiError on non-OK response. */
export async function fetchBodies(lang: Locale): Promise<BodiesSnapshot> {
  const response = await fetch(`/api/bodies?lang=${lang}`);
  if (!response.ok) throw new ApiError(`HTTP ${response.status}`, response.status);
  const dto = (await response.json()) as BodiesResponse;
  return { epochIso: dto.epochIso, bodies: dto.bodies.map(toBody) };
}
