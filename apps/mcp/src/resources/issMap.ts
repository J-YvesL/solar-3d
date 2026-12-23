import type { McpServer } from "@modelcontextprotocol/server";
import { ISS_MAP_HTML } from "./widgets.generated";
import { registerWidget } from "./widget";

/** The MCP App widget of `where_is_iss`: world map with the ISS and its ground track (doc 02). */
export const ISS_MAP_URI = "ui://solar-3d/iss-map.html";

export function registerIssMap(server: McpServer, assetOrigin: string): void {
  registerWidget(
    server,
    {
      name: "solar-3d ISS map",
      uri: ISS_MAP_URI,
      title: "Solar System 3D — ISS map",
      description:
        "World map with the ISS position and its ground track, following it live (where_is_iss).",
      html: ISS_MAP_HTML,
    },
    assetOrigin,
  );
}
