import type { McpUiAppToolConfig } from "@modelcontextprotocol/ext-apps/server";
import { showBodyResultSchema } from "@solar/types/dto";
import { BODY_VIEWER_URI } from "#src/resources/bodyViewer";
import { showBodyInput } from "./showBody.schemas";

/** `show_body` as clients see it; `_meta.ui.resourceUri` links it to its widget. */
export const showBodyTool = {
  name: "show_body",
  config: {
    title: "Show a solar system body",
    description:
      "Shows the info card of a body of the solar system — the Sun, a planet, Pluto, one of " +
      "their main moons, or the ISS — as on the solar-3d site: description, composition, " +
      "radius, orbital period, day length, distance, moons and a fun fact, in the requested " +
      "language. Use it whenever the user asks about one of these bodies, then answer from " +
      "the card. The values are those of the site. Hosts that support MCP Apps display the " +
      "card with a 3D view of the body in a widget, where the user can also open its moons: " +
      "then do not repeat the card in the reply.",
    inputSchema: showBodyInput,
    outputSchema: showBodyResultSchema,
    annotations: { readOnlyHint: true, openWorldHint: false, idempotentHint: true },
    _meta: { ui: { resourceUri: BODY_VIEWER_URI } },
  } satisfies McpUiAppToolConfig,
};
