import type { McpServer } from "@modelcontextprotocol/server";
import { BODY_VIEWER_HTML } from "./widgets.generated";
import { registerWidget } from "./widget";

/** The MCP App widget of `show_body`: 3D view and info panel (doc 02 — MCP server). */
export const BODY_VIEWER_URI = "ui://solar-3d/body-viewer.html";

export function registerBodyViewer(server: McpServer, assetOrigin: string): void {
  registerWidget(
    server,
    {
      name: "solar-3d body viewer",
      uri: BODY_VIEWER_URI,
      title: "Solar System 3D — body card",
      description:
        "3D view and info card of a solar system body, as on the solar-3d site (show_body).",
      html: BODY_VIEWER_HTML,
    },
    assetOrigin,
  );
}
