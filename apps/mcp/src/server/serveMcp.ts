import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  localhostAllowedOrigins,
  originValidationResponse,
  type McpHttpHandler,
} from "@modelcontextprotocol/server";
import { createLogger } from "@solar/worker-kit";
import { PUBLIC_HOSTNAME, type Bindings } from "#src/types/env";
import { rateLimitResponse } from "#src/utils/rateLimit";
import { MAX_REQUEST_BODY_BYTES, refuseBatch } from "#src/utils/requestBody";
import { sseToJson } from "#src/utils/sseToJson";
import { createSolarMcpServer } from "./createServer";

const logger = createLogger("mcp");

/** Public hostname (wrangler.jsonc custom domain) plus localhost for development. */
const ALLOWED_HOSTNAMES = [...localhostAllowedHostnames(), PUBLIC_HOSTNAME];
const ALLOWED_ORIGINS = [...localhostAllowedOrigins(), PUBLIC_HOSTNAME];

// One handler per bindings object: the factory needs `env` (TLE source), and the
// Worker hands the same `env` to every request of an isolate.
const handlers = new WeakMap<object, McpHttpHandler>();
const NO_BINDINGS: Bindings = {};

function handlerFor(env: Bindings | undefined): McpHttpHandler {
  const key = env ?? NO_BINDINGS;
  let handler = handlers.get(key);
  if (handler === undefined) {
    handler = createMcpHandler((ctx) => createSolarMcpServer(env, ctx), {
      maxRequestBodySize: MAX_REQUEST_BODY_BYTES,
      // The server never notifies: refuse `subscriptions/listen`, whose endless SSE stream
      // sseToJson() would wait for forever.
      maxSubscriptions: 0,
      onerror: (err) => logger.warn(`request rejected or failed: ${err.message}`),
    });
    handlers.set(key, handler);
  }
  return handler;
}

/**
 * Serves `/mcp` (Streamable HTTP, stateless): protocol 2026-07-28 plus the 2025-era
 * fallback. Host and Origin are checked first (DNS rebinding / CSRF protection);
 * requests without an Origin header — every non-browser MCP client — pass. Then the
 * per-client rate limit (429 + Retry-After when exceeded), then JSON-RPC batches are
 * refused (400).
 */
export async function serveMcp(request: Request, env: Bindings | undefined): Promise<Response> {
  const rejected =
    hostHeaderValidationResponse(request, ALLOWED_HOSTNAMES) ??
    originValidationResponse(request, ALLOWED_ORIGINS) ??
    (await rateLimitResponse(request, env));
  if (rejected !== undefined) return rejected;
  const single = await refuseBatch(request);
  if (single instanceof Response) return single;
  return sseToJson(await handlerFor(env).fetch(single));
}
