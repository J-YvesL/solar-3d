import { afterEach, describe, expect, it } from "vitest";
import { resetTleCache } from "@solar/worker-kit";
import { BODY_VIEWER_URI } from "#src/resources/bodyViewer";
import { ISS_MAP_URI } from "#src/resources/issMap";
import {
  BODY_VIEWER_BUILT,
  BODY_VIEWER_HTML,
  ISS_MAP_BUILT,
  ISS_MAP_HTML,
} from "#src/resources/widgets.generated";
import { WIDGET_NOTE } from "#src/tools/showBody/showBody.text";
import {
  MCP_APP_MIME,
  expectWidget,
  modern,
  resourceList,
  textContents,
  toolList,
} from "./helpers";

afterEach(() => resetTleCache());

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
