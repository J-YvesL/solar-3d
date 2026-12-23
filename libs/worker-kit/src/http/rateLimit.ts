import type { RateLimiter } from "#src/bindings";
import { createLogger } from "#src/logger";

const logger = createLogger("ratelimit");

/** Seconds a client is told to wait after a 429 (the limiters count over 60 s windows). */
export const RETRY_AFTER_SECONDS = 60;

/**
 * Whether `request` fits in the client's budget of `limiter` (a Workers rate limiting
 * binding), keyed by the client IP (`CF-Connecting-IP`). Without a limiter (Node dev,
 * tests) every request passes; a failing limiter lets the request through rather than
 * breaking the endpoint.
 */
export async function withinRateLimit(
  limiter: RateLimiter | undefined,
  request: Request,
): Promise<boolean> {
  if (limiter === undefined) return true;
  const key = request.headers.get("cf-connecting-ip") ?? "unknown";
  try {
    const { success } = await limiter.limit({ key });
    if (!success) logger.warn(`rate limit exceeded on ${new URL(request.url).pathname}`);
    return success;
  } catch (err) {
    logger.warn(`rate limiter failed, request allowed: ${(err as Error).message}`);
    return true;
  }
}
