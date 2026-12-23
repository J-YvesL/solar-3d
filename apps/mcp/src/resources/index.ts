import type { McpServer } from "@modelcontextprotocol/server";
import { registerBodyViewer } from "./bodyViewer";
import { registerIssMap } from "./issMap";

/** Registers every `ui://` resource: the widgets of the tools. */
export function registerResources(server: McpServer, assetOrigin: string): void {
  registerBodyViewer(server, assetOrigin);
  registerIssMap(server, assetOrigin);
}
