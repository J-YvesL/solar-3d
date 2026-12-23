// Reads and writes the persisted ISS TLE (doc 02 step E). Both Workers share the key and the
// JSON format; store I/O is best-effort and never throws.
import { issTleProblem, parseTle } from "@solar/ephemeris";
import { createLogger } from "#src/logger";
import type { CachedTle, TleOrigin, TleStore } from "./types";

const logger = createLogger("iss-tle");

const STORE_KEY = "iss-tle";

interface StoredTle {
  line1: string;
  line2: string;
  fetchedAt: number;
  origin?: TleOrigin;
}

/** The persisted TLE, or null when there is none or it is unusable. */
export async function readStore(store: TleStore): Promise<CachedTle | null> {
  try {
    const raw = await store.get(STORE_KEY);
    if (raw === null) return null;
    const data = JSON.parse(raw) as StoredTle;
    const problem = issTleProblem(data.line1, data.line2);
    if (problem !== null) throw new Error(problem);
    return {
      tle: parseTle(data.line1, data.line2),
      fetchedAt: data.fetchedAt,
      origin: data.origin ?? "unknown",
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
