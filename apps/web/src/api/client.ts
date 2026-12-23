import type { BodyDto, Locale } from "@solar/contracts";

/** What the site reads of `GET /api/bodies` (schema: apps/api/src/schemas/bodies.ts). */
export interface BodiesResponse {
  epochIso: string;
  bodies: BodyDto[];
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
export async function fetchBodies(lang: Locale): Promise<BodiesResponse> {
  const response = await fetch(`/api/bodies?lang=${lang}`);
  if (!response.ok) throw new ApiError(`HTTP ${response.status}`, response.status);
  return response.json() as Promise<BodiesResponse>;
}
