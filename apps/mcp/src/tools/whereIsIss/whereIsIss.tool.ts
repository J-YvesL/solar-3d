import type { McpUiAppToolConfig } from "@modelcontextprotocol/ext-apps/server";
import { whereIsIssResultSchema } from "@solar/types/dto";
import { ISS_MAP_URI } from "#src/resources/issMap";
import { whereIsIssInput } from "./whereIsIss.schemas";

/** `where_is_iss` as clients see it; `_meta.ui.resourceUri` links it to the ISS map widget. */
export const whereIsIssTool = {
  name: "where_is_iss",
  config: {
    title: "Where is the ISS?",
    description:
      "Returns where the International Space Station is: the point on Earth directly below it " +
      "(latitude, longitude), its altitude and speed, now or at a given instant. The coordinates " +
      "are raw: after calling this tool, tell the user which country, region or ocean the ISS is " +
      "flying over (say explicitly when it is over the sea), based on the latitude and longitude. " +
      "The position is approximate (within about 100 km with a recent TLE): good enough to name the country or ocean, " +
      "but say so when the point is near a border or a coast. Hosts that support MCP Apps also " +
      "show the ISS on a world map that follows it live.",
    inputSchema: whereIsIssInput,
    outputSchema: whereIsIssResultSchema,
    annotations: { readOnlyHint: true, openWorldHint: false, idempotentHint: false },
    _meta: { ui: { resourceUri: ISS_MAP_URI } },
  } satisfies McpUiAppToolConfig,
};
