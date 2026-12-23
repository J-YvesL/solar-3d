import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createApp } from "./app";
import { resetTleCache } from "@solar/worker-kit";
import { whereIsIssOutput } from "./tools/whereIsIss/whereIsIss.schemas";
import { showBodyOutput } from "./tools/showBody/showBody.schemas";
import { WIDGET_NOTE } from "./tools/showBody/showBody.text";
import { BODY_VIEWER_URI } from "./resources/bodyViewer";
import { ISS_MAP_URI } from "./resources/issMap";
import {
  BODY_VIEWER_BUILT,
  BODY_VIEWER_HTML,
  ISS_MAP_BUILT,
  ISS_MAP_HTML,
} from "./resources/widgets.generated";

// Integration tests of /mcp through the Hono app (no port, no network; no bindings → TLE offline).
// Hand-built requests carry no Host header, so each sets one as a real HTTP client would.

const app = createApp();
const MODERN = "2026-07-28";
/** Origin of the requests `app.request("/mcp")` builds: the widget's asset base and CSP. */
const TEST_ORIGIN = "http://localhost";
const LEGACY = "2025-11-25";

afterEach(() => resetTleCache());

// Shapes the tests read from the JSON responses, parsed rather than cast.
const rpcResponse = z.object({
  result: z.record(z.string(), z.unknown()).optional(),
  error: z.object({ code: z.number(), message: z.string() }).optional(),
});
type RpcResponse = z.infer<typeof rpcResponse>;
const toolList = z.object({
  tools: z.array(
    z.object({
      name: z.string(),
      annotations: z.object({ readOnlyHint: z.boolean().optional() }).optional(),
      outputSchema: z.unknown().optional(),
      _meta: z.record(z.string(), z.unknown()).optional(),
    }),
  ),
});
const textContents = z.array(z.object({ type: z.string(), text: z.string() }));
const resourceList = z.object({
  resources: z.array(z.object({ uri: z.string(), mimeType: z.string().optional() })),
});
const resourceContents = z.object({
  contents: z.array(
    z.object({
      uri: z.string(),
      mimeType: z.string().optional(),
      text: z.string().optional(),
      _meta: z.object({ ui: z.unknown().optional() }).optional(),
    }),
  ),
});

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
    return rpcResponse.parse(JSON.parse(data));
  }
  return rpcResponse.parse(JSON.parse(text));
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
  if (typeof params["uri"] === "string") headers["mcp-name"] = params["uri"];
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

