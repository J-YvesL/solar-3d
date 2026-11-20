import type { McpServer } from "@modelcontextprotocol/server";
import { RESOURCE_MIME_TYPE, registerAppResource } from "@modelcontextprotocol/ext-apps/server";
import type { McpUiResourceMeta } from "@modelcontextprotocol/ext-apps";

/**
 * Each widget is one self-contained HTML file (inline script and styles, system font).
 * Its only network origin is the server's own, `assetOrigin`: textures load as images
 * (`resourceDomains` → img-src) and models through fetch (`connectDomains` → connect-src).
 * The server computes it per request, so the CSP is right in production and on localhost
 * alike. The widgets draw their own cards, hence no host border.
 */
export function widgetUi(assetOrigin: string): McpUiResourceMeta {
  return {
    csp: { connectDomains: [assetOrigin], resourceDomains: [assetOrigin] },
    prefersBorder: false,
  };
}

/** What a widget resource declares; the HTML is embedded at build time (scripts/embed-widget.mjs). */
export interface WidgetSpec {
  name: string;
  uri: string;
  title: string;
  description: string;
  html: string;
}

/** Registers a widget resource (MCP Apps `ui://`, MIME `text/html;profile=mcp-app`). */
export function registerWidget(server: McpServer, spec: WidgetSpec, assetOrigin: string): void {
  const ui = widgetUi(assetOrigin);
  registerAppResource(
    server,
    spec.name,
    spec.uri,
    { title: spec.title, description: spec.description, _meta: { ui } },
    () => ({
      contents: [{ uri: spec.uri, mimeType: RESOURCE_MIME_TYPE, text: spec.html, _meta: { ui } }],
    }),
  );
}
