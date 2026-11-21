import type { BodyDto } from "@solar/contracts";

// The body-kind rules live in @solar/body-card (shared with the MCP tools and widget);
// re-exported here so the site's layers keep importing them from domain/.
export { isPlanetLike, orbitsPlanet, planetSystemId } from "@solar/body-card";

/** Where the info panel sits next to the focused body (doc 06). */
export type Layout = "horizontal" | "vertical";

export interface Body extends BodyDto {
  /** Scaled display radius for Three.js scene (doc 05). */
  displayRadius: number;
  /** Scaled orbit radius for Three.js scene (doc 05). Null for the sun. */
  orbitDisplayRadius: number | null;
}
