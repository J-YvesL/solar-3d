import type { McpServer } from "@modelcontextprotocol/server";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { timedCall } from "./shared/timedCall";
import type { ToolContext } from "./shared/types";
import { showBodyHandler } from "./showBody/showBody.handler";
import { showBodyTool } from "./showBody/showBody.tool";
import { whereIsIssHandler } from "./whereIsIss/whereIsIss.handler";
import { whereIsIssTool } from "./whereIsIss/whereIsIss.tool";

/**
 * Every tool of the server: its description bound to its handler. `registerAppTool` also
 * adds the legacy "ui/resourceUri" key; hosts without MCP Apps ignore the widget link and
 * use the text content.
 */
export function registerTools(server: McpServer, context: ToolContext): void {
  registerAppTool(server, showBodyTool.name, showBodyTool.config, (args) =>
    timedCall(showBodyTool.name, context, () => showBodyHandler(args, context)),
  );
  registerAppTool(server, whereIsIssTool.name, whereIsIssTool.config, (args) =>
    timedCall(whereIsIssTool.name, context, () => whereIsIssHandler(args, context)),
  );
}
