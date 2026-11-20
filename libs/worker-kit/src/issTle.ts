// The ISS TLE source of both Workers (doc 02 step E): CelesTrak, then wheretheiss.at, cached
// 24 h in memory and in a persistent store (Workers KV, a file in Node dev), with the
// committed snapshot as the last resort. The TLE math itself is in @solar/ephemeris.
import { parseTle, snapshotTle, type ParsedTle } from "@solar/ephemeris";
import { createLogger } from "./logger";

const logger = createLogger("iss-tle");

const CELESTRAK_URL =
  "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE";
// Fallback TLE source when CelesTrak is unreachable or blocks the host (doc 02 step E).
const WHERETHEISS_URL = "https://api.wheretheiss.at/v1/satellites/25544/tles";
const TTL_MS = 24 * 60 * 60 * 1000;       // 24 h
const RETRY_COOLDOWN_MS = 30 * 60 * 1000; // 30 min after a failure

// Persistent TLE store (a Workers KV namespace in production) so the "at most one
// fetch per 24 h" guarantee survives isolate restarts and is shared by every
// Cloudflare location — the in-memory cache alone re-fetches on every cold start.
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
}

const STORE_KEY = "iss-tle";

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

interface StoredTle {
  line1: string;
  line2: string;
  fetchedAt: number;
  origin?: TleOrigin;
}

let tleCache: { tle: ParsedTle; fetchedAt: number; origin: TleOrigin } | null = null;
let lastFailTime = 0;
let storeLoaded = false;

export function resetTleCache(): void {
  tleCache = null;
  lastFailTime = 0;
  storeLoaded = false;
}

async function loadStore(store: TleStore): Promise<void> {
  storeLoaded = true;
  try {
    const raw = await store.get(STORE_KEY);
    if (raw === null) return;
    const data = JSON.parse(raw) as StoredTle;
    tleCache = {
      tle: parseTle(data.line1, data.line2),
      fetchedAt: data.fetchedAt,
      origin: data.origin ?? "unknown",
    };
  } catch (err) {
    // Corrupt or unreadable cache — ignore and fetch fresh.
    logger.warn(`TLE store read failed: ${String(err)}`);
  }
}

async function saveStore(
  store: TleStore,
  line1: string,
  line2: string,
  fetchedAt: number,
  origin: TleOrigin,
): Promise<void> {
  try {
    await store.put(
      STORE_KEY,
      JSON.stringify({ line1, line2, fetchedAt, origin } satisfies StoredTle),
    );
  } catch (err) {
    // Persistence is best-effort — the in-memory cache still holds the TLE.
    logger.warn(`TLE store write failed: ${String(err)}`);
  }
}

/**
 * Return the current ISS TLE, fetching from CelesTrak when needed.
 * Cached 24 h; falls back to the committed snapshot on any failure.
 * A fetch failure never throws — the API must never 500 because of this.
 */
export async function getIssTle(source: TleSource = {}): Promise<ParsedTle> {
  return (await getIssTleWithMeta(source)).tle;
}

/** The snapshot fallback with its provenance. */
function snapshotWithMeta(): TleWithMeta {
  return { tle: snapshotTle(), origin: "snapshot", fetchedAt: null };
}

/** The in-memory cache entry with its provenance. */
function cachedWithMeta(entry: { tle: ParsedTle; fetchedAt: number; origin: TleOrigin }): TleWithMeta {
  // fetchedAt 0 marks the snapshot stored after a double failure.
  if (entry.fetchedAt === 0) return snapshotWithMeta();
  return { tle: entry.tle, origin: entry.origin, fetchedAt: new Date(entry.fetchedAt) };
}

