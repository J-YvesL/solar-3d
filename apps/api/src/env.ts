import type { RateLimiter, SharedBindings } from "@solar/worker-kit";

/** Bindings of the API Worker (wrangler.jsonc, doc 01). All optional so tests can omit them. */
export interface Bindings extends SharedBindings {
  /** Per-client request budget on /api/* (doc 02). Absent in Node dev and tests → no limit. */
  API_RATE_LIMITER?: RateLimiter;
}

export type AppEnv = { Bindings: Bindings };
