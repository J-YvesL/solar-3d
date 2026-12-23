import { describe, expect, it } from "vitest";
import { rateLimitResponse } from "./rateLimit";

const spent = { limit: () => Promise.resolve({ success: false }) };
const from = (ip: string) =>
  new Request("http://localhost/mcp", { headers: { "cf-connecting-ip": ip } });

describe("rateLimitResponse", () => {
  it("refuses with a JSON-RPC error", async () => {
    const res = await rateLimitResponse(from("203.0.113.7"), { MCP_RATE_LIMITER: spent });
    expect(await res?.json()).toEqual({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32000, message: "Rate limit exceeded, retry in a minute" },
    });
  });

  it("never counts a Claude IP against the other clients' budget", async () => {
    const res = await rateLimitResponse(from("160.79.104.12"), { MCP_RATE_LIMITER: spent });
    expect(res).toBeUndefined();
  });

  it("lets everything through without bindings", async () => {
    expect(await rateLimitResponse(from("203.0.113.7"), undefined)).toBeUndefined();
  });
});
