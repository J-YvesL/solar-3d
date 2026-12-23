import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { resetTleCache } from "@solar/worker-kit";
import { showBodyResultSchema, whereIsIssResultSchema } from "@solar/types/dto";
import { BODY_VIEWER_URI } from "#src/resources/bodyViewer";
import { LEGACY, app, expectWidget, legacy, resourceList, rpcResponse, toolList } from "./helpers";

afterEach(() => resetTleCache());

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
    expect(() => whereIsIssResultSchema.parse(call.result?.["structuredContent"])).not.toThrow();
    const body = await legacy("tools/call", { name: "show_body", arguments: { bodyId: "titan" } });
    expect(showBodyResultSchema.parse(body.result?.["structuredContent"]).parent?.id).toBe(
      "saturn",
    );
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