/** `getIssTle()` plus where the TLE came from and when it was fetched — same caching rules. */
export async function getIssTleWithMeta({
  offline = true,
  store,
  fetchFn = globalThis.fetch,
}: TleSource = {}): Promise<TleWithMeta> {
  if (!storeLoaded && store !== undefined) await loadStore(store);
  const now = Date.now();

  if (tleCache !== null && now - tleCache.fetchedAt < TTL_MS) {
    const ageH = ((now - tleCache.fetchedAt) / 3_600_000).toFixed(1);
    logger.info(`serving cached TLE (age ${ageH}h, epoch ${tleCache.tle.epochDate.toISOString()})`);
    return cachedWithMeta(tleCache);
  }

  // Local/offline: skip the network entirely; the stored cache (even stale) or the
  // committed snapshot is good enough, and the J2 propagation keeps the position
  // accurate for weeks (doc 02 step E).
  if (offline) {
    const src = tleCache !== null ? "stored cache" : "committed snapshot";
    logger.info(`OFFLINE mode → serving ${src} (no network)`);
    return tleCache !== null ? cachedWithMeta(tleCache) : snapshotWithMeta();
  }

  if (now - lastFailTime < RETRY_COOLDOWN_MS) {
    const src = tleCache !== null ? "cached TLE" : "committed snapshot";
    logger.warn(`in retry cooldown (last failure < 30 min ago) → serving ${src}`);
    return tleCache !== null ? cachedWithMeta(tleCache) : snapshotWithMeta();
  }

  // Primary CelesTrak, then the wheretheiss.at fallback; first success wins.
  logger.info("cache stale/empty → fetching fresh TLE from the network");
  let lines = await fetchCelesTrak(fetchFn);
  let origin: TleOrigin = "celestrak";
  if (lines === null) {
    lines = await fetchWhereTheIss(fetchFn);
    origin = "wheretheiss";
  }
  if (lines !== null) {
    const tle = parseTle(lines[0], lines[1]);
    tleCache = { tle, fetchedAt: now, origin };
    if (store !== undefined) await saveStore(store, lines[0], lines[1], now, origin);
    logger.info(`fetched fresh TLE from ${origin} (epoch ${tle.epochDate.toISOString()})`);
    return { tle, origin, fetchedAt: new Date(now) };
  }

  lastFailTime = now;
  if (tleCache !== null) {
    logger.warn("both sources failed → serving previously cached TLE");
    return cachedWithMeta(tleCache);
  }
  logger.warn("both sources failed and no cache → serving committed snapshot");
  const snapshot = snapshotTle();
  tleCache = { tle: snapshot, fetchedAt: 0, origin: "snapshot" }; // fetchedAt 0 → will retry after TTL
  return snapshotWithMeta();
}

/** Fetch the 2 TLE lines from CelesTrak (plain text), or null on any failure. */
async function fetchCelesTrak(
  fetchFn: typeof globalThis.fetch,
): Promise<[string, string] | null> {
  try {
    const res = await fetchFn(CELESTRAK_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const lines = (await res.text())
      .trim()
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    // CelesTrak format: optional name line, then line1, line2
    const line1 = (lines.length >= 3 ? lines[1] : lines[0]) ?? "";
    const line2 = (lines.length >= 3 ? lines[2] : lines[1]) ?? "";
    if (line1 === "" || line2 === "") throw new Error("malformed TLE");
    return [line1, line2];
  } catch (err) {
    logger.warn(`CelesTrak fetch failed: ${String(err)}`);
    return null;
  }
}

/** Fetch the 2 TLE lines from wheretheiss.at (JSON {line1, line2}), or null on failure. */
async function fetchWhereTheIss(
  fetchFn: typeof globalThis.fetch,
): Promise<[string, string] | null> {
  try {
    const res = await fetchFn(WHERETHEISS_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { line1?: unknown; line2?: unknown };
    if (typeof body.line1 !== "string" || typeof body.line2 !== "string") {
      throw new Error("malformed JSON TLE");
    }
    return [body.line1.trim(), body.line2.trim()];
  } catch (err) {
    logger.warn(`wheretheiss.at fetch failed: ${String(err)}`);
    return null;
  }
}

