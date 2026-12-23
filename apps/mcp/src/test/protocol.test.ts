import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { resetTleCache } from "@solar/worker-kit";
import { showBodyResultSchema, whereIsIssResultSchema } from "@solar/types/dto";
import { MODERN, TEST_ORIGIN, modern, textContents, toolList } from "./helpers";

afterEach(() => resetTleCache());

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
    const out = whereIsIssResultSchema.parse(result?.["structuredContent"]);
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
    const out = showBodyResultSchema.parse(result?.["structuredContent"]);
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

  // The SDK would open an endless SSE stream, which sseToJson() would wait for forever.
  it("subscriptions/listen is refused at once", { timeout: 1000 }, async () => {
    const { result, error } = await modern("subscriptions/listen", {
      notifications: { toolsListChanged: true },
    });
    expect(result).toBeUndefined();
    expect(error?.message).toBe("Subscription limit reached");
  });
});
