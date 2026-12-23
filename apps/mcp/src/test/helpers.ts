import { expect } from "vitest";
import { z } from "zod";
import { createApp } from "#src/app";
import { BODY_VIEWER_URI } from "#src/resources/bodyViewer";
import { BODY_VIEWER_HTML } from "#src/resources/widgets.generated";

// Shared by the integration tests of /mcp through the Hono app (no port, no network; no
// bindings → TLE offline). Hand-built requests carry no Host header, so each sets one as a
// real HTTP client would. Only test files import this: it stays out of the Worker bundle.

export const app = createApp();
export const MODERN = "2026-07-28";
/** Origin of the requests `app.request("/mcp")` builds: the widget's asset base and CSP. */
export const TEST_ORIGIN = "http://localhost";
export const LEGACY = "2025-11-25";

// Shapes the tests read from the JSON responses, parsed rather than cast.
export const rpcResponse = z.object({
  result: z.record(z.string(), z.unknown()).optional(),
  error: z.object({ code: z.number(), message: z.string() }).optional(),
});
type RpcResponse = z.infer<typeof rpcResponse>;
export const toolList = z.object({
  tools: z.array(
    z.object({
      name: z.string(),
      annotations: z.object({ readOnlyHint: z.boolean().optional() }).optional(),
      outputSchema: z.unknown().optional(),
      _meta: z.record(z.string(), z.unknown()).optional(),
    }),
  ),
});
export const textContents = z.array(z.object({ type: z.string(), text: z.string() }));
export const resourceList = z.object({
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
export async function rpcBody(res: Response): Promise<RpcResponse> {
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
export async function modern(
  method: string,
  params: Record<string, unknown> = {},
): Promise<RpcResponse> {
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
export async function legacy(
  method: string,
  params: Record<string, unknown> = {},
): Promise<RpcResponse> {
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

export const MCP_APP_MIME = "text/html;profile=mcp-app";

/** Checks the resources/read result of a widget, whatever the protocol era. */
export function expectWidget(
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
