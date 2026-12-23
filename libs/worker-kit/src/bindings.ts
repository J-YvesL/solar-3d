import type { TleSource, TleStore } from "#src/issTle/types";

/** Workers rate limiting binding (`ratelimits` in wrangler.jsonc); only `limit()` is used. */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/**
 * Bindings both Workers declare in their wrangler.jsonc (doc 01). All optional so tests can
 * omit them; each app adds its own rate limiter.
 */
export interface SharedBindings {
  /** "0" or "false" → fetch the ISS TLE from the network; anything else (or unset) → offline. */
  ISS_TLE_OFFLINE?: string;
  /** Minimum log level: debug | info | warn | error (default info). */
  LOG_LEVEL?: string;
  /** Workers KV namespace persisting the ISS TLE across isolates (doc 02 step E). */
  TLE_CACHE?: TleStore;
}

/** Online only on an explicit opt-out of offline mode — tests and dev stay offline by default. */
export function isTleOffline(env: SharedBindings | undefined): boolean {
  const v = env?.ISS_TLE_OFFLINE;
  return v !== "0" && v !== "false";
}

/** Where a Worker may get the ISS TLE from, given its bindings. */
export function tleSourceFor(env: SharedBindings | undefined): TleSource {
  return { offline: isTleOffline(env), store: env?.TLE_CACHE };
}
