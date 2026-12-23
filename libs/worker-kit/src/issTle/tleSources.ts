// The two network sources of the ISS TLE (doc 02 step E). A failed fetch, a redirect, an
// oversized answer or unusable lines give null.
import { issTleProblem } from "@solar/ephemeris";
import { createLogger } from "#src/logger";

const logger = createLogger("iss-tle");

const CELESTRAK_URL = "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE";
// Fallback TLE source when CelesTrak is unreachable or blocks the host (doc 02 step E).
const WHERETHEISS_URL = "https://api.wheretheiss.at/v1/satellites/25544/tles";

/** Both answers are under 300 bytes: nothing much larger is a TLE. */
const MAX_BODY_BYTES = 4 * 1024;

/** The body as text; throws, without reading further, as soon as it exceeds the size limit. */
async function readBounded(res: Response): Promise<string> {
  if (res.body === null) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new Error("response too large");
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** The body of a source's 2xx answer; the timeout covers the headers and the body. */
async function fetchText(
  fetchFn: typeof globalThis.fetch,
  url: string,
  timeoutMs: number,
): Promise<string> {
  // Neither source redirects, so none is followed. "manual" because Workers rejects "error":
  // the 3xx is returned as is, with `ok` false.
  const res = await fetchFn(url, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return readBounded(res);
}

/** Throws when fetched lines are not a usable ISS TLE (treated as a failed fetch). */
function checkedLines(line1: string, line2: string, now: number): [string, string] {
  const problem = issTleProblem(line1, line2, new Date(now));
  if (problem !== null) throw new Error(`invalid TLE: ${problem}`);
  return [line1, line2];
}

/** Fetch the 2 TLE lines from CelesTrak (plain text), or null on any failure. */
export async function fetchCelesTrak(
  fetchFn: typeof globalThis.fetch,
  timeoutMs: number,
  now: number,
): Promise<[string, string] | null> {
  try {
    const lines = (await fetchText(fetchFn, CELESTRAK_URL, timeoutMs))
      .trim()
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    // CelesTrak format: optional name line, then line1, line2
    const line1 = (lines.length >= 3 ? lines[1] : lines[0]) ?? "";
    const line2 = (lines.length >= 3 ? lines[2] : lines[1]) ?? "";
    return checkedLines(line1, line2, now);
  } catch (err) {
    logger.warn(`CelesTrak fetch failed: ${String(err)}`);
    return null;
  }
}

/** Fetch the 2 TLE lines from wheretheiss.at (JSON {line1, line2}), or null on failure. */
export async function fetchWhereTheIss(
  fetchFn: typeof globalThis.fetch,
  timeoutMs: number,
  now: number,
): Promise<[string, string] | null> {
  try {
    const text = await fetchText(fetchFn, WHERETHEISS_URL, timeoutMs);
    const body = JSON.parse(text) as { line1?: unknown; line2?: unknown };
    if (typeof body.line1 !== "string" || typeof body.line2 !== "string") {
      throw new Error("malformed JSON TLE");
    }
    return checkedLines(body.line1.trim(), body.line2.trim(), now);
  } catch (err) {
    logger.warn(`wheretheiss.at fetch failed: ${String(err)}`);
    return null;
  }
}
