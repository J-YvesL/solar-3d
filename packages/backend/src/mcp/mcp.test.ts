import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { resetTleCache } from "../ephemeris/tle";
import { parseTle } from "../ephemeris/tle";
import { SNAPSHOT_LINE1, SNAPSHOT_LINE2 } from "../data/issTle";
import { whereIsIss, whereIsIssOutput, whereIsIssText } from "./tools/whereIsIss";
import { showBodyOutput } from "./tools/showBody";

// Integration tests of /mcp through the Hono app (no port, no network; no bindings → TLE offline).
// Hand-built requests carry no Host header, so each sets one as a real HTTP client would.

const app = createApp();
const MODERN = "2026-07-28";
const LEGACY = "2025-11-25";

afterEach(() => resetTleCache());

interface RpcResponse {
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}

/** The JSON-RPC message of a response, whether sent as JSON or as one SSE event. */
async function rpcBody(res: Response): Promise<RpcResponse> {
  const text = await res.text();
  if ((res.headers.get("content-type") ?? "").includes("text/event-stream")) {
    const data = text
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .find((line) => line !== "");
    if (data === undefined) throw new Error(`no SSE data in: ${text}`);
    return JSON.parse(data) as RpcResponse;
  }
  return JSON.parse(text) as RpcResponse;
}

/** A 2026-07-28 request: per-request `_meta` envelope plus the Mcp-Method / Mcp-Name headers. */
async function modern(method: string, params: Record<string, unknown> = {}): Promise<RpcResponse> {
  const headers: Record<string, string> = {
    host: "localhost:3001",
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": MODERN,
    "mcp-method": method,
  };
  if (typeof params["name"] === "string") headers["mcp-name"] = params["name"];
  const body = {
    jsonrpc: "2.0",
    id: 1,
    method,
    params: {
      ...params,
      _meta: {
        "io.modelcontextprotocol/protocolVersion": MODERN,
        "io.modelcontextprotocol/clientCapabilities": {},
        "io.modelcontextprotocol/clientInfo": { name: "vitest", version: "0" },
      },
    },
  };
  const res = await app.request("/mcp", { method: "POST", headers, body: JSON.stringify(body) });
  expect(res.status).toBe(200);
  return rpcBody(res);
}

/** A 2025-era request, served statelessly (no session). */
async function legacy(method: string, params: Record<string, unknown> = {}): Promise<RpcResponse> {
  const headers = {
    host: "localhost:3001",
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": LEGACY,
  };
  const body = { jsonrpc: "2.0", id: 1, method, params };
  const res = await app.request("/mcp", { method: "POST", headers, body: JSON.stringify(body) });
  expect(res.status).toBe(200);
  return rpcBody(res);
}

interface ToolList {
  tools: { name: string; annotations?: { readOnlyHint?: boolean }; outputSchema?: unknown }[];
}

