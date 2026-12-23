import type { RateLimiter } from "#src/bindings";
import { createLogger } from "#src/logger";

const logger = createLogger("ratelimit");

/** Seconds a client is told to wait after a 429 (the limiters count over 60 s windows). */
export const RETRY_AFTER_SECONDS = 60;

/**
 * The key a client is counted under: its IPv4 address, or the /64 network of its IPv6 one. A
 * single IPv6 client usually owns a whole /64, so it could change address at every request.
 */
function clientKey(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip; // IPv4, or IPv4-mapped IPv6
  const [head = "", tail] = ip.toLowerCase().split("::");
  const left = head.split(":").filter(Boolean);
  const right = (tail ?? "").split(":").filter(Boolean);
  const zeros = Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0");
  const network = [...left, ...zeros, ...right].slice(0, 4);
  return `${network.map((group) => group.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/**
 * Whether `request` fits in the client's budget of `limiter` (a Workers rate limiting
 * binding), keyed by the client IP (`CF-Connecting-IP`, see `clientKey`). Without a limiter (Node dev,
 * tests) every request passes; a failing limiter lets the request through rather than
 * breaking the endpoint.
 */
export async function withinRateLimit(
  limiter: RateLimiter | undefined,
  request: Request,
): Promise<boolean> {
  if (limiter === undefined) return true;
  const key = clientKey(request.headers.get("cf-connecting-ip") ?? "unknown");
  try {
    const { success } = await limiter.limit({ key });
    if (!success) logger.warn(`rate limit exceeded on ${new URL(request.url).pathname}`);
    return success;
  } catch (err) {
    logger.warn(`rate limiter failed, request allowed: ${(err as Error).message}`);
    return true;
  }
}
