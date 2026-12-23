import { describe, expect, it } from "vitest";
import { LEGACY, app } from "./helpers";

describe("/mcp — rate limit", () => {
  const discover = {
    method: "POST",
    headers: {
      host: "localhost:3001",
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": LEGACY,
      "cf-connecting-ip": "203.0.113.7",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
  };

  it("returns 429 with Retry-After when the client's budget is spent", async () => {
    const keys: string[] = [];
    const limiter = {
      limit: ({ key }: { key: string }) => {
        keys.push(key);
        return Promise.resolve({ success: false });
      },
    };
    const res = await app.request("/mcp", discover, { MCP_RATE_LIMITER: limiter });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
    expect(keys).toEqual(["203.0.113.7"]);
  });

  it("Claude's published outbound IPs use their own, larger budget", async () => {
    const used: string[] = [];
    const limiter = (name: string) => ({
      limit: () => {
        used.push(name);
        return Promise.resolve({ success: true });
      },
    });
    const env = {
      MCP_RATE_LIMITER: limiter("clients"),
      MCP_CLAUDE_RATE_LIMITER: limiter("claude"),
    };
    const fromClaude = {
      ...discover,
      headers: { ...discover.headers, "cf-connecting-ip": "160.79.104.12" },
    };
    expect((await app.request("/mcp", fromClaude, env)).status).toBe(200);
    expect((await app.request("/mcp", discover, env)).status).toBe(200);
    expect(used).toEqual(["claude", "clients"]);
  });

  it("serves the request when the budget allows it or the limiter fails", async () => {
    const ok = { limit: () => Promise.resolve({ success: true }) };
    expect((await app.request("/mcp", discover, { MCP_RATE_LIMITER: ok })).status).toBe(200);
    const broken = { limit: () => Promise.reject(new Error("down")) };
    expect((await app.request("/mcp", discover, { MCP_RATE_LIMITER: broken })).status).toBe(200);
  });
});
