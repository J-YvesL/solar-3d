import { describe, expect, it } from "vitest";
import { isClaudeOutboundIp } from "./claudeClients";

describe("isClaudeOutboundIp", () => {
  it("matches both published ranges, bounds included", () => {
    expect(isClaudeOutboundIp("160.79.104.0")).toBe(true);
    expect(isClaudeOutboundIp("160.79.111.255")).toBe(true);
    expect(isClaudeOutboundIp("153.61.208.10")).toBe(true);
    expect(isClaudeOutboundIp("153.61.223.255")).toBe(true);
  });

  it("rejects neighbors, other clients, IPv6, junk and a missing header", () => {
    expect(isClaudeOutboundIp("160.79.112.0")).toBe(false);
    expect(isClaudeOutboundIp("153.61.224.1")).toBe(false);
    expect(isClaudeOutboundIp("203.0.113.7")).toBe(false);
    expect(isClaudeOutboundIp("2607:6bc0::1")).toBe(false);
    expect(isClaudeOutboundIp("160.79.104.999")).toBe(false);
    expect(isClaudeOutboundIp(null)).toBe(false);
  });
});