describe("/mcp — protocol 2026-07-28", () => {
  it("server/discover names the server, the version and the tools capability", async () => {
    const { result } = await modern("server/discover");
    expect(result?.["supportedVersions"]).toContain(MODERN);
    expect(result?.["capabilities"]).toHaveProperty("tools");
    expect(result?.["instructions"]).toMatch(/where_is_iss/);
    const meta = z
      .object({ "io.modelcontextprotocol/serverInfo": z.object({ name: z.string() }) })
      .parse(result?.["_meta"]);
    expect(meta["io.modelcontextprotocol/serverInfo"].name).toBe("solar-3d");
  });

  it("tools/list exposes where_is_iss, read-only, with an output schema and cache hints", async () => {
    const { result } = await modern("tools/list");
    const tool = toolList.parse(result).tools.find((t) => t.name === "where_is_iss");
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
    // A dated call is not live; the map widget gets the TLE elements and the asset origin.
    expect(out.live).toBe(false);
    expect(out.elements.inclinationDeg).toBeCloseTo(51.6, 0);
    expect(out.assetBaseUrl).toBe(TEST_ORIGIN);
    const content = textContents.parse(result?.["content"]);
    expect(content[0]?.text).toMatch(/^ISS position at 2026-06-12T20:00:00\.000Z/);
  });

  it("tools/list exposes show_body, read-only, with an output schema", async () => {
    const { result } = await modern("tools/list");
    const tool = toolList.parse(result).tools.find((t) => t.name === "show_body");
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
    const content = textContents.parse(result?.["content"]);
    expect(content[0]?.text).toMatch(/^Saturne — planète\n/);
    expect(content[0]?.text).toContain("Lunes: Mimas, Encelade");
    expect(out.assetBaseUrl).toBe(TEST_ORIGIN);
    expect(out.sunOrbit?.inclinationDeg).toBeCloseTo(2.49, 1);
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

const MCP_APP_MIME = "text/html;profile=mcp-app";

/** Checks the resources/read result of a widget, whatever the protocol era. */
function expectWidget(
  result: Record<string, unknown> | undefined,
  uri = BODY_VIEWER_URI,
  html = BODY_VIEWER_HTML,
): void {
  const [content] = resourceContents.parse(result).contents;
  expect(content?.uri).toBe(uri);
  expect(content?.mimeType).toBe(MCP_APP_MIME);
  expect(content?.text).toBe(html);
  expect(content?.text).toMatch(/^<!doctype html>/i);
  // The only CSP origin is the server's own (app.request URLs are http://localhost/…).
  expect(content?._meta?.ui).toEqual({
    csp: { connectDomains: [TEST_ORIGIN], resourceDomains: [TEST_ORIGIN] },
    prefersBorder: false,
  });
}

describe("/mcp — MCP Apps widget (2026-07-28)", () => {
  it("resources/list lists both ui:// widgets with the MCP App MIME type", async () => {
    const { result } = await modern("resources/list");
    const { resources } = resourceList.parse(result);
    for (const uri of [BODY_VIEWER_URI, ISS_MAP_URI]) {
      expect(resources).toContainEqual(expect.objectContaining({ uri, mimeType: MCP_APP_MIME }));
    }
    expect(result?.["ttlMs"]).toBeGreaterThan(0);
  });

  it("resources/read returns the embedded widget HTML with its CSP metadata", async () => {
    const { result } = await modern("resources/read", { uri: BODY_VIEWER_URI });
    expectWidget(result);
    const map = await modern("resources/read", { uri: ISS_MAP_URI });
    expectWidget(map.result, ISS_MAP_URI, ISS_MAP_HTML);
  });

  it("show_body links to the body viewer, where_is_iss to the ISS map", async () => {
    const { result } = await modern("tools/list");
    const { tools } = toolList.parse(result);
    const show = tools.find((t) => t.name === "show_body");
    expect(show?._meta?.["ui"]).toEqual({ resourceUri: BODY_VIEWER_URI });
    expect(show?._meta?.["ui/resourceUri"]).toBe(BODY_VIEWER_URI);
    expect(tools.find((t) => t.name === "where_is_iss")?._meta?.["ui"]).toEqual({
      resourceUri: ISS_MAP_URI,
    });
  });

  it("show_body keeps its text fallback for hosts without MCP Apps", async () => {
    const { result } = await modern("tools/call", {
      name: "show_body",
      arguments: { bodyId: "mars" },
    });
    const content = textContents.parse(result?.["content"]);
    expect(content[0]?.type).toBe("text");
    expect(content[0]?.text).toMatch(/^Mars — /);
    // Second block: tells the model not to repeat the card when the widget shows it.
    expect(content[1]?.text).toBe(WIDGET_NOTE);
  });

  it.runIf(BODY_VIEWER_BUILT)(
    "the embedded HTML is the real widget build, not the placeholder",
    () => {
      expect(BODY_VIEWER_HTML).not.toMatch(/widget .*is not built/);
    },
  );

  it.runIf(ISS_MAP_BUILT)("the embedded ISS map is the real build, not the placeholder", () => {
    expect(ISS_MAP_HTML).not.toMatch(/widget .*is not built/);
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
    expect(toolList.parse(list.result).tools.map((t) => t.name)).toContain("where_is_iss");
    const call = await legacy("tools/call", { name: "where_is_iss", arguments: {} });
    expect(() => whereIsIssOutput.parse(call.result?.["structuredContent"])).not.toThrow();
    const body = await legacy("tools/call", { name: "show_body", arguments: { bodyId: "titan" } });
    expect(showBodyOutput.parse(body.result?.["structuredContent"]).parent?.id).toBe("saturn");
  });

  it("answers a single-message reply as JSON, which Cloudflare compresses, not SSE", async () => {
    const res = await app.request("/mcp", {
      method: "POST",
      headers: {
        host: "localhost:3001",
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": LEGACY,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 7,
        method: "resources/read",
        params: { uri: BODY_VIEWER_URI },
      }),
    });
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("cache-control")).toBe("no-cache"); // no-transform forbids compressing
    const body = rpcResponse.extend({ id: z.number() }).parse(await res.json());
    expect(body.id).toBe(7);
    expectWidget(body.result);
  });

  it("serves the widget resource and the tool link too", async () => {
    const list = await legacy("resources/list");
    const { resources } = resourceList.parse(list.result);
    expect(resources.map((r) => r.uri)).toContain(BODY_VIEWER_URI);
    expectWidget((await legacy("resources/read", { uri: BODY_VIEWER_URI })).result);
    const tools = toolList.parse((await legacy("tools/list")).result);
    const show = tools.tools.find((t) => t.name === "show_body");
    expect(show?._meta?.["ui"]).toEqual({ resourceUri: BODY_VIEWER_URI });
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
