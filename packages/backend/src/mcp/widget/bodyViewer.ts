import type { McpServer } from "@modelcontextprotocol/server";
import { RESOURCE_MIME_TYPE, registerAppResource } from "@modelcontextprotocol/ext-apps/server";
import type { McpUiResourceMeta } from "@modelcontextprotocol/ext-apps";
import { BODY_VIEWER_HTML } from "./bodyViewerHtml.generated";

/** The MCP App widget of `show_body`: the info panel (doc 02 — MCP server). */
export const BODY_VIEWER_URI = "ui://solar-3d/body-viewer.html";

/**
 * The widget is one self-contained HTML file (inline script and styles, system font)
 * that renders only the tool result: it needs no network origin, so the CSP lists none.
 * The info panel draws its own card, hence no host border.
 */
export const BODY_VIEWER_UI: McpUiResourceMeta = {
  csp: { connectDomains: [], resourceDomains: [] },
  prefersBorder: false,
};

/** Registers the widget resource; the HTML is embedded at build time (scripts/embed-widget.mjs). */
export function registerBodyViewer(server: McpServer): void {
  registerAppResource(
    server,
    "solar-3d body viewer",
    BODY_VIEWER_URI,
    {
      title: "Solar System 3D — body card",
      description: "Info card of a solar system body, as on the solar-3d site (show_body).",
      _meta: { ui: BODY_VIEWER_UI },
    },
    () => ({
      contents: [
        {
          uri: BODY_VIEWER_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: BODY_VIEWER_HTML,
          _meta: { ui: BODY_VIEWER_UI },
        },
      ],
    }),
  );
}
