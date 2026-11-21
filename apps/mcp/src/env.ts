import type { RateLimiter, SharedBindings } from "@solar/worker-kit";

/** Bindings of the MCP Worker (wrangler.jsonc, doc 01). All optional so tests can omit them. */
export interface Bindings extends SharedBindings {
  /** Per-client request budget on /mcp (doc 02). Absent in Node dev and tests → no limit. */
  MCP_RATE_LIMITER?: RateLimiter;
  /** Higher budget for Claude's published outbound IPs, shared by all its users (doc 02). */
  MCP_CLAUDE_RATE_LIMITER?: RateLimiter;
}

export type AppEnv = { Bindings: Bindings };

/** The public hostname of the Worker's route (wrangler.jsonc). */
export const PUBLIC_HOSTNAME = "solar.jynfra.com";
