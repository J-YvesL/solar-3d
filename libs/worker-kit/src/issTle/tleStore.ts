// Reads and writes the persisted ISS TLE (doc 02 step E). Both Workers share the key and the
// JSON format; store I/O is best-effort and never throws.
import { issTleProblem, parseTle } from "@solar/ephemeris";
import { createLogger } from "#src/logger";
import type { CachedTle, TleOrigin, TleStore } from "./types";

const logger = createLogger("iss-tle");

const STORE_KEY = "iss-tle";
/** Isolates' clocks differ a little: a fetch date this far ahead is still believed. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

interface StoredTle {
  line1: string;
  line2: string;
  fetchedAt: number;
  origin?: TleOrigin;
}

/**
 * The stored fetch date; throws when it is unusable. Freshness is counted from it: without
 * one, or with one in the future, the entry would stay "fresh" for ever or far too long.
 */
function checkedFetchedAt(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value > Date.now() + CLOCK_SKEW_MS) {
    throw new Error("invalid fetchedAt");
  }
  return value;
}

/** Only a network source is ever written: anything else is reported as "unknown". */
function storedOrigin(value: unknown): TleOrigin {
  return value === "celestrak" || value === "wheretheiss" ? value : "unknown";
}

/** The persisted TLE, or null when there is none or it is unusable. */
export async function readStore(store: TleStore): Promise<CachedTle | null> {
  try {
    const raw = await store.get(STORE_KEY);
    if (raw === null) return null;
    const data = JSON.parse(raw) as StoredTle;
    const fetchedAt = checkedFetchedAt(data.fetchedAt);
    const problem = issTleProblem(data.line1, data.line2, new Date(fetchedAt));
    if (problem !== null) throw new Error(problem);
    return {
      tle: parseTle(data.line1, data.line2),
      fetchedAt,
      origin: storedOrigin(data.origin),
    };
  } catch (err) {
    // Corrupt or unreadable cache — ignore and fetch fresh.
    logger.warn(`TLE store read failed: ${String(err)}`);
    return null;
  }
}

export async function saveStore(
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
