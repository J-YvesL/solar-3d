import type { BodiesResponse, Locale } from "@solar/contracts";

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
