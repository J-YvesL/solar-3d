// Claude's outbound IPv4 ranges, published by Anthropic as stable ("will not change without
// notice"): the source of the MCP calls made by Claude for all its users
// (https://platform.claude.com/docs/en/api/ip-addresses, checked 2026-11-21). Doc 02.
const CLAUDE_OUTBOUND_CIDRS = ["160.79.104.0/21", "153.61.208.0/20"];

/** An IPv4 address as an unsigned 32-bit number, or null when `ip` is not IPv4. */
function ipv4ToNumber(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const byte = Number(part);
    if (byte > 255) return null;
    value = value * 256 + byte;
  }
  return value;
}

const RANGES = CLAUDE_OUTBOUND_CIDRS.map((cidr) => {
  const [base = "", bits = "32"] = cidr.split("/");
  const size = 2 ** (32 - Number(bits));
  const start = ipv4ToNumber(base) ?? 0;
  return { start, end: start + size - 1 };
});

/** Whether the client IP (`CF-Connecting-IP`, set by Cloudflare) is one of Claude's. */
export function isClaudeOutboundIp(ip: string | null): boolean {
  const value = ip === null ? null : ipv4ToNumber(ip);
  return value !== null && RANGES.some(({ start, end }) => value >= start && value <= end);
}
