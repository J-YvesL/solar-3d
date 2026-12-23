// The two network sources of the ISS TLE (doc 02 step E). A failed fetch or unusable lines
// give null.
import { issTleProblem } from "@solar/ephemeris";
import { createLogger } from "#src/logger";

const logger = createLogger("iss-tle");

const CELESTRAK_URL = "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE";
// Fallback TLE source when CelesTrak is unreachable or blocks the host (doc 02 step E).
const WHERETHEISS_URL = "https://api.wheretheiss.at/v1/satellites/25544/tles";

/** Throws when fetched lines are not a usable ISS TLE (treated as a failed fetch). */
function checkedLines(line1: string, line2: string): [string, string] {
  const problem = issTleProblem(line1, line2);
  if (problem !== null) throw new Error(`invalid TLE: ${problem}`);
  return [line1, line2];
}

/** Fetch the 2 TLE lines from CelesTrak (plain text), or null on any failure. */
export async function fetchCelesTrak(
  fetchFn: typeof globalThis.fetch,
  timeoutMs: number,
): Promise<[string, string] | null> {
  try {
    const res = await fetchFn(CELESTRAK_URL, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const lines = (await res.text())
      .trim()
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    // CelesTrak format: optional name line, then line1, line2
    const line1 = (lines.length >= 3 ? lines[1] : lines[0]) ?? "";
    const line2 = (lines.length >= 3 ? lines[2] : lines[1]) ?? "";
    return checkedLines(line1, line2);
  } catch (err) {
    logger.warn(`CelesTrak fetch failed: ${String(err)}`);
    return null;
  }
}

/** Fetch the 2 TLE lines from wheretheiss.at (JSON {line1, line2}), or null on failure. */
export async function fetchWhereTheIss(
  fetchFn: typeof globalThis.fetch,
  timeoutMs: number,
): Promise<[string, string] | null> {
  try {
    const res = await fetchFn(WHERETHEISS_URL, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { line1?: unknown; line2?: unknown };
    if (typeof body.line1 !== "string" || typeof body.line2 !== "string") {
      throw new Error("malformed JSON TLE");
    }
    return checkedLines(body.line1.trim(), body.line2.trim());
  } catch (err) {
    logger.warn(`wheretheiss.at fetch failed: ${String(err)}`);
    return null;
  }
}
