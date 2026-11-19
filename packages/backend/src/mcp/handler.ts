import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  localhostAllowedOrigins,
  originValidationResponse,
  type McpHttpHandler,
} from "@modelcontextprotocol/server";
import type { Bindings } from "../env";
import { createLogger } from "../logger";
import { createSolarMcpServer } from "./server";

const logger = createLogger("mcp");

/** Public hostname (wrangler.jsonc custom domain) plus localhost for development. */
const ALLOWED_HOSTNAMES = [...localhostAllowedHostnames(), "solar.jynfra.com"];
const ALLOWED_ORIGINS = [...localhostAllowedOrigins(), "solar.jynfra.com"];

/** Our tool inputs are tiny; refuse large bodies before parsing (413). */
const MAX_REQUEST_BODY_BYTES = 64 * 1024;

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
      onerror: (err) => logger.warn(`request rejected or failed: ${err.message}`),
    });
    handlers.set(key, handler);
  }
  return handler;
}

/**
 * Serves `/mcp` (Streamable HTTP, stateless): protocol 2026-07-28 plus the 2025-era
 * fallback. Host and Origin are checked first (DNS rebinding / CSRF protection);
 * requests without an Origin header — every non-browser MCP client — pass.
 */
export function serveMcp(request: Request, env: Bindings | undefined): Promise<Response> {
  const rejected =
    hostHeaderValidationResponse(request, ALLOWED_HOSTNAMES) ??
    originValidationResponse(request, ALLOWED_ORIGINS);
  if (rejected !== undefined) return Promise.resolve(rejected);
  return handlerFor(env).fetch(request);
}
