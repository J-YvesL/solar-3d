import type { McpServer } from "@modelcontextprotocol/server";
import { RESOURCE_MIME_TYPE, registerAppResource } from "@modelcontextprotocol/ext-apps/server";
import type { McpUiResourceMeta } from "@modelcontextprotocol/ext-apps";
import { BODY_VIEWER_HASH, BODY_VIEWER_HTML } from "./bodyViewerHtml.generated";

/**
 * The MCP App widget of `show_body`: 3D view and info panel (doc 02 — MCP server). The URI
 * carries a fingerprint of the embedded HTML, so each widget build has its own URI: hosts
 * cache `resources/read` (one-hour hint), and a fixed URI would let them show an old widget.
 */
export const BODY_VIEWER_URI = `ui://solar-3d/body-viewer-${BODY_VIEWER_HASH}.html`;

/**
 * The widget is one self-contained HTML file (inline script and styles, system font).
 * Its only network origin is the server's own, `assetOrigin`: textures load as images
 * (`resourceDomains` → img-src) and the ISS model through fetch (`connectDomains` →
 * connect-src). The server computes it per request, so the CSP is right in production
 * and on localhost alike. The info panel draws its own card, hence no host border.
 */
export function bodyViewerUi(assetOrigin: string): McpUiResourceMeta {
  return {
    csp: { connectDomains: [assetOrigin], resourceDomains: [assetOrigin] },
    prefersBorder: false,
  };
}

/** Registers the widget resource; the HTML is embedded at build time (scripts/embed-widget.mjs). */
export function registerBodyViewer(server: McpServer, assetOrigin: string): void {
  const ui = bodyViewerUi(assetOrigin);
  registerAppResource(
    server,
    "solar-3d body viewer",
    BODY_VIEWER_URI,
    {
      title: "Solar System 3D — body card",
      description:
        "3D view and info card of a solar system body, as on the solar-3d site (show_body).",
      _meta: { ui },
    },
    () => ({
      contents: [
        {
          uri: BODY_VIEWER_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: BODY_VIEWER_HTML,
          _meta: { ui },
        },
      ],
    }),
  );
}
