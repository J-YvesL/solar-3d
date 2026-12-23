// Types of the ISS TLE source (doc 02 step E).
import type { ParsedTle } from "@solar/ephemeris";

// Persistent TLE store (a Workers KV namespace in production), so that a fetched TLE serves
// for 24 h across isolate restarts and Cloudflare locations (the in-memory cache alone
// re-fetches on every cold start). It holds successes only: while both sources fail, each
// isolate retries on its own, every 30 min.
// Structural type: a KVNamespace satisfies it, tests can pass a Map-backed fake.
export interface TleStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

/** Where `getIssTle()` may look for a TLE (doc 02 step E). */
export interface TleSource {
  /**
   * Offline mode: never hit the network — serve the persisted cache (even stale)
   * or the committed snapshot. Defaults to true so tests and local development
   * never query CelesTrak / wheretheiss.at (avoids getting the host IP blocked);
   * production opts in to the network explicitly (`ISS_TLE_OFFLINE=0`).
   */
  offline?: boolean;
  /** Persistent cache; absent → in-memory cache only. */
  store?: TleStore;
  /** Injectable fetch for the fallback-chain tests. */
  fetchFn?: typeof globalThis.fetch;
  /** Per-source network timeout in ms (default 5 s); tests shorten it. */
  timeoutMs?: number;
}

/** Where the served TLE originally came from. */
export type TleOrigin = "celestrak" | "wheretheiss" | "snapshot" | "unknown";

/** A TLE with its provenance (for `where_is_iss`, which reports source and age). */
export interface TleWithMeta {
  tle: ParsedTle;
  /** Network source of the TLE; "unknown" for a persisted cache written before origins were stored. */
  origin: TleOrigin;
  /** When it was fetched from the network; null for the committed snapshot. */
  fetchedAt: Date | null;
}

/** A TLE held in memory, `fetchedAt` in epoch ms. */
export interface CachedTle {
  tle: ParsedTle;
  fetchedAt: number;
  origin: TleOrigin;
}
