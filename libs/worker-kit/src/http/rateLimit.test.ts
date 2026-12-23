import { describe, expect, it, vi } from "vitest";
import type { RateLimiter } from "#src/bindings";
import { withinRateLimit } from "./rateLimit";

/** The key `withinRateLimit` counts a client under. */
async function keyFor(ip: string | null): Promise<string | undefined> {
  const limit = vi.fn<RateLimiter["limit"]>().mockResolvedValue({ success: true });
  const headers: Record<string, string> = ip === null ? {} : { "cf-connecting-ip": ip };
  await withinRateLimit({ limit }, new Request("http://localhost/api/bodies", { headers }));
  return limit.mock.calls[0]?.[0].key;
}

describe("withinRateLimit — client key", () => {
  it("counts an IPv4 client by its full address", async () => {
    expect(await keyFor("203.0.113.7")).toBe("203.0.113.7");
  });

  it("counts every address of an IPv6 /64 together, however it is written", async () => {
    const key = await keyFor("2001:db8:0:1:aaaa:bbbb:cccc:dddd");
    expect(key).toBe("2001:db8:0:1::/64");
    expect(await keyFor("2001:db8:0:1::1")).toBe(key);
    expect(await keyFor("2001:0DB8:0000:0001:0:0:0:2")).toBe(key);
  });

  it("keeps two /64 networks apart", async () => {
    expect(await keyFor("2001:db8:0:2::1")).toBe("2001:db8:0:2::/64");
    expect(await keyFor("2001:db8::1")).toBe("2001:db8:0:0::/64");
  });

  it("does not merge IPv4-mapped addresses", async () => {
    expect(await keyFor("::ffff:203.0.113.7")).toBe("::ffff:203.0.113.7");
  });

  it("falls back to one shared key without a client address", async () => {
    expect(await keyFor(null)).toBe("unknown");
  });
});
