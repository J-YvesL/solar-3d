// The ISS TLE source of both Workers (doc 02 step E): CelesTrak, then wheretheiss.at, cached
// 24 h in memory and in a persistent store (Workers KV, a file in Node dev), with the
// committed snapshot as the last resort. This file holds the memory cache and its rules;
// tleSources.ts fetches, tleStore.ts persists. The TLE math itself is in @solar/ephemeris.
import { parseTle, snapshotTle, type ParsedTle } from "@solar/ephemeris";
import { createLogger } from "#src/logger";
import { fetchCelesTrak, fetchWhereTheIss } from "./tleSources";
import { readStore, saveStore } from "./tleStore";
import type { CachedTle, TleOrigin, TleSource, TleStore, TleWithMeta } from "./types";

const logger = createLogger("iss-tle");

const TTL_MS = 24 * 60 * 60 * 1000; // 24 h
const RETRY_COOLDOWN_MS = 30 * 60 * 1000; // 30 min after a failure
/** A source that does not answer within this delay counts as failed. */
const FETCH_TIMEOUT_MS = 5_000;
/** Added to the two source timeouts: the time to save the TLE in the store. */
const REFRESH_MARGIN_MS = 1_000;
/** At most one store read per isolate per minute while the memory cache is stale. */
const STORE_REREAD_MS = 60 * 1000;

let tleCache: CachedTle | null = null;
let lastFailTime = 0;
/** When the last completed store read started; null until a first read has completed. */
let lastStoreRead: number | null = null;
/** The network refresh in flight, shared by the requests that arrive meanwhile. */
let refresh: { result: Promise<TleWithMeta>; startedAt: number } | null = null;

export function resetTleCache(): void {
  tleCache = null;
  lastFailTime = 0;
  lastStoreRead = null;
  refresh = null;
}

/**
 * Reads the persisted TLE; keeps it when it is newer than the memory cache. Each request does
 * its own read: Workers drops the I/O of a cancelled request, so a shared one could never end.
 */
async function loadStore(store: TleStore, now: number): Promise<void> {
  const stored = await readStore(store);
  // Only once the read is done: until then, a concurrent request must read too, not skip it.
  lastStoreRead = now;
  if (stored === null) return;
  if (tleCache !== null && tleCache.fetchedAt >= stored.fetchedAt) return;
  tleCache = stored;
}

/**
 * Return the current ISS TLE, fetching from CelesTrak when needed.
 * Cached 24 h; falls back to the cached TLE, even stale, else the committed snapshot. When both
 * sources fail, each isolate retries after 30 min, so "once per 24 h" holds only while one answers.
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
function cachedWithMeta(entry: CachedTle): TleWithMeta {
  return { tle: entry.tle, origin: entry.origin, fetchedAt: new Date(entry.fetchedAt) };
}

/** Without a usable fresh TLE: the cached one even if stale, else the committed snapshot. */
function bestFallback(reason: string): TleWithMeta {
  logger.debug(`${reason} → serving ${tleCache !== null ? "cached TLE" : "committed snapshot"}`);
  return tleCache !== null ? cachedWithMeta(tleCache) : snapshotWithMeta();
}

/** The memory cache when it is younger than the TTL, else null. */
function freshCache(now: number): TleWithMeta | null {
  if (tleCache === null || now - tleCache.fetchedAt >= TTL_MS) return null;
  const ageH = ((now - tleCache.fetchedAt) / 3_600_000).toFixed(1);
  logger.debug(`serving cached TLE (age ${ageH}h, epoch ${tleCache.tle.epochDate.toISOString()})`);
  return cachedWithMeta(tleCache);
}

/** `getIssTle()` plus where the TLE came from and when it was fetched — same caching rules. */
export async function getIssTleWithMeta(source: TleSource = {}): Promise<TleWithMeta> {
  const { offline = true, store } = source;
  const now = Date.now();
  if (store !== undefined && lastStoreRead === null) await loadStore(store, now);

  const cached = freshCache(now);
  if (cached !== null) return cached;

  // Local/offline: skip the network entirely; the stored cache (even stale) or the
  // committed snapshot is good enough, and the J2 propagation keeps the position
  // accurate for weeks (doc 02 step E).
  if (offline) return bestFallback("OFFLINE mode (no network)");

  // Another isolate may already have refreshed the shared store: read it before the network.
  if (store !== undefined && lastStoreRead !== null && now - lastStoreRead >= STORE_REREAD_MS) {
    await loadStore(store, now);
    const stored = freshCache(now);
    if (stored !== null) return stored;
  }

  if (now - lastFailTime < RETRY_COOLDOWN_MS) {
    return bestFallback("in retry cooldown (last failure < 30 min ago)");
  }

  return sharedRefresh(source, now);
}

/**
 * Starts the network refresh, or waits for the one in flight. That one belongs to another
 * request: if Workers cancels it, its I/O is dropped and it never ends. So the wait is bounded
 * by the time a refresh can take, then the refresh is given up and the next request retries.
 */
async function sharedRefresh(source: TleSource, now: number): Promise<TleWithMeta> {
  const inFlight = refresh;
  if (inFlight === null) {
    const started = { result: refreshFromNetwork(source, now), startedAt: now };
    refresh = started;
    try {
      return await started.result;
    } finally {
      if (refresh === started) refresh = null;
    }
  }

  const maxMs = 2 * (source.timeoutMs ?? FETCH_TIMEOUT_MS) + REFRESH_MARGIN_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const givenUp = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), Math.max(0, inFlight.startedAt + maxMs - now));
  });
  try {
    const result = await Promise.race([inFlight.result, givenUp]);
    if (result !== null) return result;
  } finally {
    clearTimeout(timer);
  }
  if (refresh === inFlight) refresh = null;
  return bestFallback("the refresh in flight never ended");
}

/** CelesTrak, then the wheretheiss.at fallback; first valid TLE wins, else the best fallback. */
async function refreshFromNetwork(
  { store, fetchFn = globalThis.fetch, timeoutMs = FETCH_TIMEOUT_MS }: TleSource,
  now: number,
): Promise<TleWithMeta> {
  logger.info("cache stale/empty → fetching fresh TLE from the network");
  let lines = await fetchCelesTrak(fetchFn, timeoutMs, now);
  let origin: TleOrigin = "celestrak";
  if (lines === null) {
    lines = await fetchWhereTheIss(fetchFn, timeoutMs, now);
    origin = "wheretheiss";
  }
  if (lines !== null) {
    const tle = parseTle(lines[0], lines[1]);
    tleCache = { tle, fetchedAt: now, origin };
    if (store !== undefined) await saveStore(store, lines[0], lines[1], now, origin);
    logger.info(`fetched fresh TLE from ${origin} (epoch ${tle.epochDate.toISOString()})`);
    return { tle, origin, fetchedAt: new Date(now) };
  }

  // The cooldown spaces the next attempt; the snapshot is never cached, so it is retried then.
  lastFailTime = now;
  logger.warn("both sources failed");
  return bestFallback("both sources failed");
}