describe("/mcp — protocol 2026-07-28", () => {
  it("server/discover names the server, the version and the tools capability", async () => {
    const { result } = await modern("server/discover");
    expect(result?.["supportedVersions"]).toContain(MODERN);
    expect(result?.["capabilities"]).toHaveProperty("tools");
    expect(result?.["instructions"]).toMatch(/where_is_iss/);
    const meta = result?.["_meta"] as Record<string, { name: string }>;
    expect(meta["io.modelcontextprotocol/serverInfo"]?.name).toBe("solar-3d");
  });

  it("tools/list exposes where_is_iss, read-only, with an output schema and cache hints", async () => {
    const { result } = await modern("tools/list");
    const tool = (result as unknown as ToolList).tools.find((t) => t.name === "where_is_iss");
    expect(tool?.annotations?.readOnlyHint).toBe(true);
    expect(tool?.outputSchema).toBeDefined();
    expect(result?.["ttlMs"]).toBeGreaterThan(0);
  });

  it("tools/call where_is_iss returns valid structured content and readable text", async () => {
    const { result } = await modern("tools/call", {
      name: "where_is_iss",
      arguments: { date: "2026-06-12T20:00:00Z" },
    });
    expect(result?.["isError"]).toBeUndefined();
    const out = whereIsIssOutput.parse(result?.["structuredContent"]);
    expect(out.timestampIso).toBe("2026-06-12T20:00:00.000Z");
    expect(out.tle.source).toBe("snapshot");
    const content = result?.["content"] as { type: string; text: string }[];
    expect(content[0]?.text).toMatch(/^ISS position at 2026-06-12T20:00:00\.000Z/);
  });

  it("tools/list exposes show_body, read-only, with an output schema", async () => {
    const { result } = await modern("tools/list");
    const tool = (result as unknown as ToolList).tools.find((t) => t.name === "show_body");
    expect(tool?.annotations?.readOnlyHint).toBe(true);
    expect(tool?.outputSchema).toBeDefined();
  });

  it("tools/call show_body returns the localized card as structured content and text", async () => {
    const { result } = await modern("tools/call", {
      name: "show_body",
      arguments: { bodyId: "saturn", lang: "fr", date: "2026-06-12T20:00:00Z" },
    });
    expect(result?.["isError"]).toBeUndefined();
    const out = showBodyOutput.parse(result?.["structuredContent"]);
    expect(out.panel.name).toBe("Saturne");
    expect(out.lang).toBe("fr");
    const content = result?.["content"] as { type: string; text: string }[];
    expect(content[0]?.text).toMatch(/^Saturne — planète\n/);
    expect(content[0]?.text).toContain("Lunes: Mimas, Encelade");
  });

  it("an unknown body id is a tool error, not a protocol error", async () => {
    const { result, error } = await modern("tools/call", {
      name: "show_body",
      arguments: { bodyId: "vulcan" },
    });
    expect(error).toBeUndefined();
    expect(result?.["isError"]).toBe(true);
  });

  it("an invalid date is a tool error, not a protocol error", async () => {
    const { result, error } = await modern("tools/call", {
      name: "where_is_iss",
      arguments: { date: "yesterday" },
    });
    expect(error).toBeUndefined();
    expect(result?.["isError"]).toBe(true);
  });
});

describe("/mcp — 2025-era fallback (stateless)", () => {
  it("initialize negotiates 2025-11-25", async () => {
    const { result } = await legacy("initialize", {
      protocolVersion: LEGACY,
      capabilities: {},
      clientInfo: { name: "vitest", version: "0" },
    });
    expect(result?.["protocolVersion"]).toBe(LEGACY);
  });

  it("tools/list and tools/call work without a session", async () => {
    const list = await legacy("tools/list");
    expect((list.result as unknown as ToolList).tools.map((t) => t.name)).toContain("where_is_iss");
    const call = await legacy("tools/call", { name: "where_is_iss", arguments: {} });
    expect(() => whereIsIssOutput.parse(call.result?.["structuredContent"])).not.toThrow();
    const body = await legacy("tools/call", { name: "show_body", arguments: { bodyId: "titan" } });
    expect(showBodyOutput.parse(body.result?.["structuredContent"]).parent?.id).toBe("saturn");
  });
});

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

  it("rejects an unknown Host", async () => {
    const res = await app.request("/mcp", {
      method: "POST",
      headers: { host: "attacker.example", "content-type": "application/json" },
      body: "{}",
    });
    expect(res.status).toBe(403);
  });
});

describe("whereIsIss — pure result", () => {
  const meta = {
    tle: parseTle(SNAPSHOT_LINE1, SNAPSHOT_LINE2),
    origin: "snapshot",
    fetchedAt: null,
  } as const;

  it("a recent TLE gets the short accuracy note; an old one warns", () => {
    const epoch = meta.tle.epochDate.getTime();
    expect(whereIsIss(meta, new Date(epoch + 3_600_000)).accuracyNote).toMatch(/about 100 km/);
    expect(whereIsIss(meta, new Date(epoch + 30 * 86_400_000)).accuracyNote).toMatch(/30 days/);
  });

  it("text uses N/S and E/W hemispheres", () => {
    const out = whereIsIss(meta, meta.tle.epochDate);
    const text = whereIsIssText(out);
    expect(text).toMatch(/latitude \d+\.\d{2}° [NS], longitude \d+\.\d{2}° [EW]/);
  });
});
