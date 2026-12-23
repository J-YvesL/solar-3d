import { RETRY_AFTER_SECONDS, withinRateLimit } from "@solar/worker-kit";
import type { Bindings } from "#src/types/env";
import { isClaudeOutboundIp } from "./claudeClients";
import { rpcError } from "./rpcError";

/**
 * 429 once the client's /mcp budget is spent (doc 02): `MCP_CLAUDE_RATE_LIMITER` for
 * Claude's published outbound IPs, which every Claude user shares, `MCP_RATE_LIMITER` for
 * any other client.
 */
export async function rateLimitResponse(
  request: Request,
  env: Bindings | undefined,
): Promise<Response | undefined> {
  const fromClaude = isClaudeOutboundIp(request.headers.get("cf-connecting-ip"));
  const limiter = fromClaude ? env?.MCP_CLAUDE_RATE_LIMITER : env?.MCP_RATE_LIMITER;
  if (await withinRateLimit(limiter, request)) return undefined;
  return rpcError(429, -32000, "Rate limit exceeded, retry in a minute", {
    "retry-after": String(RETRY_AFTER_SECONDS),
  });
}
