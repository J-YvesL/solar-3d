import { describe, expect, it } from "vitest";
import { BODY_VIEWER_URI } from "#src/resources/bodyViewer";
import { LEGACY, app, rpcResponse } from "./helpers";

describe("/mcp — request validation", () => {
  it("rejects a foreign browser Origin (DNS rebinding / CSRF)", async () => {
    const res = await app.request("/mcp", {
      method: "POST",
      headers: {
        host: "localhost:3001",
        "content-type": "application/json",
        origin: "https://evil.example",
      },
      body: "{}",
    });
    expect(res.status).toBe(403);
  });

  it("refuses a JSON-RPC batch with a 400 before the SDK", async () => {
    const call = { jsonrpc: "2.0", method: "resources/read", params: { uri: BODY_VIEWER_URI } };
    const res = await app.request("/mcp", {
      method: "POST",
      headers: {
        host: "localhost:3001",
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": LEGACY,
      },
      body: ` ${JSON.stringify([1, 2, 3].map((id) => ({ ...call, id })))}`,
    });
    expect(res.status).toBe(400);
    const body = rpcResponse.parse(await res.json());
    expect(body.error?.code).toBe(-32600);
  });

  it("refuses a body over 64 KiB with a 413", async () => {
    const res = await app.request("/mcp", {
      method: "POST",
      headers: { host: "localhost:3001", "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping", pad: "x".repeat(70_000) }),
    });
    expect(res.status).toBe(413);
  });

  it("rejects an unknown Host", async () => {
    const res = await app.request("/mcp", {
      method: "POST",
      headers: { host: "attacker.example", "content-type": "application/json" },
      body: "{}",
    });
    expect(res.status).toBe(403);
  });
});
