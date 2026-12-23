import { describe, expect, it } from "vitest";
import { rpcError } from "./rpcError";

describe("rpcError", () => {
  it("is a JSON-RPC error without request id, with the extra headers", async () => {
    const res = rpcError(429, -32000, "slow down", { "retry-after": "60" });
    expect(res.status).toBe(429);
    expect(Object.fromEntries(res.headers)).toEqual({
      "content-type": "application/json",
      "retry-after": "60",
    });
    expect(await res.json()).toEqual({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32000, message: "slow down" },
    });
  });
});
