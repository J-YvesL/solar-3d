import type { Body } from "@solar/types";

// The body-kind rules live in @solar/body-card (shared with the MCP tools and widget);
// re-exported here so the site's layers keep importing them from domain/.
export { isPlanetLike, orbitsPlanet, planetSystemId } from "@solar/body-card";

/** Where the info panel sits next to the focused body (doc 06). */
export type Layout = "horizontal" | "vertical";

/** A body with its sizes in the scene. */
export interface DisplayBody extends Body {
  /** Scaled display radius for Three.js scene (doc 05). */
  displayRadius: number;
  /** Scaled orbit radius for Three.js scene (doc 05). Null for the sun. */
  orbitDisplayRadius: number | null;
}
